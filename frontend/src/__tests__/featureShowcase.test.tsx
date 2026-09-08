import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { FeatureShowcase } from '../features/landing/components/FeatureShowcase';
import i18n from '../i18n';

/** jsdom does not run CSS animations; browser checks cover timing and clipping.
 * These tests cover the fill's completion event, selection and clock restart. */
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

function fill(button: HTMLElement) {
  return button.querySelector('.mkt-rail-fill')!;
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

    fireEvent.animationEnd(fill(current()), { animationName: RAIL_FILL });

    expect(current()).toHaveTextContent(short('report'));
  });

  it('wraps from the last step back to the first', () => {
    render(<FeatureShowcase />);

    fireEvent.click(segment('generate'));
    expect(current()).toHaveTextContent(short('generate'));

    fireEvent.animationEnd(fill(current()), { animationName: RAIL_FILL });

    expect(current()).toHaveTextContent(short('call'));
  });

  it('ignores animations that are not the fill', () => {
    // The label and the bar both animate inside the same button, and the copy's
    // fly-in bubbles through the section — an unguarded handler would advance the
    // deck on any of them, several times per step change.
    render(<FeatureShowcase />);

    fireEvent.animationEnd(fill(current()), { animationName: 'mkt-copy-fly-in' });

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

  it('restarts the fill when reselecting the current segment without losing focus', () => {
    render(<FeatureShowcase />);
    const button = current();
    const previousFill = fill(button);
    button.focus();

    fireEvent.click(button);

    expect(current()).toBe(button);
    expect(button).toHaveFocus();
    expect(fill(button)).not.toBe(previousFill);
    expect(previousFill).not.toBeInTheDocument();
    fireEvent.animationEnd(fill(button), { animationName: RAIL_FILL });
    expect(current()).toHaveTextContent(short('report'));
  });

  it('starts a fresh fill on a rail selection and continues cycling', () => {
    render(<FeatureShowcase />);
    const idleFill = fill(segment('research'));

    fireEvent.click(segment('research'));

    expect(fill(current())).not.toBe(idleFill);
    fireEvent.animationEnd(fill(current()), { animationName: RAIL_FILL });
    expect(current()).toHaveTextContent(short('generate'));
  });

  it('restarts on mode changes and cycles with focus still in the pill', () => {
    render(<FeatureShowcase />);
    const agent = screen.getByRole('button', {
      name: i18n.t('features.modes.agent', { ns: 'landing' }),
    });
    const idleFill = fill(segment('research'));
    agent.focus();
    fireEvent.click(agent);

    expect(current()).toHaveTextContent(short('research'));
    expect(fill(current())).not.toBe(idleFill);
    expect(agent).toHaveFocus();
    fireEvent.animationEnd(fill(current()), { animationName: RAIL_FILL });
    expect(current()).toHaveTextContent(short('generate'));
  });

  it('ignores completion events from inactive segments and removed fills', () => {
    render(<FeatureShowcase />);
    const previousFill = fill(current());
    fireEvent.click(segment('research'));

    fireEvent.animationEnd(previousFill, { animationName: RAIL_FILL });
    fireEvent.animationEnd(fill(segment('report')), { animationName: RAIL_FILL });

    expect(current()).toHaveTextContent(short('research'));
  });
});
