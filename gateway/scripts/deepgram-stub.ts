/**
 * A local stand-in for Deepgram's streaming endpoint, so the whole C6a chain
 * (browser → gateway → provider) can be driven end to end without an account.
 *
 * It speaks the frame shapes the real API does — `Results` with is_final/speech_final,
 * `UtteranceEnd`, `Metadata` — and nothing else. It does not transcribe: it echoes a canned
 * transcript on a timer, which is enough to prove the transport, the event mapping, the half-close
 * on CloseStream and the usage row. Audio quality questions belong to the live run (`P2-C6a`).
 *
 *   bun gateway/scripts/deepgram-stub.ts                 # listens on 3098
 *   AI_DEEPGRAM_WS_URL=ws://127.0.0.1:3098/v1/listen \
 *   AI_DEEPGRAM_API_KEY=stub AI_TRANSCRIPTION_PROVIDER=deepgram \
 *   AI_STT_STREAMING_ENABLED=true bun run dev:gateway
 *
 * The tenant still needs `settings.features.streamingStt = true`; the route refuses otherwise.
 * Not typechecked by `tsc` — gateway/scripts is outside the `src/**` include, like every other
 * operational script here.
 */
const PORT = Number(process.env.STUB_PORT ?? 3098);

// Words are released one at a time so the client sees a growing interim, then a final, the way a
// real dictation stream behaves.
const SCRIPT = ['thanks', 'for', 'taking', 'my', 'call'];

interface StubState {
  words: string[];
  timer: ReturnType<typeof setInterval> | null;
  closed: boolean;
}

const server = Bun.serve<StubState, Record<string, never>>({
  port: PORT,
  fetch(request, srv) {
    const url = new URL(request.url);
    if (url.pathname !== '/v1/listen') return new Response('not found', { status: 404 });

    // The real API rejects the upgrade with 401 when the key is missing; mirroring that is what
    // makes the adapter's auth-failure mapping testable here.
    const auth = request.headers.get('authorization');
    if (!auth?.startsWith('Token ')) return new Response('unauthorized 401', { status: 401 });

    console.log('[stub] upgrade', Object.fromEntries(url.searchParams));
    if (url.searchParams.has('encoding')) {
      console.warn('[stub] WARNING: `encoding` was sent — containerized webm/opus must not name one');
    }
    const ok = srv.upgrade(request, { data: { words: [...SCRIPT], timer: null, closed: false } });
    return ok ? undefined : new Response('upgrade failed', { status: 400 });
  },
  websocket: {
    open(ws) {
      const state = ws.data;
      state.timer = setInterval(() => {
        if (state.closed) return;
        const next = state.words.shift();
        if (next === undefined) return;
        const spoken = SCRIPT.slice(0, SCRIPT.length - state.words.length).join(' ');
        // Every other word settles into a final segment; the rest stay interim.
        const isFinal = state.words.length % 2 === 0;
        ws.send(
          JSON.stringify({
            type: 'Results',
            is_final: isFinal,
            speech_final: false,
            channel: { alternatives: [{ transcript: spoken }] },
          }),
        );
      }, 250);
    },
    message(ws, message) {
      if (typeof message !== 'string') {
        console.log(`[stub] audio ${message.byteLength}B`);
        return;
      }
      console.log('[stub] control', message);
      const frame = JSON.parse(message) as { type?: string };
      if (frame.type !== 'CloseStream') return;

      // The half-close: flush the last segment with speech_final, then Metadata, then close —
      // exactly the sequence the client's `finish()` depends on to not lose the end of a turn.
      const state = ws.data;
      state.closed = true;
      if (state.timer) clearInterval(state.timer);
      ws.send(
        JSON.stringify({
          type: 'Results',
          is_final: true,
          speech_final: true,
          channel: { alternatives: [{ transcript: SCRIPT.join(' ') }] },
        }),
      );
      ws.send(JSON.stringify({ type: 'Metadata', request_id: 'stub' }));
      ws.close();
    },
    close(ws) {
      const state = ws.data;
      state.closed = true;
      if (state.timer) clearInterval(state.timer);
      console.log('[stub] closed');
    },
  },
});

console.log(`deepgram stub listening on ws://127.0.0.1:${server.port}/v1/listen`);
