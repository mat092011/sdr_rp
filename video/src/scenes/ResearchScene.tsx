import { useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';

import { SignalCard } from '../../../frontend/src/features/research/SignalCard';
import { BEAT, cutAt } from '../timing';
import { SafeArea } from '../SafeArea';
import { ACCOUNT, SIGNALS } from '../fixtures/research';

/**
 * Signals found for one account, arriving ranked.
 *
 * THE STORY IS THE RANKING, not the finding. Anyone can list company news; the
 * claim this step makes is that the list is ordered by whether the person you are
 * writing to could act on it. So the form is filled first — a role and an
 * industry, which is what the ordering is against — and only then do the cards
 * land, strongest first. The funding round arrives second on purpose: it is the
 * bigger headline and the smaller lever, and a demo where the obvious item wins
 * would be showing a news feed.
 *
 * `SignalCard` is the product's own component. Everything on it — the strength
 * badge's colour, the "grounded" pill, the framework label — is read from the
 * fixture through the app's own `STRENGTH_STYLES` and i18n, so nothing here can
 * quietly disagree with the screen it is a picture of.
 */
export function ResearchScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const fieldsIn = interpolate(frame, [BEAT.action, BEAT.action + 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <SafeArea style={{ padding: '14px 20px 0', gap: 9, paddingBottom: cutAt(0.85) }}>
      {/* ONE ROW, NOT TWO STACKED FIELDS. The form is context, not the story, and
          as a two-line block it cost 100px of a 392px band — enough that the
          second signal card fell past the fold and the "ranked list" was a list
          of one. Compressed, two whole cards fit and the third is cut, which is
          the right thing for a ranking to do at the edge of a frame. */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
        <Field label="Target role" value={ACCOUNT.role} filled={fieldsIn} />
        <Field label="Industry" value={ACCOUNT.industry} filled={fieldsIn} />
      </div>

      <p
        style={{
          margin: 0,
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: 'rgb(var(--text-muted))',
        }}
      >
        Signals · ranked for this role
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {SIGNALS.map((signal, i) => {
          /* Each card springs in one after another, the last landing before the
             result beat so the ranked list is still for the final second. */
          const at = BEAT.response - 12 + i * 9;
          const s = spring({ frame: frame - at, fps, config: { damping: 200 }, durationInFrames: 14 });
          return (
            <div
              key={signal.id}
              style={{ opacity: s, transform: `translateY(${(1 - s) * 14}px)` }}
            >
              {/* `onUse` is what makes the card show its "Use in Generate"
                  button, which is the affordance the real screen leads with —
                  research exists to be handed to the next step, and a signal
                  card without that button is a news item. Inert here for the
                  same reason the phone's controls are: the picture has to be of
                  the whole screen. */}
              <SignalCard signal={signal} onUse={() => {}} />
            </div>
          );
        })}
      </div>
    </SafeArea>
  );
}

/** The two inputs the ranking is against, drawn with the app's input tokens. */
function Field({ label, value, filled }: { label: string; value: string; filled: number }) {
  const shown = value.slice(0, Math.floor(filled * value.length));
  return (
    <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span
        style={{
          fontSize: 10,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'rgb(var(--text-muted))',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          padding: '6px 10px',
          borderRadius: 'var(--radius-control, 10px)',
          background: 'rgb(var(--surface-input))',
          border: '1px solid rgb(var(--brand-rgb) / 0.18)',
          fontSize: 13,
          color: 'rgb(var(--text-primary))',
          minHeight: 30,
        }}
      >
        {shown}
        {filled > 0 && filled < 1 ? <span style={{ opacity: 0.5 }}>|</span> : null}
      </span>
    </label>
  );
}
