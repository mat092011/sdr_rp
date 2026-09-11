import { useEffect, useState } from 'react';
import { scoreColor } from '../../../lib/styles';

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
 *
 * THE BARS FILL ON ARRIVAL, one after another. It is the report's one authored
 * motion and it is not decoration: a scorecard being filled in top to bottom is
 * how the eye is walked down the pillars in the order the coach ranked them,
 * and the length difference between a 4 and an 8 reads faster moving than
 * static. The bar used to carry `transition-all duration-700` and never used it
 * — it mounted at its final width, so there was nothing to transition from.
 * Steps are half of `--dur-fast`, so five pillars finish inside a second.
 * Under reduced motion the global rule collapses both the fill and the delay,
 * and the bars simply appear full.
 *
 * The fill colour was `#facc15` for the middle band — yellow-400 in both themes,
 * unreadable as a mark against the light card (under 2:1, which fails 1.4.11 for something whose
 * whole job is length). It follows `scoreColor()` now, the same `-on` shades the landing's report
 * scene settled on after measuring the -500s against a light card.
 */
export function ScoreBar({
  label,
  score,
  feedback,
  order = 0,
}: {
  label: string;
  score: number;
  feedback: string;
  /** Position in the list, for the fill's stagger. */
  order?: number;
}) {
  const shown = Number(score.toFixed(1));
  const pct = Math.max(0, Math.min(100, score * 10));
  const fill = scoreColor(shown);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    // A timeout rather than one animation frame: React can commit and paint in the same frame, and
    // the transition needs the zero width to have been painted to have something to run from.
    const id = setTimeout(() => setFilled(true), 40);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-label">
        <span className="font-medium text-content-primary">{label}</span>
        <span className="shrink-0 font-semibold text-content-primary tabular-nums">
          {shown.toFixed(1)}
          <span className="font-normal text-content-muted">/10</span>
        </span>
      </div>
      {/* The number beside it is the reading; the bar repeats it as a length for the eye, so it is
          hidden from assistive tech rather than announced a second time. */}
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-brand-surface">
        <div
          className="h-full rounded-pill transition-[width] duration-(--dur-entrance) ease-out-expo"
          style={{
            width: filled ? `${pct}%` : '0%',
            background: fill,
            transitionDelay: `calc(var(--dur-fast) * 0.5 * ${order})`,
          }}
        />
      </div>
      <p className="max-w-[70ch] text-caption leading-relaxed text-content-muted">{feedback}</p>
    </div>
  );
}
