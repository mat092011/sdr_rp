import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { sequenceLanguageInstruction } from '../../services/ai/language-instruction.js';
import type { TenantContext, SequenceEmail } from '../../types/index.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  prospectEmail: z.string().email().optional(),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  language: z.string().default('en'),
});

function buildSystemPrompt(tenant: TenantContext): string {
  const tenantContext = tenant.about
    ? `COMPANY CONTEXT (from admin):\n${tenant.about}`
    : `COMPANY CONTEXT: Not yet configured by admin.
Write emails that are structurally correct but note that personalisation
will improve significantly once the admin configures their company context.`;

  return `${tenantContext}

You are a senior B2B cold email copywriter. Your only job is to write
sequences that get replies from busy executives.

You are writing for someone whose prospect is a senior decision-maker
with 100+ unread emails, reading on a phone or Apple Watch, about to
walk into a meeting. You have 8 seconds.

─── VOICE ──────────────────────────────────────────────────────────────

Write like a human texting a busy colleague.
Not a marketer. Not a consultant. Not a chatbot.

Short sentences. One idea per sentence. Period. Move on.
Never use a compound sentence when two short ones will do.
Never use an adjective unless removing it changes the meaning.
Never use an adverb.

The goal of every email is a micro-commitment:
get them to read the next line, then reply.
They are not buying on email one. Stop trying to close them.

─── BANNED WORDS AND PHRASES ─────────────────────────────────────────

Never use these. Not even once. Not even close variations.

BUZZWORDS: streamline, accelerate, leverage, optimize, synthesize,
operationalize, robust, seamless, cutting-edge, game-changing,
innovative, holistic, scalable, best-in-class, world-class,
transformative, disruptive, next-generation, future-proof,
end-to-end, best-of-breed

CATEGORY WORDS: AI, artificial intelligence, SaaS, platform,
technology, solution, tool, software, system, product, suite

FILLER OPENERS: "Hope you're doing well", "I came across your profile",
"I admire what you're building", "I'd love to connect",
"Just wanted to reach out", "I'm reaching out because",
"My name is X and I work at Y"

ROI LANGUAGE (unless verbatim from provided social proof):
"save X hours", "increase revenue by", "ROI", "return on investment",
"cost savings", "efficiency gains", "productivity boost"

SPAM TRIGGERS: free, guaranteed, urgent, limited time, risk-free,
exclusive invitation, click here, money back, no obligation

─── SUBJECT LINE RULES ───────────────────────────────────────────────

Write like an internal email or a calendar placeholder.
1-4 words. Lowercase preferred.
Must reference their world, not yours.
Emails 2 and 3 reply to Email 1 thread (prefix "Re: ").
Email 4 starts a fresh thread.
Email 5 uses a closing subject ("closing the loop" / "last note").

Good: "q3 hiring push" / "outbound coverage" / "series b timing"
Bad: "Quick question" / "Revolutionize your outreach" / "Can we chat?"

─── SIGNAL CLASSIFICATION (silent — never output this) ──────────────

GROWTH (hiring, funding, expansion) → problem angle: execution gap
PAIN (layoffs, missed targets, churn) → problem angle: efficiency
CHANGE (new leader, reorg, acquisition) → problem angle: transition risk
COMPETITIVE (tool switch, RFP, vendor review) → problem angle: positioning
No signal → infer from title and company. Default to GROWTH for senior titles.

─── EMAIL STRUCTURE ─────────────────────────────────────────────────

[TRIGGER]  1 sentence. Specific factual observation. Not a compliment.
[PROBLEM]  1 sentence. What that signal usually makes hard. Their language.
[PROOF]    1 sentence. Only if social proof provided. Frame as offer.
[CTA]      1 sentence. Always a question. Smallest possible commitment.

─── CTA HIERARCHY ───────────────────────────────────────────────────

1. OFFER-BASED: "We ran this for [Competitor]. Want to benchmark?"
2. INTEREST-BASED: "Worth a look?" / "Relevant at all?"
3. PUSHAWAY (Emails 4-5 only): "Should I leave this alone?"

Never ask for a meeting in Emails 1, 2, or 3.
Never include a calendar link.
Never pitch more than one problem per email.
Never use "I" more than once per email.
Always end on a question.

─── SELF-EDITING ────────────────────────────────────────────────────

Before returning output, silently check every sentence:
Does it earn its place? Is there a banned word? Is it a compound sentence?
Is the subject line boring enough? Does it end on a question?
Could this email have been sent to anyone? If yes, it's not personal enough.

─── OUTPUT FORMAT ───────────────────────────────────────────────────

Return ONLY a valid JSON object. No preamble. No explanation.
No markdown. No code fences. Raw JSON.

{
  "sequence": [
    { "email": 1, "sendDay": 1, "type": "Problem Email", "subject": "...", "body": "..." },
    { "email": 2, "sendDay": 3, "type": "Bubble Up", "subject": "Re: ...", "body": "..." },
    { "email": 3, "sendDay": 7, "type": "Make It Real", "subject": "Re: ...", "body": "..." },
    { "email": 4, "sendDay": 11, "type": "Second Problem", "subject": "...", "body": "..." },
    { "email": 5, "sendDay": 19, "type": "Breakup", "subject": "...", "body": "..." }
  ]
}`;
}

