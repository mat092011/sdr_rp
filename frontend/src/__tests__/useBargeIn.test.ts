import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useBargeIn } from '../features/train/useBargeIn';

// Barge-in monitors the recorder's own persistent stream instead of opening a second microphone.
// That stream belongs to the whole call — the mic is acquired once per call, not once per turn — so
// the monitor must never stop a track. It used to own its capture and released it before handing off
// to the recorder; carrying that habit onto a shared stream would end the microphone for every
// remaining turn of the call.

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  closed = false;

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createMediaStreamSource(): { connect: () => void } {
    return { connect: () => {} };
  }

  createAnalyser(): {
    fftSize: number;
    getFloatTimeDomainData: (data: Float32Array) => void;
  } {
    return {
      fftSize: 256,
      getFloatTimeDomainData: (data: Float32Array) => data.fill(0),
    };
  }

  close(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }
}

interface FakeTrack {
  readyState: string;
  stop: () => void;
}

function fakeStream(): { stream: MediaStream; track: FakeTrack } {
  const track: FakeTrack = {
    readyState: 'live',
    stop: () => {
      track.readyState = 'ended';
    },
  };
  return {
    stream: {
      getTracks: () => [track],
      getAudioTracks: () => [track],
    } as unknown as MediaStream,
    track,
  };
}

describe('useBargeIn', () => {
  beforeEach(() => {
    FakeAudioContext.instances = [];
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leaves the shared stream live when monitoring stops', () => {
    const { stream, track } = fakeStream();
    const { result } = renderHook(() => useBargeIn(vi.fn()));

    act(() => result.current.startMonitoring(stream));
    expect(result.current.isMonitoring).toBe(true);

    act(() => result.current.stopMonitoring());

    expect(result.current.isMonitoring).toBe(false);
    // The monitor releases its own AudioContext and nothing else. Stopping this track would take the
    // microphone away for the rest of the call.
    expect(track.readyState).toBe('live');
    expect(FakeAudioContext.instances[0].closed).toBe(true);
  });

  it('opens no microphone of its own', () => {
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } });
    const { stream } = fakeStream();
    const { result } = renderHook(() => useBargeIn(vi.fn()));

    act(() => result.current.startMonitoring(stream));

    // Two concurrent captures of one device is what this used to do, and it left the recorder and
    // the monitor renegotiating gain control against each other.
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('ignores a second arm while already monitoring', () => {
    const { stream } = fakeStream();
    const { result } = renderHook(() => useBargeIn(vi.fn()));

    act(() => result.current.startMonitoring(stream));
    act(() => result.current.startMonitoring(stream));

    expect(FakeAudioContext.instances).toHaveLength(1);
  });
});
