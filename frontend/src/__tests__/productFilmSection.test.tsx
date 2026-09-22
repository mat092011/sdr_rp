import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductFilmSection } from '../features/landing/components/ProductFilmSection';
import i18n from '../i18n';

let top = 500;
let nearby: IntersectionObserverCallback;
let scrollFrame: FrameRequestCallback | undefined;
const play = vi.fn<() => Promise<void>>();
const pause = vi.fn();
const label = (key: string) => i18n.t(`film.${key}`, { ns: 'landing' });

function scrollToSection(nextTop: number) {
  top = nextTop;
  act(() => { fireEvent.scroll(window); scrollFrame?.(0); });
}
function prepare() {
  act(() => nearby([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
}

beforeEach(() => {
  top = 500;
  scrollFrame = undefined;
  play.mockReset().mockResolvedValue();
  pause.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { nearby = callback; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { scrollFrame = callback; return 1; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top, bottom: top + 1500 } as DOMRect));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(700);
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('ProductFilmSection playback', () => {
  it('prepares near the viewport, plays only while pinned, and restarts on re-entry', () => {
    const { container } = render(<ProductFilmSection />);
    const video = container.querySelector('video')!;
    expect(video).not.toHaveAttribute('src');
    expect(video).not.toHaveAttribute('controls');
    expect(video.muted).toBe(true);
    prepare();
    expect(video).toHaveAttribute('src', '/features/overview.mp4');
    expect(play).not.toHaveBeenCalled();
    scrollToSection(0);
    expect(play).toHaveBeenCalledTimes(1);
    pause.mockClear();
    scrollToSection(-900);
    expect(pause).toHaveBeenCalled();
    video.currentTime = 12;
    scrollToSection(-100);
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(2);
  });
  it('enables sound from the beginning, then mutes without seeking', () => {
    const { container } = render(<ProductFilmSection />);
    prepare(); scrollToSection(0);
    const video = container.querySelector('video')!;
    video.currentTime = 8;
    fireEvent.click(screen.getByRole('button', { name: label('unmute') }));
    expect(video.muted).toBe(false);
    expect(video.currentTime).toBe(0);
    video.currentTime = 3;
    fireEvent.click(screen.getByRole('button', { name: label('mute') }));
    expect(video.muted).toBe(true);
    expect(video.currentTime).toBe(3);
  });
  it('pauses a hidden tab and does not resume it after the section has left', () => {
    render(<ProductFilmSection />);
    prepare(); scrollToSection(0);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    pause.mockClear();
    fireEvent(document, new Event('visibilitychange'));
    expect(pause).toHaveBeenCalled();
    scrollToSection(-900);
    play.mockClear();
    visibility.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    expect(play).not.toHaveBeenCalled();
  });
  it('keeps the poster for reduced motion until the sound button is activated', () => {
    const original = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ ...original(query), matches: true }));
    render(<ProductFilmSection />);
    prepare(); scrollToSection(0);
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: label('unmute') }));
    expect(play).toHaveBeenCalled();
  });
  it('exposes the free-demo target only once the outro button is fully visible', () => {
    const { container } = render(<ProductFilmSection />);
    prepare(); scrollToSection(0);
    const video = container.querySelector('video')!;
    expect(screen.queryByRole('link', { name: i18n.t('actions.tryFree', { ns: 'common' }) })).toBeNull();
    video.currentTime = 17.4;
    fireEvent(video, new Event('timeupdate'));
    expect(screen.getByRole('link', { name: i18n.t('actions.tryFree', { ns: 'common' }) })).toHaveAttribute('href', '/demo');
    video.currentTime = 0;
    fireEvent(video, new Event('seeked'));
    expect(screen.queryByRole('link', { name: i18n.t('actions.tryFree', { ns: 'common' }) })).toBeNull();
  });
  it('stops a delayed play request that resolves after scrolling away', async () => {
    let resolvePlay!: () => void;
    play.mockImplementationOnce(() => new Promise<void>(resolve => { resolvePlay = resolve; }));
    render(<ProductFilmSection />);
    prepare(); scrollToSection(0); scrollToSection(-900);
    pause.mockClear();
    await act(async () => { resolvePlay(); });
    expect(pause).toHaveBeenCalled();
  });
});
