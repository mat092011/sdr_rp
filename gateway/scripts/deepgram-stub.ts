/**
 * A local stand-in for Deepgram's streaming endpoint, so the whole C6a chain
 * (browser → gateway → provider) can be driven end to end without an account.
 *
 * It speaks the frame shapes the real API does — `Results` with is_final/speech_final,
 * `UtteranceEnd`, `Metadata` — and nothing else. It does not transcribe: it echoes a canned
 * transcript on a timer, which is enough to prove the transport, the event mapping, the half-close
 * on CloseStream and the usage row. Audio quality questions belong to the live run (`P2-C6a`).
 *
 *   bun gateway/scripts/deepgram-stub.ts                 # listens on 3098
 *   AI_DEEPGRAM_WS_URL=ws://127.0.0.1:3098/v1/listen \
 *   AI_DEEPGRAM_API_KEY=stub AI_TRANSCRIPTION_PROVIDER=deepgram \
 *   AI_STT_STREAMING_ENABLED=true bun run dev:gateway
 *
 * No tenant flag needed — the env switch above covers every tenant, and `settings.features.streamingStt`
 * only matters if a row sets it to `false`.
 * Not typechecked by `tsc` — gateway/scripts is outside the `src/**` include, like every other
 * operational script here.
 */
const PORT = Number(process.env.STUB_PORT ?? 3098);

// Words are released one at a time so the client sees a growing interim, then a final, the way a
// real dictation stream behaves.
const SCRIPT = ['thanks', 'for', 'taking', 'my', 'call'];

// Every WebM stream opens with the EBML header. MediaRecorder puts it in the very first timeslice and
// never repeats it, so a client that drops chunk 0 sends Deepgram headerless clusters — which the real
// API answers with empty transcripts and then an unexplained close. That is exactly what the first
// live call hit (2026-08-07), and the whole failure is invisible without this check.
const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];

// Matches the route's own estimate, so the stub's audio timeline lines up with `durationSeconds`.
const BYTES_PER_SECOND = 16000;

interface StubState {
  words: string[];
  timer: ReturnType<typeof setInterval> | null;
  closed: boolean;
  sawAudio: boolean;
  audioBytes: number;
  // Audio already accounted for by an emitted segment, so `start`/`duration` tile the timeline the
  // way the real API's do — that pair is what `speechFinalLagMs` is computed from.
  emittedSec: number;
}

const server = Bun.serve<StubState, Record<string, never>>({
  port: PORT,
  fetch(request, srv) {
    const url = new URL(request.url);
    if (url.pathname !== '/v1/listen') return new Response('not found', { status: 404 });

    // The real API rejects the upgrade with 401 when the key is missing; mirroring that is what
    // makes the adapter's auth-failure mapping testable here.
    const auth = request.headers.get('authorization');
    if (!auth?.startsWith('Token ')) return new Response('unauthorized 401', { status: 401 });

    console.log('[stub] upgrade', Object.fromEntries(url.searchParams));
    if (url.searchParams.has('encoding')) {
      console.warn('[stub] WARNING: `encoding` was sent — containerized webm/opus must not name one');
    }
    const ok = srv.upgrade(request, {
      data: { words: [...SCRIPT], timer: null, closed: false, sawAudio: false, audioBytes: 0, emittedSec: 0 },
    });
    return ok ? undefined : new Response('upgrade failed', { status: 400 });
  },
  websocket: {
    open(ws) {
      const state = ws.data;
      state.timer = setInterval(() => {
        if (state.closed) return;
        const next = state.words.shift();
        if (next === undefined) return;
        const spoken = SCRIPT.slice(0, SCRIPT.length - state.words.length).join(' ');
        // Every other word settles into a final segment; the rest stay interim.
        const isFinal = state.words.length % 2 === 0;
        const audioSec = state.audioBytes / BYTES_PER_SECOND;
        const start = state.emittedSec;
        const duration = Math.max(0, audioSec - start);
        if (isFinal) state.emittedSec = audioSec;
        // Word timings, not just the transcript: `firstWordAudioMs` is read from the first word's
        // start, and a stub that omits them cannot exercise the metric at all. The lead-in is faked
        // as a fixed 400 ms so a local run shows a real figure rather than a suspicious 0.
        const words = spoken
          .split(' ')
          .map((word, index) => ({ word, start: 0.4 + index * 0.25, end: 0.6 + index * 0.25 }));
        ws.send(
          JSON.stringify({
            type: 'Results',
            is_final: isFinal,
            speech_final: false,
            start,
            duration,
            channel: { alternatives: [{ transcript: spoken, words }] },
          }),
        );
      }, 250);
    },
    message(ws, message) {
      if (typeof message !== 'string') {
        const state = ws.data;
        if (!state.sawAudio) {
          state.sawAudio = true;
          const header = EBML_MAGIC.every((byte, index) => message[index] === byte);
          if (header) console.log('[stub] first chunk carries the EBML header — container is decodable');
          else console.error('[stub] FAIL: first chunk has no EBML header — chunk 0 was dropped upstream');
        }
        state.audioBytes += message.byteLength;
        console.log(`[stub] audio ${message.byteLength}B`);
        return;
      }
      console.log('[stub] control', message);
      const frame = JSON.parse(message) as { type?: string };
      if (frame.type !== 'CloseStream') return;

      // The half-close: flush the last segment with speech_final, then Metadata, then close —
      // exactly the sequence the client's `finish()` depends on to not lose the end of a turn.
      const state = ws.data;
      state.closed = true;
      if (state.timer) clearInterval(state.timer);
      ws.send(
        JSON.stringify({
          type: 'Results',
          is_final: true,
          speech_final: true,
          start: state.emittedSec,
          duration: Math.max(0, state.audioBytes / BYTES_PER_SECOND - state.emittedSec),
          channel: { alternatives: [{ transcript: SCRIPT.join(' ') }] },
        }),
      );
      ws.send(JSON.stringify({ type: 'Metadata', request_id: 'stub' }));
      ws.close();
    },
    close(ws) {
      const state = ws.data;
      state.closed = true;
      if (state.timer) clearInterval(state.timer);
      console.log('[stub] closed');
    },
  },
});

console.log(`deepgram stub listening on ws://127.0.0.1:${server.port}/v1/listen`);
