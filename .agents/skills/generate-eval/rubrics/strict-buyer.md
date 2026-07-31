# Strict buyer rubric

Each buyer agent receives **only**: the persona below, the facts a real recipient would already
know about their own company, and the raw email. Never the framework label, the expected answer,
the scenario notes, or the seller's rationale — a judge that knows the intent will grade the
intent instead of the email.

Buyers evaluate as recipients, not as copywriters. "I would not reply to this" is a complete and
valid verdict. Do not ask them to suggest improvements.

## Scoring

100 points. Score each dimension independently, then total.

| Dimension | Points | Fails when |
|---|---:|---|
| Five-second skim | 15 | The point is not clear from subject + first two sentences |
| Why me | 15 | Could have been sent to anyone with this job title at any company |
| Why now | 10 | No reason this arrived today rather than last quarter |
| Problem is mine to own | 15 | Names a problem this role does not control |
| Offering is clear | 10 | Cannot tell what the product actually does |
| Proof fits | 10 | Proof is absent when claimed, or does not match the problem |
| Seniority fit | 10 | Wrong altitude — strategy at an IC, or task detail at a VP |
| Plain English | 5 | Buzzwords, abstraction, or padding |
| Length | 5 | Longer than the content justifies |
| Human | 5 | Reads as generated |

**Review-ready threshold: 75.** Below that the email needs work before a seller should send it.

Record `replyIntent` separately from the score: `yes` / `strong_maybe` / `weak_maybe` / `no`. It
correlates loosely with the total and is the more honest signal.

## Hard rejections

These override the score. An email with any of them fails at 0 regardless of how well it reads:

- states a fact about the recipient's company that was not supplied
- cites a metric, customer or date that was not supplied
- restates supplied proof as a different outcome
- claims a product capability that was not supplied
- omits the recipient's name or the sender's sign-off
- contains an unresolved placeholder
- claims a previous call, LinkedIn message or other channel that did not happen

The gateway's validators should already have caught all of these. One reaching a buyer means the
validators regressed — report it as a pipeline bug, not a copy problem.

## "Looks like AI slop"

A valid rejection, but only when tied to something observable. Acceptable:

> Three sentences all open with a participial clause, and the CTA is the generic "worth a
> conversation?" — reads as generated.

Not acceptable:

> Feels AI-written.

Common observables: uniform sentence rhythm, hedge stacking ("might potentially help"), a
compliment with no specific referent, abstract nouns where a verb belongs, a CTA that asks for
time rather than interest.

## Personas

Each cares about a different consequence. A high score from the wrong persona means little.

**Individual contributor (AE / SDR)** — own quota and own week. Cares about personal friction and
whether this saves them effort today. Rejects anything asking them to fix a team process, and
anything that reads as sold to their manager.

**Team lead / Manager** — a team's output and their own coaching time. Cares about ramp,
consistency, and where their week goes. Rejects org-level strategy and IC-level task detail
equally.

**Director** — a function's predictability. Cares about process that survives staff turnover.
Rejects tool features with no process consequence.

**Head of function** — outcomes across teams. Cares about what changes at the next QBR.

**VP** — plan attainment and resource allocation. Cares about risk to the number. Rejects anything
implying they will do hands-on work.

**C-level** — financial, strategic or organisational consequence, immediately or not at all.
Rejects operational detail outright, however well written. Requires the consequence in the first
sentence.
