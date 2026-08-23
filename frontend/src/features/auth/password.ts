/**
 * The password rules, as pure functions, because they are the only logic on these screens and
 * `Field`'s `validate` wants exactly this shape: a value in, a message key or null out.
 *
 * **8 is not a number chosen here.** It is `minPasswordLength: 8` in `gateway/src/lib/auth.ts`,
 * which is what Better Auth actually enforces. Stating it in two places is a duplication worth
 * accepting — the alternative is the browser letting a six-character password through to a server
 * that rejects it — but it is a duplication, so it is named once rather than typed inline at the
 * three call sites that used to hold it.
 *
 * Emptiness is a case of its own in both, rather than falling through to the next rule. "Password
 * must be at least 8 characters" is a true and useless thing to say about an empty box, and
 * "Passwords do not match" about one is worse: it accuses someone of a mistake they have not made
 * yet. This is also the whole reason these fields do not carry `required` — see the note in
 * `components/ui/base/Field.tsx` on why a native constraint would answer in the browser's language
 * rather than the app's.
 */

export const MIN_PASSWORD_LENGTH = 8;

/** i18n key suffix under `auth.errors`, or null when the value is acceptable. */
export type PasswordProblem = 'passwordRequired' | 'tooShort' | null;
export type ConfirmProblem = 'confirmRequired' | 'mismatch' | null;

export function passwordProblem(password: string): PasswordProblem {
  if (password.length === 0) return 'passwordRequired';
  return password.length < MIN_PASSWORD_LENGTH ? 'tooShort' : null;
}

export function confirmProblem(password: string, confirm: string): ConfirmProblem {
  if (confirm.length === 0) return 'confirmRequired';
  return confirm === password ? null : 'mismatch';
}
