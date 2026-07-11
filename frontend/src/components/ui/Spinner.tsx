type Size = 'sm' | 'md' | 'lg';
type Tone = 'brand' | 'white';

const SIZES: Record<Size, string> = {
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

const TONES: Record<Tone, string> = {
  brand: 'border-brand-400',
  white: 'border-white',
};

/** Brand/white spinner. Replaces the inline `animate-spin` border circles. */
export function Spinner({ size = 'md', tone = 'brand', className = '' }: { size?: Size; tone?: Tone; className?: string }) {
  return (
    <div className={`${SIZES[size]} border-2 ${TONES[tone]} border-t-transparent rounded-full animate-spin ${className}`} />
  );
}

/** Centered spinner inside vertical padding — the common loading-state block. */
export function LoadingBlock({ size = 'md', py = 'py-12' }: { size?: Size; py?: string }) {
  return (
    <div className={`flex items-center justify-center ${py}`}>
      <Spinner size={size} />
    </div>
  );
}
