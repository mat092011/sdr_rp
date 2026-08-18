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
  // What the browser has accepted but not yet put on the wire. A real socket drains this within a
  // frame or two; a wedged one never does, which is the only way to tell the two apart.
  bufferedAmount = 0;
  sentText: string[] = [];
  sentBinary: number[] = [];
  // Both kinds in one list: the ordering between a control frame and the audio around it is the
  // property under test, and two separate arrays cannot show it.
  frames: (string | number)[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string | ArrayBuffer): void {
    if (typeof data === 'string') {
      this.sentText.push(data);
      this.frames.push(data);
    } else {
      this.sentBinary.push(data.byteLength);
      this.frames.push(data.byteLength);
    }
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
  return new Blob([new Uint8Array(bytes)]);
}

// Chunks travel through a promise chain (Blob→ArrayBuffer, then the queue), so a bare
// `await Promise.resolve()` lands mid-chain. A macrotask drains all of it.
function settleWrites(): Promise<void> {
  return act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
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
    await expect(result.current.finalize()).resolves.toEqual({ text: '', complete: false });
  });

  it('sends a start frame carrying the call language once the socket opens', () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('uk'));
    act(() => FakeWebSocket.instances[0].accept());

    expect(FakeWebSocket.instances[0].url).toBe('ws://gateway.test/ai/transcribe/stream');
    expect(JSON.parse(FakeWebSocket.instances[0].sentText[0]) as unknown).toEqual({
      type: 'start',
      language: 'uk',
      keyterms: [],
    });
  });

  it('renders finals plus the live interim, and settles on the finals alone', async () => {
    const onInterim = vi.fn();
    const { result } = renderHook(() => useSttStream({ enabled: true, onInterim }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'thanks for taking', speechFinal: false }));
    act(() => FakeWebSocket.instances[0].frame({ type: 'interim', text: 'my' }));

    // The rep reads settled text plus whatever is still being said — reported apart, because the
    // panel draws the in-flight tail faint so the provider's rewrite reads as settling.
    expect(onInterim).toHaveBeenLastCalledWith('thanks for taking', 'my');

    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'my call', speechFinal: true }));

    // Settling moves the tail into the prefix and empties it — never leaves the same words in both,
    // which would draw them twice.
    expect(onInterim).toHaveBeenLastCalledWith('thanks for taking my call', '');

    act(() => FakeWebSocket.instances[0].frame({ type: 'done' }));

    await expect(result.current.finalize()).resolves.toEqual({
      text: 'thanks for taking my call',
      complete: true,
    });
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

  it('stop() half-closes rather than closing, so the last segment still arrives', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => result.current.stop());
    await settleWrites();

    const frames = FakeWebSocket.instances[0].sentText.map((s) => JSON.parse(s) as { type: string });
    expect(frames.map((f) => f.type)).toEqual(['start', 'stop']);
    expect(FakeWebSocket.instances[0].readyState).toBe(OPEN);
  });

  it('a gateway error resolves finalize() empty instead of hanging the turn', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'error', code: 'AI_PROVIDER_NOT_CONFIGURED' }));

    // `complete: false` means "no pre-transcript", which drops the turn onto /ai/transcribe with the
    // recorded blob. The turn survives; it just costs today's latency.
    await expect(result.current.finalize()).resolves.toEqual({ text: '', complete: false });
  });

  it('a socket that dies mid-utterance does not strand finalize()', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'partial', speechFinal: false }));
    act(() => FakeWebSocket.instances[0].close());

    // The partial text survives for display, but never as a submittable turn: it is a prefix of
    // what the rep said, and the call site must be able to tell that apart from a whole utterance.
    await expect(result.current.finalize()).resolves.toEqual({ text: 'partial', complete: false });
  });

  it('holds audio recorded before the handshake and flushes it behind the start frame', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    // Chunk 0 carries the WebM EBML header and is recorded ~100 ms in, which routinely beats the
    // handshake. Dropping it left Deepgram unable to decode the container for the whole turn — two
    // of three turns transcribed nothing on the first live call (2026-08-07).
    act(() => result.current.sendChunk(blobOf(16)));
    await settleWrites();
    const socket = FakeWebSocket.instances[0];
    expect(socket.sentBinary).toEqual([]);

    act(() => socket.accept());
    await settleWrites();

    expect(socket.frames).toEqual([JSON.stringify({ type: 'start', language: 'en', keyterms: [] }), 16]);
  });

  it('carries the call keyterms so the recogniser is biased toward the names in play', () => {
    // C6c: the persona and product are known before the rep speaks, and they are precisely the words
    // a general model mangles — prod on 2026-08-10 returned "шиї" for "ШІ".
    const { result } = renderHook(() =>
      useSttStream({ enabled: true, keyterms: ['Neurobound', 'VP of Sales'] }),
    );

    act(() => result.current.start('uk'));
    act(() => FakeWebSocket.instances[0].accept());

    expect(JSON.parse(FakeWebSocket.instances[0].sentText[0]) as unknown).toEqual({
      type: 'start',
      language: 'uk',
      keyterms: ['Neurobound', 'VP of Sales'],
    });
  });

  it('keeps stop behind the audio in front of it', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    await settleWrites();

    // How `useAudioRecorder.onstop` drives it: MediaRecorder's final `dataavailable` lands, then the
    // half-close. If `stop` overtakes that chunk the gateway has already sent CloseStream and the
    // provider client discards it, silently truncating the end of the utterance.
    act(() => {
      result.current.sendChunk(blobOf(24));
      result.current.stop();
    });
    await settleWrites();

    expect(FakeWebSocket.instances[0].frames.slice(1)).toEqual([24, JSON.stringify({ type: 'stop' })]);
  });

  it('stops opening sockets once the gateway says streaming is off', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'error', code: 'STT_STREAMING_DISABLED' }));
    await expect(result.current.finalize()).resolves.toEqual({ text: '', complete: false });

    // The client gate is no longer a per-tenant flag it can read, so the refusal is the only way it
    // learns AI_STT_STREAMING_ENABLED is down. Retrying it every turn would cost a doomed handshake
    // per turn for the whole call.
    act(() => result.current.start('en'));
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it('keeps trying after a transient error, which says nothing about the environment', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    act(() => FakeWebSocket.instances[0].accept());
    act(() => FakeWebSocket.instances[0].frame({ type: 'error', code: 'AI_PROVIDER_TIMEOUT' }));
    await expect(result.current.finalize()).resolves.toEqual({ text: '', complete: false });
    act(() => result.current.close());

    act(() => result.current.start('en'));
    expect(FakeWebSocket.instances).toHaveLength(2);
  });

  it('fails over to the blob path when a socket that never opens fills the buffer', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    // The socket is never accepted, so nothing drains. Holding a whole utterance for a socket that
    // will never take it is worse than admitting the turn belongs to /ai/transcribe.
    for (let i = 0; i < 3; i += 1) {
      act(() => result.current.sendChunk(blobOf(1024 * 1024)));
      await settleWrites();
    }

    expect(FakeWebSocket.instances[0].readyState).toBe(3);
    expect(result.current.isActive()).toBe(false);
    await expect(result.current.finalize()).resolves.toEqual({ text: '', complete: false });
  });

  // The three ways a turn ends without the provider having flushed. All of them used to be
  // indistinguishable from success at the call site, because finalize() resolved a bare string —
  // which is how a socket killed mid-utterance submitted the first half of the sentence and the
  // prospect answered it (2026-08-18).

  it('gives up on a socket that accepts audio and never delivers it', async () => {
    const { result } = renderHook(() => useSttStream({ enabled: true }));

    act(() => result.current.start('en'));
    const socket = FakeWebSocket.instances[0];
    act(() => socket.accept());
    act(() => socket.frame({ type: 'final', text: 'before the drop', speechFinal: false }));

    // The network went away without closing the socket — which is what a dropped connection actually
    // looks like from the page. `readyState` stays OPEN and `send()` keeps succeeding; the frames
    // simply never leave. Nothing else in the hook can tell this from a healthy uplink.
    socket.bufferedAmount = 512 * 1024;
    act(() => result.current.sendChunk(blobOf(1024)));
    await settleWrites();

    expect(result.current.isActive()).toBe(false);
    await expect(result.current.finalize()).resolves.toEqual({
      text: 'before the drop',
      complete: false,
    });
  });

  it('settles incomplete when the provider never answers the half-close', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useSttStream({ enabled: true }));

      act(() => result.current.start('en'));
      act(() => FakeWebSocket.instances[0].accept());
      act(() => FakeWebSocket.instances[0].frame({ type: 'final', text: 'half a sentence', speechFinal: false }));

      const settled = result.current.finalize();
      await act(async () => {
        vi.advanceTimersByTime(1500);
      });

      // The cap exists so a wedged socket cannot hold the turn open. What it must not do is present
      // the words that did arrive as the finished utterance.
      await expect(settled).resolves.toEqual({ text: 'half a sentence', complete: false });
    } finally {
      vi.useRealTimers();
    }
  });
});
