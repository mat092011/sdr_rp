import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useStreamingTurn, NO_SPEECH_KEY } from '../features/train/useStreamingTurn';
import type { CallSession, CallConfig } from '../features/train/useCallSession';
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
const mockedOpener = vi.mocked(aiApi.opener);

// playPrerecordedOpener creates an object URL from the fetched blob; jsdom has no implementation.
globalThis.URL.createObjectURL = vi.fn(() => 'blob:opener');
globalThis.URL.revokeObjectURL = vi.fn();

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
  });

  function render(getFillerUrl?: (warmth: number) => string | null) {
    return renderHook(() =>
      useStreamingTurn(sessionRef, mutations, ttsQueue as never, getFillerUrl),
    );
  }

  const openerConfig = {
    callType: 'cold_call',
    persona: { name: 'James', title: 'VP', company: 'Corp', gender: 'male' },
    language: 'en',
    difficulty: 2,
  } as unknown as CallConfig;

  it('seeds the filler after reset and before the turn opens on submitStreamingTurn', async () => {
    const getFillerUrl = vi.fn(() => 'blob:filler');
    const { result } = render(getFillerUrl);

    await act(() => result.current.submitStreamingTurn(new Blob(['a']), 'I have a question.'));

    expect(ttsQueue.seedFiller).toHaveBeenCalledWith('blob:filler');
    // Filler tone is picked from the live warmth level.
    expect(getFillerUrl).toHaveBeenCalledWith(5);
    const resetOrder = ttsQueue.reset.mock.invocationCallOrder[0]!;
    const seedOrder = ttsQueue.seedFiller.mock.invocationCallOrder[0]!;
    const streamOrder = mockedChatStream.mock.invocationCallOrder[0]!;
    expect(resetOrder).toBeLessThan(seedOrder);
    expect(seedOrder).toBeLessThan(streamOrder);
  });

  it('never seeds a filler for the live opener fallback', async () => {
    const getFillerUrl = vi.fn(() => 'blob:filler');
    const { result } = render(getFillerUrl);

    await act(() => result.current.streamOpener(openerConfig));

    expect(ttsQueue.seedFiller).not.toHaveBeenCalled();
    expect(mockedChatStream).toHaveBeenCalled();
  });

  it('names the reserved call on the turn it streams, so the usage row carries its arms (E15)', async () => {
    sessionRef.current = { ...makeSession(), callSessionId: 'cs-1' };
    const { result } = render(() => null);

    await act(() => result.current.submitStreamingTurn(new Blob(['a']), 'Hello.'));

    expect(mockedChatStream.mock.calls[0]![0].callSessionId).toBe('cs-1');
  });

  it('names the reserved call on the live opener fallback too', async () => {
    const { result } = render(() => null);

    await act(() => result.current.streamOpener(openerConfig, 'cs-1'));

    expect(mockedChatStream.mock.calls[0]![0].callSessionId).toBe('cs-1');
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

  it('plays the pre-recorded opener: seeds the fixed line and enqueues the clip, no live stream', async () => {
    mockedOpener.mockResolvedValue(new Blob(['mp3']));
    const { result } = render(() => null);

    await act(() => result.current.playPrerecordedOpener(openerConfig));

    expect(mockedOpener).toHaveBeenCalledWith({ language: 'en', gender: 'male' });
    // EN male fixed line.
    expect(mutations.appendProspectTurn).toHaveBeenCalledWith('Hello, this is James.', 0);
    expect(ttsQueue.enqueueClip).toHaveBeenCalledWith('blob:opener');
    expect(mutations.setActive).toHaveBeenCalled();
    expect(mockedChatStream).not.toHaveBeenCalled();
  });

  it('falls back to the live opener when no pre-recorded clip exists', async () => {
    mockedOpener.mockResolvedValue(null);
    const { result } = render(() => null);

    await act(() => result.current.playPrerecordedOpener(openerConfig));

    expect(ttsQueue.enqueueClip).not.toHaveBeenCalled();
    // Live path: primed voice + chat stream.
    expect(ttsQueue.primeVoice).toHaveBeenCalled();
    expect(mockedChatStream).toHaveBeenCalled();
  });
});
