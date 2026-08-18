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
// The two local recognisers are mocked, but their *options* are kept: the precedence between them and
// the uplink lives in the callbacks the recorder hands them, and there is no other way to fire one.
const captured = vi.hoisted(() => ({
  webSpeech: null as { onInterim: (text: string) => void } | null,
  whisper: null as { isSpeechWorking: () => boolean } | null,
}));

vi.mock('../features/train/recording/useWebSpeech', () => ({
  useWebSpeech: (options: { onInterim: (text: string) => void }) => {
    captured.webSpeech = options;
    return {
      start: vi.fn(),
      stop: vi.fn(),
      transcriptRef: { current: '' },
      isWorkingRef: { current: false },
    };
  },
}));
vi.mock('../features/train/recording/useSilenceDetector', () => ({
  useSilenceDetector: () => ({ start: vi.fn(), stop: vi.fn() }),
}));
vi.mock('../features/train/recording/useWhisperInterim', () => ({
  useWhisperInterim: () => ({
    start: (options: { isSpeechWorking: () => boolean }) => {
      captured.whisper = options;
    },
    stop: vi.fn(),
  }),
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

function fakeSttStream(
  log: string[],
  { active = true, complete = true }: { active?: boolean; complete?: boolean } = {},
): SttStream {
  return {
    start: vi.fn(() => log.push('start')),
    sendChunk: vi.fn((chunk: Blob) => log.push(`chunk:${chunk.size}`)),
    stop: vi.fn(() => log.push('stop')),
    finalize: vi.fn(() => {
      log.push('finalize');
      return Promise.resolve({ text: 'thanks for taking my call', complete });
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

  it('refuses a truncated transcript, so the turn falls back to the recorded blob', async () => {
    const log: string[] = [];
    // The stream ended without the gateway's `done` frame: a dead socket, a wedged one, or the
    // finalize timeout. Whatever text it settled is a *prefix* of the utterance.
    const sttStream = fakeSttStream(log, { complete: false });
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    // Null is what routes the turn onto /ai/transcribe with the whole recording. Submitting the
    // prefix instead is a silently wrong turn — the prospect answers half a sentence.
    expect(result.current.transcriptionResult).toBeNull();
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

// The pre-roll. In auto mode `commitRecording` is called by barge-in, which needs six consecutive
// frames above an RMS floor before it fires — and a soft first syllable never clears that floor, so a
// recorder started *by* the trigger begins at the first loud sound. That is why prod transcripts read
// "Mean, firstly" for "I mean, firstly" long after the persistent-mic fix: the microphone was live,
// but nothing was recording yet. Capture is therefore armed when the turn becomes the rep's, and
// barge-in only marks where speech began.

describe('useAudioRecorder pre-roll', () => {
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

  it('holds the onset while armed and replays it on commit, header chunk first', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.armRecording();
    });
    const recorder = FakeMediaRecorder.instances[0];
    // The rep has started talking; barge-in is still counting frames. Chunk 0 carries the WebM EBML
    // header, so replay order is not cosmetic — a container missing it decodes to nothing.
    act(() => {
      recorder.emit(11);
      recorder.emit(22);
    });

    // Nothing is streamed before the turn exists: there is no uplink to stream to.
    expect(log).toEqual([]);
    expect(result.current.isRecording).toBe(false);

    act(() => result.current.commitRecording());

    expect(log).toEqual(['start', 'chunk:11', 'chunk:22']);
    expect(result.current.isRecording).toBe(true);
  });

  it('keeps the pre-roll in the recorded blob too, so the fallback path gets the onset', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.armRecording();
    });
    const recorder = FakeMediaRecorder.instances[0];
    act(() => {
      recorder.emit(11);
      recorder.emit(22);
    });
    act(() => result.current.commitRecording());
    act(() => recorder.emit(33));

    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    // 11 + 22 pre-roll, 33 after commit, 7 flushed by stop(). The blob is the whole utterance, not
    // the part that arrived after the detector made up its mind.
    expect(result.current.audioBlob?.size).toBe(73);
  });

  it('recycles a stale pre-roll without splicing the old stream onto the new one', async () => {
    vi.useFakeTimers();
    try {
      const log: string[] = [];
      const sttStream = fakeSttStream(log);
      const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

      await act(async () => {
        await result.current.armRecording();
      });
      act(() => FakeMediaRecorder.instances[0].emit(11));

      // Nobody spoke for the whole pre-roll window, so capture starts over on a fresh WebM stream.
      // Trimming the buffer instead would drop chunk 0 with the EBML header, or leave a timestamp
      // jump mid-container — the hazard `C6c` already flagged.
      await act(async () => {
        vi.advanceTimersByTime(10_000);
      });

      expect(FakeMediaRecorder.instances).toHaveLength(2);
      act(() => FakeMediaRecorder.instances[1].emit(22));
      act(() => result.current.commitRecording());

      // No `chunk:11`, and no tail flushed by the old recorder's stop(): the uplink receives exactly
      // one container, starting at its own header.
      expect(log).toEqual(['start', 'chunk:22']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the live transcript from the uplink', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    act(() => result.current.reportUplinkInterim('I mean,', 'firstly'));

    // Kept apart on the way through: only the uplink knows which words the provider has settled, and
    // the panel needs that to draw the tail as in-flight rather than as more finished text.
    expect(result.current.interimTranscript).toEqual({ settled: 'I mean,', pending: 'firstly' });
  });

  it('keeps the local recogniser off the screen while the uplink is alive, and lets it back when it dies', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    let uplinkAlive = true;
    sttStream.isActive = () => uplinkAlive;
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    act(() => result.current.reportUplinkInterim('I mean,', 'firstly'));
    // Web Speech starts after barge-in fires, so it never hears the onset, and it carries no keyterms.
    // While the uplink is up its text must not reach the screen.
    act(() => captured.webSpeech?.onInterim('mean firstly'));
    expect(result.current.interimTranscript).toEqual({ settled: 'I mean,', pending: 'firstly' });

    // A socket that dies mid-turn hands the screen back rather than freezing it at the drop. A local
    // guess is all `pending` — it revises the whole line until the turn ends, so none of it is settled
    // and none of it may be drawn as though it were.
    uplinkAlive = false;
    act(() => captured.webSpeech?.onInterim('mean firstly'));
    expect(result.current.interimTranscript).toEqual({ settled: '', pending: 'mean firstly' });
  });

  it('stops the billed Whisper display poll while the uplink is up', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() =>
      useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0, transcribeChunk: vi.fn() }),
    );

    await act(async () => {
      await result.current.startRecording();
    });

    // That poll is a prerecorded `/ai/transcribe` call every interval, spent purely on drawing text
    // the uplink is already streaming.
    expect(captured.whisper?.isSpeechWorking()).toBe(true);
  });

  it('leaves the local recogniser in charge when there is no uplink', async () => {
    const { result } = renderHook(() => useAudioRecorder({ silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.startRecording();
    });
    // The kill-switch invariant: with streaming off the screen behaves exactly as it did before C6a.
    act(() => captured.webSpeech?.onInterim('mean firstly'));

    expect(result.current.interimTranscript).toEqual({ settled: '', pending: 'mean firstly' });
  });

  it('submits nothing when an armed capture is dropped without speech', async () => {
    const log: string[] = [];
    const sttStream = fakeSttStream(log);
    const { result } = renderHook(() => useAudioRecorder({ sttStream, sttLanguage: 'en', silenceTimeoutMs: 0 }));

    await act(async () => {
      await result.current.armRecording();
    });
    act(() => FakeMediaRecorder.instances[0].emit(50));
    // The prospect started speaking again, or the call ended. An armed capture is not a turn.
    act(() => result.current.disarmRecording());

    expect(log).toEqual([]);
    expect(result.current.audioBlob).toBeNull();
    expect(result.current.transcriptionResult).toBeNull();
  });
});
