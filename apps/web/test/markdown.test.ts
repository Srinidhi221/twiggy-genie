import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSafeMarkdown } from '../lib/markdown';

test('displays markdown as plain text without formatting markers', () => {
  assert.equal(renderSafeMarkdown('**Restaurant:** Tadka\n- **Dal**\n2. Rice'), 'Restaurant: Tadka\nDal\nRice');
});
