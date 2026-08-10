import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAudioRecorder } from '../features/train/useAudioRecorder';
import type { SttStream } from '../features/train/recording/useSttStream';

// C6a — the ordering contract between MediaRecorder and the streaming-STT uplink.
//
// The half-close (`stop`) tells the gateway the provider still owes the last segment of the turn. It
// is only correct *after* MediaRecorder has emitted its final `dataavailable`: sent earlier, the
// gateway has already written CloseStream and the provider client drops that chunk, so the end of the
// utterance is thrown away silently. That shipped in C6a and is what these tests pin.

vi.mock('../features/train/audioUtils', () => ({
  trimSilence: (blob: Blob) => Promise.resolve(blob),
}));
vi.mock('../features/train/recording/useWebSpeech', () => ({
  useWebSpeech: () => ({
    start: vi.fn(),
    stop: vi.fn(),
    transcriptRef: { current: '' },
    isWorkingRef: { current: false },
  }),
}));
vi.mock('../features/train/recording/useSilenceDetector', () => ({
  useSilenceDetector: () => ({ start: vi.fn(), stop: vi.fn() }),
}));
vi.mock('../features/train/recording/useWhisperInterim', () => ({
  useWhisperInterim: () => ({ start: vi.fn(), stop: vi.fn() }),
}));

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static isTypeSupported(): boolean {
    return true;
  }

  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor() {
    FakeMediaRecorder.instances.push(this);
  }

  start(): void {
    this.state = 'recording';
  }

  emit(bytes: number): void {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
  }

  // The spec order, and the whole reason this test exists: the buffered remainder is delivered as a
  // final `dataavailable` *before* the `stop` event fires.
  stop(): void {
    this.state = 'inactive';
    this.emit(7);
    this.onstop?.();
  }
}

function fakeSttStream(log: string[], active = true): SttStream {
  return {
    start: vi.fn(() => log.push('start')),
    sendChunk: vi.fn((chunk: Blob) => log.push(`chunk:${chunk.size}`)),
    stop: vi.fn(() => log.push('stop')),
    finalize: vi.fn(() => {
      log.push('finalize');
      return Promise.resolve('thanks for taking my call');
    }),
    close: vi.fn(),
    isActive: () => active,
  };
}

interface FakeTrack {
  readyState: string;
  stop: () => void;
}

let micGrants: FakeTrack[][];

describe('useAudioRecorder + streaming STT', () => {
  beforeEach(() => {
    FakeMediaRecorder.instances = [];
    micGrants = [];
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: () => {
          const track: FakeTrack = {
            readyState: 'live',
            stop: () => {
              track.readyState = 'ended';
            },
          };
          micGrants.push([track]);
          return Promise.resolve({
            getTracks: () => [track],
            getAudioTracks: () => [track],
          } as unknown as MediaStream);
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('half-closes the uplink only after the final chunk has been forwarded', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    const recorder = FakeMediaRecorder.instances[0];
    act(() => recorder.emit(64));

    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    // `stop` sits after the 7-byte remainder MediaRecorder flushed on stop(), not before it.
    expect(log.slice(0, 4)).toEqual(['start', 'chunk:64', 'chunk:7', 'stop']);
  });

  it('takes the streamed transcript as the turn pre-transcript', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    expect(result.current.transcriptionResult).toBe('thanks for taking my call');
    expect(result.current.audioBlob).not.toBeNull();
  });

  it('leaves the recorder untouched when no uplink is passed', async () => {
    const { result } = renderHook(() => useAudioRecorder({ silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    // No uplink means the Web Speech path, which this mock leaves empty — the pre-C6a behaviour.
    expect(result.current.transcriptionResult).toBeNull();
  });
});

// The microphone is held for the whole call. Re-acquiring it per turn cost 100–300 ms during which
// the rep — who answers the moment the prospect stops — was already talking, and prod transcripts on
// 2026-08-10 opened mid-word on nearly every reply.

describe('useAudioRecorder microphone lifetime', () => {
  beforeEach(() => {
    FakeMediaRecorder.instances = [];
    micGrants = [];
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: () => {
          const track: FakeTrack = {
            readyState: 'live',
            stop: () => {
              track.readyState = 'ended';
            },
          };
          micGrants.push([track]);
          return Promise.resolve({
            getTracks: () => [track],
            getAudioTracks: () => [track],
          } as unknown as MediaStream);
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function turn(result: { current: ReturnType<typeof useAudioRecorder> }) {
    await act(async () => {
      await result.current.startRecording();
    });
    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });
  }

  it('grants the mic once across several turns', async () => {
    const { result } = renderHook(() => useAudioRecorder({ silenceTimeoutMs: 0 }));

    await turn(result);
    await turn(result);
    await turn(result);

    expect(micGrants).toHaveLength(1);
    expect(micGrants[0][0].readyState).toBe('live');
  });

  it('hands the mic back on releaseMic, and takes a fresh one for the next call', async () => {
    const { result } = renderHook(() => useAudioRecorder({ silenceTimeoutMs: 0 }));

    await turn(result);
    act(() => result.current.releaseMic());
    expect(micGrants[0][0].readyState).toBe('ended');

    await turn(result);
    expect(micGrants).toHaveLength(2);
  });

  it('re-acquires when the track ended on its own', async () => {
    const { result } = renderHook(() => useAudioRecorder({ silenceTimeoutMs: 0 }));

    await turn(result);
    // The OS revoked the device or it was unplugged; that track cannot be revived.
    micGrants[0][0].readyState = 'ended';

    await turn(result);
    expect(micGrants).toHaveLength(2);
  });
});
