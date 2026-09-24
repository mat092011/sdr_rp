import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BRAND } from '../../../i18n';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';
import { demoApi, GatewayError, type DemoJobRole } from '../../../api/gateway';
import { countryOptions, guessCountry } from '../countries';
import { capture, resolveAttribution, attributionProps } from '../demo.analytics';

const JOB_ROLES: DemoJobRole[] = [
  'sdr',
  'ae',
  'sales_manager',
  'head_of_sales',
  'founder',
  'other',
];

type Field = 'fullName' | 'email' | 'jobRole' | 'company' | 'country' | 'ageConfirmed' | 'consent';

/** Submit order, so "the first invalid field" means the first one on screen. */
const FIELD_ORDER: Field[] = ['fullName', 'email', 'jobRole', 'company', 'country', 'ageConfirmed', 'consent'];

interface Props {
  /**
   * `resend` re-posts the exact same registration. It is handed up rather than
   * rebuilt on the page because only this component holds the field values, and
   * the gateway's ON CONFLICT makes repeating the post safe.
   */
  onSent: (email: string, resend: () => Promise<unknown>) => void;
}

/**
 * The demo registration.
 *
 * Follows `landing/components/ApplyForm`'s pattern — local `values`/`errors`,
 * focus the first invalid field, errors described by `aria-describedby` — and
 * deliberately not its `<Reveal>` wrapper: this page is a plain business page with
 * no scroll animation.
 *
 * Three properties the brief asks for, and where each actually lives:
 *
 *  - **Nothing typed is ever lost.** `values` is not reset on a failed validation,
 *    on a submit error, or when the page moves to the code step — `DemoPage` keeps
 *    this component mounted throughout.
 *  - **No second registration on a second press.** Three layers: the disabled
 *    button, the early return below, and — the only one that survives two tabs or
 *    a retried request — the unique index on `lower(email)` behind the gateway's
 *    `ON CONFLICT`.
 *  - **Errors next to the field**, never a summary at the top.
 */
