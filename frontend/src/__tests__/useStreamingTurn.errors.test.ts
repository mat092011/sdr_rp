import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useStreamingTurn,
  NETWORK_ERROR_KEY,
  TURN_FAILED_KEY,
} from '../features/train/useStreamingTurn';
import type { CallSession } from '../features/train/useCallSession';
import { aiApi } from '../api/gateway';

vi.mock('../api/gateway', () => ({
  aiApi: {
    chatStream: vi.fn(),
    transcribe: vi.fn(),
    opener: vi.fn(),
  },
}));

const mockedChatStream = vi.mocked(aiApi.chatStream);
const mockedTranscribe = vi.mocked(aiApi.transcribe);

async function* emptyStream() {
  yield { type: 'done' as const, prospectResponse: 'Hello?', warmthDelta: 0, model: 'm', tokensIn: 1, tokensOut: 1 };
}

function makeSession(): CallSession {
  return {
    state: 'active',
    callType: 'cold_call',
    persona: { name: 'Alex', title: 'VP', company: 'Corp' },
    language: 'en',
    difficulty: 2,
    transcript: [],
    warmthScore: 5,
    turnIndex: 1,
    startedAt: Date.now(),
  } as unknown as CallSession;
}

// E14 — the rep must never read a raw provider or browser message. "Failed to fetch" is what a browser
// throws when a fetch never gets a response, and it reached the call screen verbatim before this.
describe('useStreamingTurn error surface', () => {
  const ttsQueue = {
    enqueue: vi.fn(),
    enqueueClip: vi.fn(),
    seedFiller: vi.fn(),
    reset: vi.fn(),
    primeVoice: vi.fn(),
    isPlaying: false,
  };
  const mutations = {
    appendUserTurn: vi.fn(),
    appendProspectTurn: vi.fn(),
    setProcessing: vi.fn(),
    setActive: vi.fn(),
    setSessionError: vi.fn(),
  };
  const sessionRef = { current: makeSession() };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionRef.current = makeSession();
    mockedChatStream.mockReturnValue(emptyStream() as ReturnType<typeof aiApi.chatStream>);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function render() {
    return renderHook(() => useStreamingTurn(sessionRef, mutations, ttsQueue as never));
  }

  function errorKeys() {
    return mutations.setSessionError.mock.calls.map(([key]) => key);
  }

  it('shows the network key — not the browser message — when the transcription fetch fails', async () => {
    mockedTranscribe.mockRejectedValue(new TypeError('Failed to fetch'));
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(mutations.setSessionError).toHaveBeenCalledWith(NETWORK_ERROR_KEY);
    expect(errorKeys()).not.toContain('Failed to fetch');
    expect(mutations.setActive).toHaveBeenCalled();
    expect(mockedChatStream).not.toHaveBeenCalled();
    // Bounded: it retries a dropped connection, it does not sit on the turn forever.
    expect(mockedTranscribe).toHaveBeenCalledTimes(3);
  });

  // The fallback transcription is the turn's last line of defence — by the time it runs, the uplink
  // has already failed or was never open, and this blob is the only copy of what the rep said. Firing
  // it once lost the turn outright to a three-second connectivity drop (2026-08-18).
  it('retries the transcription when the connection dropped, and keeps the turn', async () => {
    mockedTranscribe
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ text: 'Hello there.' });
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(mockedTranscribe).toHaveBeenCalledTimes(2);
    expect(mutations.appendUserTurn).toHaveBeenCalledWith('Hello there.');
    expect(errorKeys().filter((key) => key !== null)).toEqual([]);
  });

  it('does not retry an answer the gateway actually gave', async () => {
    // A rejection that came back from the server is a verdict, not a dropped packet.
    mockedTranscribe.mockRejectedValue(new Error('Transcription failed'));
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(mockedTranscribe).toHaveBeenCalledTimes(1);
  });

  it('shows the generic key — not the provider text — when the gateway rejects the turn', async () => {
    mockedTranscribe.mockRejectedValue(new Error('Transcription failed'));
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(mutations.setSessionError).toHaveBeenCalledWith(TURN_FAILED_KEY);
    expect(errorKeys()).not.toContain('Transcription failed');
  });

  it('stays silent when the turn was aborted, rather than reporting a failure', async () => {
    mockedTranscribe.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    // setSessionError(null) at turn start is the reset; no error key may follow it.
    expect(errorKeys().filter((key) => key !== null)).toEqual([]);
    // And an abandoned turn is never retried into.
    expect(mockedTranscribe).toHaveBeenCalledTimes(1);
  });

  // Regression cover for the cause: transcription was the one Train call with no signal, so an aborted
  // turn left its upload running and could not recognise the eventual failure as its own abort.
  it('ties the transcription request to the turn signal', async () => {
    mockedTranscribe.mockResolvedValue({ text: 'Hello there.' });
    const { result } = render();

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(mockedTranscribe).toHaveBeenCalledWith(expect.any(Blob), 'en', expect.any(AbortSignal));
  });
});
