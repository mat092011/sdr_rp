import { useCurrentFrame, interpolate } from 'remotion';

import { OverallGauge } from '../../../frontend/src/features/report/components/OverallGauge';
import { ScoreBar } from '../../../frontend/src/features/report/components/ScoreBar';
import { TalkRatioBar } from '../../../frontend/src/features/report/components/TalkRatioBar';
import { BEAT, cutAt } from '../timing';
import { SafeArea } from '../SafeArea';
import { GRADE, OVERALL, SUBTITLE, SUMMARY, TALK_RATIO, PILLARS, BEST_MOMENT } from '../fixtures/report';

/**
 * The scorecard the call produces, filling in.
 *
 * THE STORY IS THE ONE RED BAR, and what makes it land is the paragraph under it.
 * Three bars grow and two of them are fine; the third is not, and the product
 * quotes the call back at you to say why — "that is a metric, a direction and a
 * date, and none of the three were followed up". A row of coloured bars is a
 * scorecard. A row of coloured bars that explains itself is a coach, and that is
 * the claim the copy beside this card makes.
 *
 * FOUR COMPONENTS, ALL THE PRODUCT'S OWN: `OverallGauge`, `TalkRatioBar` and
 * `ScoreBar` are imported from `features/report/components`, so the grade's
 * colour, the ratio's good/bad threshold at 50% and the score cuts at 7 and 5 are
 * the screen's own rules rather than this file's opinion of them.
 *
 * IT WAS FIVE BARE `PillarBar`s FIRST, and it left a third of the card empty —
 * which was reported, twice. The fix was not to stretch what was there but to
 * show what the screen actually has on it.
 *
 * The grade lands last on purpose. A letter that is already there while the bars
 * grow is a verdict with nothing behind it; arriving after them, it reads as the
 * conclusion of what you just watched.
 */
export function ReportScene() {
  const frame = useCurrentFrame();

  /* Each bar has its own window, six frames apart, so the three fill as a wave
     that finishes at the result beat — nothing is still growing during the hold. */
  const scoreAt = (i: number, target: number) =>
    interpolate(frame, [BEAT.action + i * 6, BEAT.result - 8], [0, target], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  /* Each row arrives as a block — label, bar and the paragraph under it — one
     after another, while its own bar fills. Fading the sentence in separately was
     tried and is worse: it puts a second thing in motion inside a row that is
     already moving, and there are three rows. */
  const rowAt = (i: number) =>
    interpolate(frame, [BEAT.action + i * 6, BEAT.action + i * 6 + 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  /* THE SCREEN IS THERE FROM THE START; only its values arrive. The first cut
     gated this whole column on the result beat, so for 2.8 of the clip's 4
     seconds a third of the card was blank — the empty space that was reported.
     A report screen that has loaded shows its frame and fills in; it does not
     assemble itself out of nothing. */
  const columnIn = interpolate(frame, [BEAT.start, BEAT.action + 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  /* The overall score counts up with the bars it is the sum of. */
  const overall = Math.round(
    interpolate(frame, [BEAT.action, BEAT.result - 8], [0, OVERALL], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  return (
    <SafeArea style={{ flexDirection: 'row', padding: '16px 20px 0', gap: 18 }}>
      {/* The verdict column, exactly as the screen stacks it: grade, score, the
          written summary, then how much of the call the rep spent talking. */}
      <div
        style={{
          width: 236,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          paddingBottom: cutAt(0.3),
        }}
      >
        <div style={{ opacity: columnIn }}>
          <OverallGauge score={overall} grade={GRADE} />
        </div>
        <p style={{ margin: 0, fontSize: 11.5, color: 'rgb(var(--text-muted))', textAlign: 'center' }}>
          {SUBTITLE}
        </p>
        <p
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.5,
            color: 'rgb(var(--text-secondary))',
            opacity: columnIn,
          }}
        >
          {SUMMARY}
        </p>
        {/* The quote, in the product's own success surface. `/report` sets a best
            and a worst moment side by side; one fits here, and praise that cites
            the exact sentence is the half that argues the step's claim. */}
        <div
          style={{
            opacity: columnIn,
            borderRadius: 'var(--radius-mkt-container)',
            border: '1px solid var(--color-success-border)',
            background: 'var(--color-success-surface)',
            padding: '10px 12px',
          }}
        >
          <p
            style={{
              margin: '0 0 5px',
              fontSize: 9.5,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              fontWeight: 600,
              color: 'var(--color-success-on)',
            }}
          >
            Best moment
          </p>
          <blockquote
            style={{
              margin: '0 0 5px',
              fontSize: 12,
              fontStyle: 'italic',
              lineHeight: 1.45,
              color: 'rgb(var(--text-secondary))',
            }}
          >
            “{BEST_MOMENT.quote}”
          </blockquote>
          <p style={{ margin: 0, fontSize: 11, color: 'var(--color-success-on)' }}>{BEST_MOMENT.why}</p>
        </div>

        <div style={{ opacity: columnIn, marginTop: 'auto' }}>
          <TalkRatioBar ratio={TALK_RATIO} />
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          paddingBottom: cutAt(1),
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: 10,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgb(var(--text-muted))',
          }}
        >
          Pillar breakdown
        </p>
        {PILLARS.map((p, i) => (
          <div
            key={p.key}
            style={{ opacity: rowAt(i), transform: `translateY(${(1 - rowAt(i)) * 8}px)` }}
          >
            <ScoreBar
              label={p.label}
              /* Unrounded on purpose — see `WarmthMeter` in `CallsScene`.
                 `ScoreBar` prints a rounded reading and fills to the exact
                 value, so the bar glides while the number still counts in
                 tenths. */
              score={scoreAt(i, p.score)}
              feedback={p.feedback}
            />
          </div>
        ))}
      </div>
    </SafeArea>
  );
}
