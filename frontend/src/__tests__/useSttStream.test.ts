import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSttStream } from '../features/train/recording/useSttStream';

// C6a — the streaming-STT uplink. The load-bearing property is the first test: with the flag off no
// socket is ever constructed, so the Train turn keeps today's MediaRecorder → /ai/transcribe path
// byte for byte. Retiring that path is `C6b`, which the roadmap holds until `C6c` has measured a
// false-cut rate.

vi.mock('../api/gateway', () => ({
  aiApi: { transcribeStreamUrl: () => 'ws://gateway.test/ai/transcribe/stream' },
}));

const OPEN = 1;

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static OPEN = OPEN;

  readyState = 0;
  binaryType = '';
  sentText: string[] = [];
  sentBinary: number[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string | ArrayBuffer): void {
    if (typeof data === 'string') this.sentText.push(data);
    else this.sentBinary.push(data.byteLength);
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }

  accept(): void {
    this.readyState = OPEN;
    this.onopen?.();
  }

  frame(payload: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

function blobOf(bytes: number): Blob {
  // jsdom's Blob has arrayBuffer(); keep the payload tiny so the await resolves on the microtask queue.
  return new Blob([new Uint8Array(bytes)]);
}

describe('useSttStream', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens no socket at all when the flag is off', () => {
    const { result } = renderHook(() => useSttStream({ enabled: false }));

    act(() => result.current.start('en'));

    expect(FakeWebSocket.instances).toHaveLength(0);
    expect(result.current.isActive()).toBe(false);
  });

  it('finalize() resolves empty when disabled, so the recorder falls back to the blob path', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: false }));

    act(() => result.current.start('en'));
    await expect(result.current.finalize()).resolves.toBe('');
  });

  it('sends a start frame carrying the call language once the socket opens', () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('uk'));
    act(() => FakeWebSocket.instances[0].accept());

    expect(FakeWebSocket.instances[0].url).toBe('ws://gateway.test/ai/transcribe/stream');
    expect(JSON.parse(FakeWebSocket.instances[0].sentText[0]) as unknown).toEqual({ type: 'start', language: 'uk' });
  });

  it('renders finals plus the live interim, and settles on the finals alone', async () => {
    const onInterim = vi.fn();
    const { result } = renderHook(() => useSttStream({ enabled: true, onInterim }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'thanks for taking', speechFinal: false }));
    act(() => FakeWebSocket.instances[0].frame({ type: 'interim', text: 'my' }));

    // The rep reads settled text plus whatever is still being said.
    expect(onInterim).toHaveBeenLastCalledWith('thanks for taking my');

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'my call', speechFinal: true }));
    act(() => FakeWebSocket.instances[0].frame({ type: 'done' }));

    await expect(result.current.finalize()).resolves.toBe('thanks for taking my call');
  });

  it('reports speech_final, the signal that replaces the client silence detector', () => {
    const onSpeechFinal = vi.fn();
    const { result } = renderHook(() => useSttStream({ enabled: true, onSpeechFinal }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'hello', speechFinal: false }));
    expect(onSpeechFinal).not.toHaveBeenCalled();

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'there', speechFinal: true }));
    expect(onSpeechFinal).toHaveBeenCalledTimes(1);
  });

  it('stop() half-closes rather than closing, so the last segment still arrives', () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => result.current.stop());

    const frames = FakeWebSocket.instances[0].sentText.map((s) => JSON.parse(s) as { type: string });
    expect(frames.map((f) => f.type)).toEqual(['start', 'stop']);
    expect(FakeWebSocket.instances[0].readyState).toBe(OPEN);
  });

  it('a gateway error resolves finalize() empty instead of hanging the turn', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'error', code: 'AI_PROVIDER_NOT_CONFIGURED' }));

    // An empty result means "no pre-transcript", which drops the turn onto /ai/transcribe with the
    // recorded blob. The turn survives; it just costs today's latency.
    await expect(result.current.finalize()).resolves.toBe('');
  });

  it('a socket that dies mid-utterance does not strand finalize()', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'partial', speechFinal: false }));
    act(() => FakeWebSocket.instances[0].close());

    // Whatever settled before the drop is still usable.
    await expect(result.current.finalize()).resolves.toBe('partial');
  });

  it('buffers nothing on the client — chunks go only to an open socket', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    // Before the handshake the gateway socket is not OPEN; the provider-side client does the
    // buffering (deepgram-ws.ts), so nothing is queued twice.
    act(() => result.current.sendChunk(blobOf(16)));
    expect(FakeWebSocket.instances[0].sentBinary).toEqual([]);

    act(() => FakeWebSocket.instances[0].accept());
    await act(async () => {
      result.current.sendChunk(blobOf(32));
      await Promise.resolve();
    });
    expect(FakeWebSocket.instances[0].sentBinary).toEqual([32]);
  });
});
