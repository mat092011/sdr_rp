import type { FastifyInstance } from 'fastify';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { AiProviderError } from '../../services/ai/contracts.js';
import { STATIC_STT_KEYTERMS } from '../../services/train/stt-keyterms.js';
import type { AiTranscriptEvent, AiTranscriptionStream } from '../../services/ai/contracts.js';

// C6a — the browser→gateway audio uplink (this is also how `F1` is executed).
//
// The rep's mic audio rides a WebSocket to the gateway, which relays it to Deepgram over a second
// socket and streams transcript events back. The provider key never leaves the gateway, which is why
// this is proxied rather than a browser-direct connection on an ephemeral key: docs/strategy/AGENTS.md
// §2 allows exactly one such exception — the voice assistant's Realtime session — and does not widen it.
//
// Auth is the ordinary one. @fastify/websocket runs the full hook chain on the *upgrade* request, so
// authPlugin/tenantPlugin have already resolved the Better Auth session cookie and attached
// request.user / request.tenant by the time the socket handler runs. There is no token in the browser
// and no second auth path.
//
// Gated by AI_STT_STREAMING_ENABLED alone: the uplink is a service-wide capability, not a per-tenant
// one. `settings.features.streamingStt` survives only as an **opt-out** — a tenant carrying the flag
// set to `false` keeps the batch path while everyone else streams. It shipped opt-in while C6a was
// unproven and reached exactly one tenant; nothing about the uplink is tenant-specific, so the switch
// that stays is the one operations can flip with a reload. With streaming off this route refuses the
// socket and the client keeps today's MediaRecorder → POST /ai/transcribe path, unchanged.

// Rough duration estimate from container bytes, matching what routes/ai/transcribe.ts does with the
// batch blob so the two rows stay comparable in usage_events.
const BYTES_PER_SECOND = 16000;

// Same bound as the browser's own queue: past it something upstream is wedged and the turn is better
// off failing over to POST /ai/transcribe than holding a whole utterance.
const MAX_PENDING_AUDIO_BYTES = 2 * 1024 * 1024;

/**
 * Whether this tenant may open the uplink.
 *
 * `serverEnabled` is AI_STT_STREAMING_ENABLED and is the only switch that turns streaming on. The
 * tenant flag is an **opt-out**: absent means yes, `false` means this one tenant stays on the batch
 * path. Written this way round on 2026-08-11 — as an opt-in it had reached one tenant out of four
 * while the capability itself is service-wide, and the flag is SQL-only, so a new tenant would have
 * silently landed on the slow path forever.
 *
 * Takes both inputs rather than reading `config`, so the inversion is pinned by a test that needs no
 * environment.
 */
export function sttStreamingAllowed(
  serverEnabled: boolean,
  features: Record<string, boolean> | undefined,
): boolean {
  return serverEnabled && features?.streamingStt !== false;
}

/**
 * Holds audio arriving between the `start` frame and the provider session actually existing.
 *
 * Opening that session resolves credentials, which on a cache miss is a database read plus a decrypt.
 * The browser flushes its own queue the instant `start` goes out, so chunk 0 — the one carrying the
 * WebM EBML header — lands squarely inside that window. Dropping it leaves Deepgram unable to decode
 * the container and it returns empty results for the entire turn.
 *
 * Measured, not theorised: on 2026-08-07 the only staging turn that transcribed nothing was the only
 * one whose credential lookup missed the 5-minute cache. This is the third layer to need the same
 * buffer — `deepgram-ws.ts` holds audio until its socket opens, `useSttStream` until the uplink does.
 *
 * A `stop` that arrives early is held the same way: half-closing a session that does not exist yet
 * would silently strand the turn until the client's finalize timeout.
 */
export class PendingAudioRelay {
  private session: AiTranscriptionStream | null = null;
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private finishRequested = false;
  private closed = false;

