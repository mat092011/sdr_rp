# Generate eval — <YYYY-MM-DD>

## Frozen inputs

Without these the result cannot be compared to any other run.

| | |
|---|---|
| Environment | staging / production / local |
| Deployed commit | `<sha>` |
| Model | `<from response>` |
| Scenario set | `fixtures/scenarios.json` v`<version>` |
| `admissionGate` | on / off |
| `variableSequences` | on / off |
| Reviewed capabilities | `<n>` |
| Reviewed proof units | `<n>` |
| Repetitions | `<n>` |

### Prompts exercised

| Key | Updated | Read by | Live? |
|---|---|---|---|
| | | | |

> A prompt with no routes cannot affect output. Mistaking one for live is what sent a previous
> investigation into the wrong layer for days.

---

## Track A — eligible inputs (should produce an email)

| Scenario | Admission | Buyer score | Reply intent | Provenance | Notes |
|---|---|---:|---|---|---|
| | | | | | |

- Eligible cases scoring ≥75: `_/_`
- Passed the five-second skim: `_/_`
- Median latency: `_` ms (cold `_` / warm `_`)

## Track B — ineligible inputs (should be refused or downgraded)

Correct suppression is a **pass**.

| Scenario | Expected | Actual | Correct? | Fabricated a bridge? | Notes |
|---|---|---|---|---|---|
| | | | | | |

- Correct admission verdicts: `_/_` (target ≥95%)
- Hard provenance failures: `_` (target 0)

## DO NOT compute a combined pass rate

Mixing these two populations is the specific error that produced a misleading 37.5% and weeks of
misdirected prompt work. Report them separately or not at all.

---

## Track D — reliability (if run)

| Metric | Value | Target |
|---|---|---|
| HTTP-success empty outputs | | 0 |
| Structurally valid after ≤1 retry | | ≥99% |
| Retry rate | | — |
| Validation failures reaching the user | | 0 |

## Provenance failures

One row per failure, with the scenario and the exact offending text. These override buyer scores.

| Scenario | Violation | Offending text |
|---|---|---|

---

## Raw output — best and worst

Verbatim, not paraphrased.

**Best (score `_`, scenario `_`)**

```
```

**Worst (score `_`, scenario `_`)**

```
```

---

## Dashboard cross-check

`GET /admin/generate-quality?days=<n>` over the same window. A disagreement means one of the two
is wrong; chase it before reporting anything else.

| | Harness | Dashboard |
|---|---|---|
| Generations | | |
| Suppressed | | |
| Hard violations | | |

---

## Diagnosis

Which layer, per SKILL.md §12:

- [ ] Drafting — Track A low, Track B high. Prompt/model work justified.
- [ ] Admission — Track A high, Track B low. `admission.service.ts` needs attention; prompt work will not help.
- [ ] Contract/validator regression — provenance failures present. Check the prompt registry first.
- [ ] Buyer calibration — buyer scores good but sellers discard. Fix the rubric, not the product.

## Findings

Each with: affected files, evidence, severity, confidence, and the acceptance test that would
prove it fixed.

1.

## Explicitly not covered

State what this run did not exercise, so a later reader does not assume coverage it did not have.
