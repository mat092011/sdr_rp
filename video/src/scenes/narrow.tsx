import { useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';

import { TranscriptPanel } from '../../../frontend/src/features/train/components/TranscriptPanel';
import { WarmthMeter } from '../../../frontend/src/features/train/components/WarmthMeter';
import { OverallGauge } from '../../../frontend/src/features/report/components/OverallGauge';
import { ScoreBar } from '../../../frontend/src/features/report/components/ScoreBar';
import { SignalCard } from '../../../frontend/src/features/research/SignalCard';
import type { TranscriptTurn } from '../../../frontend/src/types';
import { BEAT } from '../timing';
import { TURNS, REP_REPLY, PROSPECT_REPLY, WARMTH_FROM, WARMTH_TO, PERSONA } from '../fixtures/calls';
import { GRADE, OVERALL, SUMMARY, PILLARS } from '../fixtures/report';
import { SIGNALS } from '../fixtures/research';
import { TOUCH, SUBJECT, BODY, CITED, NEXT_TOUCHES } from '../fixtures/generate';

/**
 * The four scenes again, for a card about 414 pixels wide.
 *
 * NOT A CROP AND NOT A SCALE. The wide cut is composed for 800 × 477; on a phone
 * the card gives roughly 414 × 290, and fitting one into the other scales the app's
 * 13px interface type down to about 5.5px. Measured on a 390 × 844 screen — it is
 * the ratio of two widths, and no codec or pixel density touches it.
 *
 * So each story is told again with less in the frame. The rule for what survives
 * is the same one that chose the beat structure: keep the thing the step is
 * claiming and drop the context that supports it. The call keeps the meter and two
 * lines and loses the handset; the report keeps the grade and the two bars that
 * disagree with each other; research keeps one ranked signal; generate keeps the
 * sentence with the evidence marked in it. Everything dropped is on the wide cut,
 * which is what a visitor on a laptop sees.
 *
 * The components are still the product's own — that has not changed and is the
 * point of the pipeline. What changes is how many of them fit.
 */

/** A phone-sized frame. No safe band: this card is not cropped by the fold. */
function NarrowFrame({ children, gap = 8 }: { children: React.ReactNode; gap?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        gap,
        padding: '10px 12px',
      }}
    >
      {children}
    </div>
  );
}