  /** False when the buffer is over its cap and the caller should fail the turn. */
  receive(chunk: Buffer): boolean {
    if (this.closed) return true;
    if (this.session) {
      this.session.send(chunk);
      return true;
    }
    this.pending.push(chunk);
    this.pendingBytes += chunk.length;
    return this.pendingBytes <= MAX_PENDING_AUDIO_BYTES;
  }

  open(session: AiTranscriptionStream): void {
    // The socket can die while credentials are still resolving; the session that arrives afterwards
    // has nobody to serve and must not be left open.
    if (this.closed) {
      session.close();
      return;
    }
    this.session = session;
    for (const chunk of this.pending) session.send(chunk);
    this.pending = [];
    this.pendingBytes = 0;
    if (this.finishRequested) session.finish();
  }

  finish(): void {
    if (this.closed) return;
    if (this.session) this.session.finish();
    else this.finishRequested = true;
  }

  close(): void {
    this.closed = true;
    this.session?.close();
    this.session = null;
    this.pending = [];
    this.pendingBytes = 0;
  }
}

/**
 * How far behind real time the transcript is at the moment speech ends — the term that replaces the
 * 1200 ms client silence detector, and what `P2-C6c` is acceptance-tested against (≤ 400 ms).
 *
 * `audioEndSec` is a position on the *audio* timeline, and MediaRecorder produces audio in real time,
 * so `firstAudioAt + audioEndSec` is the wall-clock moment those words were spoken. Subtracting it
 * removes the speaker's own pauses. Wall clock alone does not: the first live call's 5 256 ms reading
 * was a person thinking mid-sentence, not latency.
 *
 * Readings below roughly one timeslice (100 ms) are noise — the first chunk carries audio recorded
 * slightly before the gateway received it, which biases the figure low. Clamped at zero for that
 * reason; a negative latency in a report would read as a broken metric rather than a fast one.
 */
/**
 * `C6c` shadow instrumentation — how often provider endpointing *would* have cut the rep off.
 *
 * Today the 1200 ms client silence detector still ends every turn, so `endpointing` decides nothing
 * and a false-cut rate cannot be observed by talking: any measurement would describe the detector
 * being replaced, not the replacement. But the evidence is already crossing this route. A
 * `speech_final` means Deepgram judged the rep finished; speech arriving after it means the rep had
 * not, and that turn would have been cut mid-sentence once `C6b` puts endpointing in charge.
 *
 * Counted on the **audio** timeline, not the wall clock, so network jitter cannot inflate it.
 * Deliberately raw: the count and the milliseconds are recorded, and `C6c` picks the threshold that
 * separates "breath" from "cut off" against real data rather than a guess made here.
 */
export class FalseCutTally {
  count = 0;
  private firstSpeechFinalEndSec: number | null = null;
  private lastEndSec: number | null = null;

  record(event: { speechFinal: boolean; audioEndSec?: number }): void {
    if (typeof event.audioEndSec === 'number') this.lastEndSec = event.audioEndSec;
    if (!event.speechFinal) return;
    this.count += 1;
    if (this.firstSpeechFinalEndSec === null && typeof event.audioEndSec === 'number') {
      this.firstSpeechFinalEndSec = event.audioEndSec;
    }
  }

  /** Speech that continued past the first `speech_final`; null when the provider sent no timeline. */
  get afterFinalMs(): number | null {
    if (this.firstSpeechFinalEndSec === null || this.lastEndSec === null) return null;
    return Math.max(0, Math.round((this.lastEndSec - this.firstSpeechFinalEndSec) * 1000));
  }
}

/**
 * `C6a` — how the live transcript *arrives*, as distinct from what it says.
 *
 * The rep reported it appearing late and in jerky chunks, and that has two causes needing opposite
 * fixes. If the provider paces interims sparsely there is nothing the client can smooth and the answer
 * is a rendering one — settled and in-flight text shown differently, so the rewrite when a segment
 * finalises reads as *settling* rather than as a glitch. If interims are frequent, the jank is ours.
 * Nothing distinguishes those by eye, and this area has already absorbed two confident wrong
 * diagnoses, so the numbers come first.
 *
 * Counted on the wall clock rather than the audio timeline, unlike `FalseCutTally` — the question is
 * about what the rep watched happen, and network jitter is part of that experience rather than noise
 * to be corrected away.
 */
