import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectiveOrderStatus, orderStatusFromPlacement } from '../src/commerce-service.js';

test('derives the demo order lifecycle from placement time', () => {
  const placedAt = new Date('2026-12-27T00:00:00.000Z');
  const step = 60_000;
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime(), step), 'PLACED');
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime() + step, step), 'ACCEPTED');
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime() + step * 2, step), 'PREPARING');
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime() + step * 3, step), 'OUT_FOR_DELIVERY');
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime() + step * 4, step), 'DELIVERED');
  assert.equal(orderStatusFromPlacement(placedAt, placedAt.getTime() + step * 8, step), 'DELIVERED');
});

test('cancelled orders are terminal and are not auto-progressed', () => {
  const placedAt = new Date('2026-12-27T00:00:00.000Z');
  assert.equal(effectiveOrderStatus('CANCELLED', placedAt, Date.parse('2026-12-27T01:00:00.000Z')), 'CANCELLED');
  assert.equal(effectiveOrderStatus('PREPARING', placedAt, Date.parse('2026-12-27T00:01:00.000Z')), 'PREPARING');
});
