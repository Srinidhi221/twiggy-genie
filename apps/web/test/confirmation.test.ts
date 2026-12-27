import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPlaceAfterNextUserMessage } from '../lib/confirmation';
import { needsClarification } from '../lib/clarification';

const id = 'confirmation-123';
const preview = { role: 'assistant', parts: [{ type: 'tool-preview_order', output: { confirmationId: id, total: 600 } }] };

test('blocks placement without a preview or in the same turn', () => {
  assert.equal(canPlaceAfterNextUserMessage([], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview], id), false);
  assert.equal(canPlaceAfterNextUserMessage([{ ...preview, parts: [{ type: 'tool-preview_order', output: { confirmationId: id } }] }, { role: 'assistant', parts: [{ type: 'tool-place_order' }] }], id), false);
});

test('allows only one explicit positive next user confirmation', () => {
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'Yes, confirm and place it.' }] }], id), true);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'place this order' }] }], id), true);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'No, do not place it.' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'What is the ETA?' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'Yes.' }] }, { role: 'user', parts: [{ type: 'text', text: 'Actually cancel.' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'Yes, make it two.' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'What is the ETA?' }] }, { role: 'user', parts: [{ type: 'text', text: 'Yes, confirm and place the order.' }] }], id), true);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'assistant', parts: [{ type: 'tool-add_to_cart', state: 'output-available' }] }, { role: 'user', parts: [{ type: 'text', text: 'Yes, confirm and place it.' }] }], id), false);
  const highPreview = { role: 'assistant', parts: [{ type: 'tool-preview_order', output: { confirmationId: id, total: 2500, requiresExtraConfirmation: true } }] };
  assert.equal(canPlaceAfterNextUserMessage([highPreview, { role: 'user', parts: [{ type: 'text', text: 'Yes, place the order.' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([highPreview, { role: 'user', parts: [{ type: 'text', text: 'Yes, I confirm the total of Rs 2500.' }] }], id), true);
});

test('server preflight asks exactly one clarification for ambiguous requests', () => {
  assert.equal(needsClarification([{ role: 'user', parts: [{ type: 'text', text: 'make it two' }] }]), 'What dish would you like me to make that quantity of?');
  assert.equal(needsClarification([{ role: 'user', parts: [{ type: 'text', text: 'something nice' }] }]), 'What kind of food would you like, and what budget should I use?');
  assert.equal(needsClarification([{ role: 'user', parts: [{ type: 'text', text: 'Find vegetarian food under Rs 500' }] }]), null);
});
