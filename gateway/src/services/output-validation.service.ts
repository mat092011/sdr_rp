/**
 * Deterministic checks on generated copy, run before it reaches the user.
 *
 * The prompts already forbid everything below. They are asked politely and
 * complied with stochastically: identity lines went missing, stock breakup
 * phrases reappeared, and proof metrics got restated as different outcomes.
 * Rules that must always hold belong in code, where they hold every time.
 *
 * Severity matters here, and the test is narrow: a rule is `hard` only when the
 * defect has no legitimate variant. A missing greeting name, an unrendered merge
 * field, a claimed voicemail that never happened — there is no good version of
 * any of those. Everything else is `soft`: recorded for measurement, never a
 * reason to withhold copy.
 *
 * Style rules were originally hard and rejected work that was doing its job — a
 * breakup touch saying "closing the loop", a sign-off reading "The Neurobound
 * team", the phrase "Your [Series B] announcement". A hard violation costs the
 * seller the entire generation and, on a demo plan, one of three daily slots.
 * That price is only worth paying for copy that is actually unsendable.
 */

export type ViolationSeverity = 'hard' | 'soft';

export interface Violation {
  code: string;
  severity: ViolationSeverity;
  /** Which email in a sequence; omitted for single-email checks. */
  position?: number;
  detail?: string;
}

export interface ValidationTarget {
  position?: number;
  subject?: string;
  body: string;
}

/**
 * Titles that precede a name rather than being one. Matched with or without the
 * trailing period, because both forms are typed into the prospect field.
 */
const HONORIFICS = new Set([
  'dr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'prof', 'professor',
  'sir', 'dame', 'rev', 'fr', 'eng', 'ing', 'hon',
]);

/**
 * The recipient's first name, or nothing when the input cannot yield one.
 *
 * The single place this rule lives. Callers used to pass the whole
 * `prospectName`, so "Hi Jordan," failed `missing_recipient_name` and the repair
 * attempt taught the model to write "Hi Jordan Blake," — every email went out
 * reading like a mail merge, and the prompts were then edited to demand the full
 * name to stop the rejections. The validator was wrong, not the greeting.
 *
 * Taking the first token alone reproduced that bug on a different input shape:
 * "Dr. Maria van der Berg" yielded "Dr.", so the correct greeting "Hi Maria,"
 * was rejected and the repair loop taught the model "Hi Dr.,". Honorifics are
 * therefore skipped, and "Berg, Maria" is read as the surname-first form it is.
 *
 * Returning `undefined` is a real answer: with nothing parseable the greeting
 * check does not run. An unchecked greeting is a missed defect, but a wrongly
 * checked one is a defect actively taught to the model.
 */
export function firstNameOf(name: string | undefined): string | undefined {
  const trimmed = name?.trim();
  if (!trimmed) return undefined;

  // "van der Berg, Maria" — everything before the comma is the surname.
  const afterComma = trimmed.includes(',') ? trimmed.slice(trimmed.indexOf(',') + 1).trim() : trimmed;

  for (const token of (afterComma || trimmed).split(/\s+/)) {
    const bare = token.replace(/\.$/, '');
    if (HONORIFICS.has(bare.toLowerCase())) continue;
    // Two letters is the shortest real given name; anything below that is an
    // initial or punctuation, and enforcing it would be worse than not checking.
    if (bare.length < 2 || !/\p{L}/u.test(bare)) continue;
    return bare;
  }

  return undefined;
}

export interface ValidationContext {
  /** First name only — pass `firstNameOf(prospectName)`, never the full name. */
  recipientFirstName?: string;
  senderName?: string;
  /** Every fact the model was given, used to test whether a number was invented. */
  contextText?: string;
  proofMetric?: { value: number; unit?: string | null } | null;
  /** Upper bounds; a runaway email reads as machine-generated regardless of content. */
  maxSubjectChars?: number;
  maxBodyChars?: number;
}

export interface ValidationResult {
  valid: boolean;
  violations: Violation[];
}

const DEFAULT_MAX_SUBJECT = 120;
const DEFAULT_MAX_BODY = 1600;

/**
 * Phrases the prompt bans and the model reintroduces anyway.
 *
 * These are not style preferences — every one appeared verbatim in live output
 * and is a recognisable template tell to a buyer.
 */
