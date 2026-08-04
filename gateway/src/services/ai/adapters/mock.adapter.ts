/**
 * A text provider that answers without a network call.
 *
 * It exists for the local end-to-end loop: exercising generate → history →
 * like/dislike → export is a database story, and paying a model per click to
 * tell it makes the loop slow and the fixtures non-deterministic.
 *
 * Pointing `openai-compatible` at a local stub server would have avoided a new
 * adapter, but `validateProviderBaseUrl` rejects http, localhost and private
 * addresses by design — weakening the SSRF guard to make testing convenient is
 * exactly the trade that guard exists to refuse. A separate adapter, refused in
 * production by `config.ts`, costs nothing at runtime instead.
 *
 * The output is built to *pass* the validators rather than to read well: the
 * greeting carries the prospect's first name, nothing looks like a merge field,
 * and no touch claims prior contact. `AI_MOCK_MODE=invalid` inverts that, so the
 * repair attempt and the 502 path can be exercised too.
 */
import { config } from '../../../config.js';
import { firstNameOf } from '../../output-validation.service.js';
import type { AiMessage, AiProviderAdapter, AiTextOptions, AiTextResult } from '../contracts.js';

/** `Prospect: Jordan Blake, VP Operations at Acme` — written by buildContextLines. */
const PROSPECT_LINE = /^Prospect:\s*(.+?),\s*(.+?)\s+at\s+(.+)$/m;

/**
 * How many touches the caller asked for.
 *
 * Read from the prompt because the count is decided per request by the
 * admission verdict, and a mismatch is a hard `unexpected_email_count`. Falls
 * back to the five-touch default the route uses when `variableSequences` is off.
 */
const SEQUENCE_LENGTH = /exactly\s+(\d+)\s+touches/i;

const TOUCH_TYPES = ['Problem Email', 'Bubble Up', 'Make It Real', 'Second Problem', 'Breakup'] as const;

// One per touch, deliberately unlike each other: near-identical bodies trip the
// novelty check, and a fixture that trips a validator teaches nothing about the
// code under test.
const TOUCH_BODIES = [
  'your team took on new territory this quarter, which usually reshapes how pipeline gets covered before anyone changes a process. Our platform drafts outreach from researched account evidence rather than templates. Worth a look?',
  'this only pays off where reps already write their own first touch — where everything goes out as a shared template, the gain is much smaller.',
  'one customer moved from four hours of manual account reading a week to under one, using the same evidence we would pull for your accounts.',
  'the decision usually sits with whoever owns rep ramp rather than the tooling budget, which changes who needs to see it first.',
  'if outreach quality is not yours to own this quarter, say so and I will close this out.',
];

const SUBJECTS = [
  'territory coverage question',
  'where this fits',
  'what changed for them',
  'who owns this',
  'closing this out',
];

function prospectFrom(messages: AiMessage[]): { firstName: string; company: string } {
  const haystack = messages.map((m) => m.content).join('\n');
  const match = PROSPECT_LINE.exec(haystack);
  return {
    // firstNameOf is the one place the greeting rule lives; reusing it means the
    // fixture cannot disagree with the validator about what a first name is.
    firstName: firstNameOf(match?.[1]) ?? 'there',
    company: match?.[3]?.trim() ?? 'your company',
  };
}

function sequenceLengthFrom(messages: AiMessage[]): number {
  const match = SEQUENCE_LENGTH.exec(messages.map((m) => m.content).join('\n'));
  const parsed = match?.[1] ? Number.parseInt(match[1], 10) : NaN;
  return Number.isFinite(parsed) ? Math.min(TOUCH_TYPES.length, Math.max(1, parsed)) : TOUCH_TYPES.length;
}

function singleEmail(firstName: string, company: string, invalid: boolean): string {
  if (invalid) {
    // Two hard violations at once: no greeting name and a leaked merge field.
    return 'Hi [First Name],\n\nWanted to reach out about {{company}}.\n\nBest,\nSales';
  }
  return [
    `Hi ${firstName},`,
    '',
    `${company} took on new territory this quarter, which usually reshapes how pipeline gets covered before anyone changes a process.`,
    '',
    'We draft outreach from researched account evidence rather than from templates, so a rep opens a first touch that already knows the account.',
    '',
    'Worth a look?',
    '',
    'Best,',
    'Alex',
  ].join('\n');
}

function sequence(firstName: string, count: number, invalid: boolean): string {
  const emails = Array.from({ length: count }, (_, i) => ({
    email: i + 1,
    sendDay: i * 3 + 1,
    type: TOUCH_TYPES[i] ?? TOUCH_TYPES[TOUCH_TYPES.length - 1],
    subject: invalid ? '' : (SUBJECTS[i] ?? `touch ${i + 1}`),
    body: invalid
      ? 'Hi [First Name], I left you a voicemail earlier.'
      : `Hi ${firstName},\n\n${TOUCH_BODIES[i] ?? TOUCH_BODIES[TOUCH_BODIES.length - 1]}\n\nBest,\nAlex`,
  }));
  return JSON.stringify({ sequence: emails });
}

export class MockAdapter implements AiProviderAdapter {
  readonly id = 'mock' as const;
  // Text only. Research, speech and transcription have their own fixtures where
  // they need them, and claiming a capability here would silently disable a real
  // provider for anyone who set AI_TEXT_PROVIDER=mock.
  readonly capabilities = new Set(['text' as const]);

  async generateText(
    _credentials: unknown,
    messages: AiMessage[],
    options: AiTextOptions,
  ): Promise<AiTextResult> {
    const invalid = config.AI_MOCK_MODE === 'invalid';
    const { firstName, company } = prospectFrom(messages);
    // The sequence route is the only caller asking for JSON, so this is the
    // whole shape decision.
    const content = options.expectJson
      ? sequence(firstName, sequenceLengthFrom(messages), invalid)
      : singleEmail(firstName, company, invalid);

    return {
      content,
      model: options.model,
      provider: 'mock',
      // Non-zero so usage rows and the token-budget path look like real traffic;
      // roughly four characters per token, which is close enough for a fixture.
      tokensIn: Math.ceil(messages.reduce((sum, m) => sum + m.content.length, 0) / 4),
      tokensOut: Math.ceil(content.length / 4),
    };
  }

  // Credentials are never checked, but the key-status UI probes adapters and a
  // rejection there would read as a misconfigured environment.
  async verifyCredentials(): Promise<void> {}
}
