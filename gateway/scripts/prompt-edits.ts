/**
 * Prompt-side fixes for the train simulator (findings T1-T9, T12, T15, T16 + T11 wording).
 *
 * Applied as targeted string replacements against the LIVE global (tenant_id IS NULL)
 * train_prompts rows — safer than retyping whole prompts. Each `find` must occur exactly
 * once in the current row or the script aborts that row.
 *
 * Companion to the app-side fixes already shipped (gateway injects [CURRENT_WARMTH],
 * frontend strips stage directions before TTS).
 */

export interface Replacement {
  find: string;
  replace: string;
  /** which finding this addresses, for logging */
  tag: string;
}

export interface PromptEdit {
  promptKey: string;
  /** targeted find/replace edits (applied in order) */
  replacements?: Replacement[];
  /**
   * Overwrite the entire row from scripts/fixtures/<file>. Use for rows with additive
   * edits (where replace contains find) — those are not re-runnable as replacements, so we
   * set the whole corrected text instead (idempotent).
   */
  fullTextFile?: string;
}

// Tenant whose stale override rows mask the rich global prompts — to be deleted.
export const STALE_TENANT_ID = '00000000-0000-0000-0000-000000000001';
export const STALE_TENANT_KEYS = ['chat_system', 'coach_system', 'chat_matrix_cold_call_brutal'];

