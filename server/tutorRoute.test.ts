import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { AuthVerificationError, createRateLimiter } from './authAndRateLimit.ts';
import { createTutorHandler } from './tutorRoute.ts';

async function postTutor(
  handler: ReturnType<typeof createTutorHandler>,
  options: { authorization?: string; body?: unknown } = {},
): Promise<{ status: number; headers: Headers; json: Record<string, unknown> }> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.post('/api/ai/tutor', handler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/ai/tutor`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(options.authorization ? { authorization: options.authorization } : {}),
      },
      body: JSON.stringify(options.body ?? { prompt: 'Explain photosynthesis.' }),
    });
    return {
      status: response.status,
      headers: response.headers,
      json: await response.json() as Record<string, unknown>,
    };
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function makeHandler(overrides: Partial<Parameters<typeof createTutorHandler>[0]> = {}) {
  return createTutorHandler({
    verifyToken: async (token) => {
      if (token !== 'valid-test-token') throw new AuthVerificationError('Invalid authentication token.', 401, 'INVALID_TOKEN');
      return 'student-a';
    },
    minuteLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 15 }),
    hourLimiter: createRateLimiter({ windowMs: 3_600_000, maxRequests: 60 }),
    isConfigured: () => true,
    generate: async () => 'A green plant converts light energy into chemical energy.',
    ...overrides,
  });
}

test('tutor API rejects unauthenticated and invalid-token requests before invoking Gemini', async () => {
  let calls = 0;
  const handler = makeHandler({ generate: async () => { calls += 1; return 'should not run'; } });

  const missing = await postTutor(handler);
  assert.equal(missing.status, 401);
  assert.equal(missing.json.code, 'AUTH_REQUIRED');
  const invalid = await postTutor(handler, { authorization: 'Bearer invalid-token' });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.json.code, 'INVALID_TOKEN');
  assert.equal(calls, 0);
});

test('tutor API validates the body and invokes the provider only for valid authenticated input', async () => {
  let calls = 0;
  const handler = makeHandler({ generate: async () => { calls += 1; return 'Validated answer.'; } });
  const invalid = await postTutor(handler, {
    authorization: 'Bearer valid-test-token',
    body: { prompt: 'Question', unexpected: 'ignored data is unsafe' },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.code, 'UNKNOWN_FIELD');
  assert.equal(calls, 0);

  const success = await postTutor(handler, {
    authorization: 'Bearer valid-test-token',
    body: { prompt: 'Question', mode: 'concept' },
  });
  assert.equal(success.status, 200);
  assert.equal(success.json.reply, 'Validated answer.');
  assert.equal(calls, 1);
});

test('tutor API rate limits by verified UID and returns Retry-After', async () => {
  const handler = makeHandler({
    minuteLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 1 }),
  });
  const options = { authorization: 'Bearer valid-test-token', body: { prompt: 'Question' } };
  assert.equal((await postTutor(handler, options)).status, 200);
  const limited = await postTutor(handler, options);
  assert.equal(limited.status, 429);
  assert.equal(limited.json.code, 'RATE_LIMITED_MINUTE');
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
});

test('tutor API returns generic provider errors without exposing upstream details', async () => {
  const handler = makeHandler({
    generate: async () => { throw new Error('secret prompt data and private upstream stack'); },
  });
  const result = await postTutor(handler, {
    authorization: 'Bearer valid-test-token',
    body: { prompt: 'Question' },
  });
  assert.equal(result.status, 502);
  assert.equal(result.json.code, 'UPSTREAM_ERROR');
  assert.doesNotMatch(JSON.stringify(result.json), /secret prompt data|private upstream stack/);
});
