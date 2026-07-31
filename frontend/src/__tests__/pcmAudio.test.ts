import { describe, it, expect, vi } from 'vitest';
import { Pcm16Decoder, PcmPlayer } from '../features/train/pcmAudio';

// ── Fake Web-Audio graph: records createBufferSource start times so scheduling is assertable ────

class FakeAudioBuffer {
  data: Float32Array;
  duration: number;
  constructor(length: number, sampleRate: number) {
    this.data = new Float32Array(length);
    this.duration = length / sampleRate;
  }
  copyToChannel(src: Float32Array) {
    this.data.set(src);
  }
}

class FakeSourceNode {
  buffer: FakeAudioBuffer | null = null;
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
  currentTime = 0;
  destination = {};
  started: FakeSourceNode[] = [];
  resumeCount = 0;
  closeCount = 0;
  createBuffer(_channels: number, length: number, sampleRate: number) {
    return new FakeAudioBuffer(length, sampleRate);
  }
  createBufferSource() {
    return new FakeSourceNode(this);
  }
  resume() {
    this.resumeCount += 1;
    return Promise.resolve();
  }
  close() {
    this.closeCount += 1;
    return Promise.resolve();
  }
}

function playerWithCtx() {
  const ctx = new FakeAudioContext();
  const player = new PcmPlayer(() => ctx as unknown as AudioContext);
  return { ctx, player };
}

const bytesOf = (...samples: number[]) => {
  const buf = new Uint8Array(samples.length * 2);
  samples.forEach((s, i) => {
    const v = s < 0 ? s + 0x10000 : s;
    buf[i * 2] = v & 0xff;
    buf[i * 2 + 1] = (v >> 8) & 0xff;
  });
  return buf;
};

describe('Pcm16Decoder', () => {
  it('decodes s16le to Float32 with full-scale mapping', () => {
    const out = new Pcm16Decoder().push(bytesOf(0, 16384, -32768, 32767));
    expect(Array.from(out)).toEqual([0, 0.5, -1, 32767 / 32768]);
  });

  it('carries a dangling byte across pushes so split samples reconstruct exactly', () => {
    const whole = bytesOf(1234, -5678, 9999);
    const reference = new Pcm16Decoder().push(whole);

    const decoder = new Pcm16Decoder();
    // Split on an odd boundary: sample #2 straddles the two network chunks.
    const first = decoder.push(whole.slice(0, 3));
    const second = decoder.push(whole.slice(3));
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(2);
    expect([...first, ...second]).toEqual(Array.from(reference));
  });

  it('returns an empty array while only half a sample has arrived', () => {
    const decoder = new Pcm16Decoder();
    expect(decoder.push(new Uint8Array([0x42]))).toHaveLength(0);
    // carry 0x42 + [0x00, 0x00, 0x40] → samples 0x0042 and 0x4000.
    expect(Array.from(decoder.push(new Uint8Array([0x00, 0x00, 0x40])))).toEqual([0x42 / 32768, 0.5]);
  });
});

describe('PcmPlayer scheduling', () => {
  it('schedules buffered chunks back-to-back from a small initial lead', () => {
    const { ctx, player } = playerWithCtx();
    const slot = player.createSlot(24000);
    slot.append(new Float32Array(2400)); // 0.1 s
    slot.append(new Float32Array(1200)); // 0.05 s
    slot.play(() => {});

    expect(ctx.resumeCount).toBe(1);
    expect(ctx.started).toHaveLength(2);
    const [a, b] = ctx.started;
    expect(a.startedAt).toBeCloseTo(0.05, 5);
    expect(b.startedAt).toBeCloseTo(0.05 + 0.1, 5);
  });

  it('re-bases forward after an underrun instead of scheduling in the past', () => {
    const { ctx, player } = playerWithCtx();
    const slot = player.createSlot(24000);
    slot.append(new Float32Array(2400)); // scheduled at 0.05, ends at 0.15
    slot.play(() => {});

    ctx.currentTime = 1.0; // the stream stalled; the clock ran past everything scheduled
    slot.append(new Float32Array(2400));
    expect(ctx.started[1].startedAt).toBeCloseTo(1.02, 5);
  });

  it('fires onEnded exactly once: after endOfStream AND the last source finished', () => {
    const { ctx, player } = playerWithCtx();
    const slot = player.createSlot(24000);
    const onEnded = vi.fn();
    slot.append(new Float32Array(2400));
    slot.play(onEnded);

    ctx.started[0].onended?.();
    expect(onEnded).not.toHaveBeenCalled(); // stream still open — more chunks may come

    slot.append(new Float32Array(1200));
    slot.endOfStream();
    expect(onEnded).not.toHaveBeenCalled(); // second source still live

    ctx.started[1].onended?.();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it('an empty ended slot completes immediately on play', () => {
    const { player } = playerWithCtx();
    const slot = player.createSlot(24000);
    const onEnded = vi.fn();
    slot.endOfStream();
    slot.play(onEnded);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it('stop() halts every live source and suppresses onEnded', () => {
    const { ctx, player } = playerWithCtx();
    const slot = player.createSlot(24000);
    const onEnded = vi.fn();
    slot.append(new Float32Array(2400));
    slot.append(new Float32Array(2400));
    slot.play(onEnded);

    slot.stop();
    expect(ctx.started.every((s) => s.stopped)).toBe(true);
    slot.endOfStream();
    expect(onEnded).not.toHaveBeenCalled();
  });

  it('chunks appended while playing are scheduled immediately; close() closes the context', () => {
    const { ctx, player } = playerWithCtx();
    const slot = player.createSlot(24000);
    slot.play(() => {});
    slot.append(new Float32Array(2400));
    expect(ctx.started).toHaveLength(1);

    player.close();
    expect(ctx.closeCount).toBe(1);
  });
});
