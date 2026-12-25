// Which column of a table of findings is the sentence, by the design's rule, over every tracked Markdown file of a checkout:
// node count-sentence.mjs <checkout>
import { readFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
const root = process.argv[2] + '/'; const ID = /^[A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\d{1,4}[a-z]?$/;
const plain = (c) => c.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*/g, '').trim();
// A cell's own words: no code span, no run with a slash in it, no single run as long as a file's name.
const words = (c) => c.replace(/`[^`]*`/g, '').split(/\s+/).filter((w) => !w.includes('/') && (w.length <= 20 || /[\u3000-\u9fff\uac00-\ud7af]/.test(w))).join(' ').trim();
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(plain);
let n = 0, none = [], other = [], two = 0;
for (const f of execSync('git ls-files "*.md"', { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).trim().split('\n')) {
  const L = readFileSync(root + f, 'utf8').split(/\r?\n/);
  for (let i = 1; i < L.length; i++) { if (!/^\s*\|?[\s:|-]+$/.test(L[i]) || !L[i].includes('-') || !L[i - 1].includes('|') || !L[i].includes('|')) continue;
    const head = cells(L[i - 1]); const rows = []; let j = i + 1; for (; j < L.length && L[j].includes('|'); j++) rows.push(cells(L[j]));
    if (!rows.length || !rows.every((r) => ID.test(r[0].replace(/`/g, '')))) continue; n++;
    if (head.length < 3) two++;
    let s = -1; for (let c = 1; c < head.length && s < 0; c++) { const v = rows.map((r) => r[c] ?? '').filter(Boolean); if (v.length && v.every((x) => /^\[[^\]]{1,24}\]$/.test(x))) continue; if (v.filter((x) => words(x).length > 20).length * 2 >= v.length && v.length) s = c; }
    if (s < 0) none.push(`${f}:${i} ${head.join(' | ').slice(0, 90)}`); else if (s > 1) other.push(`${f}:${i} -> ${head[s]} of ${head.join(' | ').slice(0, 90)}`); } }
console.log({ n, two, none: none.length, other: other.length }); console.log(none.join('\n')); console.log('--'); console.log(other.join('\n'));
