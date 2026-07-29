import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { errorHandler } from '../src/plugins/error-handler.js';
import { config } from '../src/config.js';
import { trainAssetRoutes } from '../src/routes/ai/train-assets.js';

const engine = config.AI_TTS_PROVIDER;
const assetsDir = mkdtempSync(resolve(tmpdir(), 'train-assets-'));
let app: FastifyInstance;

// Fixtures under the active engine folder (the route selects it from AI_TTS_PROVIDER).
const openerDir = resolve(assetsDir, 'openers', engine, 'en');
const fillerDir = resolve(assetsDir, 'fillers', engine, 'en', 'female');

beforeAll(async () => {
  process.env.TRAIN_ASSETS_DIR = assetsDir;
  mkdirSync(openerDir, { recursive: true });
  mkdirSync(fillerDir, { recursive: true });
  writeFileSync(resolve(openerDir, 'female.mp3'), Buffer.from('ID3-opener'));
  writeFileSync(resolve(fillerDir, 'warm-2.mp3'), Buffer.from('ID3-filler'));

  app = Fastify();
  await app.register(errorHandler);
  // Stand in for the global auth/tenant plugins so requireTenantConsistency passes.
  app.addHook('onRequest', async (req) => {
    (req as unknown as { user: unknown }).user = { tenantId: 't1' };
    (req as unknown as { tenant: unknown }).tenant = { id: 't1' };
  });
  await app.register(trainAssetRoutes);
  await app.ready();
});

afterAll(async () => {
  await app.close();
  rmSync(assetsDir, { recursive: true, force: true });
  delete process.env.TRAIN_ASSETS_DIR;
});

describe('GET /ai/opener', () => {
  test('serves the clip for a valid (language, gender)', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/opener?language=en&gender=female' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('audio/mpeg');
    expect(res.body).toBe('ID3-opener');
  });

  test('404 when the clip is not generated', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/opener?language=de&gender=male' });
    expect(res.statusCode).toBe(404);
  });

  test('400 on an out-of-enum language (no path traversal reaches disk)', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/opener?language=../etc&gender=female' });
    expect(res.statusCode).toBe(400);
  });
});

describe('GET /ai/filler', () => {
  test('serves the clip for a valid (language, gender, bucket, variant)', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/filler?language=en&gender=female&bucket=warm&variant=2' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('ID3-filler');
  });

  test('400 on an out-of-enum bucket', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/filler?language=en&gender=female&bucket=hot&variant=1' });
    expect(res.statusCode).toBe(400);
  });

  test('400 on an out-of-range variant', async () => {
    const res = await app.inject({ method: 'GET', url: '/ai/filler?language=en&gender=female&bucket=warm&variant=9' });
    expect(res.statusCode).toBe(400);
  });
});
