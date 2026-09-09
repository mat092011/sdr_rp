import { Fragment } from 'react';
import { useCurrentFrame, interpolate } from 'remotion';

import { BEAT, cutAt } from '../timing';
import { SafeArea } from '../SafeArea';
import { PROSPECT, TOUCH, SUBJECT, BODY, CITED, NEXT_TOUCHES } from '../fixtures/generate';

/**
 * A five-email sequence writing itself, from the account the card before it
 * researched.
 *
 * THE STORY IS THE UNDERLINE. An email typing out is a party trick; what this step
 * claims is that the sentences come from that account's own evidence, and the only
 * way to show it is to mark the two phrases that came from a signal — after the
 * text has landed, so the reader watches the claim being made and then being
 * sourced. "2 signals cited" is the same fact counted; the marks are it made
 * visible.
 *
 * REBUILT AGAINST THE REAL SCREEN. The first version showed one email over a rail
 * of five dots, which is a diagram of a sequence rather than the thing `/generate`
 * puts on the page: a "5-Email Sequence" heading with a Preload action, then one
 * card per touch — an `Email n` badge, the touch's type, the day it lands, a Copy
 * button, a bold subject, the body. The touches after the first are the second
 * half of the feature, and leaving them out is why the card had a third of its
 * height empty.
 *
 * WHY THIS ONE IS AUTHORED AND THE OTHER THREE MOUNT COMPONENTS. `SequencePreview`
 * draws exactly this list — and owns its own open/closed state, a clipboard write
 * and an Outreach import URL built from the prospect's email. Driving it frame by
 * frame would mean reaching past its props into its state. The type scale, the
 * tokens and the card recipe here are the app's; the composition is this file's,
 * which is what a composition layer is for.
 */
export function GenerateScene() {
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

  return (
    <SafeArea style={{ padding: '14px 20px 0', gap: 9, paddingBottom: cutAt(0.85) }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontWeight: 700, fontSize: 15, color: 'rgb(var(--text-primary))' }}>
          5-Email Sequence
        </span>
        <span style={{ fontSize: 11.5, color: 'rgb(var(--text-muted))', marginRight: 'auto' }}>
          {PROSPECT.name} · {PROSPECT.title}, {PROSPECT.company}
        </span>
        <span
          style={{
            padding: '5px 12px',
            borderRadius: 'var(--radius-control, 10px)',
            fontSize: 11.5,
            fontWeight: 600,
            color: '#fff',
            background: 'var(--brand-gradient)',
            whiteSpace: 'nowrap',
          }}
        >
          Preload in Outreach
        </span>
      </div>

      {/* Touch one, open. */}
      <div
        style={{
          borderRadius: 'var(--radius-mkt-container)',
          border: '1px solid var(--color-mkt-hairline)',
          padding: '9px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
        }}
      >
        <TouchHead n={TOUCH.n} type={TOUCH.type} day={TOUCH.day} copy />
        <p style={{ margin: 0, fontWeight: 600, fontSize: 13.5, color: 'rgb(var(--text-primary))' }}>
          {SUBJECT}
        </p>
        <div
          style={{
            fontSize: 13,
            lineHeight: 1.5,
            color: 'rgb(var(--text-secondary))',
            whiteSpace: 'pre-wrap',
          }}
        >
          <Typed text={BODY.slice(0, typed)} cited={CITED} marked={marked} />
          {typed < BODY.length ? <Caret /> : null}
        </div>
      </div>

      {/* The touches after it, closed — the object the single email is a preview of. */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: restIn }}>
        {NEXT_TOUCHES.map((t) => (
          <div
            key={t.n}
            style={{
              borderRadius: 'var(--radius-mkt-container)',
              border: '1px solid var(--color-mkt-hairline)',
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minWidth: 0,
            }}
          >
            <TouchHead n={t.n} type={t.type} day={t.day} />
            <span
              style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: 12.5,
                color: 'rgb(var(--text-secondary))',
              }}
            >
              {t.subject}
            </span>
          </div>
        ))}
      </div>

      <span
        style={{
          alignSelf: 'flex-start',
          padding: '3px 9px',
          borderRadius: 999,
          fontSize: 11.5,
          fontWeight: 500,
          background: 'var(--color-success-surface)',
          border: '1px solid var(--color-success-border)',
          color: 'var(--color-success-on)',
          opacity: restIn,
        }}
      >
        {CITED.length} signals cited
      </span>
    </SafeArea>
  );
}

/** `Email n` · type · day, with the Copy affordance the open touch carries. */
function TouchHead({ n, type, day, copy }: { n: number; type: string; day: string; copy?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexShrink: 0,
        width: copy ? '100%' : undefined,
      }}
    >
      <span
        style={{
          padding: '2px 8px',
          borderRadius: 6,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgb(var(--brand-rgb) / 0.12)',
          color: 'rgb(var(--brand-rgb))',
        }}
      >
        Email {n}
      </span>
      <span style={{ fontSize: 12, color: 'rgb(var(--brand-rgb))' }}>{type}</span>
      <span style={{ fontSize: 11.5, color: 'rgb(var(--text-muted))' }}>· {day}</span>
      {copy && (
        <span
          style={{
            marginLeft: 'auto',
            padding: '3px 10px',
            borderRadius: 8,
            fontSize: 11,
            color: 'rgb(var(--text-muted))',
            background: 'rgb(var(--brand-rgb) / 0.08)',
            border: '1px solid rgb(var(--brand-rgb) / 0.2)',
          }}
        >
          Copy
        </span>
      )}
    </div>
  );
}

/**
 * The body, with the sourced phrases marked once they have all arrived.
 *
 * The mark is drawn in the success tone rather than the brand's, because it is the
 * same claim the research card graded those signals with — "this came from
 * something we verified" — and reusing that colour is what makes the two cards
 * read as one story.
 */
function Typed({ text, cited, marked }: { text: string; cited: string[]; marked: number }) {
  if (marked === 0) return <>{text}</>;

  const pattern = new RegExp(`(${cited.map(escapeRe).join('|')})`, 'g');
  return (
    <>
      {text.split(pattern).map((part, i) =>
        cited.includes(part) ? (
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
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Caret() {
  return (
    <span
      style={{
        display: 'inline-block',
        width: 2,
        height: '1em',
        marginLeft: 2,
        verticalAlign: 'text-bottom',
        background: 'rgb(var(--text-muted))',
      }}
    />
  );
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
