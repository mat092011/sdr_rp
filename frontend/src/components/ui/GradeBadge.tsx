import { GRADE_STYLES, GRADE_FALLBACK } from '../../lib/styles';

/** Letter-grade badge (A–F). Canonical version — replaces the two duplicates. */
export function GradeBadge({ grade }: { grade: string }) {
  const s = GRADE_STYLES[grade] ?? GRADE_FALLBACK;
  return (
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0"
      style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.text }}
    >
      {grade}
    </div>
  );
}