/**
 * Filler the prompts ban, measured rather than enforced.
 *
 * `soft` on purpose, and this was not always so. Held hard, these rejected copy
 * that was doing its job: a breakup touch legitimately says "closing the loop"
 * or "last note" — the sequence prompt this system replaced *prescribed* both as
 * email 5's subject — and "following up on the ramp question" is an ordinary
 * English sentence. A stock phrase is a style defect with a legitimate variant,
 * so by this file's own rule it cannot be hard.
 *
 * The rate still matters, which is what recording them buys: a rising
 * stock-phrase count is how a prompt regression announces itself.
 */
const STOCK_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  { code: 'stock_any_thoughts', pattern: /\bany thoughts\b/i },
  { code: 'stock_closing_the_loop', pattern: /\bclosing the loop\b/i },
  { code: 'stock_last_note', pattern: /\blast note\b/i },
  { code: 'stock_checking_in', pattern: /\b(just )?(checking|circling back|following up) (in|back|up)?\b/i },
  { code: 'stock_bumping', pattern: /\bbump(ing)? this\b/i },
  { code: 'stock_thumbs', pattern: /\bthumbs (up|down)\b/i },
  { code: 'stock_check_back_days', pattern: /\bcheck(ing)? back in \d+\s*(days?|weeks?|months?)\b/i },
];

/**
 * Claiming an outreach attempt that never happened.
 *
 * Stays hard while the rest of the stock phrases are soft, because there is no
 * legitimate variant: the system has no voice or LinkedIn channel, so every one
 * of these is a fabricated prior contact. A recipient who never got the
 * voicemail knows the sender is lying in the first line.
 */
const FALSE_CONTACT_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  {
    code: 'stock_other_channel',
    pattern: /\b(left you a voicemail|tried calling|reached out on linkedin|sent you a linkedin)\b/i,
  },
];

/**
 * Claims about how the recipient works internally.
 *
 * The dominant defect in both this system and the historical corpus audited on
 * 2026-08-01: the writer knows a public event and needs a felt problem, so it
 * invents the buyer's private workflow — who does what by hand, what they
 * chase, what they are measured on. Plausible, unverifiable, and the fastest
 * way to lose a reader who knows their own job.
 *
 * `soft` on purpose. These are heuristics over ordinary English and will
 * misfire on legitimate conditionals ("if your team still does this by hand"),
 * so they are measured rather than enforced — the same treatment as
 * `unsupported_number`. What they buy is a per-generation rate for a defect
 * that otherwise costs a full agentic audit to count.
 */
const INTERNAL_PROCESS_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  // "you hunt and reformat", "someone on your side ends up chasing"
  {
    code: 'assumed_manual_work',
    pattern:
      /\b(you|your team|someone on your (side|team))\b[^.?!]{0,60}\b(manually|by hand|hunt|hunting|chase|chasing|screenshot|screenshotting|repost|reposting|reformat|reformatting|copy[- ]?past)/i,
  },
  // "the one thing you're judged on", "the number you live with"
  {
    code: 'assumed_accountability',
    pattern: /\b(the (one )?(thing|number|metric)[^.?!]{0,30}\b(you|you're|you are)\b[^.?!]{0,30}\b(judged|measured|live with|own))/i,
  },
  // "you probably spend hours", "you end up spending"
  {
    code: 'assumed_time_spent',
    pattern: /\byou\b[^.?!]{0,40}\b(spend|spending|lose|losing|waste|wasting)\b[^.?!]{0,20}\b(hours|days|a day|time)\b/i,
  },
];

/** Unrendered template syntax. Reaching a buyer means the pipeline leaked. */
/**
 * Merge-field vocabulary, for the square-bracket form.
 *
 * This used to be any capitalised bracketed phrase, which rejected ordinary
 * prose: "[Series B]" and "[Acme Corp]" are things a writer legitimately puts in
 * brackets, and losing a whole generation over one is worse than shipping it.
 * Matching the slot names a mail merge actually emits keeps the rule hard
 * without it firing on English.
 */
const MERGE_FIELD_WORDS =
  'first ?name|last ?name|full ?name|company|company ?name|title|job ?title|role|industry|product|city|location|sender|signature|prospect|account';

const PLACEHOLDER_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  { code: 'placeholder_braces', pattern: /\{\{\s*\w+\s*\}\}/ },
  // A named merge field: [First Name], [company], [Insert product].
  { code: 'placeholder_brackets', pattern: new RegExp(`\\[\\s*(insert\\s+)?(${MERGE_FIELD_WORDS})\\s*\\]`, 'i') },
  // Template casing rather than prose: [FIRST_NAME], [firstName], [first_name].
  { code: 'placeholder_brackets', pattern: /\[\s*(?:[A-Z][A-Z0-9]*_[A-Z0-9_]*|[a-z]+[A-Z]\w*|[a-z]+(?:_[a-z0-9]+)+)\s*\]/ },
  { code: 'placeholder_angle', pattern: /<[a-z_]{3,20}>/i },
];

