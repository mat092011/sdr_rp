import { describe, expect, it } from 'bun:test';
import { otpTemplateFor, renderOtpHtml } from '../src/services/email.service.js';

/**
 * The OTP email is the only one in the system that carries a credential in its
 * body rather than in a link, and it is the single point every demo signup passes
 * through. Two things about it are worth pinning.
 */
describe('demo OTP email', () => {
  it('shows the code and offers no link to click', () => {
    const { html, text } = renderOtpHtml(otpTemplateFor('en'), '123456');

    expect(html).toContain('123456');
    expect(text).toContain('123456');
    // No `href` anywhere: a link in a code email is a second way in that nobody
    // designed, and it is exactly the shape a phishing lookalike wants to imitate.
    expect(html).not.toContain('href');
  });

  it('puts the code in the subject line', () => {
    // Measurably better completion, and what every provider does — a visitor can
    // read it from the notification without opening the mail.
    expect(otpTemplateFor('en').subject('123456')).toContain('123456');
  });

  it('is translated into all four supported languages', () => {
    for (const language of ['en', 'de', 'ru', 'uk']) {
      const template = otpTemplateFor(language);
      expect(template.heading.length).toBeGreaterThan(0);
      expect(template.body.length).toBeGreaterThan(0);
      expect(template.expiry.length).toBeGreaterThan(0);
    }
  });

  it('falls back to English for a language it does not have', () => {
    // The OTP goes out before users.language exists, so an unexpected value here
    // is normal rather than exceptional — it must not produce an empty email.
    expect(otpTemplateFor('fr')).toEqual(otpTemplateFor('en'));
    expect(otpTemplateFor(null)).toEqual(otpTemplateFor('en'));
  });
});
