import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { EmailFramework } from '../../types';
import { inputStyle as INPUT_STYLE } from '../../lib/styles';

interface Props {
  onSubmit: (data: ProspectFormData) => void;
  isLoading: boolean;
  defaultValues?: Partial<ProspectFormData>;
}

export type ProspectFormData = {
  prospectName: string;
  prospectTitle: string;
  prospectCompany: string;
  signal?: string;
  socialProof?: string;
  framework: EmailFramework;
  senderName?: string;
  senderTitle?: string;
};

export function ProspectForm({ onSubmit, isLoading, defaultValues }: Props) {
  const { t } = useTranslation('generate');

  const schema = useMemo(
    () =>
      z.object({
        prospectName: z.string().min(1, t('errors.prospectName')),
        prospectTitle: z.string().min(1, t('errors.prospectTitle')),
        prospectCompany: z.string().min(1, t('errors.company')),
        signal: z.string().optional(),
        socialProof: z.string().optional(),
        framework: z.enum(['A', 'B', 'C', 'D'] as const),
        senderName: z.string().optional(),
        senderTitle: z.string().optional(),
      }),
    [t],
  );

  const FRAMEWORKS: { id: EmailFramework; name: string; tagline: string; description: string }[] = [
    { id: 'A', name: t('frameworks.A.name'), tagline: t('frameworks.A.tagline'), description: t('frameworks.A.description') },
    { id: 'B', name: t('frameworks.B.name'), tagline: t('frameworks.B.tagline'), description: t('frameworks.B.description') },
    { id: 'C', name: t('frameworks.C.name'), tagline: t('frameworks.C.tagline'), description: t('frameworks.C.description') },
    { id: 'D', name: t('frameworks.D.name'), tagline: t('frameworks.D.tagline'), description: t('frameworks.D.description') },
  ];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ProspectFormData>({
    defaultValues: {
      framework: 'A',
      ...defaultValues,
    },
  });

  const selectedFramework = watch('framework');

  const handleFormSubmit = (raw: ProspectFormData) => {
    try {
      const validated = schema.parse(raw);
      onSubmit(validated as ProspectFormData);
    } catch (err) {
      if (err instanceof z.ZodError) {
        console.error('Validation error', err.errors);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      {/* Prospect info */}
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-3">{t('form.prospectHeader')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.fullName')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder={t('form.fullNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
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
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectTitle.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">
              {t('form.company')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder={t('form.companyPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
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
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 resize-none placeholder-content-faint"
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
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
          style={INPUT_STYLE}
        />
      </div>

      {/* Framework */}
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-3">{t('form.framework')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FRAMEWORKS.map((fw) => (
            <button
              key={fw.id}
              type="button"
              onClick={() => setValue('framework', fw.id)}
              className="text-left p-4 rounded-xl transition-all"
              style={{
                background: selectedFramework === fw.id
                  ? 'rgb(var(--brand-600-rgb) / 0.2)'
                  : 'rgb(var(--surface-page) / 0.5)',
                border: selectedFramework === fw.id
                  ? '1px solid rgb(var(--accent-rgb) / 0.5)'
                  : '1px solid rgb(var(--brand-rgb) / 0.15)',
              }}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-content-primary">{fw.name}</span>
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full"
                  style={{
                    background: selectedFramework === fw.id
                      ? 'rgb(var(--brand-600-rgb) / 0.3)'
                      : 'rgb(var(--brand-rgb) / 0.1)',
                    color: selectedFramework === fw.id ? 'rgb(var(--text-muted))' : 'var(--brand)',
                  }}
                >
                  {fw.tagline}
                </span>
              </div>
              <p className="text-xs text-content-muted leading-relaxed">{fw.description}</p>
            </button>
          ))}
        </div>
        <input type="hidden" {...register('framework')} />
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
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-content-muted mb-1">{t('form.senderTitle')}</label>
            <input
              {...register('senderTitle')}
              placeholder={t('form.senderTitlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 placeholder-content-faint"
              style={INPUT_STYLE}
            />
          </div>
        </div>
      </div>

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
