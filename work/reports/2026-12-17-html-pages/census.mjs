// What one-file HTML pages written by AI sessions ask of a reader, and how much of each Marxy shows today.
//
//   node census.mjs <root> <list> [--show <prefix>]
//
// <list> holds one path per line, relative to <root>. Every page is counted; only pages under --show are named
// (the rest are counted, not listed, because they belong to other projects). "Text" is the characters left once
// scripts, styles and tags are taken out: what a page shows when its scripts never run, as in Marxy's sandbox.
import fs from 'node:fs';
import path from 'node:path';

const [root, list, ...rest] = process.argv.slice(2);
const show = rest[0] === '--show' ? rest[1] : null;
const BLANK = 500;

const rows = [];
for (const rel of fs.readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean)) {
  const s = fs.readFileSync(path.join(root, rel), 'utf8');
  const tags = [...s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const external = tags.filter((m) => /\bsrc=["']https?:/i.test(m[1]));
  const text = s
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  rows.push({
    rel,
    bytes: Buffer.byteLength(s),
    scripts: tags.length > 0,
    inlineOnly: tags.length > 0 && !tags.some((m) => /\bsrc=/i.test(m[1])),
    external: external.length > 0,
    fonts: /fonts\.googleapis|fonts\.gstatic/i.test(s),
    storage: /localStorage|sessionStorage|indexedDB/.test(s),
    network: /\bfetch\(|XMLHttpRequest|WebSocket/.test(s),
    text: text.length,
  });
}

const count = (k) => rows.filter((r) => r[k]).length;
const blank = rows.filter((r) => r.text < BLANK).length;
console.log(`pages                                   ${rows.length}`);
console.log(`carry scripts                           ${count('scripts')}`);
console.log(`  only scripts written in the page      ${count('inlineOnly')}`);
console.log(`  a script from another host            ${count('external')}`);
console.log(`load Google Fonts                       ${count('fonts')}`);
console.log(`keep state in the browser's storage     ${count('storage')}`);
console.log(`ask the network from a script           ${count('network')}`);
console.log(`show under ${BLANK} characters without scripts  ${blank}`);
console.log(`bytes in all                            ${rows.reduce((a, r) => a + r.bytes, 0)}`);
if (show) {
  console.log('');
  console.log('text  scripts  page');
  for (const r of rows.filter((r) => r.rel.startsWith(show)).sort((a, b) => a.text - b.text)) {
    console.log(`${String(r.text).padStart(5)}  ${r.scripts ? 'yes    ' : 'no     '}  ${r.rel.slice(show.length)}`);
  }
}