export class InterimCadence {
  count = 0;
  private firstAt: number | null = null;
  private lastAt: number | null = null;
  private maxGap = 0;

  record(now: number): void {
    this.count += 1;
    if (this.lastAt !== null) this.maxGap = Math.max(this.maxGap, now - this.lastAt);
    else this.firstAt = now;
    this.lastAt = now;
  }

  /**
   * First audio → first interim: the "appears late" half. Null when the turn produced no interim at
   * all, which must not be reported as 0 — that reads as instant, the exact opposite of what happened.
   */
  firstMs(firstAudioAt: number | null): number | null {
    if (this.firstAt === null || firstAudioAt === null) return null;
    return Math.max(0, this.firstAt - firstAudioAt);
  }

  /** The longest stall between consecutive interims — the "in chunks" half. Needs two to exist. */
  get maxGapMs(): number | null {
    return this.count >= 2 ? this.maxGap : null;
  }
}

/**
 * Call-specific terms first, the static sales vocabulary after.
 *
 * Order is the whole point: `sanitizeKeyterms` truncates at `MAX_KEYTERMS`, so putting the persona and
 * product first guarantees a call can never lose its own names to words that are identical on every
 * call. It also dedupes across the two, which matters because a product named "Pipeline" would
 * otherwise be sent twice.
 */
export function mergeKeyterms(callTerms: string[]): string[] {
  return sanitizeKeyterms([...callTerms, ...STATIC_STT_KEYTERMS]);
}

export function speechFinalLagMsOf(
  now: number,
  firstAudioAt: number | null,
  audioEndSec: number | undefined,
): number | null {
  if (firstAudioAt === null || audioEndSec === undefined) return null;
  return Math.max(0, Math.round(now - firstAudioAt - audioEndSec * 1000));
}

/**
 * Where the first *word* sits on the audio timeline — the lead-in the capture actually had.
 *
 * A missing first word has two very different causes and they need opposite fixes: recording started
 * after the rep was already talking, or recording was early and something else ate the onset. Near
 * zero says the first; a comfortable value says the second. Sticky, because only the first segment
 * with words answers the question.
 *
 * `audioStartSec` must be a **word** timing. The first version of this took the segment's own start,
 * which is 0 for the first segment of every session no matter what preceded the speech — it returned
 * zero on six turns including ones with a deliberate second of silence, and proved nothing.
 *
 * A bare `speech_final` carries no text — it marks silence — and using its position would report a
 * lead-in the rep never had.
 */
export function firstWordAudioMsOf(
  current: number | null,
  event: { text: string; audioStartSec?: number },
): number | null {
  if (current !== null) return current;
  if (event.text.length === 0 || typeof event.audioStartSec !== 'number') return null;
  return Math.max(0, Math.round(event.audioStartSec * 1000));
}

interface StartFrame {
  type: 'start';
  language?: string;
  keyterms: string[];
}

// Deepgram caps Keyterm Prompting at 500 tokens per request and errors past it, which would take the
// whole turn down over a hint. These bounds keep a malformed or over-eager client well inside that.
const MAX_KEYTERMS = 50;
const MAX_KEYTERM_LENGTH = 80;

/**
 * The persona's name, title and company come from the browser rather than a session lookup: they are
 * transcription hints, not authority. A forged one degrades only the sender's own transcript, and
 * reading the session here would put a database round trip in front of every socket open — the exact
 * place `PendingAudioRelay` exists to protect.
 */
export function sanitizeKeyterms(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const term = raw.trim().slice(0, MAX_KEYTERM_LENGTH);
    if (term.length === 0) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
    if (terms.length === MAX_KEYTERMS) break;
  }
  return terms;
}

