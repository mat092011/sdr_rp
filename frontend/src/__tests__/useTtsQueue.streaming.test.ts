import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTtsQueue } from '../features/train/useTtsQueue';
import { aiApi } from '../api/gateway';

// The streaming (Phase C) path: /ai/tts/stream PCM responses play through the Web-Audio scheduler;
// audio/mpeg fallback responses and the one-shot legacy retry stay on the <audio>-element path.

vi.mock('../api/gateway', () => ({
  aiApi: {
    tts: vi.fn(),
    ttsFetch: vi.fn(),
    ttsStream: vi.fn(),
  },
}));

const mockedTts = vi.mocked(aiApi.tts);
const mockedTtsStream = vi.mocked(aiApi.ttsStream);

// ── Fake Web-Audio (global stub — the hook constructs its own PcmPlayer) ────────────────────────

class FakeSourceNode {
  buffer: { duration: number } | null = null;
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stopped = false;
  constructor(private readonly ctx: FakeAudioContext) {}
  connect() {}
  disconnect() {}
  start(at: number) {
    this.startedAt = at;
    this.ctx.started.push(this);
  }
  stop() {
    this.stopped = true;
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 0;
  destination = {};
  started: FakeSourceNode[] = [];
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createBuffer(_channels: number, length: number, sampleRate: number) {
    return { duration: length / sampleRate, copyToChannel: () => {} };
  }
  createBufferSource() {
    return new FakeSourceNode(this);
  }
  resume() {
    return Promise.resolve();
  }
  close() {
    return Promise.resolve();
  }
}

// ── Controllable streaming Response ─────────────────────────────────────────────────────────────

function pcmStreamingResponse() {
  const pending: Array<{ done: boolean; value?: Uint8Array }> = [];
  const waiters: Array<{ resolve: (r: { done: boolean; value?: Uint8Array }) => void; reject: (e: unknown) => void }> = [];
  let failure: unknown = null;

  const deliver = (item: { done: boolean; value?: Uint8Array }) => {
    const waiter = waiters.shift();
    if (waiter) waiter.resolve(item);
    else pending.push(item);
  };

  const response = {
    headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'audio/pcm;rate=24000;encoding=pcm_s16le' : null) },
    body: {
      getReader: () => ({
        read: () => {
          if (pending.length > 0) return Promise.resolve(pending.shift()!);
          if (failure !== null) return Promise.reject(failure);
          return new Promise<{ done: boolean; value?: Uint8Array }>((resolve, reject) => {
            waiters.push({ resolve, reject });
          });
        },
        cancel: () => Promise.resolve(),
      }),
    },
  } as unknown as Response;

  return {
    response,
    push: (value: Uint8Array) => deliver({ done: false, value }),
    end: () => deliver({ done: true }),
    fail: (error: unknown) => {
      failure = error;
      const waiter = waiters.shift();
      if (waiter) waiter.reject(error);
    },
  };
}

function mpegResponse(blob: Blob) {
  return {
    headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'audio/mpeg' : null) },
    blob: () => Promise.resolve(blob),
  } as unknown as Response;
}

const pcmBytes = (samples: number) => new Uint8Array(samples * 2).fill(1);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

