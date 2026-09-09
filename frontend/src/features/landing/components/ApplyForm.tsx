import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { leadApplicationsApi, type LeadTeamSize } from '../../../api/gateway';
import { useLocale } from '../../../contexts/LocaleContext';

const TEAM_SIZES: LeadTeamSize[] = ['1-10', '11-50', '51-200', '200+'];

type Field = 'fullName' | 'email' | 'company' | 'message';

/** Submit order, so "the first invalid field" means the first one on screen. */
const FIELD_ORDER: Field[] = ['fullName', 'email', 'company', 'message'];

/**
 * The demo-request form, shared by the pricing page's `#apply` section and the
 * standalone /contact page. Pricing is negotiated on a call, so this — not a
 * checkout — is what every public CTA leads to.
 *
 * Validation is duplicated on the gateway (routes/lead-applications); the copy
 * here exists to answer "why is the button not working", not to be the guard.
 *
 * Rebuilt on the `--mkt-*` layer 2026-09-06, and the accessibility work is the
 * larger half of that change. What was wrong, all of it real rather than
 * theoretical: every field set `outline: none` and put nothing back, so there was
 * no focus indicator anywhere on the form; errors were plain `<div>`s, announced
 * by nothing, and not associated with the field they described; the success state
 * replaced the whole form without telling a screen reader anything had happened;
 * and each `<option>` hard-coded a background to work around dark-theme selects,
 * which on a light page painted them the wrong colour.
 */
export function ApplyForm() {
  const { t } = useTranslation('landing');
  const { language } = useLocale();
  const formRef = useRef<HTMLFormElement>(null);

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

  const validate = (): Partial<Record<Field, string>> => {
    const next: Partial<Record<Field, string>> = {};
    if (!values.fullName.trim()) next.fullName = t('apply.errors.required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = t('apply.errors.email');
    if (!values.company.trim()) next.company = t('apply.errors.required');
    if (values.message.trim().length < 10) next.message = t('apply.errors.message');
    return next;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      // Move the caret to the first thing that is wrong. Without this a failed
      // submit on a long form leaves focus on the button, and a keyboard or
      // screen-reader user has to go looking for what changed.
      const first = FIELD_ORDER.find((f) => next[f]);
      if (first) formRef.current?.querySelector<HTMLElement>(`#apply-${first}`)?.focus();
      return;
    }
    mutation.mutate();
  };

  if (mutation.isSuccess) {
    return (
      <Reveal>
        {/* `role="status"` and not `role="alert"`: this is confirmation, which
            should be announced politely once the reader finishes its sentence,
            not interrupt it. */}
        <div
          role="status"
          className="mkt-card"
          style={{ maxWidth: '38.75rem', margin: '0 auto', padding: '2.5rem 2rem', textAlign: 'center' }}
        >
          <div className="mkt-h2" style={{ fontSize: '1.35rem', marginBottom: '0.6rem' }}>
            {t('apply.success.title')}
          </div>
          <p style={{ fontSize: '0.95rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.7, margin: 0 }}>
            {t('apply.success.body')}
          </p>
        </div>
      </Reveal>
    );
  }

  /** Everything a field needs to be described by its own error, or nothing. */
  const invalid = (field: Field) =>
    errors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `apply-${field}-error` }
      : {};

  const errorFor = (field: Field) =>
    errors[field] ? (
      <div id={`apply-${field}-error`} className="mkt-error" role="alert">
        {errors[field]}
      </div>
    ) : null;

  return (
    <Reveal>
      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        className="mkt-card"
        style={{
          maxWidth: '38.75rem',
          margin: '0 auto',
          padding: '2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.1rem',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(13.75rem, 1fr))', gap: '1.1rem' }}>
          <div>
            <label className="mkt-label" htmlFor="apply-fullName">{t('apply.fields.fullName')}</label>
            <input
              id="apply-fullName"
              className="mkt-field"
              value={values.fullName}
              onChange={(e) => set('fullName')(e.target.value)}
              autoComplete="name"
              {...invalid('fullName')}
            />
            {errorFor('fullName')}
          </div>

          <div>
            <label className="mkt-label" htmlFor="apply-email">{t('apply.fields.email')}</label>
            <input
              id="apply-email"
              type="email"
              className="mkt-field"
              value={values.email}
              onChange={(e) => set('email')(e.target.value)}
              autoComplete="email"
              {...invalid('email')}
            />
            {errorFor('email')}
          </div>

          <div>
            <label className="mkt-label" htmlFor="apply-company">{t('apply.fields.company')}</label>
            <input
              id="apply-company"
              className="mkt-field"
              value={values.company}
              onChange={(e) => set('company')(e.target.value)}
              autoComplete="organization"
              {...invalid('company')}
            />
            {errorFor('company')}
          </div>

          <div>
            <label className="mkt-label" htmlFor="apply-team">{t('apply.fields.teamSize')}</label>
            <select
              id="apply-team"
              className="mkt-field"
              value={values.teamSize}
              onChange={(e) => setValues((v) => ({ ...v, teamSize: e.target.value as LeadTeamSize }))}
            >
              {TEAM_SIZES.map((size) => (
                <option key={size} value={size}>
                  {t(`apply.teamSizes.${size}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mkt-label" htmlFor="apply-phone">{t('apply.fields.phone')}</label>
          <input
            id="apply-phone"
            type="tel"
            className="mkt-field"
            value={values.phone}
            onChange={(e) => set('phone')(e.target.value)}
            autoComplete="tel"
          />
        </div>

        <div>
          <label className="mkt-label" htmlFor="apply-message">{t('apply.fields.message')}</label>
          <textarea
            id="apply-message"
            rows={4}
            className="mkt-field"
            style={{ resize: 'vertical' }}
            placeholder={t('apply.placeholders.message')}
            value={values.message}
            onChange={(e) => set('message')(e.target.value)}
            {...invalid('message')}
          />
          {errorFor('message')}
        </div>

        {mutation.isError && (
          <div className="mkt-error" role="alert">
            {t('apply.errors.submit')}
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="mkt-btn mkt-btn-primary w-full"
          style={{
            cursor: mutation.isPending ? 'progress' : 'pointer',
            opacity: mutation.isPending ? 0.6 : 1,
          }}
        >
          {mutation.isPending ? t('apply.submitting') : t('apply.submit')}
        </button>

        <p style={{ fontSize: '0.78rem', color: 'var(--color-mkt-pencil)', textAlign: 'center', margin: 0 }}>
          {t('apply.footnote')}
        </p>
      </form>
    </Reveal>
  );
}
