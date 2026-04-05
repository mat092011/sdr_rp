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
        <h3 className="text-sm font-semibold text-gray-900 mb-3">Prospect</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Full name <span className="text-red-500">*</span>
            </label>
            <input
              {...register('prospectName')}
              placeholder="Sarah Chen"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {errors.prospectName && (
              <p className="text-xs text-red-600 mt-1">{errors.prospectName.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              {...register('prospectTitle')}
              placeholder="VP of Sales"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {errors.prospectTitle && (
              <p className="text-xs text-red-600 mt-1">{errors.prospectTitle.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company <span className="text-red-500">*</span>
            </label>
            <input
              {...register('prospectCompany')}
              placeholder="Acme Corp"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {errors.prospectCompany && (
              <p className="text-xs text-red-600 mt-1">{errors.prospectCompany.message}</p>
            )}
          </div>
        </div>
      </div>

      {/* Signal */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Trigger signal <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <textarea
          {...register('signal')}
          rows={2}
          placeholder="What triggered this outreach? e.g. They just raised a Series B, posted a job for SDR Manager..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
        />
      </div>

      {/* Social Proof */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Social proof / case study <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <input
          {...register('socialProof')}
          placeholder="e.g. We helped HubSpot increase reply rate by 40%"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
      </div>

      {/* Framework */}
      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-3">Email framework</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FRAMEWORKS.map((fw) => (
            <button
              key={fw.id}
              type="button"
              onClick={() => setValue('framework', fw.id)}
              className={`text-left p-4 rounded-xl border-2 transition-colors ${
                selectedFramework === fw.id
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-gray-900">{fw.name}</span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    selectedFramework === fw.id
                      ? 'bg-brand-100 text-brand-700'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {fw.tagline}
                </span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">{fw.description}</p>
            </button>
          ))}
        </div>
        <input type="hidden" {...register('framework')} />
      </div>

      {/* Sender info */}
      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-3">
          Sender <span className="text-gray-400 font-normal text-xs">(optional)</span>
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Your name</label>
            <input
              {...register('senderName')}
              placeholder="Alex Johnson"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Your title</label>
            <input
              {...register('senderTitle')}
              placeholder="Account Executive"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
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