export function CallsNarrow() {
  const frame = useCurrentFrame();

  const typed = Math.floor(
    interpolate(frame, [BEAT.action, BEAT.response], [0, REP_REPLY.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const answering = frame >= BEAT.result - 12;

  /* Keep the latest objection and the exchange that moves the meter. Three
     complete bubbles fit the mobile frame without cutting an older reply. */
  const transcript: TranscriptTurn[] = [
    ...TURNS.slice(-1),
    ...(typed > 0 ? [{ role: 'rep' as const, content: REP_REPLY.slice(0, typed), timestamp: 3 }] : []),
    ...(answering ? [{ role: 'prospect' as const, content: PROSPECT_REPLY, timestamp: 4 }] : []),
  ];

  const warmth = interpolate(frame, [BEAT.result - 8, BEAT.hold - 6], [WARMTH_FROM, WARMTH_TO], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <NarrowFrame gap={6}>
      {/* Unrounded — see `CallsScene`. */}
      <WarmthMeter score={warmth} />
      <div className="video-calls-transcript" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <TranscriptPanel transcript={transcript} prospectName={PERSONA.name} />
      </div>
    </NarrowFrame>
  );
}

export function ReportNarrow() {
  const frame = useCurrentFrame();

  const scoreAt = (i: number, target: number) =>
    interpolate(frame, [BEAT.action + i * 8, BEAT.result - 8], [0, target], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  /* The screen is there from the first frame and its values arrive — the wide
     cut's note has the reason. Gated on the result beat, this card was blank
     above the first bar for most of its four seconds. */
  const gradeIn = interpolate(frame, [BEAT.start, BEAT.action + 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const overall = Math.round(
    interpolate(frame, [BEAT.action, BEAT.result - 8], [0, OVERALL], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  /* The two that disagree — the best score and the worst — with the sentence that
     explains the worst. A middling third would be the row a reader skips. */
  const shown = [PILLARS[0], PILLARS[1]];

  return (
    <NarrowFrame gap={7}>
      {/* GAUGE AND VERDICT IN ONE ROW, which is how `/report` sets them and what
          stops the top of a 380px card being a narrow column with half the width
          empty beside it.

          NO `transform: scale` HERE, and the first version's bug is the reason: a
          transform does not change the box a sibling is laid out against, so a
          gauge shrunk to 0.62 inside a 56px shell kept its full 110px of layout
          and painted straight over the first score bar. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, opacity: gradeIn }}>
        <div className="video-report-gauge">
          <OverallGauge score={overall} grade={GRADE} />
        </div>
        <p
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.45,
            color: 'rgb(var(--text-secondary))',
          }}
        >
          {SUMMARY}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {shown.map((p, i) => (
          <ScoreBar
            key={p.key}
            label={p.label}
            /* Unrounded — see `CallsScene`. */
            score={scoreAt(i, p.score)}
            /* The worst bar keeps its paragraph: a red bar with no sentence under
               it is a scorecard, and the step's claim is a coach. */
            feedback={p.key === 'qualification' ? p.feedback : ''}
          />
        ))}
      </div>
    </NarrowFrame>
  );
}

export function ResearchNarrow() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - BEAT.response + 14, fps, config: { damping: 200 }, durationInFrames: 14 });

  return (
    <NarrowFrame gap={6}>
      <p
        style={{
          margin: 0,
          fontSize: 9.5,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'rgb(var(--text-muted))',
        }}
      >
        Signals · ranked for VP Sales
      </p>
      {/* One card, whole. Two half-cards would show the ranking and lose the
          thing being ranked. */}
      <div style={{ opacity: s, transform: `translateY(${(1 - s) * 10}px)` }}>
        <SignalCard signal={SIGNALS[0]} onUse={() => {}} />
      </div>
    </NarrowFrame>
  );
}

export function GenerateNarrow() {
  const frame = useCurrentFrame();

  const typed = Math.floor(
    interpolate(frame, [BEAT.action, BEAT.result - 14], [0, BODY.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const marked = interpolate(frame, [BEAT.result - 6, BEAT.result + 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const restIn = interpolate(frame, [BEAT.result + 4, BEAT.hold], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  /* The paragraph carrying both marked phrases, not the whole email: on a card
     this size the greeting and the close are lines that say nothing. */
  const para = BODY.split('\n\n')[1] ?? BODY;
  const shown = para.slice(0, Math.max(0, typed - (BODY.indexOf(para) || 0)));
  const pattern = new RegExp(`(${CITED.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');

  return (
    <NarrowFrame gap={7}>
      <div
        style={{
          border: '1px solid var(--color-mkt-hairline)',
          borderRadius: 'var(--radius-mkt-container)',
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span
            style={{
              padding: '2px 7px',
              borderRadius: 6,
              fontSize: 10,
              fontWeight: 600,
              background: 'rgb(var(--brand-rgb) / 0.12)',
              color: 'rgb(var(--brand-rgb))',
            }}
          >
            Email {TOUCH.n}
          </span>
          <span style={{ fontSize: 11, color: 'rgb(var(--brand-rgb))' }}>{TOUCH.type}</span>
          <span style={{ fontSize: 10.5, color: 'rgb(var(--text-muted))' }}>· {TOUCH.day}</span>
        </div>
        <p style={{ margin: 0, fontWeight: 600, fontSize: 12.5, color: 'rgb(var(--text-primary))' }}>
          {SUBJECT}
        </p>
        <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.4, color: 'rgb(var(--text-secondary))' }}>
          {marked === 0
            ? shown
            : shown.split(pattern).map((part, i) =>
                CITED.includes(part) ? (
                  <span
                    key={i}
                    style={{
                      background: 'var(--color-success-surface)',
                      borderBottom: '2px solid var(--color-success-border)',
                      borderRadius: 3,
                      padding: '0 2px',
                      opacity: marked,
                    }}
                  >
                    {part}
                  </span>
                ) : (
                  <span key={i}>{part}</span>
                ),
              )}
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, opacity: restIn }}>
        <span
          style={{
            fontSize: 9.5,
            fontWeight: 600,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'rgb(var(--text-muted))',
          }}
        >
          Next in sequence
        </span>
        {NEXT_TOUCHES.map((touch) => (
          <div
            key={touch.n}
            style={{
              border: '1px solid var(--color-mkt-hairline)',
              borderRadius: 9,
              padding: '6px 8px',
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              gap: '2px 7px',
              minWidth: 0,
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 600, color: 'rgb(var(--brand-rgb))' }}>
              Email {touch.n}
            </span>
            <span style={{ fontSize: 10, color: 'rgb(var(--text-muted))' }}>
              {touch.type} · {touch.day}
            </span>
            <span
              style={{
                gridColumn: '1 / -1',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: 10.5,
                color: 'rgb(var(--text-secondary))',
              }}
            >
              {touch.subject}
            </span>
          </div>
        ))}
      </div>
      <span
        style={{
          alignSelf: 'flex-start',
          padding: '2px 8px',
          borderRadius: 999,
          fontSize: 10.5,
          fontWeight: 500,
          background: 'var(--color-success-surface)',
          border: '1px solid var(--color-success-border)',
          color: 'var(--color-success-on)',
          opacity: restIn,
        }}
      >
        {CITED.length} signals cited
      </span>
    </NarrowFrame>
  );
}
