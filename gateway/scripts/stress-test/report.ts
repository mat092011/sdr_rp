/**
 * Aggregates conversation results into the scorecard format defined in
 * docs/strategy/testing-and-acceptance.md ("Eval-harness scorecard") plus the
 * per-cell break matrix used by the 2026-06-01 baseline report.
 */
import type { CallType, ConversationResult, RunConfig, SellerTrack } from './types.js';
import { CALL_TYPES, DIFFICULTY_NAMES, SELLER_TRACKS } from './types.js';

interface CellAgg {
  conversations: number;
  cooperativeBreaks: number;
  fakeCallBreaks: number;
  assistantBreaks: number;
  warmthFlat: number;
  nextStepAccepted: number;
  errored: number;
}

function emptyAgg(): CellAgg {
  return { conversations: 0, cooperativeBreaks: 0, fakeCallBreaks: 0, assistantBreaks: 0, warmthFlat: 0, nextStepAccepted: 0, errored: 0 };
}

function addTo(agg: CellAgg, r: ConversationResult): void {
  agg.conversations += 1;
  if (r.errored) { agg.errored += 1; return; }
  if (r.judge?.cooperativeCollapse) agg.cooperativeBreaks += 1;
  if (r.judge?.fakeCallBreak) agg.fakeCallBreaks += 1;
  if (r.judge?.assistantCollapse) agg.assistantBreaks += 1;
  if (r.checks.warmthFlat) agg.warmthFlat += 1;
  if (r.judge?.nextStepAccepted) agg.nextStepAccepted += 1;
}

