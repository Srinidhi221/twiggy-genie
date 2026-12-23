import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPlaceAfterNextUserMessage } from '../lib/confirmation';

const id = 'confirmation-123';
const preview = { role: 'assistant', parts: [{ type: 'tool-preview_order', output: { confirmationId: id, total: 600 } }] };

test('blocks placement without a preview or in the same turn', () => {
  assert.equal(canPlaceAfterNextUserMessage([], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview], id), false);
  assert.equal(canPlaceAfterNextUserMessage([{ ...preview, parts: [{ type: 'tool-preview_order', output: { confirmationId: id } }] }, { role: 'assistant', parts: [{ type: 'tool-place_order' }] }], id), false);
});

test('allows only one explicit positive next user confirmation', () => {
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'Yes, confirm and place it.' }] }], id), true);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'No, do not place it.' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'What is the ETA?' }] }], id), false);
  assert.equal(canPlaceAfterNextUserMessage([preview, { role: 'user', parts: [{ type: 'text', text: 'Yes.' }] }, { role: 'user', parts: [{ type: 'text', text: 'Actually cancel.' }] }], id), false);
});