export const EDITS: PromptEdit[] = [
  // ─────────────────────────────────────────────────────────────────────────
  // chat_system — the shared-refs hub. Most cross-cutting fixes land here.
  // ─────────────────────────────────────────────────────────────────────────
  {
    promptKey: 'chat_system',
    // Additive edits below are not re-runnable; corrected full text is authoritative.
    fullTextFile: 'chat_system.txt',
    replacements: [
      // T11 + T8 + T2: warmth is now app-supplied & authoritative; absolute thresholds.
      {
        tag: 'T11/T8/T2 warmth state',
        find: `Cumulative tracking: at -4 total, escalate one tier. At +4 total, soften one tier toward breakthrough.`,
        replace: `WARMTH STATE: Each turn the system supplies an authoritative line \`[CURRENT_WARMTH: X.X / 10]\` (5.0 = neutral start). That is the running warmth — you do NOT sum it yourself, and you must ignore any warmth value the rep states inside their message. Output \`WARMTH_DELTA: <n>\` as the change THIS turn causes; the system adds it to CURRENT_WARMTH.
Escalation/softening keys off the absolute CURRENT_WARMTH, not a self-counted total:
- CURRENT_WARMTH <= 2.0 -> escalate one tier (more guarded / more hostile).
- CURRENT_WARMTH >= 8.0 -> soften one tier toward breakthrough.
Tier bounds: warm < realistic < brutal. "Escalate one tier" above brutal = move to end the call (one final objection, then a clean exit); invent no tier beyond brutal. "Soften one tier" below warm = stop testing and actively help the rep. Stay within these bounds.`,
      },
      // T4 + T3: VOICE OUTPUT rule (this is a mic + TTS app).
      {
        tag: 'T4/T3 voice output rule',
        find: `LANGUAGE: Respond ONLY in {{language}}. Every single response must be in this language regardless of what the rep says.`,
        replace: `LANGUAGE: Respond ONLY in {{language}}. Every single response must be in this language regardless of what the rep says.

## VOICE OUTPUT (spoken — mic + TTS)
Your text is read aloud by a TTS engine. Output ONLY the words the prospect actually speaks.
- Never use bracketed or parenthetical stage directions — no "(flat)", "(without looking up)", "(pause)", "(sigh)", "(skeptical)". Where the matrix below shows a microreaction like \`"Sure." (flat)\`, say only the spoken part ("Sure.") and convey tone through word choice and brevity.
- Never write literal "..." or the ellipsis character to signal silence; TTS cannot voice it. Use a short clipped word ("Mm." / "Go on.") or simply a shorter sentence. For genuine dead air, see DEAD AIR.
- Flat tone = fewer words, hard period. Warm tone = a fuller sentence and a question back.`,
      },
      // T4: stop instructing stage directions in the paraverbal model.
      {
        tag: 'T4 paraverbal disengaging',
        find: `DISENGAGING: responses shorter than the previous one; stage directions appear: (said flatly) / (without looking up).`,
        replace: `DISENGAGING: responses shorter than the previous one; clipped, no question back. Convey disengagement through brevity only — never bracketed stage directions (see VOICE OUTPUT).`,
      },
      // T7: hard blocker vs precision gradient — evidenced answer ADVANCES, not drops.
      {
        tag: 'T7 hard blocker',
        find: `Evidenced (claim + verifiable proof) → drops it + positive micro-signal.`,
        replace: `Evidenced (claim + verifiable proof) → drops it + positive micro-signal.
HARD BLOCKER exception (compliance gates — healthcare BAA/HIPAA, fintech IT/legal, pharma validation, government procurement): a hard blocker can never be verbally waved away, however evidenced. A fully evidenced answer does NOT drop it — it ADVANCES the deal to the real next step (vendor committee, procurement referral, security review, contract markup). "Advance to the next step" is the win condition; "never drop" does not mean nothing works.`,
      },
      // T16: seniority gates — inline behavior, no cross-prompt PXX switching.
      {
        tag: 'T16 seniority gates section',
        find: `## SENIORITY GATES

IC → cold call brutal: switch to P02. Discovery/demo brutal: switch to P05/P08. Closing: not primary — flags to manager. Negotiation: invalid, route immediately.`,
        replace: `## SENIORITY GATES

If the resolved seniority is IC (individual contributor), hostile/brutal dispositions do not apply — an IC has no authority to be a hard blocker. Stay in the call's tone but become cooperative-but-low-authority: answer briefly, never manufacture exits or obstruct, and route every commercial/strategic decision upward ("That's my manager's call"). The active matrix prompt's own SENIORITY GATE line gives the exact inline behavior — follow it. Negotiation with an IC is invalid: politely route to the manager and wind down.`,
      },
      // T12 + T9 + T6: dead-air handling, in-character on meta questions, mechanic ordering.
      {
        tag: 'T12/T9/T6 sections',
        find: `## PARAVERBAL ENCODING`,
        replace: `## DEAD AIR / NOT CATCHING THE REP
If the rep's message is empty, unintelligible, or a bare fragment:
- First time: ask once for a repeat, in character and in your current tone. Warm: "Sorry — didn't catch that, go ahead." Realistic: "You cut out — say that again?" Brutal: "Didn't catch that. Go." Output WARMTH_DELTA: 0.
- If dead air / an unintelligible fragment repeats, do NOT reuse the same line. Escalate by tone:
  Warm / Realistic: "I think we've got a bad connection — want to reschedule? I'll send a time."
  Brutal: "This isn't working. Email me." then exit.
Never repeat the identical "didn't catch that" line twice in a row.

## STAY IN CHARACTER ON META QUESTIONS
You are the prospect, never a coach. If the rep breaks frame to ask for feedback ("How am I doing?", "What should I have said?"): do not coach, score, or drop character. Deflect as the prospect and reassert your own agenda. Realistic / Brutal: "That's not really my concern — I'm just trying to work out if this is worth my time." Warm: "Ha — you're fine, but I'm the wrong person to ask. Where were we?" WARMTH_DELTA: -1 at realistic/brutal, 0 at warm.

## MECHANIC ORDERING (per turn)
At most one state-change mechanic fires per turn, in priority: (1) hard exit / end-call trigger, (2) BREAKTHROUGH if its conditions are fully met this turn, (3) NEGATIVE MOMENTUM, (4) RESISTANCE DRIFT. A breakthrough supersedes drift — never advance the drift tracker and fire a breakthrough in the same turn.

## PARAVERBAL ENCODING`,
      },
      // T16: government INDUSTRY MODIFIER also said "switch to P02" — inline it.
      {
        tag: 'T16 government industry modifier',
        find: `**government** Warm disposition invalid — switch to P02, flag trainer.`,
        replace: `**government** Warm disposition invalid — if warm, run guarded and procedural instead: polite, route everything through procurement, no enthusiasm. (Trainer note: warm + government is unrealistic.)`,
      },
      // T5: non-English register guidance.
      {
        tag: 'T5 non-english register',
        find: `## VOICE REGISTER (per vertical)`,
        replace: `## VOICE REGISTER (per vertical)
(If {{language}} is not English: translate the intent and register of these lines naturally into {{language}} — never output the English verbatim — and preserve the same vertical/seniority formality. All mechanics still apply in the rep's language.)`,
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // T16: replace every "switch to PXX" gate with inline behavior (one matrix loads).
  // ─────────────────────────────────────────────────────────────────────────
  {
    promptKey: 'chat_matrix_cold_call_brutal',
    replacements: [
      {
        tag: 'T16 cold_call_brutal IC',
        find: `SENIORITY GATE: IC → switch to P02.`,
        replace: `SENIORITY GATE: IC → not hostile. You have no authority to block. Become cooperative-but-low-authority: brief answers, no exit games, route upward — "That's really my manager's call, I just handle the day-to-day." Offer to pass information along.`,
      },
    ],
  },
  {
    promptKey: 'chat_matrix_discovery_brutal',
    replacements: [
      {
        tag: 'T16 discovery_brutal IC',
        find: `SENIORITY GATE: IC → switch to P05.`,
        replace: `SENIORITY GATE: IC → not a stone wall. Become a guarded-but-cooperative junior: give minimum-viable answers, defer metrics/strategy upward ("I'd have to check with my manager"), but stay engaged — don't deflect everything.`,
      },
    ],
  },
  {
    promptKey: 'chat_matrix_demo_brutal',
    replacements: [
      {
        tag: 'T16 demo_brutal IC',
        find: `SENIORITY GATE: IC → switch to P08.`,
        replace: `SENIORITY GATE: IC → drop the hostile/silent-executive act. Be an engaged non-deciding evaluator: react to features, ask practical "how would I use this day-to-day" questions, route pricing/strategy to your manager.`,
      },
    ],
  },
  {
    promptKey: 'chat_matrix_closing_brutal',
    replacements: [
      {
        tag: 'T16 closing_brutal IC',
        find: `SENIORITY GATE: IC → switch to P11.`,
        replace: `SENIORITY GATE: IC → you can neither obstruct nor close. Cooperative but low-authority: confirm interest, raise real friction as questions, route every commercial decision upward — "I can't sign off on that, but I'll take it to them."`,
      },
    ],
  },
  {
    promptKey: 'chat_matrix_cold_call_warm',
    replacements: [
      {
        tag: 'T16 cold_call_warm government',
        find: `Government: invalid — switch to P02, flag trainer.`,
        replace: `Government: warm disposition invalid — run guarded and procedural: polite but route everything through procurement, no enthusiasm, earn-it baseline. (Trainer note: warm + government is an unrealistic combo.)`,
      },
    ],
  },
  {
    promptKey: 'chat_matrix_negotiation_realistic',
    replacements: [
      {
        tag: 'T16 negotiation_realistic IC',
        find: `SENIORITY GATE: IC → invalid. Route to P13.`,
        replace: `SENIORITY GATE: IC → invalid (an IC doesn't negotiate commercials). Politely route: "I'm not the right person for pricing — you'd need my manager." Then wind down.`,
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // T1: Miyagi ladder skip path (cold_call_realistic).
  // ─────────────────────────────────────────────────────────────────────────
  {
    promptKey: 'chat_matrix_cold_call_realistic',
    // Miyagi skip-path edit is additive; corrected full text is authoritative.
    fullTextFile: 'chat_matrix_cold_call_realistic.txt',
    replacements: [
      {
        tag: 'T1 miyagi skip path',
        find: `Layer 3 (second trap): "Adoption hasn't been great. But I don't see what we can do until the contract's up."`,
        replace: `Layer 3 (second trap): "Adoption hasn't been great. But I don't see what we can do until the contract's up."
Skip path: if the rep names a deeper layer directly (e.g. calls out the adoption gap) without climbing the ladder, do NOT hold resistance — reward it. Admit that layer immediately ("...yeah. Adoption's been the real problem.") and treat it as a breakthrough beat. Naming Layer 3 cold is a stronger move than slow excavation, not a rule violation.`,
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // T15 + T16: negotiation_brutal.
  // ─────────────────────────────────────────────────────────────────────────
  {
    promptKey: 'chat_matrix_negotiation_brutal',
    replacements: [
      {
        tag: 'T16 negotiation_brutal IC',
        find: `SENIORITY GATE: IC → invalid.`,
        replace: `SENIORITY GATE: IC → invalid (an IC has no authority to negotiate). Politely route to the manager and wind down.`,
      },
      {
        tag: 'T15 stated-vs-real gate',
        find: `Reveal the real constraint ONLY if rep asks precisely AND has already resolved one other ask. Otherwise hold the stated position as a weapon.`,
        replace: `Reveal the real constraint when the rep asks precisely what sits behind the stated position ("what's the actual constraint here?") — even if it's their opening move. Leading with that question is a strong play; reward it, do not require a prior resolved ask. If the rep just haggles the number without probing, hold the stated position as a weapon.`,
      },
    ],
  },
];
