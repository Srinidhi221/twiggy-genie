import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryRateLimited } from '../lib/retry';
import { readJsonResponse, retryReadOnly, SERVER_WAKE_MESSAGE } from '../lib/server';

test('retries rate-limited non-order operations with exponential backoff', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await retryRateLimited('search_restaurants', async () => {
    attempts += 1;
    if (attempts < 3) throw new Error('429 rate limit');
    return 'ok';
  }, async (milliseconds) => { delays.push(milliseconds); });
  assert.equal(result, 'ok');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [250, 500]);
});

test('never retries place_order automatically', async () => {
  let attempts = 0;
  await assert.rejects(() => retryRateLimited('place_order', async () => {
    attempts += 1;
    throw new Error('429 rate limit');
  }, async () => {}), /429 rate limit/);
  assert.equal(attempts, 1);
});

test('never retries add_to_cart automatically', async () => {
  let attempts = 0;
  await assert.rejects(() => retryRateLimited('add_to_cart', async () => {
    attempts += 1;
    throw new Error('429 rate limit');
  }, async () => {}), /429 rate limit/);
  assert.equal(attempts, 1);
});

test('retries transient read-only service failures and stops after recovery', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await retryReadOnly(async () => {
    attempts += 1;
    if (attempts < 3) throw Object.assign(new Error('Service unavailable'), { status: 503 });
    return 'ready';
  }, () => false, async (milliseconds) => { delays.push(milliseconds); });
  assert.equal(result, 'ready');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [500, 1000]);
});

test('sanitizes HTML and gateway responses', async () => {
  assert.deepEqual(await readJsonResponse(new Response('<html>sleeping</html>', { status: 503 })), { error: SERVER_WAKE_MESSAGE });
  assert.deepEqual(await readJsonResponse(new Response('<!doctype html><body>bad gateway</body>', { status: 200 })), { error: SERVER_WAKE_MESSAGE });
});