function norm(text: string): string {
  return text.toLowerCase();
}

/**
 * A name reduced to the letters it is actually made of.
 *
 * `norm` alone rejected copy that was correct, because the two strings differed
 * in ways a reader cannot see: "Zoë" against a body writing "Zoe", "José" typed
 * as NFC against the same name typed as NFD, "O'Brien" against the typographic
 * apostrophe models emit by default, "Anne-Marie" against "Anne Marie". Folding
 * the accents and dropping the separators removes all four without loosening
 * what the check is for — a body that never names the recipient still fails.
 *
 * Deliberately not used for `norm`'s other callers: it is also the trigram and
 * duplicate-subject key, and widening those is a different question.
 */
function foldName(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

type TextScript = 'cyrl' | 'latn' | 'other';

/**
 * The script a string is mostly written in.
 *
 * Counted rather than sampled: an English body quoting a single Cyrillic word
 * must still read as Latin, or the recipient check silently stops running for
 * the language most of this product's copy is written in.
 */
function scriptOf(text: string): TextScript {
  let cyrillic = 0;
  let latin = 0;
  for (const char of text) {
    if (/\p{Script=Cyrillic}/u.test(char)) cyrillic += 1;
    else if (/\p{Script=Latin}/u.test(char)) latin += 1;
  }
  if (cyrillic === 0 && latin === 0) return 'other';
  return cyrillic > latin ? 'cyrl' : 'latn';
}

/**
 * A Cyrillic name minus its inflectional ending.
 *
 * Slavic greetings decline the name — the Ukrainian vocative writes Андрій as
 * Андрію and Олена as Олено — so an exact match rejects the correct greeting
 * even when the supplied name is already Cyrillic and nothing was
 * transliterated. Dropping one trailing vowel leaves a stem both forms share.
 * Short names keep their ending: below four characters there is not enough left
 * to match on, and a two-letter needle would accept any body at all.
 */
function cyrillicStem(folded: string): string {
  return folded.length > 3 && /[аеєиіїоуюяьй]$/u.test(folded) ? folded.slice(0, -1) : folded;
}

/**
 * Whether a name the model was given survives into the copy.
 *
 * `absent` is a real finding; `unverifiable` is the honest answer when the copy
 * is written in another script. The prompts have the model transliterate and
 * decline a name it renders in Cyrillic — «Вітаю, Андрію!» for Andrii — so the
 * supplied Latin spelling is legitimately missing from a correct greeting.
 * Recovering it would take a transliteration table plus a morphology on top, and
 * every entry in both is a guess. A wrong guess here costs the seller a whole
 * generation, which this check has already done twice to copy that was right; it
 * does not get a third way to do it. Callers record the two answers separately,
 * so "the name went missing" and "we could not tell" stay distinguishable in
 * telemetry instead of collapsing into one number.
 */
type NameSurvival = 'present' | 'absent' | 'unverifiable';

function nameSurvives(name: string, body: string): NameSurvival {
  const nameScript = scriptOf(name);
  const bodyScript = scriptOf(body);
  if (nameScript !== 'other' && bodyScript !== 'other' && nameScript !== bodyScript) return 'unverifiable';

  const folded = foldName(name);
  if (!folded) return 'unverifiable';
  const needle = nameScript === 'cyrl' ? cyrillicStem(folded) : folded;
  return foldName(body).includes(needle) ? 'present' : 'absent';
}

/** Numbers a buyer would read as a claim. Ignores ordinals and years. */
function numbersIn(text: string): string[] {
  const matches = text.match(/\d+(?:[.,]\d+)?\s?%?/g) ?? [];
  return matches
    .map((m) => m.trim())
    .filter((m) => {
      const bare = m.replace(/[%\s]/g, '').replace(',', '.');
      const value = Number(bare);
      if (Number.isNaN(value)) return false;
      // Years read as context, not as performance claims.
      if (/^(19|20)\d{2}$/.test(bare)) return false;
      return true;
    });
}

/** Check one email against the mechanical rules. */
export function validateEmail(target: ValidationTarget, ctx: ValidationContext): Violation[] {
  const violations: Violation[] = [];
  const at = (code: string, severity: ViolationSeverity, detail?: string): void => {
    violations.push({ code, severity, position: target.position, detail });
  };

  const body = target.body ?? '';
  const subject = target.subject ?? '';
  const haystack = `${subject}\n${body}`;

  if (!body.trim()) {
    at('empty_body', 'hard');
    // Nothing else is meaningful without a body.
    return violations;
  }
  if (target.subject !== undefined && !subject.trim()) at('empty_subject', 'hard');

  // ── Identity ──
  // A supplied name must survive; the model must never invent one it wasn't given.
  if (ctx.recipientFirstName?.trim()) {
    // Only an unambiguous absence is worth the generation.
    const survival = nameSurvives(ctx.recipientFirstName.trim(), body);
    if (survival === 'absent') at('missing_recipient_name', 'hard', ctx.recipientFirstName);
    if (survival === 'unverifiable') at('recipient_name_unverified', 'soft', ctx.recipientFirstName);
  }
  if (ctx.senderName?.trim()) {
    // Match on the first token: sign-offs legitimately shorten "Alex Rivera" to "Alex".
    const firstToken = ctx.senderName.trim().split(/\s+/)[0] ?? '';
    const survival = firstToken ? nameSurvives(firstToken, body) : 'unverifiable';
    // Soft either way: "The Neurobound team", a nickname, or no sign-off at all are
    // all things a real sender writes. Costing them the whole generation over it was
    // the wrong trade. Kept as two codes for the same reason as the recipient — a
    // sender called Олексій signing «Олексій» under an English email is not a missing
    // sign-off, and letting it count as one makes the rate meaningless in the two
    // languages most likely to show a regression.
    if (survival === 'absent') at('missing_sender_signoff', 'soft', ctx.senderName);
    if (survival === 'unverifiable') at('sender_signoff_unverified', 'soft', ctx.senderName);
  }

  // ── Template leakage ──
  for (const { code, pattern } of PLACEHOLDER_PATTERNS) {
    if (pattern.test(haystack)) at(code, 'hard');
  }

  // ── Fabricated prior contact ──
  for (const { code, pattern } of FALSE_CONTACT_PATTERNS) {
    if (pattern.test(haystack)) at(code, 'hard');
  }

  // ── Stock phrases ──
  for (const { code, pattern } of STOCK_PATTERNS) {
    if (pattern.test(haystack)) at(code, 'soft');
  }

  // ── Invented internal process ──
  for (const { code, pattern } of INTERNAL_PROCESS_PATTERNS) {
    if (pattern.test(body)) at(code, 'soft');
  }

  // ── Length ──
  const maxSubject = ctx.maxSubjectChars ?? DEFAULT_MAX_SUBJECT;
  const maxBody = ctx.maxBodyChars ?? DEFAULT_MAX_BODY;
  if (subject.length > maxSubject) at('subject_too_long', 'soft', `${subject.length}`);
  if (body.length > maxBody) at('body_too_long', 'soft', `${body.length}`);

  // ── Proof preservation ──
  // When a proof metric was supplied, its value must appear intact. A restated
  // metric is the most damaging failure: a real result becomes a different claim.
  if (ctx.proofMetric) {
    const value = String(ctx.proofMetric.value);
    if (!body.includes(value)) {
      at('proof_metric_altered', 'soft', value);
    }
  }

  // ── Invented numbers ──
  // Any figure not traceable to something the model was given. Soft: a benign
  // "15 minutes" would otherwise block an entire generation.
  if (ctx.contextText) {
    const allowed = new Set(numbersIn(ctx.contextText).map((n) => n.replace(/[%\s]/g, '')));
    for (const found of numbersIn(haystack)) {
      const bare = found.replace(/[%\s]/g, '');
      if (!allowed.has(bare)) at('unsupported_number', 'soft', found);
    }
  }

  return violations;
}

/**
 * Shingle a body into word trigrams for near-duplicate comparison.
 *
 * The word class is `\p{L}\p{N}`, not `a-z0-9`, because the ASCII version was
 * not a simplification — it silently disabled this check for half the supported
 * languages. A Cyrillic body tokenized to nothing at all, so `overlap` compared
 * two empty sets and five identical Ukrainian touches passed clean. German fared
 * differently and no better: "Führungskräfte" became `f`,`hrungskr`,`fte` and
 * "größere" became `gr`,`ere`, fragments any two German emails share, so the
 * score was inflated by the tokenizer rather than by the copy.
 *
 * Punctuation, dashes and `%` still collapse to whitespace, so for pure-ASCII
 * English the token list is byte-identical to what it was.
 */
function trigrams(text: string): Set<string> {
  const words = norm(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < words.length; i += 1) out.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return out;
}

/** Jaccard overlap; 1 means identical shingle sets. */
function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const item of a) if (b.has(item)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** Above this, two touches are saying the same thing in different words. */
export const NOVELTY_OVERLAP_THRESHOLD = 0.5;

/**
 * Validate a whole sequence: each email individually, plus cross-touch novelty.
 *
 * The novelty check exists because a sparse-evidence sequence does not fail by
 * producing garbage — it fails by restating touch 1 four more times, which reads
 * fine per-email and hollow in the inbox.
 */
export function validateSequence(
  emails: ValidationTarget[],
  ctx: ValidationContext,
  expectedCount?: number,
): ValidationResult {
  const violations: Violation[] = [];

  if (expectedCount !== undefined && emails.length !== expectedCount) {
    violations.push({
      code: 'unexpected_email_count',
      severity: 'hard',
      detail: `${emails.length} vs ${expectedCount}`,
    });
  }

  for (const email of emails) violations.push(...validateEmail(email, ctx));

  // Duplicate subjects read as an error even when bodies differ.
  const seenSubjects = new Set<string>();
  for (const email of emails) {
    const key = norm((email.subject ?? '').replace(/^re:\s*/i, '').trim());
    if (!key) continue;
    if (seenSubjects.has(key)) {
      violations.push({ code: 'duplicate_subject', severity: 'soft', position: email.position, detail: key });
    }
    seenSubjects.add(key);
  }

  const shingles = emails.map((e) => trigrams(e.body ?? ''));
  for (let i = 0; i < emails.length; i += 1) {
    for (let j = i + 1; j < emails.length; j += 1) {
      const shingleA = shingles[i];
      const shingleB = shingles[j];
      if (!shingleA || !shingleB) continue;
      const score = overlap(shingleA, shingleB);
      if (score >= NOVELTY_OVERLAP_THRESHOLD) {
        violations.push({
          code: 'touch_not_novel',
          severity: 'soft',
          position: emails[j]?.position,
          detail: `${Math.round(score * 100)}% overlap with email ${emails[i]?.position ?? i + 1}`,
        });
      }
    }
  }

  return { valid: !violations.some((v) => v.severity === 'hard'), violations };
}

export function validateSingle(target: ValidationTarget, ctx: ValidationContext): ValidationResult {
  const violations = validateEmail(target, ctx);
  return { valid: !violations.some((v) => v.severity === 'hard'), violations };
}

/** Compact machine-readable summary for a repair prompt. */
export function violationsToRepairHint(violations: Violation[]): string {
  const hard = violations.filter((v) => v.severity === 'hard');
  if (hard.length === 0) return '';
  return hard
    .map((v) => `- ${v.code}${v.position ? ` (email ${v.position})` : ''}${v.detail ? `: ${v.detail}` : ''}`)
    .join('\n');
}
