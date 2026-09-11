import { useForm } from 'react-hook-form';
import { PreflightPanel } from './PreflightPanel';
import { z } from 'zod';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { inputClass } from '../../lib/styles';
import { Button, Spinner } from '../../components/ui';
import { SUPPORTED_LANGUAGES, LANGUAGE_LABELS, type SupportedLanguage } from '../../i18n';

export type GenerateOption = 'sequence' | 'A' | 'B' | 'C';

/** Normalise an i18n language tag (e.g. `en-US`) to a supported base language. */
function toSupportedLanguage(lang: string): SupportedLanguage {
  const base = lang.split('-')[0] as SupportedLanguage;
  return SUPPORTED_LANGUAGES.includes(base) ? base : 'en';
}

interface Props {
  /** Identifies the researched signal, so preflight can grade the real evidence. */
  researchRef?: { runId: string; signalId: string } | null;
  onSubmit: (data: ProspectFormData) => void;
  isLoading: boolean;
  defaultValues?: Partial<ProspectFormData>;
  autoSubmit?: boolean;
}

export type ProspectFormData = {
  prospectName: string;
  prospectEmail?: string;
  prospectTitle: string;
  prospectCompany: string;
  signal?: string;
  socialProof?: string;
  option: GenerateOption;
  senderName?: string;
  senderTitle?: string;
  language: string;
};

const SINGLE_OPTIONS: GenerateOption[] = ['A', 'B', 'C'];
const FIELD_ORDER: (keyof ProspectFormData)[] = ['prospectName', 'prospectTitle', 'prospectEmail', 'prospectCompany'];

/**
 * A label, a control and what is wrong with it, bound together by id.
 *
 * This form had eight `<label>`s with no `htmlFor` and eight inputs with no `id`, so none of them
 * was named for a screen reader and clicking a label focused nothing. The render prop hands the
 * control the attributes that tie it to its label, hint and error, so each call site writes them
 * once and cannot forget one.
 */
function FormField({
  label,
  required,
  note,
  hint,
  error,
  requiredLabel,
  children,
}: {
  label: ReactNode;
  required?: boolean;
  note?: ReactNode;
  hint?: ReactNode;
  error?: string;
  requiredLabel: string;
  children: (control: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; 'aria-required'?: boolean }) => ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-label font-medium text-content-secondary">
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="ml-0.5 text-danger-on">*</span>
            <span className="sr-only"> ({requiredLabel})</span>
          </>
        )}
        {note && <span className="ml-1 font-normal text-content-faint">{note}</span>}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        'aria-required': required || undefined,
      })}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-caption text-content-faint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-caption text-danger-on">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * One email style. It behaves as a toggle — pressing it selects that style — and now says so with
 * `aria-pressed`; before, a screen reader heard four identical buttons and no selection at all.
 *
 * The header wraps: at 390px "Email Sequence", "Recommended" and "5-touch follow-up" were forced onto
 * one line and the two badges printed over each other.
 */
function OptionCard({
  selected,
  name,
  tagline,
  description,
  recommended,
  onClick,
}: {
  selected: boolean;
  name: string;
  tagline: string;
  description: string;
  recommended?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={[
        'w-full rounded-card border p-4 text-left transition-[background-color,border-color,box-shadow] duration-(--dur-fast)',
        selected
          ? 'border-brand/60 bg-brand-surface shadow-[inset_0_0_0_1px_rgb(var(--brand-rgb)/0.35)]'
          : 'border-brand-border bg-surface-page/40 hover:border-brand/40 hover:bg-brand-surface/60',
      ].join(' ')}
    >
      <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="text-label font-semibold text-content-primary">{name}</span>
        {/* The badge was `--accent` (#0078ff) as text on a 20% wash of itself: 1.56:1. The brand
            tokens are a surface and a legible on-surface value for exactly this shape. */}
        {recommended && (
          <span className="rounded-pill border border-brand-border px-2 py-0.5 text-caption font-medium text-brand-on">
            {recommended}
          </span>
        )}
        <span className="rounded-pill bg-brand-surface px-2 py-0.5 text-caption font-medium text-brand-on sm:ml-auto">
          {tagline}
        </span>
      </div>
      <p className="text-caption leading-relaxed text-content-muted">{description}</p>
    </button>
  );
}

