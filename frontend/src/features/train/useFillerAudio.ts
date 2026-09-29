import { useCallback, useEffect, useRef } from 'react';
import type { Gender } from '../../types';
import { aiApi, type ExperimentArms } from '../../api/gateway';
import type { CallState } from './useCallSession';

// Warmth-reactive filler bank (Phase 2 C1; warmth axis 2026-07-29). The gateway serves the clips
// (GET /ai/filler) and picks the engine folder from AI_TTS_PROVIDER, so the frontend stays engine-agnostic.
// Tone is keyed by the live warmth level instead of personality/difficulty — the thinking-sound reflects the
// prospect's current receptiveness. Voice/timbre are resolved server-side from { gender, language }.
const FILLER_VARIANTS = 3;
const BUCKETS = ['cold', 'neutral', 'warm'] as const;
type Bucket = (typeof BUCKETS)[number];

// Voice is resolved server-side from gender, so fillers default to the same gender the resolver does.
const DEFAULT_GENDER: Gender = 'female';

// Warmth → tone bucket (mirrors the gateway warmthBucket in ai-api.service.ts): 0–3.5 cold, 3.5–6.5 neutral,
// 6.5–10 warm.
export function warmthBucket(score: number): Bucket {
  if (score < 3.5) return 'cold';
  if (score < 6.5) return 'neutral';
  return 'warm';
}

const emptyBank = (): Record<Bucket, string[]> => ({ cold: [], neutral: [], warm: [] });

/**
 * Whether this call gets a filler bank at all (C1e, delivered by E15's `fillers` arm).
 *
 * Waits for the reservation: `arms` is undefined until it settles, and preloading before then would
 * spend nine requests on a call whose arm may turn out to be `off` — an off arm has to be byte-identical
 * to having no filler feature. With no bank, `nextFillerUrl` returns null and nothing is ever seeded.
 */
export function fillerBankEnabled(state: CallState, arms: ExperimentArms | undefined): boolean {
  return (state === 'active' || state === 'processing') && arms?.fillers === 'on';
}

/**
 * Preloads the filler clips for the current call (all warmth buckets × variants for language × gender) into
 * object URLs so playback is instant, and hands them out per warmth level in rotation. Returns null when the
 * target bucket has nothing loaded and no other bucket can fill in — callers simply skip the filler.
 */
export function useFillerAudio(args: {
  enabled: boolean;
  language: string;
  gender?: Gender;
  // The call's reservation (Phase E) — the gateway serves the pack for the engine pinned on it, so the
  // filler timbre matches the live reply on both tiers.
  callSessionId?: string;
}): { nextFillerUrl: (warmth: number) => string | null } {
  const bankRef = useRef<Record<Bucket, string[]>>(emptyBank());
  const cursorsRef = useRef<Record<Bucket, number>>({ cold: 0, neutral: 0, warm: 0 });
  const { enabled, language, callSessionId } = args;
  const gender = args.gender ?? DEFAULT_GENDER;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let objectUrls: string[] = [];

    void (async () => {
      const results = await Promise.all(
        BUCKETS.flatMap((bucket) =>
          Array.from({ length: FILLER_VARIANTS }, async (_, i) => {
            try {
              const blob = await aiApi.filler({ language, gender, bucket, variant: i + 1, callSessionId });
              if (!blob) return null;
              return { bucket, url: URL.createObjectURL(blob) };
            } catch {
              return null;
            }
          }),
        ),
      );

      const bank = emptyBank();
      const all: string[] = [];
      for (const r of results) {
        if (!r) continue;
        bank[r.bucket].push(r.url);
        all.push(r.url);
      }

      if (cancelled) {
        for (const url of all) URL.revokeObjectURL(url);
        return;
      }
      objectUrls = all;
      bankRef.current = bank;
      // Random starting offset per bucket so consecutive calls don't always open with the same filler.
      for (const bucket of BUCKETS) {
        cursorsRef.current[bucket] = bank[bucket].length > 0 ? Math.floor(Math.random() * bank[bucket].length) : 0;
      }
    })();

    return () => {
      cancelled = true;
      for (const url of objectUrls) URL.revokeObjectURL(url);
      bankRef.current = emptyBank();
    };
  }, [enabled, language, gender, callSessionId]);

  const nextFillerUrl = useCallback((warmth: number) => {
    const bucket = warmthBucket(warmth);
    const urls = bankRef.current[bucket];
    if (urls.length > 0) {
      const url = urls[cursorsRef.current[bucket] % urls.length] ?? null;
      cursorsRef.current[bucket] += 1;
      return url;
    }
    // Target bucket not loaded (partial bank) — reuse any other loaded bucket rather than skip the filler.
    const fallback = BUCKETS.map((b) => bankRef.current[b]).find((list) => list.length > 0);
    return fallback ? (fallback[Math.floor(Math.random() * fallback.length)] ?? null) : null;
  }, []);

  return { nextFillerUrl };
}
