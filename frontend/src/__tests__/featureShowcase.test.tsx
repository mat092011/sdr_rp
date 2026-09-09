import { describe, it, expect, vi, afterEach } from 'vitest';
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

/**
 * The scenes follow the card that is in front.
 *
 * The section has no timer — the rail's fill is the clock — so the video has
 * nothing to agree with: it follows `step`, the same state the deck follows.
 * That is what makes drift impossible rather than unlikely, and it is invisible
 * from either file alone, which is why it is pinned here.
 *
 * jsdom ships no media pipeline; `test-setup.ts` stubs `play`/`pause` and says
 * why. Spying on those stubs is the whole of what can be checked in a DOM with no
 * decoder, and it is the right half: whether a browser then renders frames is the
 * browser's contribution, not ours.
 */
describe('FeatureShowcase scenes', () => {
  afterEach(() => vi.restoreAllMocks());

  function media() {
    return Array.from(document.querySelectorAll('video'));
  }

  it('gives the front card an mp4 first, a webm fallback and a poster', () => {
    render(<FeatureShowcase />);

    const els = media();
    /* ONE, not four. Four elements holding 1600 × 954 streams exhaust the
       browser's decoder budget — `FeatureVideo` carries the measurement — so the
       other three cards are their poster until they reach the front. */
    expect(els).toHaveLength(1);

    const types = Array.from(els[0].querySelectorAll('source')).map((s) => s.getAttribute('type'));
    /* MP4 first: H.264 is hardware-decoded almost everywhere, and this deck's
       failure mode was a decode error, not a byte budget. */
    expect(types).toEqual(['video/mp4', 'video/webm']);
    expect(els[0].getAttribute('poster')).toMatch(/-poster\.webp$/);
    /* Properties, not attributes: React sets `muted` on the element rather than
       reflecting it into markup, and an autoplaying card that is not muted is
       one a browser will refuse to start. */
    expect(els[0].muted).toBe(true);
    expect(els[0].playsInline).toBe(true);
  });

  it('shows the other three cards as posters', () => {
    render(<FeatureShowcase />);

    const posters = Array.from(document.querySelectorAll('img.mkt-mock-video'));
    expect(posters).toHaveLength(3);
    for (const img of posters) {
      expect(img.getAttribute('src')).toMatch(/-poster\.webp$/);
    }
  });

  it('plays whichever card is in front', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    render(<FeatureShowcase />);

    play.mockClear();
    fireEvent.click(segment('research'));

    // The one live element is the front card's, so playing it is playing that step.
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.instances[0]).toBe(media()[0]);
    expect(media()[0].getAttribute('poster')).toContain('cta-research');
  });

  it('rewinds a loaded card so the scene and the rail start together', () => {
    render(<FeatureShowcase />);

    const v = media()[0];
    // jsdom leaves `readyState` at 0; the guard in the hook only seeks a loaded
    // element, because seeking one that has no pipeline is what Chrome answers
    // with PIPELINE_ERROR_DECODE. Report metadata so the seek is allowed.
    Object.defineProperty(v, 'readyState', { value: 1, configurable: true });
    v.currentTime = 2.5;

    fireEvent.click(segment('report'));

    expect(media()[0].currentTime).toBe(0);
  });
});
