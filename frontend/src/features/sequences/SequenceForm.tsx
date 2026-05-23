import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  onSubmit: (data: SequenceFormData) => void;
  isLoading: boolean;
}

const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgb(var(--brand-rgb) / 0.3)',
  color: '#f0f4ff',
};

export type SequenceFormData = {
  prospectName: string;
  prospectTitle: string;
  prospectCompany: string;
  signal?: string;
  socialProof?: string;
  senderName?: string;
  senderTitle?: string;
};

export function SequenceForm({ onSubmit, isLoading }: Props) {
  const { t } = useTranslation('sequences');

  const schema = useMemo(
    () =>
      z.object({
        prospectName: z.string().min(1, t('errors.prospectName')),
        prospectTitle: z.string().min(1, t('errors.prospectTitle')),
        prospectCompany: z.string().min(1, t('errors.company')),
        signal: z.string().optional(),
        socialProof: z.string().optional(),
        senderName: z.string().optional(),
        senderTitle: z.string().optional(),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SequenceFormData>();

  const handleFormSubmit = (raw: SequenceFormData) => {
    try {
      const validated = schema.parse(raw);
      onSubmit(validated as SequenceFormData);
    } catch (err) {
      if (err instanceof z.ZodError) {
        console.error('Validation error', err.errors);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-brand-50 mb-3">{t('form.prospectHeader')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-brand-300 mb-1">
              {t('form.fullName')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder={t('form.fullNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectName && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectName.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-brand-300 mb-1">
              {t('form.title')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectTitle')}
              placeholder={t('form.titlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectTitle.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-brand-300 mb-1">
              {t('form.company')} <span className="text-red-400">{t('form.required')}</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder={t('form.companyPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectCompany && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectCompany.message}</p>
            )}
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-brand-300 mb-1">
          {t('form.triggerSignal')} <span className="text-[#3a5299] font-normal">{t('form.optional')}</span>
        </label>
        <textarea
          {...register('signal')}
          rows={2}
          placeholder={t('form.triggerSignalPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] resize-none placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-brand-300 mb-1">
          {t('form.socialProof')} <span className="text-[#3a5299] font-normal">{t('form.optional')}</span>
        </label>
        <input
          {...register('socialProof')}
          placeholder={t('form.socialProofPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-brand-50 mb-3">
          {t('form.sender')} <span className="text-[#3a5299] font-normal text-xs">{t('form.optional')}</span>
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-brand-300 mb-1">{t('form.senderName')}</label>
            <input
              {...register('senderName')}
              placeholder={t('form.senderNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-brand-300 mb-1">{t('form.senderTitle')}</label>
            <input
              {...register('senderTitle')}
              placeholder={t('form.senderTitlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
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
          background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
          boxShadow: isLoading ? 'none' : '0 4px 20px rgba(0, 51, 230, 0.35)',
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
