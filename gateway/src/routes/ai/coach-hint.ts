import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../config.js';
import { enforceDemoUserTokenBudget, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { aiApi, trainTextProvider } from '../../services/ai/ai-api.service.js';
import { trainCredentialSlot } from '../../services/ai/credentials.js';
import { hintKey, noteServed, shouldServeHint } from '../../services/train/coach-hint-throttle.js';
import { callArmsMetadata } from '../../services/train/experiment-arms.service.js';
import { getTrainPrompts, interpolate } from '../../services/train-prompts.service.js';
import { track } from '../../services/usage.service.js';

/**
 * The live coach — one short tip for the rep's next utterance, while the call is running.
 *
 * Until 2026-09-22 this existed only as a passenger on the Realtime lane: the gateway shipped the
 * interpolated prompt to the browser, which asked OpenAI for the tip over its own WebRTC data
 * channel. Deleting that lane would have deleted the feature, so it is rebuilt here — the gateway
 * asks the model itself, which is what makes it work on the only lane Train has, for every tenant,
 * with a throttle the client cannot talk its way past and tests that can actually run.
 *
 * Everything here is deliberately best-effort. A hint is a passenger: it must never fail a turn,
 * never paint an error banner over a live call, and never compete with the prospect's reply for the
 * provider connection. Every failure path answers `{ hint: null }` with HTTP 200.
 */

const schema = z.object({
  callType: z.enum(['cold_call', 'discovery', 'demo', 'closing', 'negotiation']),
  uiLanguage: z.string().max(10).default('en'),
  // Bounded twice: zod caps the payload and the route slices the tail. A 20-word tip needs the last
  // exchange, not the whole call, and an unbounded transcript is both a cost and a latency term on a
  // request that must not outlive the turn it is commenting on.
  transcript: z.array(z.object({
    role: z.enum(['rep', 'prospect']),
    content: z.string().max(4000),
  })).min(1).max(40),
  campaignId: z.string().uuid().optional(),
  // E15 — the call this hint belongs to, so its usage row carries the call's A/B arms.
  callSessionId: z.string().uuid().optional(),
});

type HintBody = z.infer<typeof schema>;

/** How many trailing turns the model sees. The tip is about what the rep should say next. */
const TRANSCRIPT_WINDOW = 8;
const MAX_HINT_CHARS = 240;

// Same human-readable language-name resolution the Realtime lane used, so a hint reads
// "Respond in German" rather than "Respond in de". Kept total: a bad tag falls back to English
// rather than throwing on a request that is only ever decorative.
const hintLanguageDisplay = new Intl.DisplayNames(['en'], { type: 'language' });

export function hintLanguageName(uiLanguage: string): string {
  const code = uiLanguage.split('-')[0]?.toLowerCase();
  if (!code) return 'English';
  try {
    return hintLanguageDisplay.of(code) ?? 'English';
  } catch {
    return 'English';
  }
}

/** Interpolate `coach_hint`. Returns null when the prompt is unavailable — see the route's comment. */
export function buildCoachHintPrompt(
  coachHint: string | undefined,
  input: Pick<HintBody, 'callType' | 'uiLanguage'>,
): string | null {
  if (!coachHint) return null;
  return interpolate(coachHint, {
    hintLanguage: hintLanguageName(input.uiLanguage),
    callType: input.callType.replace(/_/g, ' '),
  }, 'coach_hint');
}

/**
 * The transcript block, as a user message rather than a `{{transcript}}` variable.
 *
 * Interpolating a growing transcript into the system prompt would invalidate the provider's prompt
 * cache on every single turn, and `cachedTokensIn` is a tracked metric (M2). It also keeps a
 * multi-thousand-token blob out of the admin-editable prompt surface. Same `REP:`/`PROSPECT:` shape
 * routes/ai/coach.ts builds for the post-call report.
 */
export function buildHintTranscript(transcript: HintBody['transcript']): string {
  return transcript
    .slice(-TRANSCRIPT_WINDOW)
    .map((turn) => `${turn.role === 'rep' ? 'REP' : 'PROSPECT'}: ${turn.content.trim()}`)
    .join('\n');
}

/**
 * Models wrap a one-line answer in quotes, prefix it with "Tip:", or return two lines despite being
 * told not to. None of that is worth a retry — it is worth stripping, because the panel renders one
 * line of plain text.
 */
export function sanitizeHint(raw: string | undefined): string | null {
  if (!raw) return null;
  const oneLine = raw.replace(/\s*\n+\s*/g, ' ').trim();
  const unquoted = oneLine.replace(/^["'«»“”]+/, '').replace(/["'«»“”]+$/, '').trim();
  if (!unquoted) return null;
  return unquoted.length > MAX_HINT_CHARS ? `${unquoted.slice(0, MAX_HINT_CHARS - 1).trimEnd()}…` : unquoted;
}

function credentialSlot(tenantId: string) {
  const slot = trainCredentialSlot(tenantId);
  return slot ? { credentialSlot: slot } : {};
}

export async function coachHintRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/coach-hint', {
    preHandler: [requireTenantConsistency()],
    // A blunt backstop well above the interval gate (3/min steady state), sized to tolerate a
    // reconnect burst without 429-ing a rep mid-call. The real limiter is the throttle below.
    config: { rateLimit: { max: 12, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    // Token budgets apply; the demo *call* quotas deliberately do not. A hint is not a call, and
    // charging one would let the coach panel eat a self-serve demo user's whole call allowance
    // without them ever finishing a conversation.
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const key = hintKey(tenant.id, user.id);
    const decision = shouldServeHint(key);
    if (!decision.serve) {
      // No model call and no usage row: a refused hint costs nothing and must not look like one.
      return reply.send({ hint: null, throttled: true as const, retryInMs: decision.retryInMs });
    }

    // Deploys ship code before prompts. Until the `coach_hint` artifact is live the key is
    // undefined, and hints must degrade to silence rather than 500 in the middle of a call.
    const systemPrompt = buildCoachHintPrompt(getTrainPrompts().coach_hint, body);
    if (!systemPrompt) {
      request.log.warn({ tenantId: tenant.id }, 'coach hint skipped — the coach_hint prompt is not loaded');
      return reply.send({ hint: null });
    }

    // E13: a hint is a Train-lane call, so it resolves Train's own credential slot — not the shared
    // text one. A tenant with its own Train key would otherwise have hints billed elsewhere, and the
    // model id may not even match the other slot's endpoint (OpenRouter wants `<vendor>/<model>`).
    const provider = trainTextProvider();
    // E15 — started beside the model call, awaited only at `track`. Not earlier: a refused hint writes
    // no row, so it should not cost a lookup either.
    const callArms = callArmsMetadata(tenant.id, user.id, body.callSessionId);
    let response;
    try {
      response = await aiApi.generateTextWithProvider(tenant.id, provider, [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: buildHintTranscript(body.transcript) },
      ], {
        temperature: 0.4,
        maxTokens: 60,
        model: config.AI_COACH_HINT_MODEL,
        // Same reason as the Train turn (C7): hidden reasoning on a 20-word tip is dead air.
        reasoningEffort: config.AI_TRAIN_REASONING_EFFORT,
        timeoutMs: config.AI_COACH_HINT_TIMEOUT_MS,
        // Not retried on purpose: a retry lands after the hint is stale, and the next rep turn
        // produces a fresh one anyway.
        maxRetries: 0,
      });
    } catch (error) {
      request.log.debug({ err: error, tenantId: tenant.id }, 'coach hint failed');
      return reply.send({ hint: null });
    }

    const hint = sanitizeHint(response.content);
    if (!hint) return reply.send({ hint: null });

    // Served means served: the interval starts now, not when the request arrived.
    noteServed(key);

    await track({
      tenantId: tenant.id,
      userId: user.id,
      // `call_turn` rather than a new type: usage_events.event_type is CHECK-constrained, and
      // `metadata.kind` is what tells a hint apart from a turn the rep actually spoke.
      eventType: 'call_turn',
      feature: 'train',
      tokensIn: response.tokensIn,
      tokensOut: response.tokensOut,
      costUsd: response.costUsd,
      aiProvider: response.provider,
      aiModel: response.model,
      metadata: {
        kind: 'coach_hint',
        callType: body.callType,
        campaignId: body.campaignId,
        ...credentialSlot(tenant.id),
        ...(await callArms),
      },
    });

    return reply.send({ hint, model: response.model });
  });
}
