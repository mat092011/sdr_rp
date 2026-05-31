// Pure, framework-free helpers for turning a streamed AI chat response into
// speakable TTS chunks. Kept separate from the React hook so they can be unit-tested
// in isolation.

const MIN_SENTENCE_LEN = 2;
const SOFT_LEN_CAP = 140;

// Voice safety net: prompts emit paraverbal stage directions as parentheticals
// — "(flat)", "(without looking up)", "(long pause)" — which TTS would otherwise read
// aloud ("Noted. Flat."). Strip only COMPLETE (...) groups so a mid-stream unclosed "("
// waits for its close on the next token rather than being over-trimmed. Does NOT trim the
// ends — the running TTS buffer relies on trailing whitespace as a word separator between
// streamed tokens; callers trim where they need a final string.
export function stripStageDirections(s: string): string {
  return s.replace(/\([^)]*\)/g, '').replace(/[ \t]{2,}/g, ' ');
}

// Strip the trailing WARMTH_DELTA annotation the gateway appends to the raw token stream
// (the gateway removes it from the done event, but live tokens still carry it).
export function stripWarmthDelta(s: string): string {
  return s.replace(/\s*WARMTH_DELTA:[\s\S]*$/, '');
}

// A fragment with no letters/digits (e.g. a bare "…" silence) is not speakable — skip it.
export function hasSpeakableContent(s: string): boolean {
  return /[\p{L}\p{N}]/u.test(s);
}

// Flush completed utterances to TTS as eagerly as possible for low latency.
// A sentence ends at terminal punctuation [.!?…] followed by whitespace OR end of
// the current buffer (so the final/only sentence of a short opener flushes immediately).
// Language-agnostic — no uppercase lookahead, so Cyrillic streams too.
export function splitIntoSentences(buffer: string): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let remainder = buffer;

  // 1. Pull off any sentence terminated by punctuation. Anchored at the start, so a plain
  //    (non-global) match on the shrinking remainder advances one sentence per iteration.
  const sentenceRe = /^([\s\S]*?[.!?…]+)(\s+|$)/;
  let match: RegExpMatchArray | null;
  while ((match = remainder.match(sentenceRe)) !== null) {
    const sentence = match[1].trim();
    if (sentence.length >= MIN_SENTENCE_LEN) sentences.push(sentence);
    remainder = remainder.slice(match[0].length);
  }

  // 2. Soft cap: if a run-on (no terminator) grows too long, flush at the last space.
  if (remainder.length > SOFT_LEN_CAP) {
    const cut = remainder.lastIndexOf(' ', SOFT_LEN_CAP);
    if (cut >= MIN_SENTENCE_LEN) {
      const chunk = remainder.slice(0, cut).trim();
      if (chunk.length >= MIN_SENTENCE_LEN) sentences.push(chunk);
      remainder = remainder.slice(cut + 1);
    }
  }

  return { sentences, remainder };
}
