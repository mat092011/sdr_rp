import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { EmailFramework } from '../../types';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  framework: z.enum(['A', 'B', 'C', 'D'] as const),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
});

export type ProspectFormData = z.infer<typeof schema>;

interface Props {
  onSubmit: (data: ProspectFormData) => void;
  isLoading: boolean;
  defaultValues?: Partial<ProspectFormData>;
}

const FRAMEWORK_IDS: EmailFramework[] = ['A', 'B', 'C', 'D'];

const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgba(77, 120, 255, 0.3)',
  color: '#f0f4ff',
};

export function ProspectForm({ onSubmit, isLoading, defaultValues }: Props) {
  const { t } = useTranslation();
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
      onSubmit(validated);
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
        <h3 className="text-sm font-semibold text-[#f0f4ff] mb-3">{t('generate.prospect')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#85a8ff] mb-1">
              {t('generate.fullName')} <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder={t('generate.prospectNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectName && (
              <p className="text-xs text-red-400 mt-1">{t('generate.prospectNameRequired')}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#85a8ff] mb-1">
              {t('generate.titleLabel')} <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectTitle')}
              placeholder={t('generate.prospectTitlePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-400 mt-1">{t('generate.prospectTitleRequired')}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#85a8ff] mb-1">
              {t('generate.company')} <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder={t('generate.prospectCompanyPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectCompany && (
              <p className="text-xs text-red-400 mt-1">{t('generate.companyRequired')}</p>
            )}
          </div>
        </div>
      </div>

      {/* Signal */}
      <div>
        <label className="block text-xs font-medium text-[#85a8ff] mb-1">
          {t('generate.triggerSignal')} <span className="text-[#3a5299] font-normal">{t('train.optional')}</span>
        </label>
        <textarea
          {...register('signal')}
          rows={2}
          placeholder={t('generate.triggerSignalPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] resize-none placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      {/* Social Proof */}
      <div>
        <label className="block text-xs font-medium text-[#85a8ff] mb-1">
          {t('generate.socialProof')} <span className="text-[#3a5299] font-normal">{t('train.optional')}</span>
        </label>
        <input
          {...register('socialProof')}
          placeholder={t('generate.socialProofPlaceholder')}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      {/* Framework */}
      <div>
        <h3 className="text-sm font-semibold text-[#f0f4ff] mb-3">{t('generate.emailFramework')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FRAMEWORK_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setValue('framework', id)}
              className="text-left p-4 rounded-xl transition-all"
              style={{
                background: selectedFramework === id
                  ? 'rgba(0, 51, 230, 0.2)'
                  : 'rgba(3, 11, 26, 0.5)',
                border: selectedFramework === id
                  ? '1px solid rgba(0, 120, 255, 0.5)'
                  : '1px solid rgba(77, 120, 255, 0.15)',
              }}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-[#f0f4ff]">{t(`generate.framework.${id}.name`)}</span>
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full"
                  style={{
                    background: selectedFramework === id
                      ? 'rgba(0, 51, 230, 0.3)'
                      : 'rgba(77, 120, 255, 0.1)',
                    color: selectedFramework === id ? '#85a8ff' : '#4d78ff',
                  }}
                >
                  {t(`generate.framework.${id}.tagline`)}
                </span>
              </div>
              <p className="text-xs text-[#4d78ff] leading-relaxed">{t(`generate.framework.${id}.description`)}</p>
            </button>
          ))}
        </div>
        <input type="hidden" {...register('framework')} />
      </div>

      {/* Sender info */}
      <div>
        <h3 className="text-sm font-semibold text-[#f0f4ff] mb-3">
          {t('generate.sender')} <span className="text-[#3a5299] font-normal text-xs">{t('train.optional')}</span>
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#85a8ff] mb-1">{t('generate.yourName')}</label>
            <input
              {...register('senderName')}
              placeholder={t('generate.senderNamePlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#85a8ff] mb-1">{t('generate.yourTitle')}</label>
            <input
              {...register('senderTitle')}
              placeholder={t('generate.senderTitlePlaceholder')}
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
            {t('generate.generating')}
          </>
        ) : (
          t('generate.generateEmails')
        )}
      </button>
    </form>
  );
}
