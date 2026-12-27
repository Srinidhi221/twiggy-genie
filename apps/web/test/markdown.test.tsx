import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderSafeMarkdown } from '../lib/markdown';

test('renders bold and lists without interpreting raw HTML', () => {
  const html = renderToStaticMarkup(renderSafeMarkdown('**Restaurant:** Tadka\n- **Dal**\n- <script>alert(1)</script>'));

  assert.match(html, /<strong>Restaurant:<\/strong>/);
  assert.match(html, /<ul><li><strong>Dal<\/strong><\/li>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});
