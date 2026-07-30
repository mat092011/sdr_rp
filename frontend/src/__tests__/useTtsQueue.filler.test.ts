import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTtsQueue } from '../features/train/useTtsQueue';
import { aiApi } from '../api/gateway';

// jsdom has no MediaSource, so the hook takes the blob-fallback path — which is exactly the
// transport-agnostic surface the filler machinery must work on.
vi.mock('../api/gateway', () => ({
  aiApi: {
    tts: vi.fn(),
    ttsFetch: vi.fn(),
  },
}));

const mockedTts = vi.mocked(aiApi.tts);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useTtsQueue filler slot', () => {
  let audio: HTMLAudioElement;
  let playSpy: ReturnType<typeof vi.fn>;
  let pauseSpy: ReturnType<typeof vi.fn>;
  let urlCounter = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    urlCounter = 0;
    audio = document.createElement('audio');
    playSpy = vi.fn(() => Promise.resolve());
    pauseSpy = vi.fn();
    Object.assign(audio, { play: playSpy, pause: pauseSpy });
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => `blob:real-${++urlCounter}`),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function renderQueue() {
    const audioRef = { current: audio };
    return renderHook(() => useTtsQueue(audioRef, { language: 'en' }));
  }

  it('plays the filler first, then hands over when the real slot becomes ready', async () => {
    const pending = deferred<Blob>();
    mockedTts.mockReturnValue(pending.promise as ReturnType<typeof aiApi.tts>);
    const { result } = renderQueue();

    act(() => {
      result.current.seedFiller('blob:filler');
      result.current.enqueue('First real sentence.');
    });
    expect(audio.src).toContain('blob:filler');
    expect(result.current.isPlaying).toBe(true);

    await act(async () => {
      pending.resolve(new Blob(['audio'], { type: 'audio/mpeg' }));
      await pending.promise;
    });

    // Real slot ready → filler interrupted, real slot plays.
    expect(pauseSpy).toHaveBeenCalled();
    expect(audio.src).toContain('blob:real-1');
    expect(result.current.isPlaying).toBe(true);
  });

  it('cancels the filler at the hard cap when no real audio arrived', async () => {
    vi.useFakeTimers();
    mockedTts.mockReturnValue(deferred<Blob>().promise as ReturnType<typeof aiApi.tts>);
    const { result } = renderQueue();

    act(() => {
      result.current.seedFiller('blob:filler');
      result.current.enqueue('Never resolves.');
    });
    expect(result.current.isPlaying).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(pauseSpy).toHaveBeenCalled();
    expect(result.current.isPlaying).toBe(false);
  });

  it('is a no-op when the queue is not empty', () => {
    mockedTts.mockReturnValue(deferred<Blob>().promise as ReturnType<typeof aiApi.tts>);
    const { result } = renderQueue();

    act(() => {
      result.current.enqueue('Real sentence first.');
      result.current.seedFiller('blob:filler');
    });
    // The (still-pending) real slot occupies index 0; the filler was rejected.
    expect(audio.src).toBe('');
  });

  it('skips a not-yet-started filler when the real slot is already ready', async () => {
    const pending = deferred<Blob>();
    mockedTts.mockReturnValue(pending.promise as ReturnType<typeof aiApi.tts>);
    const audioRef: { current: HTMLAudioElement | null } = { current: null };
    const { result } = renderHook(() => useTtsQueue(audioRef, { language: 'en' }));

    // No audio element yet → the filler is queued but cannot start.
    act(() => {
      result.current.seedFiller('blob:filler');
      result.current.enqueue('Real sentence.');
    });
    await act(async () => {
      pending.resolve(new Blob(['audio'], { type: 'audio/mpeg' }));
      await pending.promise;
    });

    audioRef.current = audio;
    await act(async () => {
      // Next ready transition triggers playback: real audio, never the stale filler.
      result.current.enqueue('Second sentence.');
      await Promise.resolve();
    });
    expect(audio.src).toContain('blob:real-1');
  });

  it('reset during a filler clears the cap timer and allows a fresh seed', () => {
    vi.useFakeTimers();
    mockedTts.mockReturnValue(deferred<Blob>().promise as ReturnType<typeof aiApi.tts>);
    const { result } = renderQueue();

    act(() => {
      result.current.seedFiller('blob:filler-a');
      result.current.reset();
    });
    expect(result.current.isPlaying).toBe(false);

    act(() => {
      result.current.seedFiller('blob:filler-b');
    });
    expect(audio.src).toContain('blob:filler-b');

    act(() => {
      vi.advanceTimersByTime(5000); // stale timer from the first filler must not throw
    });
  });
});
