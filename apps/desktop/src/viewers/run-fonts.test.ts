import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FONT_FILES } from '../fonts/files.mjs';
import { SHIPPED, withShippedFonts } from './run-fonts.ts';

const link = (q: string): string => `<!doctype html><html><head><title>t</title><link rel="stylesheet" href="https://fonts.googleapis.com/${q}"></head><body>x`;
const faces = (html: string): string[] => [...html.matchAll(/font-family:"([^"]+)";src:url\("([^"]+)"\)/g)].map((m) => `${m[1]} ${m[2]}`);

test('a family Marxy ships is declared just before the link that asks Google for it, and no other is', () => {
  const html = link('css2?family=Inter:wght@400;700&amp;family=Fraunces:opsz@9..144&family=JetBrains+Mono&display=swap');
  const out = withShippedFonts(html);
  assert.deepEqual(faces(out), ['Inter .marxy-fonts/InterVariable.woff2', 'JetBrains Mono .marxy-fonts/JetBrainsMono.ttf']);
  const added = /<style>.*?<\/style>(?=<link)/.exec(out)![0];
  assert.equal(out.replace(added, ''), html, 'nothing else of the page is touched');
});

test('the older address and an @import ask as well', () => {
  assert.deepEqual(faces(withShippedFonts(link('css?family=Literata:400,700|Source+Serif+4'))), [
    'Literata .marxy-fonts/Literata.ttf',
    'Literata .marxy-fonts/Literata-Italic.ttf',
    'Source Serif 4 .marxy-fonts/SourceSerif4.ttf',
  ]);
  const imported = withShippedFonts('<!doctype html><style>@import url(https://fonts.googleapis.com/css2?family=Inter);</style>');
  assert.match(imported, /^<!doctype html><style>@font-face.*<\/style><style>@import/);
});

test('a page that asks for none of them is the same text', () => {
  for (const html of ['<p>x', link('css2?family=Fraunces'), link('css2?family=constructor'), 'https://fonts.googleapis.com/css2?family=Inter']) assert.equal(withShippedFonts(html), html);
});

test('what a script or a comment holds as text is left as it is, and a letter that grows in lower case moves nothing', () => {
  const held = (q: string): string => `<script>const t = '<link href="https://fonts.googleapis.com/css2?family=${q}">';</script><!-- <link href="//fonts.googleapis.com/css2?family=${q}"> -->`;
  assert.equal(withShippedFonts(held('Inter')), held('Inter'));
  const html = `<title>İİİ</title>${held('Literata')}${link('css2?family=Inter')}`;
  const out = withShippedFonts(html);
  assert.deepEqual(faces(out), ['Inter .marxy-fonts/InterVariable.woff2']);
  assert.match(out, /<title>t<\/title><style>@font-face[^<]*<\/style><link rel/);
});

test('a page of tags that never close is read once', () => {
  const at = performance.now();
  withShippedFonts('<script '.repeat(200_000));
  withShippedFonts('<!--<style'.repeat(200_000));
  assert.ok(performance.now() - at < 1000);
});

test('the shipped faces are the ones the app declares for itself, and each is in the build', () => {
  const css = readFileSync(new URL('../fonts/fonts.css', import.meta.url), 'utf8');
  const own = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map(([rule]) => {
    const of = (name: string): string => new RegExp(`${name}:\\s*([^;]+);`).exec(rule)![1]!.replaceAll('"', '').trim();
    return `${of('font-family')} ${/url\("?\.\/fonts\/([^")]+)/.exec(rule)![1]} ${of('font-weight')} ${of('font-style')}`;
  });
  assert.deepEqual(Object.entries(SHIPPED).flatMap(([family, files]) => files.map((f) => `${family} ${f.file} ${f.weight} ${f.style}`)), own);
  for (const f of Object.values(SHIPPED).flat()) assert.ok(FONT_FILES.some((x) => x.to === `fonts/${f.file}`), f.file);
});
