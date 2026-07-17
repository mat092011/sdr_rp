import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useStreamingTurn, NO_SPEECH_KEY } from '../features/train/useStreamingTurn';
import type { CallSession, CallConfig } from '../features/train/useCallSession';
import { aiApi } from '../api/gateway';

vi.mock('../api/gateway', () => ({
  aiApi: {
    chatStream: vi.fn(),
    transcribe: vi.fn(),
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

describe('useStreamingTurn filler seeding', () => {
  const ttsQueue = {
    enqueue: vi.fn(),
    seedFiller: vi.fn(),
    reset: vi.fn(),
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
  });

  function render(getFillerUrl?: () => string | null) {
    return renderHook(() =>
      useStreamingTurn(sessionRef, mutations, ttsQueue as never, getFillerUrl),
    );
  }

  it('seeds the filler after reset and before the turn opens on submitStreamingTurn', async () => {
    const getFillerUrl = vi.fn(() => 'blob:filler');
    const { result } = render(getFillerUrl);

    await act(() => result.current.submitStreamingTurn(new Blob(['a']), 'I have a question.'));

    expect(ttsQueue.seedFiller).toHaveBeenCalledWith('blob:filler');
    const resetOrder = ttsQueue.reset.mock.invocationCallOrder[0]!;
    const seedOrder = ttsQueue.seedFiller.mock.invocationCallOrder[0]!;
    const streamOrder = mockedChatStream.mock.invocationCallOrder[0]!;
    expect(resetOrder).toBeLessThan(seedOrder);
    expect(seedOrder).toBeLessThan(streamOrder);
  });

  it('never seeds a filler for the opener', async () => {
    const getFillerUrl = vi.fn(() => 'blob:filler');
    const { result } = render(getFillerUrl);

    const config = {
      callType: 'cold_call',
      persona: { name: 'Alex', title: 'VP', company: 'Corp' },
      language: 'en',
      difficulty: 2,
    } as unknown as CallConfig;
    await act(() => result.current.streamOpener(config));

    expect(ttsQueue.seedFiller).not.toHaveBeenCalled();
    expect(mockedChatStream).toHaveBeenCalled();
  });

  it('skips seeding when no filler is available', async () => {
    const { result } = render(() => null);

    await act(() => result.current.submitStreamingTurn(new Blob(['a']), 'Hello.'));

    expect(ttsQueue.seedFiller).not.toHaveBeenCalled();
    expect(mockedChatStream).toHaveBeenCalled();
  });

  it('kills the filler via reset on an empty transcript', async () => {
    mockedTranscribe.mockResolvedValue({ text: '   ' } as Awaited<ReturnType<typeof aiApi.transcribe>>);
    const { result } = render(() => 'blob:filler');

    await act(() => result.current.submitStreamingTurn(new Blob(['a'])));

    expect(ttsQueue.seedFiller).toHaveBeenCalled();
    // One reset at turn start + one from the EmptyTranscriptError path.
    expect(ttsQueue.reset.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(mutations.setSessionError).toHaveBeenCalledWith(NO_SPEECH_KEY);
    expect(mockedChatStream).not.toHaveBeenCalled();
  });
});
