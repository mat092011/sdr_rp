/**
 * Bridges a socket's push events into the pull-based AsyncGenerator an adapter exposes.
 *
 * Written for the Cartesia TTS socket (Phase C) and shared with the Deepgram STT socket (C6a) —
 * both turn `addEventListener('message')` into `for await`, and both need the same three terminal
 * states: more values, clean end, and failure. `push`/`end` after a terminal state are no-ops, which
 * is what makes late frames for a cancelled stream harmless.
 */
export class EventQueue<T> {
  private buffer: T[] = [];
  private waiter: { resolve: (r: IteratorResult<T, void>) => void; reject: (e: unknown) => void } | null = null;
  private ended = false;
  private failure: unknown = null;

  push(value: T): void {
    if (this.ended || this.failure !== null) return;
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve({ value, done: false });
    } else {
      this.buffer.push(value);
    }
  }

  end(): void {
    if (this.ended || this.failure !== null) return;
    this.ended = true;
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve({ value: undefined, done: true });
    }
  }

  fail(error: unknown): void {
    if (this.ended || this.failure !== null) return;
    this.failure = error;
    if (this.waiter) {
      const { reject } = this.waiter;
      this.waiter = null;
      reject(error);
    }
  }

  next(): Promise<IteratorResult<T, void>> {
    if (this.buffer.length > 0) return Promise.resolve({ value: this.buffer.shift() as T, done: false });
    if (this.failure !== null) return Promise.reject(this.failure);
    if (this.ended) return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }
}