function parseControlFrame(raw: Buffer): StartFrame | { type: 'stop' } | null {
  try {
    const parsed = JSON.parse(raw.toString('utf8')) as { type?: string; language?: string; keyterms?: unknown };
    if (parsed.type === 'start') {
      return { type: 'start', language: parsed.language, keyterms: sanitizeKeyterms(parsed.keyterms) };
    }
    if (parsed.type === 'stop') return { type: 'stop' };
    return null;
  } catch {
    return null;
  }
}

export async function transcribeStreamRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/ai/transcribe/stream',
    { websocket: true, preHandler: [requireTenantConsistency()] },
    (socket, request) => {
      const { tenant, user } = request;

      const send = (payload: Record<string, unknown>) => {
        try {
          socket.send(JSON.stringify(payload));
        } catch {
          // The client is gone; the close handler tears the session down.
        }
      };

      if (!sttStreamingAllowed(config.AI_STT_STREAMING_ENABLED, tenant.settings.features)) {
        send({ type: 'error', code: 'STT_STREAMING_DISABLED' });
        socket.close();
        return;
      }

      // The session itself is owned by the relay; nothing here needs a second handle on it.
      const relay = new PendingAudioRelay();
      let started = false;
      let model = '';
      let provider = '';
      let language: string | undefined;
      let audioBytes = 0;
      let startedAt = 0;
      let firstAudioAt: number | null = null;
      let firstFinalMs: number | null = null;
      let speechFinalLagMs: number | null = null;
      let firstWordAudioMs: number | null = null;
      const interims = new InterimCadence();
      const falseCuts = new FalseCutTally();
      let tracked = false;

      // One usage row per session, on the way out. Written even when the provider failed, because a
      // session that spent audio and produced nothing is exactly the case worth seeing in telemetry.
      const trackOnce = async () => {
        if (tracked || startedAt === 0) return;
        tracked = true;
        await track({
          tenantId: tenant.id,
          userId: user.id,
          eventType: 'transcription',
          feature: 'train',
          aiProvider: provider,
          aiModel: model,
          metadata: {
            // C6: which source served the turn. Nothing recorded this before, which is why
            // measurements.md §1 has to label its own STT baseline "fallback path".
            sttSource: 'deepgram-stream',
            durationSeconds: Math.round(audioBytes / BYTES_PER_SECOND),
            audioBytes,
            sttMs: Date.now() - startedAt,
            // Session start → the first settled segment. Useful for spotting a session that produced
            // nothing at all (null here means the provider never returned a usable transcript), but
            // it is not a latency: most of it is the rep still talking.
            firstFinalMs,
            // The real end-of-speech → transcript figure; see speechFinalLagMsOf above.
            speechFinalLagMs,
            // How much audio precedes the first transcribed word, on the provider's own timeline.
            // This is the lead-in the capture had: a value near 0 means recording began after the
            // rep was already speaking, so the onset was clipped; a comfortable value means capture
            // was early and a missing first word has some other cause. Added 2026-08-18 to settle
            // exactly that question, which two rounds of reasoning about it could not.
            firstWordAudioMs,
            // How the live transcript arrived, not what it said — see InterimCadence. `interimCount`
            // is a genuine 0 when the provider sent none; the other two are null in that case, because
            // 0 would read as "instantly" and "never stalled".
            interimCount: interims.count,
            interimFirstMs: interims.firstMs(firstAudioAt),
            interimMaxGapMs: interims.maxGapMs,
            // C6c shadow data — see FalseCutTally. `speechFinalCount > 1`, or a non-trivial
            // `speechAfterFinalMs`, means provider endpointing would have ended this turn while the
            // rep was still talking. Nothing acts on it yet; the 1200 ms detector still owns the turn.
            speechFinalCount: falseCuts.count,
            speechAfterFinalMs: falseCuts.afterFinalMs,
            language,
          },
        });
      };

      const teardown = (closeSocket: boolean) => {
        // Closes the session through the relay so held audio is dropped with it, and a session that
        // opens after this point still finds the relay closed.
        relay.close();
        void trackOnce().catch((error: unknown) => {
          logger.error({ err: error }, 'transcribe-stream: usage tracking failed');
        });
        if (closeSocket) {
          try {
            socket.close();
          } catch {
            // Already closed.
          }
        }
      };

      const pump = async (events: AsyncGenerator<AiTranscriptEvent>) => {
        try {
          for await (const event of events) {
            if (event.type === 'interim') {
              interims.record(Date.now());
              send({ type: 'interim', text: event.text });
            }
            else if (event.type === 'final') {
              if (firstFinalMs === null) firstFinalMs = Date.now() - startedAt;
              firstWordAudioMs = firstWordAudioMsOf(firstWordAudioMs, event);
              falseCuts.record(event);
              if (event.speechFinal && speechFinalLagMs === null) {
                speechFinalLagMs = speechFinalLagMsOf(Date.now(), firstAudioAt, event.audioEndSec);
              }
              send({ type: 'final', text: event.text, speechFinal: event.speechFinal });
            } else if (event.type === 'utteranceEnd') send({ type: 'utteranceEnd' });
          }
          send({ type: 'done' });
        } catch (error) {
          const code = error instanceof AiProviderError ? error.code : 'AI_PROVIDER_REQUEST_FAILED';
          logger.error({ err: error, tenantId: tenant.id }, 'transcribe-stream: provider session failed');
          send({ type: 'error', code });
        } finally {
          teardown(true);
        }
      };

      socket.on('message', (raw: Buffer, isBinary: boolean) => {
        // `ws` delivers text frames as Buffers too, so `isBinary` — not the JS type — is what tells
        // an audio chunk from a control frame.
        if (isBinary) {
          // Audio before `start` has no session to belong to and no turn to be billed against.
          if (!started) return;
          // The wall clock the provider's audio timeline is measured against — see speechFinalLagMsOf.
          // Set on receipt, not on forwarding: the relay may still be holding this chunk.
          if (firstAudioAt === null) firstAudioAt = Date.now();
          audioBytes += raw.length;
          if (!relay.receive(raw)) {
            logger.warn({ tenantId: tenant.id, audioBytes }, 'transcribe-stream: audio buffer overflowed');
            send({ type: 'error', code: 'AI_PROVIDER_TIMEOUT' });
            teardown(true);
          }
          return;
        }

        const frame = parseControlFrame(raw);
        if (!frame) return;
        if (frame.type === 'stop') {
          // Half-close rather than close: the provider still owes the last segment of the turn. Held
          // by the relay if the session is not open yet, so an early stop is not lost.
          relay.finish();
          return;
        }
        if (started) return; // A second `start` on a live session is a client bug; ignore it.

        started = true;
        language = frame.language;
        startedAt = Date.now();
        void aiApi
          .transcribeStream(tenant.id, { language, keyterms: mergeKeyterms(frame.keyterms) })
          .then((opened) => {
            model = opened.model;
            provider = opened.provider;
            // Hands over whatever arrived while credentials were being resolved, in order.
            relay.open(opened.stream);
            send({ type: 'ready' });
            void pump(opened.stream.events);
          })
          .catch((error: unknown) => {
            const code = error instanceof AiProviderError ? error.code : 'AI_PROVIDER_REQUEST_FAILED';
            logger.error({ err: error, tenantId: tenant.id }, 'transcribe-stream: could not open a provider session');
            send({ type: 'error', code });
            teardown(true);
          });
      });

      socket.on('close', () => teardown(false));
      socket.on('error', (error: unknown) => {
        logger.warn({ err: error, tenantId: tenant.id }, 'transcribe-stream: client socket error');
        teardown(false);
      });
    },
  );
}
