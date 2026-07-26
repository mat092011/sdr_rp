// Shared helpers for steering AI text output into a caller-selected language.
// Research already inlines the same `Intl.DisplayNames` pattern; generate and
// sequences reuse these helpers so the language wording stays consistent.

const languageDisplay = new Intl.DisplayNames(['en'], { type: 'language' });

/** Human-readable English name for a BCP-47 code, defaulting to English. */
export function languageName(language?: string): string {
  return languageDisplay.of(language ?? 'en') ?? 'English';
}

/**
 * Instruction appended to a plain-text email prompt (generate-emails).
 * Returns an empty string for English so existing prompts are byte-identical.
 */
export function emailLanguageInstruction(language?: string): string {
  if (!language || language === 'en') return '';
  const name = languageName(language);
  return `\n\nWrite the entire email — subject line and body — in ${name}. Use natural, native-sounding ${name}; do not translate literally. Keep proper nouns (people, companies, products) as given.`;
}

/**
 * Instruction appended to a JSON-emitting sequence prompt (sequences).
 * Keeps the JSON envelope in English while switching the prose to `language`.
 */
export function sequenceLanguageInstruction(language?: string): string {
  if (!language || language === 'en') return '';
  const name = languageName(language);
  return `\n\nWrite every "subject" and "body" field in ${name}. Use natural, native-sounding ${name}; do not translate literally. Keep JSON keys, the "type" values, numbers, and proper nouns (people, companies, products) in English.`;
}
