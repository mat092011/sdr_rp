/**
 * One pillar of the coach report: a label, a score out of ten, and the bar that
 * shows it.
 *
 * THE READING AND THE LENGTH ARE ROUNDED DIFFERENTLY, and that is the point of
 * the two constants. A score is *stated* to one decimal, so the number and the
 * colour cut at 7 and 5 both follow `shown`. The fill is a *length*, and rounding
 * a length to a whole percent throws away nine tenths of the precision the score
 * arrives with — on a track this wide one percent is about five pixels, which is
 * invisible while the score is static and very visible once it moves. The landing
 * deck's report scene animates these from zero over sixty-four frames; with the
 * width rounded, the bar advanced in five-pixel chunks instead of gliding.
 *
 * Clamped rather than rounded, which also settles a real one: a score outside
 * 0–10 used to draw a fill wider than the track it sits in.
 */
export function ScoreBar({ label, score, feedback }: { label: string; score: number; feedback: string }) {
  const shown = Number(score.toFixed(1));
  const pct = Math.max(0, Math.min(100, score * 10));
  const fill = shown >= 7 ? 'rgb(var(--ok-text))' : shown >= 5 ? '#facc15' : 'rgb(var(--bad-text))';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-content-secondary">{label}</span>
        <span className="font-semibold text-content-primary">{shown.toFixed(1)}/10</span>
      </div>
      <div
        className="h-2.5 rounded-full overflow-hidden"
        style={{ background: 'rgb(var(--brand-rgb) / 0.12)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: fill }}
        />
      </div>
      <p className="text-xs text-content-muted leading-relaxed">{feedback}</p>
    </div>
  );
}
