import { useCurrentFrame, useVideoConfig, interpolate } from 'remotion';

import { PhoneFrame } from '../../../frontend/src/features/train/components/PhoneFrame';
import { TranscriptPanel } from '../../../frontend/src/features/train/components/TranscriptPanel';
import { WarmthMeter } from '../../../frontend/src/features/train/components/WarmthMeter';
import type { TranscriptTurn } from '../../../frontend/src/types';
import { BEAT, FROZEN_NOW, cutAt } from '../timing';
import { SafeArea } from '../SafeArea';
import {
  PERSONA,
  CALL_TYPE_LABEL,
  ELAPSED_AT_START_S,
  TURNS,
  REP_REPLY,
  PROSPECT_REPLY,
  WARMTH_FROM,
  WARMTH_TO,
} from '../fixtures/calls';

/**
 * A live call, and the one thing on screen that answers in real time.
 *
 * THE STORY IS THE METER, not the transcript. Two lines of an exchange are on
 * screen before anything moves; the rep types one question; the prospect answers;
 * the meter crosses 7 and turns green. That crossing is the proof the feature
 * works — the copy beside the card promises a buyer who objects and changes their
 * mind, and a number that moves because of a question is that promise, legible in
 * a second.
 *
 * ALL THREE OBJECTS ARE THE PRODUCT'S OWN. `PhoneFrame`, `WarmthMeter` and
 * `TranscriptPanel` are imported from `frontend/src` and handed props; the first
 * draft of this file drew its own handset out of daisyUI classes and got the
 * screen's text colour wrong the moment the theme was fixed, which is the whole
 * argument for not drawing one. `PrimitivesPage` mounts `PhoneFrame` the same way
 * with the same shape of persona — this is that pattern, not a new one.
 */
export function CallsScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  /* The rep's question types out over the action beat. Characters rather than a
     fade, because what is being shown is someone speaking — the words have to
     arrive in the order they are said. */
  const typed = Math.floor(
    interpolate(frame, [BEAT.action, BEAT.response], [0, REP_REPLY.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  /* The prospect's answer lands whole, the way a heard sentence does. */
  const answering = frame >= BEAT.result - 12;

  const transcript: TranscriptTurn[] = [
    ...TURNS,
    ...(typed > 0 ? [{ role: 'rep' as const, content: REP_REPLY.slice(0, typed), timestamp: 3 }] : []),
    ...(answering ? [{ role: 'prospect' as const, content: PROSPECT_REPLY, timestamp: 4 }] : []),
  ];

  /* The meter follows the answer rather than the clock: it starts moving once the
     prospect has spoken and settles before the hold, so the last half-second is a
     still reading and not a number still counting. */
  const warmth = interpolate(frame, [BEAT.result - 8, BEAT.hold - 6], [WARMTH_FROM, WARMTH_TO], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  /* `CallTimer` inside `PhoneFrame` reads `Date.now()` on mount and subtracts
     `startedAt`. `Stage` pins the clock to `FROZEN_NOW`, so handing it a start
     time that walks backwards one frame at a time is what makes the handset's
     timer advance in step with the render instead of with the wall. */
  const startedAt = FROZEN_NOW - (ELAPSED_AT_START_S + frame / fps) * 1000;

  return (
    <SafeArea style={{ flexDirection: 'row', gap: 18, padding: '16px 18px 0', alignItems: 'stretch' }}>
      {/* 10.5rem, not the deck card's old 11.75. `.nb-phone` makes the handset
          2.117 × its own width, so the default width put the Mute/End controls
          at y≈410 in a band that ends at 392 — the two buttons that say this is a
          live call were being cut off by the fold. */}
      {/* The handset sits over the shallow end of the cut — 9px at the very left,
          about 30 by the time the frame reaches its right edge — so it takes the
          full height and loses only its own bottom rim. */}
      <div style={{ flexShrink: 0, paddingBottom: cutAt(0.3), ['--nb-phone-w' as string]: '12rem' }}>
        <PhoneFrame
          persona={PERSONA}
          callTypeLabel={CALL_TYPE_LABEL}
          connection="live"
          startedAt={startedAt}
          compact
          speaking={answering && frame < BEAT.hold}
          // Inert, and for the reason the workbench gives beside its own copy of
          // this call: the controls are half of what the phone is, and a picture
          // without them is a picture of four fifths of the screen.
          onToggleMute={() => {}}
          onEndCall={() => {}}
        />
      </div>

      {/* The transcript is the right-hand column, which is the deep end: it stops
          about 90px short so the last bubble is not cut in half. */}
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
        {/* Unrounded on purpose. `WarmthMeter` rounds the reading it prints and
            keeps the fill continuous; handing it a value already snapped to a
            tenth would put the steps back, and fourteen tenths over
            twenty-three frames is a step you can see. */}
        <WarmthMeter score={warmth} />
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 'var(--radius-mkt-container)',
            border: '1px solid var(--color-mkt-hairline)',
            overflow: 'hidden',
          }}
        >
          <p
            style={{
              fontSize: 10,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: 'rgb(var(--text-muted))',
              padding: '8px 12px 0',
              margin: 0,
            }}
          >
            Live transcript
          </p>
          {/* BUBBLES, WHICH IS WHAT THE PRODUCT DRAWS. `captions` is the other
              variant `TranscriptPanel` ships and it was the wrong one to pick: the
              call screen renders the exchange as chat bubbles — rep in the brand
              gradient, prospect in glass — and a demo that shows the caption form
              is a picture of a screen the user does not have. */}
          <TranscriptPanel transcript={transcript} prospectName={PERSONA.name} />
        </div>
      </div>
    </SafeArea>
  );
}