describe('useTtsQueue streaming path', () => {
  let audio: HTMLAudioElement;
  let pauseSpy: ReturnType<typeof vi.fn>;
  let urlCounter = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    FakeAudioContext.instances = [];
    urlCounter = 0;
    audio = document.createElement('audio');
    pauseSpy = vi.fn();
    Object.assign(audio, { play: vi.fn(() => Promise.resolve()), pause: pauseSpy });
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => `blob:real-${++urlCounter}`),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderQueue(opts?: { callSessionId?: string }) {
    const audioRef = { current: audio };
    return renderHook(() => useTtsQueue(audioRef, { language: 'en', streaming: true, ...opts }));
  }

  // Phase E — the engine is pinned per call, and the session id is how the gateway finds the pin. If the
  // client stopped sending it, every utterance would silently revert to the globally configured engine.
  it('forwards the call session id so the gateway can resolve the pinned engine', async () => {
    const stream = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValue(stream.response);
    const { result } = renderQueue({ callSessionId: 'session-abc' });

    act(() => result.current.enqueue('First sentence.'));
    await flush();

    expect(mockedTtsStream).toHaveBeenCalledWith(
      'First sentence.',
      expect.objectContaining({ callSessionId: 'session-abc' }),
      expect.anything(),
    );

    act(() => stream.end());
    await flush();
  });

  it('primeVoice can push the session id in before render state catches up (opener path)', async () => {
    const stream = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValue(stream.response);
    const { result } = renderQueue();

    act(() => {
      result.current.primeVoice({ callSessionId: 'session-primed' });
      result.current.enqueue('Opener follow-up.');
    });
    await flush();

    expect(mockedTtsStream).toHaveBeenCalledWith(
      'Opener follow-up.',
      expect.objectContaining({ callSessionId: 'session-primed' }),
      expect.anything(),
    );

    act(() => stream.end());
    await flush();
  });

  it('plays a PCM response via Web Audio, turning ready on the first chunk (filler handover)', async () => {
    const stream = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValue(stream.response);
    const { result } = renderQueue();

    act(() => {
      result.current.seedFiller('blob:filler');
      result.current.enqueue('First sentence.');
    });
    expect(audio.src).toContain('blob:filler');

    await flush();
    act(() => stream.push(pcmBytes(2400)));
    await flush();

    // First decoded chunk → slot ready → filler cancelled, PCM playback starts.
    expect(pauseSpy).toHaveBeenCalled();
    expect(result.current.isPlaying).toBe(true);
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.started).toHaveLength(1);

    act(() => stream.push(pcmBytes(1200)));
    await flush();
    expect(ctx.started).toHaveLength(2);

    act(() => stream.end());
    await flush();
    act(() => {
      ctx.started[0].onended?.();
      ctx.started[1].onended?.();
    });
    expect(result.current.isPlaying).toBe(false);
  });

  // jsdom has no MediaSource, so this exercises the blob variant; MSE-capable browsers pipe the
  // same fallback response through MediaSource progressively (finishAsMediaSourceSlot).
  it('plays an audio/mpeg fallback response as a url slot on the audio element', async () => {
    mockedTtsStream.mockResolvedValue(mpegResponse(new Blob(['mp3'], { type: 'audio/mpeg' })));
    const { result } = renderQueue();

    act(() => result.current.enqueue('Fallback sentence.'));
    await flush();

    expect(audio.src).toContain('blob:real-1');
    expect(result.current.isPlaying).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it('retries once on the legacy whole-clip route when the stream fails before any audio', async () => {
    mockedTtsStream.mockRejectedValue(new TypeError('network lost'));
    mockedTts.mockResolvedValue(new Blob(['mp3'], { type: 'audio/mpeg' }));
    const { result } = renderQueue();

    act(() => result.current.enqueue('Retry me.'));
    await flush();

    expect(mockedTts).toHaveBeenCalledTimes(1);
    expect(audio.src).toContain('blob:real-1');
    expect(result.current.isPlaying).toBe(true);
  });

  it('a mid-stream failure after audible audio finishes the slot without replaying', async () => {
    const stream = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValue(stream.response);
    const { result } = renderQueue();

    act(() => result.current.enqueue('Half heard.'));
    await flush();
    act(() => stream.push(pcmBytes(2400)));
    await flush();
    expect(result.current.isPlaying).toBe(true);

    act(() => stream.fail(new TypeError('connection reset')));
    await flush();

    // No legacy retry — the sentence was already audible; the slot ends with what arrived.
    expect(mockedTts).not.toHaveBeenCalled();
    const ctx = FakeAudioContext.instances[0];
    act(() => ctx.started[0].onended?.());
    expect(result.current.isPlaying).toBe(false);
  });

  it('reset() aborts the fetch and stops all scheduled sources', async () => {
    const stream = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValue(stream.response);
    const { result } = renderQueue();

    act(() => result.current.enqueue('Interrupted.'));
    await flush();
    act(() => stream.push(pcmBytes(2400)));
    await flush();
    expect(result.current.isPlaying).toBe(true);

    act(() => result.current.reset());
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.started.every((s) => s.stopped)).toBe(true);
    expect(result.current.isPlaying).toBe(false);
  });

  it('keeps strict slot order: the second PCM slot starts only after the first ends', async () => {
    const first = pcmStreamingResponse();
    const second = pcmStreamingResponse();
    mockedTtsStream.mockResolvedValueOnce(first.response).mockResolvedValueOnce(second.response);
    const { result } = renderQueue();

    act(() => {
      result.current.enqueue('Sentence one.');
      result.current.enqueue('Sentence two.');
    });
    await flush();
    act(() => {
      second.push(pcmBytes(1200)); // slot 2 ready first — must still wait for slot 1
      first.push(pcmBytes(2400));
    });
    await flush();
    act(() => {
      first.end();
      second.end();
    });
    await flush();

    const ctx = FakeAudioContext.instances[0];
    // Only slot 1's source has been scheduled so far.
    expect(ctx.started).toHaveLength(1);
    act(() => ctx.started[0].onended?.());
    await flush();
    // Slot 1 finished → slot 2's buffered chunk gets scheduled.
    expect(ctx.started).toHaveLength(2);
    expect(result.current.isPlaying).toBe(true);
  });
});
