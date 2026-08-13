import { useState, type CSSProperties, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { leadApplicationsApi, type LeadTeamSize } from '../../../api/gateway';
import { useLocale } from '../../../contexts/LocaleContext';

const TEAM_SIZES: LeadTeamSize[] = ['1-10', '11-50', '51-200', '200+'];

const LABEL: CSSProperties = {
  display: 'block',
  fontFamily: 'Outfit, sans-serif',
  fontSize: '0.78rem',
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'rgb(var(--text-muted))',
  marginBottom: '0.45rem',
};

const FIELD: CSSProperties = {
  width: '100%',
  padding: '0.75rem 0.9rem',
  borderRadius: 11,
  background: 'rgb(var(--surface-card) / 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.18)',
  color: 'rgb(var(--text-primary))',
  fontFamily: 'Outfit, sans-serif',
  fontSize: '0.92rem',
  outline: 'none',
};

const ERROR_TEXT: CSSProperties = {
  fontFamily: 'Outfit, sans-serif',
  fontSize: '0.78rem',
  color: '#ff7a7a',
  marginTop: '0.35rem',
};

type Field = 'fullName' | 'email' | 'company' | 'message';

/**
 * The client application form, shared by the pricing page's `#apply` section and
 * the standalone /contact page. Pricing is negotiated on a call, so this — not a
 * checkout — is what every public CTA leads to.
 *
 * Validation is duplicated on the gateway (routes/lead-applications); the copy
 * here exists to answer "why is the button not working", not to be the guard.
 */
export function ApplyForm() {
  const { t } = useTranslation('landing');
  const { language } = useLocale();

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    company: '',
    teamSize: '11-50' as LeadTeamSize,
    phone: '',
    message: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const mutation = useMutation({
    mutationFn: () =>
      leadApplicationsApi.submit({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        company: values.company.trim(),
        teamSize: values.teamSize,
        phone: values.phone.trim() || undefined,
        message: values.message.trim(),
        locale: language,
        // Locale-prefixed paths are distinct pages, so the full path is the
        // attribution key — not just "pricing" or "contact".
        pageUrl: typeof window === 'undefined' ? undefined : window.location.pathname,
      }),
  });

  const set = (key: keyof typeof values) => (value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: Partial<Record<Field, string>> = {};
    if (!values.fullName.trim()) next.fullName = t('apply.errors.required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = t('apply.errors.email');
    if (!values.company.trim()) next.company = t('apply.errors.required');
    if (values.message.trim().length < 10) next.message = t('apply.errors.message');
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    mutation.mutate();
  };

  if (mutation.isSuccess) {
    return (
      <Reveal>
        <div
          style={{
            maxWidth: 620,
            margin: '0 auto',
            padding: '2.5rem 2rem',
            borderRadius: 20,
            textAlign: 'center',
            background: 'rgb(var(--brand-600-rgb) / 0.1)',
            border: '1px solid rgb(var(--brand-600-rgb) / 0.3)',
          }}
        >
          <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.35rem', color: 'rgb(var(--text-primary))', marginBottom: '0.6rem' }}>
            {t('apply.success.title')}
          </div>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: 'rgb(var(--text-muted))', lineHeight: 1.7, margin: 0 }}>
            {t('apply.success.body')}
          </p>
        </div>
      </Reveal>
    );
  }

  return (
    <Reveal>
      <form
        onSubmit={onSubmit}
        noValidate
        style={{
          maxWidth: 620,
          margin: '0 auto',
          padding: '2rem',
          borderRadius: 20,
          background: 'rgb(var(--surface-card) / 0.55)',
          border: '1px solid rgb(var(--brand-rgb) / 0.12)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.1rem',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.1rem' }}>
          <div>
            <label style={LABEL} htmlFor="apply-name">{t('apply.fields.fullName')}</label>
            <input
              id="apply-name"
              style={FIELD}
              value={values.fullName}
              onChange={(e) => set('fullName')(e.target.value)}
              autoComplete="name"
            />
            {errors.fullName && <div style={ERROR_TEXT}>{errors.fullName}</div>}
          </div>

          <div>
            <label style={LABEL} htmlFor="apply-email">{t('apply.fields.email')}</label>
            <input
              id="apply-email"
              type="email"
              style={FIELD}
              value={values.email}
              onChange={(e) => set('email')(e.target.value)}
              autoComplete="email"
            />
            {errors.email && <div style={ERROR_TEXT}>{errors.email}</div>}
          </div>

          <div>
            <label style={LABEL} htmlFor="apply-company">{t('apply.fields.company')}</label>
            <input
              id="apply-company"
              style={FIELD}
              value={values.company}
              onChange={(e) => set('company')(e.target.value)}
              autoComplete="organization"
            />
            {errors.company && <div style={ERROR_TEXT}>{errors.company}</div>}
          </div>

          <div>
            <label style={LABEL} htmlFor="apply-team">{t('apply.fields.teamSize')}</label>
            <select
              id="apply-team"
              style={FIELD}
              value={values.teamSize}
              onChange={(e) => setValues((v) => ({ ...v, teamSize: e.target.value as LeadTeamSize }))}
            >
              {TEAM_SIZES.map((size) => (
                <option key={size} value={size} style={{ background: 'rgb(var(--surface-page))' }}>
                  {t(`apply.teamSizes.${size}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label style={LABEL} htmlFor="apply-phone">{t('apply.fields.phone')}</label>
          <input
            id="apply-phone"
            type="tel"
            style={FIELD}
            value={values.phone}
            onChange={(e) => set('phone')(e.target.value)}
            autoComplete="tel"
          />
        </div>

        <div>
          <label style={LABEL} htmlFor="apply-message">{t('apply.fields.message')}</label>
          <textarea
            id="apply-message"
            rows={4}
            style={{ ...FIELD, resize: 'vertical' }}
            placeholder={t('apply.placeholders.message')}
            value={values.message}
            onChange={(e) => set('message')(e.target.value)}
          />
          {errors.message && <div style={ERROR_TEXT}>{errors.message}</div>}
        </div>

        {mutation.isError && <div style={ERROR_TEXT}>{t('apply.errors.submit')}</div>}

        <button
          type="submit"
          disabled={mutation.isPending}
          style={{
            padding: '0.9rem 1.5rem',
            borderRadius: 12,
            border: 'none',
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 600,
            fontSize: '1rem',
            color: 'white',
            cursor: mutation.isPending ? 'progress' : 'pointer',
            opacity: mutation.isPending ? 0.6 : 1,
            background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)), #0066ff)',
            boxShadow: '0 0 40px rgb(var(--brand-600-rgb) / 0.35)',
            transition: 'all 0.25s ease',
          }}
        >
          {mutation.isPending ? t('apply.submitting') : t('apply.submit')}
        </button>

        <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', color: 'rgb(var(--text-muted) / 0.7)', textAlign: 'center', margin: 0 }}>
          {t('apply.footnote')}
        </p>
      </form>
    </Reveal>
  );
}
