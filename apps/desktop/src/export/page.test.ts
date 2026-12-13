// withIdPrefix: the ids of one file's page and the links to them, set apart from another file's in a joined page.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { withIdPrefix } from './page.ts';

test('an id and a link to it get the prefix; a link to the top and other links do not', () => {
  const html = '<h1 id="notes">Notes</h1><p><a href="#notes">up</a> <a href="#">top</a> <a href="https://x.test/#a">out</a></p><sup id="marxy-fnref-1"><a href="#marxy-fn-1">1</a></sup>';
  assert.equal(
    withIdPrefix(html, 'f2-'),
    '<h1 id="f2-notes">Notes</h1><p><a href="#f2-notes">up</a> <a href="#">top</a> <a href="https://x.test/#a">out</a></p><sup id="f2-marxy-fnref-1"><a href="#f2-marxy-fn-1">1</a></sup>',
  );
});

test('text, code and attribute values that look like ids are left alone', () => {
  const html = '<p title="id=&quot;x&quot;">say id="x" and href="#y" <code>&lt;a id="z"&gt;</code></p><img alt="id=&quot;q&quot;"><span data-id="k">s</span>';
  assert.equal(withIdPrefix(html, 'f1-'), html);
});
