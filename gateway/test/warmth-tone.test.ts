import { describe, expect, test } from 'bun:test';
import { warmthBucket, warmthInstructions, cartesiaWarmthConfig } from '../src/services/ai/ai-api.service.js';

describe('warmthBucket', () => {
  test('maps the 0–10 range to cold / neutral / warm', () => {
    expect(warmthBucket(0)).toBe('cold');
    expect(warmthBucket(3.4)).toBe('cold');
    expect(warmthBucket(3.5)).toBe('neutral');
    expect(warmthBucket(5)).toBe('neutral');
    expect(warmthBucket(6.4)).toBe('neutral');
    expect(warmthBucket(6.5)).toBe('warm');
    expect(warmthBucket(10)).toBe('warm');
  });
});

describe('warmthInstructions (OpenAI tone)', () => {
  test('cold, neutral and warm produce distinct instructions', () => {
    const cold = warmthInstructions(1);
    const neutral = warmthInstructions(5);
    const warm = warmthInstructions(9);
    expect(cold).not.toBe(neutral);
    expect(neutral).not.toBe(warm);
    expect(cold).toMatch(/cold|curt|flat/i);
    expect(warm).toMatch(/warm|engaged|friendly/i);
  });
});

describe('cartesiaWarmthConfig (generation_config JSON)', () => {
  test('cold is faster/neutral, warm is slower/content', () => {
    const cold = JSON.parse(cartesiaWarmthConfig(1)) as { emotion: string; speed: number };
    const warm = JSON.parse(cartesiaWarmthConfig(9)) as { emotion: string; speed: number };
    expect(cold.speed).toBeGreaterThan(warm.speed);
    expect(warm.emotion).toBe('content');
    // Only emotion values already exercised by the persona path are used (valid Cartesia enum).
    expect(['neutral', 'content', 'calm']).toContain(cold.emotion);
  });
});
