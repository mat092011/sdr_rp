import { useForm } from 'react-hook-form';
import { PreflightPanel } from './PreflightPanel';
import { z } from 'zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { inputStyle as INPUT_STYLE } from '../../lib/styles';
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
      className="text-left p-4 rounded-xl transition-all w-full"
      style={{
        background: selected ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--surface-page) / 0.5)',
        border: selected
          ? '1px solid rgb(var(--accent-rgb) / 0.5)'
          : '1px solid rgb(var(--brand-rgb) / 0.15)',
      }}
    >
      <div className="flex items-center justify-between mb-1 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-content-primary">{name}</span>
          {recommended && (
            <span
              className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full shrink-0"
              style={{ background: 'rgb(var(--accent-rgb) / 0.2)', color: 'var(--accent)' }}
            >
              {recommended}
            </span>
          )}
        </div>
        <span
          className="text-xs font-medium px-2 py-0.5 rounded-full shrink-0"
          style={{
            background: selected ? 'rgb(var(--brand-600-rgb) / 0.3)' : 'rgb(var(--brand-rgb) / 0.1)',
            color: selected ? 'rgb(var(--text-muted))' : 'var(--brand)',
          }}
        >
          {tagline}
        </span>
      </div>
      <p className="text-xs text-content-muted leading-relaxed">{description}</p>
    </button>
  );
}

export function ProspectForm({ onSubmit, isLoading, defaultValues, autoSubmit = false, researchRef }: Props) {
  const { t, i18n } = useTranslation('generate');
  const [showOtherStyles, setShowOtherStyles] = useState(
    !!defaultValues?.option && defaultValues.option !== 'sequence',
  );

  const schema = useMemo(
    () =>
      z.object({
        prospectName: z.string().min(1, t('errors.prospectName')),
        prospectEmail: z
          .string()
          .email(t('errors.prospectEmail'))
          .or(z.literal(''))
          .optional(),
        prospectTitle: z.string().min(1, t('errors.prospectTitle')),
        prospectCompany: z.string().min(1, t('errors.company')),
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

  const handleFormSubmit = useCallback((raw: ProspectFormData) => {
    try {
      const validated = schema.parse(raw);
      onSubmit(validated as ProspectFormData);
    } catch (err) {
      if (err instanceof z.ZodError) {
        console.error('Validation error', err.errors);
      }
    }
  }, [onSubmit, schema]);

  useEffect(() => {
    if (!autoSubmit || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void handleSubmit(handleFormSubmit)();
  }, [autoSubmit, handleFormSubmit, handleSubmit]);

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      {/* Prospect info */}
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-3">{t('form.prospectHeader')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.fullName')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder={t('form.fullNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
            {errors.prospectName && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectName.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.title')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectTitle')}
              placeholder={t('form.titlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectTitle.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.prospectEmail')}{' '}
              <span className="text-content-faint font-normal">
                {t('form.outreachOptional')}
              </span>
            </label>
            <input
              {...register('prospectEmail')}
              type="email"
              placeholder={t('form.prospectEmailPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
            {errors.prospectEmail && (
              <p className="text-xs text-red-400 mt-1">
                {errors.prospectEmail.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.company')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder={t('form.companyPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
            {errors.prospectCompany && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectCompany.message}</p>
            )}
          </div>
        </div>
      </div>

      {/* Signal */}
      <div>
        <label className="block text-xs font-medium text-content-muted mb-1">
          {t('form.triggerSignal')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
        </label>
        <textarea
          {...register('signal')}
          rows={2}
          placeholder={t('form.triggerSignalPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 resize-none placeholder-content-faint"
          style={INPUT_STYLE}
        />
      </div>

      {/* Social Proof */}
      <div>
        <label className="block text-xs font-medium text-content-muted mb-1">
          {t('form.socialProof')} <span className="text-content-faint font-normal">{t('form.optional')}</span>
        </label>
        <input
          {...register('socialProof')}
          placeholder={t('form.socialProofPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
          style={INPUT_STYLE}
        />
      </div>

      {/* Output language */}
      <div>
        <label className="block text-xs font-medium text-content-muted mb-1">
          {t('form.language')}
        </label>
        <select
          {...register('language')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600"
          style={INPUT_STYLE}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {LANGUAGE_LABELS[lang]}
            </option>
          ))}
        </select>
        <p className="text-xs text-content-faint mt-1">{t('form.languageHint')}</p>
      </div>

      {/* Email style */}
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-3">{t('form.style')}</h3>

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
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-brand transition-colors"
        >
          <svg
            className={`w-3.5 h-3.5 transition-transform ${showOtherStyles ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          {t('form.otherStyles')}
        </button>

        {showOtherStyles && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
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
      </div>

      {/* Sender info */}
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-3">
          {t('form.sender')} <span className="text-content-faint font-normal text-xs">{t('form.optional')}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">{t('form.senderName')}</label>
            <input
              {...register('senderName')}
              placeholder={t('form.senderNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">{t('form.senderTitle')}</label>
            <input
              {...register('senderTitle')}
              placeholder={t('form.senderTitlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
          </div>
        </div>
      </div>

      {/* Evidence readiness before a generation is spent. Silent when the
          evidence is fine — see PreflightPanel. */}
      <PreflightPanel
        prospectTitle={watchedTitle}
        signal={watchedSignal || undefined}
        socialProof={watchedProof || undefined}
        researchRunId={researchRef?.runId}
        signalId={researchRef?.signalId}
      />

      <button
        type="submit"
        disabled={isLoading}
        className="w-full disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm transition-all flex items-center justify-center gap-2"
        style={{
          background: 'var(--brand-gradient)',
          boxShadow: isLoading ? 'none' : '0 4px 20px rgb(var(--brand-600-rgb) / 0.35)',
        }}
      >
        {isLoading ? (
          <>
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            {t('form.submitting')}
          </>
        ) : (
          t('form.submit')
        )}
      </button>
    </form>
  );
}
