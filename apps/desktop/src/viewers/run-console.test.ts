import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createPageConsole, entryOf, KEPT, refusalWords, withConsoleTap } from './run-console.ts';

const say = (k: string, t: string) => ({ m: 'marxy-page-console', k, t });

test('the tap goes in the head, else after the doctype, else first', () => {
  assert.match(withConsoleTap('<!doctype html><html><head><title>a</title></head>'), /<head><script>[\s\S]*<\/script><title>a<\/title>/);
  assert.match(withConsoleTap('<!DOCTYPE html><p>x</p>'), /^<!DOCTYPE html><script>[\s\S]*<\/script><p>x<\/p>$/);
  assert.match(withConsoleTap('<p>x</p>'), /^<script>[\s\S]*<\/script><p>x<\/p>$/);
  assert.match(withConsoleTap('<head data-x="1"><body>'), /^<head data-x="1"><script>/);
});

test('a report that is not ours, or is malformed, is no entry', () => {
  for (const bad of [null, 'x', 4, {}, { m: 'other', k: 'log', t: 'a' }, say('nope', 'a'), { m: 'marxy-page-console', k: 'log', t: 1 }, say('refused', 'not json')]) assert.equal(entryOf(bad), null);
});

test('logs and errors are kept as said; refusals and dialogs say why and that the page asked', () => {
  assert.deepEqual(entryOf(say('error', 'boom (a.js:3)')), { kind: 'error', text: 'boom (a.js:3)' });
  assert.equal(entryOf(say('refused', JSON.stringify(['https://example.org/x', 'connect-src'])))?.text, 'loading https://example.org/x · a page that runs reaches no network');
  assert.equal(refusalWords('', 'open'), 'opening a window at something · a page that runs opens no window');
  assert.match(entryOf(say('asked', 'confirm:Delete it?'))!.text, /^asked you to confirm: Delete it\? · it was answered no, a page/);
  assert.match(entryOf(say('asked', 'alert:'))!.text, /^asked to show an alert · nothing was shown/);
});

test('the console keeps the newest, says how many it let go, tells a change, and clears', () => {
  const c = createPageConsole();
  let told = 0;
  const off = c.onChange(() => told++);
  for (let i = 0; i < KEPT + 5; i++) c.take(say('log', `n${i}`));
  c.take('ignored');
  assert.equal(c.entries().length, KEPT);
  assert.equal(c.dropped(), 5);
  assert.equal(c.entries()[0]!.text, 'n5');
  assert.equal(told, KEPT + 5);
  c.clear();
  assert.deepEqual([c.entries().length, c.dropped()], [0, 0]);
  off();
  c.take(say('log', 'x'));
  assert.equal(told, KEPT + 6);
});
