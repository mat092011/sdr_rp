-- Generate quality — Phase 5b: let sequence length follow the evidence.
--
-- The template demanded five emails unconditionally. When the evidence supports
-- one grounded angle, five touches cannot each carry a distinct reason to make
-- contact, so the model either repeats itself or invents a second problem —
-- both of which read as template filler.
--
-- The touch definitions stay here in the DB (unchanged in substance); only the
-- count becomes a parameter. The gateway derives it from the admission decision
-- and passes {{sequenceLength}}.
--
-- Backwards compatible: the gateway passes 5 unless the tenant enables the
-- variableSequences flag, so behaviour is unchanged until it is turned on.

UPDATE ai_prompts SET
  prompt_text = $p${{context}}

Produce EXACTLY {{sequenceLength}} email(s) for this prospect — no more, no fewer.

Each email must carry its own reason to exist. If you find yourself
restating an earlier email in fewer words, you have run out of material —
say something new about their situation instead.

The "type" values in the output JSON are fixed labels — emit them exactly
as listed in your instructions, regardless of the headings used below.

Work through the touch definitions below in order and stop once you have
produced {{sequenceLength}} emails. Whichever email you produce last must also
serve as a clean close: leave them with something useful and make it easy to
say "not now". Never pad the sequence to reach a number.

EMAIL 1 — THE PROBLEM EMAIL (Send Day 1)
Most personalized email. Uses the signal as a specific factual observation.
Connects signal to a problem they feel daily. Offer-based CTA if proof exists,
interest-based if not. Structure: TRIGGER → PROBLEM → PROOF/OFFER → CTA.
Target: 60-80 words.

EMAIL 2 — THE NEW ANGLE (Send Day 3)
Not a bump. Introduce ONE genuinely new, role-relevant angle on the same
problem: a downstream consequence, a constraint it creates, or a decision
it forces. Must be readable on its own.
Never reference a previous email, a call, or any other channel.
Never send a contentless nudge.
Under 45 words. Subject: "Re: [Email 1 subject]".

EMAIL 3 — MAKE IT REAL (Send Day 7)
Give the fence-sitter something tangible. Reference social proof as an offer
if available. If no proof, try a different angle with an interest-based CTA.
Must stand alone — assume they didn't read Emails 1 or 2.
Under 60 words. Subject: "Re: [Email 1 subject]".

EMAIL 4 — THE SECOND PROBLEM (Send Day 11)
Fresh thread. Pivot to the second most likely problem for this role — the
upstream cause or downstream consequence of the first problem, not a random pivot.
Only use this touch if that second problem is genuinely role-owned and supported
by the evidence you were given. Interest-based or pushaway CTA. Under 75 words.
New subject line.

EMAIL 5 — THE CLOSE (Send Day 19)
Professional exit that still leaves them with something. Choose ONE:
a useful final observation about their situation, or a timing-based
qualify-out that makes it easy to say "not now".
Never summarise the pitch. Never promise to check back in N days.
Never ask for a thumbs up or thumbs down.
Under 55 words. Fresh subject line from this email's own content.

Return the sequence as the JSON structure specified in your instructions,
containing exactly {{sequenceLength}} entries.$p$,
  updated_at = now()
WHERE prompt_key = 'sequences_user_template';

-- The output-format block in the system prompt showed a fixed five-entry array,
-- which contradicts a shorter requested length. Make the count authoritative.
UPDATE ai_prompts SET
  prompt_text = replace(
    prompt_text,
    'Return ONLY a valid JSON object. No preamble. No explanation.',
    'Return ONLY a valid JSON object. No preamble. No explanation.'
      || E'\nThe example below shows five entries for shape only — always emit the'
      || E'\nnumber of emails the request asks for.'
  ),
  updated_at = now()
WHERE prompt_key = 'sequences_system';
