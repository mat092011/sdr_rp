/** Shared date/number formatters — replaces inline `toLocaleX()` callsites. */

/** Locale-aware date; returns `'Never'` for null/undefined/empty. */
export function formatDate(
  date: string | number | Date | null | undefined,
  locale?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (!date) return 'Never';
  return new Date(date).toLocaleDateString(locale, options);
}

/** Locale-aware time. */
export function formatTime(
  date: string | number | Date | null | undefined,
  locale?: string,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): string {
  if (!date) return '';
  return new Date(date).toLocaleTimeString(locale, options);
}

/** Thousands-separated number. */
export function formatNumber(n: number, locale?: string): string {
  return n.toLocaleString(locale);
}