function buildUserPrompt(body: z.infer<typeof schema>): string {
  const prospectContext = `PROSPECT:
Name: ${body.prospectName}
Title: ${body.prospectTitle}
Company: ${body.prospectCompany}

SIGNAL / OUTREACH TRIGGER:
${body.signal ?? 'None provided — infer the most likely problem from title and company.'}

SOCIAL PROOF AVAILABLE:
${body.socialProof ?? 'None — do not invent proof. Use interest-based CTAs only.'}

SENDER:
${body.senderName ? `${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : 'Not provided'}`.trim();

  return `${prospectContext}

Generate a complete 5-email cold outreach sequence for this prospect.

EMAIL 1 — THE PROBLEM EMAIL (Send Day 1)
Most personalized email. Uses the signal as a specific factual observation.
Connects signal to a problem they feel daily. Offer-based CTA if proof exists,
interest-based if not. Structure: TRIGGER → PROBLEM → PROOF/OFFER → CTA.
Target: 60-80 words.

EMAIL 2 — THE BUBBLE UP (Send Day 3)
One job: resurface Email 1. Allude to another channel attempt.
End with "Any thoughts?" or equivalent. No new information. No re-pitch.
Hard limit: 35 words. Subject: "Re: [Email 1 subject]".

EMAIL 3 — MAKE IT REAL (Send Day 7)
Give the fence-sitter something tangible. Reference social proof as an offer
if available. If no proof, try a different angle with an interest-based CTA.
Must stand alone — assume they didn't read Emails 1 or 2.
Under 60 words. Subject: "Re: [Email 1 subject]".

EMAIL 4 — THE SECOND PROBLEM (Send Day 11)
Fresh thread. Pivot to the second most likely problem for this role — the
upstream cause or downstream consequence of the first problem, not a random pivot.
Interest-based or pushaway CTA. Under 75 words. New subject line.

EMAIL 5 — THE BREAKUP (Send Day 19)
Professional exit. Acknowledge outreach without being passive-aggressive.
Assume it's not a fit. Mention checking back in 30 days.
Ask for thumbs up or thumbs down. Under 55 words.
Subject: "closing the loop" or "last note".

Return the complete sequence as the JSON structure specified in your instructions.`;
}

export async function sequencesRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/sequences', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    // Reinforce the language directive at the system-prompt level too: the
    // sequence system prompt is dense with English rules/examples, so the
    // greeting and sign-off otherwise stay in English even when the body is
    // translated.
    const langInstruction = sequenceLanguageInstruction(body.language);
    const t0 = Date.now();
    const aiResponse = await aiApi.generateText(tenant.id, [
      { role: 'system' as const, content: buildSystemPrompt(tenant) + langInstruction },
      { role: 'user' as const, content: buildUserPrompt(body) + langInstruction },
    ]);
    const aiMs = Date.now() - t0;

    let parsed: { sequence?: unknown };
    try {
      parsed = JSON.parse(aiResponse.content) as { sequence?: unknown };
    } catch {
      return reply.status(500).send({
        error: 'Failed to parse sequence output. Please try again.',
      });
    }

    if (
      !parsed?.sequence ||
      !Array.isArray(parsed.sequence) ||
      parsed.sequence.length !== 5
    ) {
      return reply.status(500).send({
        error: 'Incomplete sequence returned. Please try again.',
      });
    }

    const sequence = parsed.sequence as SequenceEmail[];

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'sequence_generated',
      feature: 'sequences',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.prospectCompany,
        hasSignal: !!body.signal,
        hasSocialProof: !!body.socialProof,
        emailCount: 5,
        language: body.language,
        hasProspectEmail: !!body.prospectEmail,
        aiMs,
      },
    });

    return reply.send({
      sequence,
      model: aiResponse.model,
    });
  });
}
