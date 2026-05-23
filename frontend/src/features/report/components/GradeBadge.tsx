const GRADE_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: 'rgba(34, 197, 94, 0.15)', text: '#4ade80', border: 'rgba(34, 197, 94, 0.35)' },
  B: { bg: 'rgba(59, 130, 246, 0.15)', text: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' },
  C: { bg: 'rgba(234, 179, 8, 0.15)', text: '#fbbf24', border: 'rgba(234, 179, 8, 0.35)' },
  D: { bg: 'rgba(249, 115, 22, 0.15)', text: '#fb923c', border: 'rgba(249, 115, 22, 0.35)' },
  F: { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
};

export function GradeBadge({ grade }: { grade: string }) {
  const s = GRADE_STYLES[grade] ?? { bg: 'rgb(var(--brand-rgb) / 0.1)', text: '#85a8ff', border: 'rgb(var(--brand-rgb) / 0.3)' };
  return (
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0"
      style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.text }}
    >
      {grade}
    </div>
  );
}
