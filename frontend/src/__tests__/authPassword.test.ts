import { describe, it, expect } from 'vitest';
import { MIN_PASSWORD_LENGTH, confirmProblem, passwordProblem } from '../features/auth/password';

/**
 * The password rules the reset and invite screens enforce.
 *
 * Pinned because the same two checks used to be written twice, inline, in two submit handlers —
 * and they had already drifted: one reported a mismatch before checking the length, the other
 * after, so the same pair of inputs produced different messages on the two screens.
 */

describe('passwordProblem', () => {
  it('distinguishes an empty box from a short password', () => {
    // "Password must be at least 8 characters" is true of an empty field and useless: it answers
    // a question about a value that does not exist yet.
    expect(passwordProblem('')).toBe('passwordRequired');
    expect(passwordProblem('short')).toBe('tooShort');
  });

  it('accepts exactly the minimum', () => {
    expect(passwordProblem('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toBe('tooShort');
    expect(passwordProblem('a'.repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });

  it('agrees with the server', () => {
    // Better Auth is configured `minPasswordLength: 8` in gateway/src/lib/auth.ts. If these two
    // ever disagree the browser accepts a password the server rejects, and the user is told
    // nothing useful about why.
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });
});

describe('confirmProblem', () => {
  it('asks for the confirmation rather than calling an empty box a mismatch', () => {
    expect(confirmProblem('correct-horse', '')).toBe('confirmRequired');
  });

  it('reports a real mismatch', () => {
    expect(confirmProblem('correct-horse', 'correct-hors')).toBe('mismatch');
  });

  it('passes an exact match', () => {
    expect(confirmProblem('correct-horse', 'correct-horse')).toBeNull();
  });

  it('is case- and whitespace-sensitive', () => {
    // Passwords are compared byte for byte, and a confirmation that forgives a trailing space
    // would let someone set a password they cannot then type.
    expect(confirmProblem('Secret123', 'secret123')).toBe('mismatch');
    expect(confirmProblem('Secret123', 'Secret123 ')).toBe('mismatch');
  });
});
