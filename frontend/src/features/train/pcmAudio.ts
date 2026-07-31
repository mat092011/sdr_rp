// Web-Audio playback for the streaming TTS path (Phase C). The gateway relays raw PCM
// (s16le, mono) from the Cartesia WebSocket; MediaSource cannot play headerless PCM, so chunks are
// decoded to Float32 and scheduled as back-to-back AudioBufferSourceNodes on the audio clock.

// Network chunk boundaries do not respect the 2-byte sample framing — a chunk can end mid-sample.
// The decoder carries the dangling byte into the next push; dropping it instead would shift every
// following sample by a byte and turn the audio into noise.
export class Pcm16Decoder {
  private carry: number | null = null;

  push(bytes: Uint8Array): Float32Array<ArrayBuffer> {
    let data = bytes;
    if (this.carry !== null) {
      const merged = new Uint8Array(bytes.length + 1);
      merged[0] = this.carry;
      merged.set(bytes, 1);
      data = merged;
      this.carry = null;
    }
    const sampleCount = data.length >> 1;
    if (data.length & 1) this.carry = data[data.length - 1];
    const out = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i += 1) {
      let value = (data[i * 2 + 1] << 8) | data[i * 2];
      if (value >= 0x8000) value -= 0x10000;
      out[i] = value / 0x8000;
    }
    return out;
  }
}

export interface PcmSlot {
  /** Buffer (before play) or schedule (while playing) the next decoded chunk. */
  append(samples: Float32Array<ArrayBuffer>): void;
  /** No more chunks are coming; the slot ends once everything scheduled has played out. */
  endOfStream(): void;
  /** Start playback of everything buffered; `onEnded` fires exactly once when the slot is done. */
  play(onEnded: () => void): void;
  /** Hard-stop all scheduled audio (barge-in / reset). Idempotent; suppresses `onEnded`. */
  stop(): void;
}

// Fresh sources start slightly ahead of the clock so the first buffer is not already late…
const INITIAL_LEAD_S = 0.05;
// …and a chunk arriving after an underrun re-bases forward instead of being scheduled in the past
// (start(t) with t < currentTime would clip the buffer's head).
const REBASE_LEAD_S = 0.02;

class PcmSlotImpl implements PcmSlot {
  private pending: Float32Array<ArrayBuffer>[] = [];
  private live = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private playing = false;
  private streamEnded = false;
  private stopped = false;
  private onEnded: (() => void) | null = null;

  constructor(
    private readonly ctx: AudioContext,
    private readonly sampleRate: number,
  ) {}

  append(samples: Float32Array<ArrayBuffer>): void {
    if (this.stopped || samples.length === 0) return;
    if (!this.playing) {
      this.pending.push(samples);
      return;
    }
    this.schedule(samples);
  }

  endOfStream(): void {
    this.streamEnded = true;
    this.maybeFinish();
  }

  play(onEnded: () => void): void {
    if (this.stopped || this.playing) {
      // A stopped slot must still advance the queue.
      if (this.stopped) queueMicrotask(onEnded);
      return;
    }
    this.playing = true;
    this.onEnded = onEnded;
    // The context was created inside a user-gesture-initiated call, but Safari still suspends it
    // liberally — resume on every play.
    void this.ctx.resume().catch(() => {});
    this.nextStartTime = this.ctx.currentTime + INITIAL_LEAD_S;
    const buffered = this.pending;
    this.pending = [];
    for (const samples of buffered) this.schedule(samples);
    this.maybeFinish();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.pending = [];
    this.onEnded = null;
    for (const source of this.live) {
      try {
        source.stop();
      } catch {
        // Already ended.
      }
      source.onended = null;
      source.disconnect();
    }
    this.live.clear();
  }

  private schedule(samples: Float32Array<ArrayBuffer>): void {
    const buffer = this.ctx.createBuffer(1, samples.length, this.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    const startAt = Math.max(this.nextStartTime, this.ctx.currentTime + REBASE_LEAD_S);
    this.nextStartTime = startAt + buffer.duration;
    source.onended = () => {
      this.live.delete(source);
      source.disconnect();
      this.maybeFinish();
    };
    this.live.add(source);
    source.start(startAt);
  }

  private maybeFinish(): void {
    if (!this.playing || this.stopped) return;
    if (!this.streamEnded || this.live.size > 0 || this.pending.length > 0) return;
    this.playing = false;
    const onEnded = this.onEnded;
    this.onEnded = null;
    onEnded?.();
  }
}

// One AudioContext shared by every PCM slot of a call session (browsers cap live contexts, and one
// clock keeps scheduling coherent). Created lazily on the first streamed slot; `close()` on unmount.
export class PcmPlayer {
  private ctx: AudioContext | null = null;

  constructor(private readonly ctxFactory: () => AudioContext = () => new AudioContext()) {}

  createSlot(sampleRate: number): PcmSlot {
    this.ctx ??= this.ctxFactory();
    return new PcmSlotImpl(this.ctx, sampleRate);
  }

  close(): void {
    if (!this.ctx) return;
    void this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