export function DemoSignupForm({ onSent }: Props) {
  const { t } = useTranslation(['demo', 'common']);
  const { language } = useLocale();
  const formRef = useRef<HTMLFormElement>(null);
  const startedRef = useRef(false);

  const countries = useMemo(() => countryOptions(language), [language]);

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    jobRole: '' as DemoJobRole | '',
    company: '',
    country: guessCountry() ?? '',
    ageConfirmed: false,
    consent: false,
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const submit = () => {
    const attribution = resolveAttribution();
    return demoApi.signup({
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      jobRole: values.jobRole as DemoJobRole,
      company: values.company.trim(),
      country: values.country,
      consent: true,
      locale: language,
      ...attribution,
    });
  };

  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: () => {
      // Closed-vocabulary properties only. The name, email and company stay in
      // Postgres; PostHog never sees them (lib/analytics enforces this).
      capture('demo_registered', {
        locale: language,
        job_role: values.jobRole || null,
        country: values.country || null,
        ...attributionProps(resolveAttribution()),
      });
      onSent(values.email.trim(), submit);
    },
  });

  /** Fired once, on the first keystroke anywhere — the funnel's "started" step. */
  const markStarted = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    capture('demo_form_started', { locale: language });
  };

  const set = (key: keyof typeof values) => (value: string | boolean) => {
    markStarted();
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = (): Partial<Record<Field, string>> => {
    const next: Partial<Record<Field, string>> = {};
    if (!values.fullName.trim()) next.fullName = t('form.errors.required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = t('form.errors.email');
    if (!values.jobRole) next.jobRole = t('form.errors.required');
    if (!values.company.trim()) next.company = t('form.errors.required');
    if (!values.country) next.country = t('form.errors.country');
    if (!values.ageConfirmed) next.ageConfirmed = t('form.errors.age');
    if (!values.consent) next.consent = t('form.errors.consent');
    return next;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Layer two of the double-submit guard: `disabled` does not stop a keyboard
    // Enter that lands in the same tick as the first one.
    if (mutation.isPending) return;

    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = FIELD_ORDER.find((f) => next[f]);
      if (first) formRef.current?.querySelector<HTMLElement>(`#demo-${first}`)?.focus();
      return;
    }
    mutation.mutate();
  };

  const invalid = (field: Field) =>
    errors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `demo-${field}-error` }
      : {};

  const errorFor = (field: Field) =>
    errors[field] ? (
      <div id={`demo-${field}-error`} className="mkt-error" role="alert">
        {errors[field]}
      </div>
    ) : null;

  const submitError =
    mutation.error instanceof GatewayError && mutation.error.statusCode === 429
      ? t('form.errors.rateLimit')
      : t('form.errors.submit');

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="mkt-card"
      style={{
        padding: '1.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div>
        <div className="mkt-h2" style={{ fontSize: '1.25rem', margin: '0 0 0.35rem' }}>
          {t('form.title')}
        </div>
        <p style={{ fontSize: '0.9rem', color: 'var(--color-mkt-pencil)', margin: 0 }}>
          {t('form.subtitle')}
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))',
          gap: '1rem',
        }}
      >
        <div>
          <label className="mkt-label" htmlFor="demo-fullName">
            {t('form.fields.fullName')}
          </label>
          <input
            id="demo-fullName"
            className="mkt-field"
            value={values.fullName}
            onChange={(e) => set('fullName')(e.target.value)}
            autoComplete="name"
            {...invalid('fullName')}
          />
          {errorFor('fullName')}
        </div>

        <div>
          <label className="mkt-label" htmlFor="demo-email">
            {t('form.fields.email')}
          </label>
          <input
            id="demo-email"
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
          <label className="mkt-label" htmlFor="demo-jobRole">
            {t('form.fields.jobRole')}
          </label>
          <select
            id="demo-jobRole"
            className="mkt-field"
            value={values.jobRole}
            onChange={(e) => set('jobRole')(e.target.value)}
            {...invalid('jobRole')}
          >
            <option value="" />
            {JOB_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`form.roles.${role}`)}
              </option>
            ))}
          </select>
          {errorFor('jobRole')}
        </div>

        <div>
          <label className="mkt-label" htmlFor="demo-company">
            {t('form.fields.company')}
          </label>
          <input
            id="demo-company"
            className="mkt-field"
            value={values.company}
            onChange={(e) => set('company')(e.target.value)}
            autoComplete="organization"
            {...invalid('company')}
          />
          {errorFor('company')}
        </div>
      </div>

      <div>
        <label className="mkt-label" htmlFor="demo-country">
          {t('form.fields.country')}
        </label>
        <select
          id="demo-country"
          className="mkt-field"
          value={values.country}
          onChange={(e) => set('country')(e.target.value)}
          autoComplete="country"
          {...invalid('country')}
        >
          <option value="" />
          {countries.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        {errorFor('country')}
      </div>

      <div>
        <label
          htmlFor="demo-ageConfirmed"
          style={{
            display: 'flex',
            gap: '0.65rem',
            alignItems: 'flex-start',
            fontSize: '0.85rem',
            lineHeight: 1.6,
            color: 'var(--color-mkt-pencil)',
            cursor: 'pointer',
          }}
        >
          <input
            id="demo-ageConfirmed"
            type="checkbox"
            checked={values.ageConfirmed}
            onChange={(e) => set('ageConfirmed')(e.target.checked)}
            style={{ marginTop: '0.2rem', flexShrink: 0 }}
            {...invalid('ageConfirmed')}
          />
          <span>{t('form.ageConfirmation')}</span>
        </label>
        {errorFor('ageConfirmed')}
      </div>

      <div>
        <label
          htmlFor="demo-consent"
          style={{
            display: 'flex',
            gap: '0.65rem',
            alignItems: 'flex-start',
            fontSize: '0.85rem',
            lineHeight: 1.6,
            color: 'var(--color-mkt-pencil)',
            cursor: 'pointer',
          }}
        >
          <input
            id="demo-consent"
            type="checkbox"
            checked={values.consent}
            onChange={(e) => set('consent')(e.target.checked)}
            style={{ marginTop: '0.2rem', flexShrink: 0 }}
            {...invalid('consent')}
          />
          <span>
            {t('form.consent', { brand: BRAND })}{' '}
            <Link to={localePath(language, '/privacy')} className="mkt-footer-link">
              {t('footer.privacy')}
            </Link>
          </span>
        </label>
        {errorFor('consent')}
      </div>

      {mutation.isError && (
        <div className="mkt-error" role="alert">
          {submitError}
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
        {mutation.isPending ? t('form.submitting') : t('common:actions.tryFree')}
      </button>
    </form>
  );
}