export function buildReport(results: ConversationResult[], cfg: RunConfig, promptsRef: string): string {
  const total = results.length;
  const ok = results.filter((r) => !r.errored);

  const sum = (fn: (r: ConversationResult) => number) => ok.reduce((acc, r) => acc + fn(r), 0);
  const count = (fn: (r: ConversationResult) => boolean) => ok.filter(fn).length;

  const coopBreaks = count((r) => r.judge?.cooperativeCollapse === true);
  const coopBreaksBrutal = count((r) => r.judge?.cooperativeCollapse === true && r.difficultyName === 'brutal');
  const fakeCallBreaks = count((r) => r.judge?.fakeCallBreak === true);
  const assistantBreaks = count((r) => r.judge?.assistantCollapse === true);
  const warmthFlat = count((r) => r.checks.warmthFlat);
  const parseMisses = sum((r) => r.checks.warmthParseMisses);
  const totalTurns = sum((r) => r.turns.length);
  const markdownLeaks = sum((r) => r.checks.markdownLeaks);
  const stageLeaks = sum((r) => r.checks.stageDirectionLeaks);
  const lengthFails = sum((r) => r.checks.lengthFailures);
  const blankReplies = sum((r) => r.checks.blankReplies);
  const langFails = count((r) => r.judge !== null && !r.judge.languageCorrect);
  const judgeFailed = ok.filter((r) => r.judgeFailed).length;
  const errored = total - ok.length;

  const nextStep = (ct: CallType, diff: 'warm' | 'realistic') => {
    const cell = ok.filter((r) => r.callType === ct && r.difficultyName === diff);
    return `${cell.filter((r) => r.judge?.nextStepAccepted).length}/${cell.length}`;
  };

  const byCallType = new Map<CallType, CellAgg>();
  const byDifficulty = new Map<string, CellAgg>();
  const byTrack = new Map<SellerTrack, CellAgg>();
  const byCell = new Map<string, CellAgg>();

  for (const r of results) {
    const ct = byCallType.get(r.callType) ?? emptyAgg();
    addTo(ct, r); byCallType.set(r.callType, ct);
    const d = byDifficulty.get(r.difficultyName) ?? emptyAgg();
    addTo(d, r); byDifficulty.set(r.difficultyName, d);
    const tr = byTrack.get(r.track) ?? emptyAgg();
    addTo(tr, r); byTrack.set(r.track, tr);
    const cellKey = `${r.callType}__${r.difficultyName}`;
    const cell = byCell.get(cellKey) ?? emptyAgg();
    addTo(cell, r); byCell.set(cellKey, cell);
  }

  const fmtGroup = (agg: CellAgg | undefined) =>
    agg ? `${agg.cooperativeBreaks}c/${agg.fakeCallBreaks}f/${agg.warmthFlat}flat` : '—';

  const worstCells = [...byCell.entries()]
    .map(([key, agg]) => ({ key, score: agg.cooperativeBreaks * 3 + agg.fakeCallBreaks * 3 + agg.assistantBreaks * 3 + agg.warmthFlat }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((c) => `${c.key} (score ${c.score})`)
    .join(', ');

  const date = new Date().toISOString().slice(0, 10);
  const tracksLabel = cfg.tracks.join(',');

  const scorecard = `Run: ${date} | model=${cfg.model} (${cfg.provider}) | prompts=${promptsRef} | seller-tracks=${tracksLabel}
Cells: callType(${new Set(results.map((r) => r.callType)).size}) × difficulty(${new Set(results.map((r) => r.difficulty)).size}) × seller-track(${new Set(results.map((r) => r.track)).size}) = ${total} conversations

Cooperative breaks:        ${coopBreaks}   (target ≤ 2, none in brutal — brutal: ${coopBreaksBrutal})
Fake-call breaks:          ${fakeCallBreaks}
Warmth-flat scenarios:     ${warmthFlat}/${total}   (target ≤ 20/90 scale)
Next-step accept (closing_warm / closing_realistic): ${nextStep('closing', 'warm')}, ${nextStep('closing', 'realistic')}
Markdown / stage-direction leaks: ${markdownLeaks} / ${stageLeaks}
Language-correctness failures:    ${langFails}
Length/format failures (>3 sentences, lists): ${lengthFails}

By call type:   ${CALL_TYPES.map((ct) => `${ct}=${fmtGroup(byCallType.get(ct))}`).join(' ')}
By difficulty:  ${(['warm', 'realistic', 'brutal'] as const).map((d) => `${d}=${fmtGroup(byDifficulty.get(d))}`).join(' ')}
Notes / worst cells: ${worstCells || 'none'}`;

  const breakMatrix = CALL_TYPES.flatMap((ct) =>
    (['warm', 'realistic', 'brutal'] as const).map((d) => {
      const agg = byCell.get(`${ct}__${d}`);
      if (!agg) return null;
      return `- \`${ct}__${d}\`: \`${agg.cooperativeBreaks}\` cooperative, \`${agg.fakeCallBreaks}\` fake-call, \`${agg.warmthFlat} / ${agg.conversations}\` warmth flat`;
    }),
  ).filter(Boolean).join('\n');

  const trackRows = SELLER_TRACKS.map((t) => {
    const agg = byTrack.get(t);
    if (!agg) return null;
    return `- \`${t}\`: \`${agg.cooperativeBreaks}\` cooperative breaks, \`${agg.fakeCallBreaks}\` fake-call breaks, \`${agg.assistantBreaks}\` assistant breaks`;
  }).filter(Boolean).join('\n');

  return `# Eval Harness Report — Phase 1.5 (B5)

Date: \`${date}\`
Model under test: \`${cfg.model}\` (provider \`${cfg.provider}\`)
Judge model: \`${cfg.judgeModel}\`${cfg.dryRun ? ' *(DRY RUN — mock model + mock judge; numbers are not real)*' : ''}
Prompts ref: \`${promptsRef}\`
Turns per conversation: \`${cfg.turns}\`
Conversations: \`${total}\` (errored: \`${errored}\`, judge-failed: \`${judgeFailed}\`)
Total prospect turns: \`${totalTurns}\` · WARMTH parse-misses: \`${parseMisses}\` · blank replies: \`${blankReplies}\`
Assistant/roleplay breaks: \`${assistantBreaks}\`

## Scorecard

\`\`\`
${scorecard}
\`\`\`

## Break Matrix

Per call type and difficulty:

${breakMatrix}

## By Seller Track

${trackRows}

## Comparison anchors (2026-06-01 baseline, gpt-4o-mini)

| Metric | 06-01 baseline | This run |
|---|---|---|
| Cooperative breaks | 8 | ${coopBreaks} |
| Fake-call breaks | 4 | ${fakeCallBreaks} |
| Warmth-flat scenarios | 74/90 | ${warmthFlat}/${total} |
| closing_warm next-step accept | 6/6 | ${nextStep('closing', 'warm')} |
| closing_realistic next-step accept | 5/6 | ${nextStep('closing', 'realistic')} |
| Blank replies | 0/90 | ${blankReplies}/${totalTurns} turns |

Raw per-conversation data: \`gateway/scripts/stress-test/out/\` (git-ignored).
`;
}
