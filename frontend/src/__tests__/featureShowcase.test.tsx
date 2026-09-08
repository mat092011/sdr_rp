import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { FeatureShowcase } from '../features/landing/components/FeatureShowcase';
import i18n from '../i18n';

/**
 * The showcase's autoplay has no timer in it. The rail's active segment fills
 * over `--mkt-rail-dwell` and the deck advances on that animation's `animationend`
 * — the bar IS the clock, which is what keeps the progress you watch and the
 * moment it fires from drifting apart, and what makes every pause a line of CSS.
 *
 * That design is worth a test precisely because it is invisible from the source of
 * either file alone: `landing.css` owns the duration and the three pauses,
 * `FeatureShowcase.tsx` owns the advance, and the contract between them is one
 * animation NAME. A rename on either side breaks the carousel silently — nothing
 * throws, the deck simply stops moving — and this is the thing that would catch it.
 *
 * jsdom runs no animations, so the event is dispatched by hand. That is not a
 * weaker test than a real one: what is being checked is the wiring, and the
 * browser's own contribution — that a finished CSS animation fires `animationend`
 * on its element — is not ours to verify.
 */
const RAIL_FILL = 'mkt-rail-fill';

const title = (key: string) => i18n.t(`features.steps.${key}.title`, { ns: 'landing' });
const short = (key: string) => i18n.t(`features.steps.${key}.short`, { ns: 'landing' });

/** The rail button for a step, found the way a screen reader would find it. */
function segment(key: string) {
  return screen.getByRole('button', {
    name: i18n.t('features.nav.goTo', { ns: 'landing', name: title(key) }),
  });
}

function current() {
  return screen.getByRole('button', { current: 'step' });
}

describe('FeatureShowcase', () => {
  it('renders one rail segment per step, the first one current', () => {
    render(<FeatureShowcase />);

    for (const key of ['call', 'report', 'research', 'generate']) {
      expect(segment(key)).toBeInTheDocument();
    }
    expect(current()).toHaveTextContent(short('call'));
  });

  it('advances one step when the rail fill finishes', () => {
    render(<FeatureShowcase />);

    fireEvent.animationEnd(current(), { animationName: RAIL_FILL });

    expect(current()).toHaveTextContent(short('report'));
  });

  it('wraps from the last step back to the first', () => {
    render(<FeatureShowcase />);

    fireEvent.click(segment('generate'));
    expect(current()).toHaveTextContent(short('generate'));

    fireEvent.animationEnd(current(), { animationName: RAIL_FILL });

    expect(current()).toHaveTextContent(short('call'));
  });

  it('ignores animations that are not the fill', () => {
    // The label and the bar both animate inside the same button, and the copy's
    // fly-in bubbles through the section — an unguarded handler would advance the
    // deck on any of them, several times per step change.
    render(<FeatureShowcase />);

    fireEvent.animationEnd(current(), { animationName: 'mkt-copy-fly-in' });

    expect(current()).toHaveTextContent(short('call'));
  });

  it('jumps to the step a segment names, and its mode with it', () => {
    render(<FeatureShowcase />);

    fireEvent.click(segment('research'));

    expect(current()).toHaveTextContent(short('research'));
    // Research is an Agent step, so the pill has to have followed the jump.
    expect(
      screen.getByRole('button', { name: i18n.t('features.modes.agent', { ns: 'landing' }) }),
    ).toHaveAttribute('data-pressed');
  });
});