export function ProspectForm({ onSubmit, isLoading, defaultValues, autoSubmit = false, researchRef }: Props) {
  const { t, i18n } = useTranslation('generate');
  const [showOtherStyles, setShowOtherStyles] = useState(
    !!defaultValues?.option && defaultValues.option !== 'sequence',
  );
  const otherStylesId = useId();

  const schema = useMemo(
    () =>
      z.object({
        prospectName: z.string().trim().min(1, t('errors.prospectName')),
        prospectEmail: z
          .string()
          .email(t('errors.prospectEmail'))
          .or(z.literal(''))
          .optional(),
        prospectTitle: z.string().trim().min(1, t('errors.prospectTitle')),
        prospectCompany: z.string().trim().min(1, t('errors.company')),
        signal: z.string().optional(),
        socialProof: z.string().optional(),
        option: z.enum(['sequence', 'A', 'B', 'C'] as const),
        senderName: z.string().optional(),
        senderTitle: z.string().optional(),
        language: z.string().min(1),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    setFocus,
    formState: { errors },
  } = useForm<ProspectFormData>({
    defaultValues: {
      option: 'sequence',
      language: toSupportedLanguage(i18n.language),
      ...defaultValues,
    },
  });

  const selectedOption = watch('option');
  const watchedTitle = watch('prospectTitle') ?? '';
  const watchedSignal = watch('signal') ?? '';
  const watchedProof = watch('socialProof') ?? '';
  const autoSubmittedRef = useRef(false);

  /**
   * THE FORM USED TO FAIL SILENTLY. There is no resolver on this `useForm`, so `errors` was only
   * ever filled by `register` rules — and there are none. Validation happened here, in
   * `schema.parse`, and a failure went to `console.error` and nowhere else: submit with the name
   * empty and the button simply did nothing, with every error message in the markup below
   * unreachable. The Zod issues are handed to react-hook-form now, and focus goes to the first
   * field that needs attention.
   */
  const handleFormSubmit = useCallback(
    (raw: ProspectFormData) => {
      clearErrors();
      const parsed = schema.safeParse(raw);
      if (parsed.success) {
        onSubmit(parsed.data as ProspectFormData);
        return;
      }
      const failed = new Set<keyof ProspectFormData>();
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ProspectFormData;
        if (failed.has(field)) continue;
        failed.add(field);
        setError(field, { type: 'validate', message: issue.message });
      }
      const first = FIELD_ORDER.find((field) => failed.has(field));
      if (first) setFocus(first);
    },
    [clearErrors, onSubmit, schema, setError, setFocus],
  );

  useEffect(() => {
    if (!autoSubmit || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void handleSubmit(handleFormSubmit)();
  }, [autoSubmit, handleFormSubmit, handleSubmit]);

  const requiredLabel = t('form.requiredLabel');
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-7" noValidate>
      {/* Prospect info */}
      <fieldset className="space-y-4">
        <legend className="mb-3 text-label font-semibold text-content-primary">{t('form.prospectHeader')}</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('form.fullName')} required error={errors.prospectName?.message} requiredLabel={requiredLabel}>
            {(control) => (
              <input
                {...control}
                {...register('prospectName')}
                autoComplete="off"
                placeholder={t('form.fullNamePlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
          <FormField label={t('form.title')} required error={errors.prospectTitle?.message} requiredLabel={requiredLabel}>
            {(control) => (
              <input
                {...control}
                {...register('prospectTitle')}
                autoComplete="off"
                placeholder={t('form.titlePlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
          <FormField
            label={t('form.prospectEmail')}
            note={t('form.outreachOptional')}
            error={errors.prospectEmail?.message}
            requiredLabel={requiredLabel}
          >
            {(control) => (
              <input
                {...control}
                {...register('prospectEmail')}
                type="email"
                inputMode="email"
                autoComplete="off"
                spellCheck={false}
                placeholder={t('form.prospectEmailPlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
          <FormField label={t('form.company')} required error={errors.prospectCompany?.message} requiredLabel={requiredLabel}>
            {(control) => (
              <input
                {...control}
                {...register('prospectCompany')}
                autoComplete="off"
                placeholder={t('form.companyPlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
        </div>
      </fieldset>

      <div className="space-y-4">
        <FormField label={t('form.triggerSignal')} note={t('form.optional')} requiredLabel={requiredLabel}>
          {(control) => (
            <textarea
              {...control}
              {...register('signal')}
              rows={3}
              placeholder={t('form.triggerSignalPlaceholder')}
              className={`w-full resize-y ${inputClass}`}
            />
          )}
        </FormField>

        <FormField label={t('form.socialProof')} note={t('form.optional')} requiredLabel={requiredLabel}>
          {(control) => (
            <input
              {...control}
              {...register('socialProof')}
              placeholder={t('form.socialProofPlaceholder')}
              className={`w-full ${inputClass}`}
            />
          )}
        </FormField>

        <FormField label={t('form.language')} hint={t('form.languageHint')} requiredLabel={requiredLabel}>
          {(control) => (
            <select {...control} {...register('language')} className={`w-full ${inputClass}`}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </div>

      {/* Email style */}
      <fieldset>
        <legend className="mb-3 text-label font-semibold text-content-primary">{t('form.style')}</legend>

        <OptionCard
          selected={selectedOption === 'sequence'}
          name={t('options.sequence.name')}
          tagline={t('options.sequence.tagline')}
          description={t('options.sequence.description')}
          recommended={t('form.recommended')}
          onClick={() => setValue('option', 'sequence')}
        />

        <button
          type="button"
          onClick={() => setShowOtherStyles((v) => !v)}
          aria-expanded={showOtherStyles}
          aria-controls={otherStylesId}
          className="mt-3 inline-flex items-center gap-1.5 rounded-control text-label font-medium text-brand-on transition-colors hover:text-content-primary"
        >
          <svg
            className={`size-3.5 transition-transform duration-(--dur-base) ${showOtherStyles ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          {t('form.otherStyles')}
        </button>

        {showOtherStyles && (
          <div id={otherStylesId} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SINGLE_OPTIONS.map((id) => (
              <OptionCard
                key={id}
                selected={selectedOption === id}
                name={t(`options.${id}.name`)}
                tagline={t(`options.${id}.tagline`)}
                description={t(`options.${id}.description`)}
                onClick={() => setValue('option', id)}
              />
            ))}
          </div>
        )}

        <input type="hidden" {...register('option')} />
      </fieldset>

      {/* Sender info */}
      <fieldset>
        <legend className="mb-3 text-label font-semibold text-content-primary">
          {t('form.sender')} <span className="font-normal text-content-faint">{t('form.optional')}</span>
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('form.senderName')} requiredLabel={requiredLabel}>
            {(control) => (
              <input
                {...control}
                {...register('senderName')}
                autoComplete="name"
                placeholder={t('form.senderNamePlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
          <FormField label={t('form.senderTitle')} requiredLabel={requiredLabel}>
            {(control) => (
              <input
                {...control}
                {...register('senderTitle')}
                autoComplete="organization-title"
                placeholder={t('form.senderTitlePlaceholder')}
                className={`w-full ${inputClass}`}
              />
            )}
          </FormField>
        </div>
      </fieldset>

      {/* Evidence readiness before a generation is spent. Silent when the
          evidence is fine — see PreflightPanel. */}
      <PreflightPanel
        prospectTitle={watchedTitle}
        signal={watchedSignal || undefined}
        socialProof={watchedProof || undefined}
        researchRunId={researchRef?.runId}
        signalId={researchRef?.signalId}
      />

      <div className="space-y-2">
        {hasErrors && (
          <p role="alert" className="text-center text-caption text-danger-on">
            {t('form.fixErrors')}
          </p>
        )}
        <Button type="submit" size="lg" block disabled={isLoading} aria-busy={isLoading}>
          {isLoading ? (
            <>
              <Spinner size="sm" tone="white" className="size-4" />
              {t('form.submitting')}
            </>
          ) : (
            t('form.submit')
          )}
        </Button>
      </div>
    </form>
  );
}
