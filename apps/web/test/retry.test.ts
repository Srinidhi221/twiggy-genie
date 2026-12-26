import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryRateLimited } from '../lib/retry';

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
