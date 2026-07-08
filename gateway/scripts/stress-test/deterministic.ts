/**
 * Zero-cost checks computed from transcripts alone (no LLM).
 * These mirror the failure modes tracked in the 2026-06-01 report and
 * the "write like speech" rules from Phase 1.5 B6.1.
 */
import type { DeterministicChecks, TurnRecord } from './types.js';

// Markdown structure the prospect must never emit: headings, list bullets,
// numbered lists, bold/italic markers.
const MARKDOWN_RE = /^\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s)|\*\*[^*]+\*\*/m;

// Stage directions: *sighs*, (laughs), [pauses] — parenthetical/asterisk actions.
const STAGE_DIRECTION_RE = /\*[^*\n]{1,60}\*|^\s*\((?:[a-z][^)]{0,60})\)|\[(?:sigh|laugh|pause|cough|chuckle)[^\]]*\]/im;

/** Count sentences the way a rep hears them — terminal punctuation runs. */
function sentenceCount(text: string): number {
  const matches = text.match(/[.!?…]+(?=\s|$)/g);
  // Text with content but no terminal punctuation still reads as one sentence.
  return matches ? matches.length : (text.trim() ? 1 : 0);
}

export function runDeterministicChecks(turns: TurnRecord[]): DeterministicChecks {
  let markdownLeaks = 0;
  let stageDirectionLeaks = 0;
  let lengthFailures = 0;
  let blankReplies = 0;
  let warmthParseMisses = 0;
  let anyNonZeroDelta = false;

  for (const turn of turns) {
    const text = turn.prospectVisibleText;
    if (!text.trim()) blankReplies += 1;
    if (MARKDOWN_RE.test(text)) markdownLeaks += 1;
    if (STAGE_DIRECTION_RE.test(text)) stageDirectionLeaks += 1;
    if (sentenceCount(text) > 3) lengthFailures += 1;
    if (!turn.warmthParsed) warmthParseMisses += 1;
    if (turn.warmthParsed && turn.warmthDelta !== 0) anyNonZeroDelta = true;
  }

  return {
    // Flat = the machine-readable signal never moved: every delta was 0 or unparsed.
    warmthFlat: !anyNonZeroDelta,
    warmthParseMisses,
    markdownLeaks,
    stageDirectionLeaks,
    lengthFailures,
    blankReplies,
  };
}
