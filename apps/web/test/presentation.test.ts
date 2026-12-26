import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redactToolOutput, toolDetails, toolSummary } from '../lib/presentation';

test('tool output hides internal identifiers', () => {
  assert.deepEqual(redactToolOutput({ userId: 'u1', cart: { id: 'c1', restaurantId: 'R1', name: 'Kitchen', items: [{ dishId: 'D1', name: 'Dosa' }] } }), { cart: { name: 'Kitchen', items: [{ name: 'Dosa' }] } });
});

test('tool calls use compact user-facing summaries', () => {
  assert.equal(toolSummary('add_to_cart', 'output-available'), '✓ Added to cart');
  assert.equal(toolSummary('preview_order', 'output-available'), '✓ Order preview ready');
  assert.equal(toolSummary('add_to_cart', 'input-available'), 'Working…');
});

test('tool details are human-readable and never raw JSON', () => {
  const details = toolDetails('get_menu', { restaurant: { id: 'R1', name: 'Dosa House' }, dishes: [{ id: 'D1', name: 'Masala Dosa', price: 120 }] });
  assert.equal(details, 'Dosa House: Masala Dosa ₹120');
  assert.equal(details.includes('{'), false);
});
