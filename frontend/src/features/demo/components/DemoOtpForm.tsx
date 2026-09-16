import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { useLocale } from '../../../contexts/LocaleContext';
import { authClient } from '../../../lib/authClient';
import { demoApi, type DemoActivateResponse } from '../../../api/gateway';
import { capture } from '../demo.analytics';

/**
 * Matches `emailOTP`'s server-side `rateLimit: { window: 60, max: 3 }`, so the
 * button never invites a request the gateway will refuse.
 */
const RESEND_COOLDOWN_SECONDS = 60;

interface Props {
  email: string;
  /** Re-sends the code through the same POST /demo/signup the form used. */
  onResend: () => Promise<unknown>;
  onVerified: (result: DemoActivateResponse) => void;
  onBack: () => void;
}

export function DemoOtpForm({ email, onResend, onVerified, onBack }: Props) {
  const { t } = useTranslation('demo');
  const { language } = useLocale();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resent, setResent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Measured from arriving on this step, which is the number that says how much
  // the code round-trip costs the funnel.
  const startedAt = useRef(Date.now());

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const verify = useMutation({
    mutationFn: async () => {
      const result = await authClient.signIn.emailOtp({ email, otp: code });
      if (result.error) throw new Error(result.error.code ?? 'INVALID_OTP');
      // The session cookie is set by the line above; this is what turns it into a
      // seat on the demo tenant (or signs an existing customer into their own).
      return demoApi.activate();
    },
    onSuccess: (result) => {
      capture('demo_verified', {
        locale: language,
        seconds_to_verify: Math.round((Date.now() - startedAt.current) / 1000),
      });
      onVerified(result);
    },
    onError: (err) => {
      const message = (err as Error).message;
      setError(
        /EXPIRED/i.test(message)
          ? t('code.errors.expired')
          : /OTP|INVALID|TOO_MANY/i.test(message)
            ? t('code.errors.invalid')
            : t('code.errors.submit'),
      );
    },
  });

  const resend = useMutation({
    mutationFn: onResend,
    onSuccess: () => {
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setResent(true);
      setError(null);
    },
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (verify.isPending) return;
    if (code.trim().length !== 6) {
      setError(t('code.errors.required'));
      inputRef.current?.focus();
      return;
    }
    setError(null);
    verify.mutate();
  };

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mkt-card"
      style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}
    >
      <div>
        <div className="mkt-h2" style={{ fontSize: '1.25rem', margin: '0 0 0.35rem' }}>
          {t('code.title')}
        </div>
        <p style={{ fontSize: '0.9rem', color: 'var(--color-mkt-pencil)', margin: 0 }}>
          {t('code.subtitle', { email })}
        </p>
      </div>

      <div>
        <label className="mkt-label" htmlFor="demo-otp">
          {t('code.label')}
        </label>
        <input
          id="demo-otp"
          ref={inputRef}
          className="mkt-field"
          // `inputMode` + `autoComplete` together are what make iOS and Android
          // offer the code straight from the notification.
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ''));
            setError(null);
            setResent(false);
          }}
          style={{ fontSize: '1.5rem', letterSpacing: '0.4em', textAlign: 'center' }}
          {...(error
            ? { 'aria-invalid': true as const, 'aria-describedby': 'demo-otp-error' }
            : {})}
        />
        {error && (
          <div id="demo-otp-error" className="mkt-error" role="alert">
            {error}
          </div>
        )}
        {resent && !error && (
          <p role="status" style={{ fontSize: '0.85rem', color: 'var(--color-mkt-pencil)', margin: '0.5rem 0 0' }}>
            {t('code.resent')}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={verify.isPending}
        className="mkt-btn mkt-btn-primary w-full"
        style={{
          cursor: verify.isPending ? 'progress' : 'pointer',
          opacity: verify.isPending ? 0.6 : 1,
        }}
      >
        {verify.isPending ? t('code.submitting') : t('code.submit', { brand: BRAND })}
      </button>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          justifyContent: 'space-between',
          fontSize: '0.85rem',
        }}
      >
        <button
          type="button"
          onClick={() => resend.mutate()}
          disabled={cooldown > 0 || resend.isPending}
          className="mkt-footer-link"
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: cooldown > 0 ? 'default' : 'pointer',
            opacity: cooldown > 0 ? 0.55 : 1,
          }}
        >
          {cooldown > 0 ? t('code.resendIn', { seconds: cooldown }) : t('code.resend')}
        </button>

        <button
          type="button"
          onClick={onBack}
          className="mkt-footer-link"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
        >
          {t('code.back')}
        </button>
      </div>
    </form>
  );
}
