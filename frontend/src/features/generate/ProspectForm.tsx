import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { EmailFramework } from '../../types';

const schema = z.object({
  prospectName: z.string().min(1, 'Prospect name is required'),
  prospectTitle: z.string().min(1, 'Prospect title is required'),
  prospectCompany: z.string().min(1, 'Company is required'),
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

const FRAMEWORKS: {
  id: EmailFramework;
  name: string;
  tagline: string;
  description: string;
}[] = [
  {
    id: 'A',
    name: 'Framework A',
    tagline: 'Direct Insight',
    description: 'Short, insight-led email that opens with a sharp observation about their business.',
  },
  {
    id: 'B',
    name: 'Framework B',
    tagline: 'Problem-Agitate-Solve',
    description: 'Pain-focused structure that names the problem, amplifies it, then offers your solution.',
  },
  {
    id: 'C',
    name: 'Framework C',
    tagline: 'Social Proof',
    description: 'Results-first approach: lead with a relevant win, then connect it to their situation.',
  },
  {
    id: 'D',
    name: 'Framework D',
    tagline: '5-Touch Sequence',
    description: 'Full multi-email sequence across five touchpoints with escalating urgency.',
  },
];

const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgba(77, 120, 255, 0.3)',
  color: 'var(--text-primary)',
};

export function ProspectForm({ onSubmit, isLoading, defaultValues }: Props) {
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
        <h3 className="text-sm font-semibold text-theme-text mb-3">Prospect</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-theme-secondary mb-1">
              Full name <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder="Sarah Chen"
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectName && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectName.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-theme-secondary mb-1">
              Title <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectTitle')}
              placeholder="VP of Sales"
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-400 mt-1">{errors.prospectTitle.message}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-theme-secondary mb-1">
              Company <span className="text-red-400">*</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder="Acme Corp"
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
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
        <label className="block text-xs font-medium text-theme-secondary mb-1">
          Trigger signal <span className="text-theme-secondary opacity-70 font-normal">(optional)</span>
        </label>
        <textarea
          {...register('signal')}
          rows={2}
          placeholder="What triggered this outreach? e.g. They just raised a Series B, posted a job for SDR Manager..."
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] resize-none placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      {/* Social Proof */}
      <div>
        <label className="block text-xs font-medium text-theme-secondary mb-1">
          Social proof / case study <span className="text-theme-secondary opacity-70 font-normal">(optional)</span>
        </label>
        <input
          {...register('socialProof')}
          placeholder="e.g. We helped HubSpot increase reply rate by 40%"
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
          style={INPUT_STYLE}
        />
      </div>

      {/* Framework */}
      <div>
        <h3 className="text-sm font-semibold text-theme-text mb-3">Email framework</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FRAMEWORKS.map((fw) => (
            <button
              key={fw.id}
              type="button"
              onClick={() => setValue('framework', fw.id)}
              className="text-left p-4 rounded-xl transition-all"
              style={{
                background: selectedFramework === fw.id
                  ? 'rgba(0, 51, 230, 0.2)'
                  : 'rgba(3, 11, 26, 0.5)',
                border: selectedFramework === fw.id
                  ? '1px solid rgba(0, 120, 255, 0.5)'
                  : '1px solid rgba(77, 120, 255, 0.15)',
              }}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-theme-text">{fw.name}</span>
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full"
                  style={{
                    background: selectedFramework === fw.id
                      ? 'rgba(0, 51, 230, 0.3)'
                      : 'rgba(77, 120, 255, 0.1)',
                    color: selectedFramework === fw.id ? 'var(--text-secondary)' : '#4d78ff',
                  }}
                >
                  {fw.tagline}
                </span>
              </div>
              <p className="text-xs text-brand-400 dark:text-brand-400 leading-relaxed">{fw.description}</p>
            </button>
          ))}
        </div>
        <input type="hidden" {...register('framework')} />
      </div>

      {/* Sender info */}
      <div>
        <h3 className="text-sm font-semibold text-theme-text mb-3">
          Sender <span className="text-theme-secondary opacity-70 font-normal text-xs">(optional)</span>
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-theme-secondary mb-1">Your name</label>
            <input
              {...register('senderName')}
              placeholder="Alex Johnson"
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-theme-secondary mb-1">Your title</label>
            <input
              {...register('senderTitle')}
              placeholder="Account Executive"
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
            Generating emails...
          </>
        ) : (
          'Generate Emails'
        )}
      </button>
    </form>
  );
}
