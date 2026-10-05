import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { fillerBankEnabled, useFillerAudio, warmthBucket } from '../features/train/useFillerAudio';
import { aiApi } from '../api/gateway';

vi.mock('../api/gateway', () => ({ aiApi: { filler: vi.fn() } }));
const mockedFiller = vi.mocked(aiApi.filler);

let urlSeq = 0;
globalThis.URL.createObjectURL = vi.fn(() => `blob:${urlSeq++}`);
globalThis.URL.revokeObjectURL = vi.fn();

describe('warmthBucket', () => {
  it('splits 0–10 into cold / neutral / warm', () => {
    expect(warmthBucket(0)).toBe('cold');
    expect(warmthBucket(3.4)).toBe('cold');
    expect(warmthBucket(3.5)).toBe('neutral');
    expect(warmthBucket(6.4)).toBe('neutral');
    expect(warmthBucket(6.5)).toBe('warm');
    expect(warmthBucket(10)).toBe('warm');
  });
});

describe('fillerBankEnabled (C1e via the E15 `fillers` arm)', () => {
  it('loads the bank on a live call whose arm is on', () => {
    expect(fillerBankEnabled('active', { fillers: 'on' })).toBe(true);
    expect(fillerBankEnabled('processing', { fillers: 'on' })).toBe(true);
  });

  it('never loads it when the arm is off', () => {
    expect(fillerBankEnabled('active', { fillers: 'off' })).toBe(false);
    expect(fillerBankEnabled('processing', { fillers: 'off' })).toBe(false);
  });

  it('waits for the reservation instead of guessing the arm', () => {
    // `processing` is the state a call sits in while the reservation is in flight — preloading then
    // would spend nine requests on a call that may turn out to be `off`.
    expect(fillerBankEnabled('processing', undefined)).toBe(false);
    expect(fillerBankEnabled('active', undefined)).toBe(false);
  });

  it('stays off outside a live call whatever the arm', () => {
    for (const state of ['idle', 'setup', 'completed'] as const) {
      expect(fillerBankEnabled(state, { fillers: 'on' })).toBe(false);
    }
  });
});

describe('useFillerAudio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    urlSeq = 0;
    mockedFiller.mockResolvedValue(new Blob(['x']));
  });

  it('preloads all buckets × variants and hands out a url per warmth level', async () => {
    const { result } = renderHook(() =>
      useFillerAudio({ enabled: true, language: 'en', gender: 'female' }),
    );

    // 3 buckets × 3 variants.
    await waitFor(() => expect(mockedFiller.mock.calls.length).toBe(9));
    await waitFor(() => expect(result.current.nextFillerUrl(5)).toMatch(/^blob:/));

    expect(result.current.nextFillerUrl(1)).toMatch(/^blob:/); // cold
    expect(result.current.nextFillerUrl(9)).toMatch(/^blob:/); // warm

    const buckets = new Set(mockedFiller.mock.calls.map((c) => c[0].bucket));
    expect([...buckets].sort()).toEqual(['cold', 'neutral', 'warm']);
  });

  it('does not preload when disabled', () => {
    const { result } = renderHook(() =>
      useFillerAudio({ enabled: false, language: 'en', gender: 'female' }),
    );
    expect(mockedFiller).not.toHaveBeenCalled();
    expect(result.current.nextFillerUrl(5)).toBeNull();
  });
});
