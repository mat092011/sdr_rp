import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useFillerAudio, warmthBucket } from '../features/train/useFillerAudio';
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
