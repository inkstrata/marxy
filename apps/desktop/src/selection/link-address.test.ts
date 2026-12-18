// What a selected link leads to and what the menu's head calls it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Selection } from './selection.ts';
import { linkKind, linkName, selectedLinkUrl } from './link-address.ts';

test('a link leads inside the document, to the web, to a file, or by a scheme Marxy never opens', () => {
  assert.equal(linkKind('#install'), 'inside');
  assert.equal(linkKind('https://example.org/a'), 'web');
  assert.equal(linkKind('mailto:a@b.c'), 'web');
  assert.equal(linkKind('notes.md'), 'file');
  assert.equal(linkKind('../docs/notes.md#x'), 'file');
  assert.equal(linkKind('C:/r/notes.md'), 'file');
  assert.equal(linkKind('javascript:alert(1)'), 'other');
  assert.equal(linkKind('ftp://host/x'), 'other');
});

test('the head names the target: the heading, the host, the mail address, the file', () => {
  assert.equal(linkName('#install'), '#install');
  assert.equal(linkName('https://example.org/a/b?c'), 'example.org');
  assert.equal(linkName('mailto:reader@example.org?subject=hi'), 'reader@example.org');
  assert.equal(linkName('../docs/my%20notes.md#part'), 'my notes.md');
  assert.equal(linkName('folder/'), 'folder');
});

test('only a link node with an address is a link', () => {
  const link = { kind: 'node', node: { type: 'link', url: ' other.md ' }, el: {} } as unknown as Selection;
  assert.equal(selectedLinkUrl(link), 'other.md');
  assert.equal(selectedLinkUrl({ kind: 'node', node: { type: 'link', url: '' }, el: {} } as unknown as Selection), null);
  assert.equal(selectedLinkUrl({ kind: 'node', node: { type: 'paragraph' }, el: {} } as unknown as Selection), null);
  assert.equal(selectedLinkUrl({ kind: 'none' }), null);
});
