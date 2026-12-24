// How much of this repository's working Markdown would read as a report, by shape alone, and what its written names lead
// to. Run from the repository's root:
//   node --experimental-strip-types work/reports/2026-12-24-after-0-2/shape.mts
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const { detectKind } = await import(pathToFileURL(path.join(root, 'packages/core/src/kind/detect.ts')).href);
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
const files = new Set(tracked);
const folders = new Set<string>();
const byName = new Map<string, string[]>();
for (const t of tracked) {
  for (let d = path.posix.dirname(t); d !== '.'; d = path.posix.dirname(d)) folders.add(d);
  const name = path.posix.basename(t);
  byName.set(name, [...(byName.get(name) ?? []), t]);
}

const count = (text: string, re: RegExp): number => (text.match(re) ?? []).length;

/** The rule: three or more of six signs in the first 16 KB after the front matter. It reads no word and no name. */
export function signs(text: string): number {
  const head = text.replace(/^---\n[\s\S]*?\n---\n/, '').slice(0, 16 * 1024);
  const prose = head.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1.*$/gm, '');
  const words = Math.max(1, prose.split(/\s+/).length);
  const spans = count(prose, /`[^`\n]+`/g);
  return (
    Number(spans >= 4 && spans / words > 0.004) + // code spans, at least four and over 0.4% of the words
    Number(count(prose, /`[^`\s]*[\/.][A-Za-z0-9_\-\/.]*`/g) >= 2) + // spans that look like a path or a file
    Number(count(prose, /^\|? *:?-{3,}:? *\|/gm) >= 1) + // a table
    Number(count(prose, /^\s*(?:[-*+]|\d+[.)])\s/gm) >= 5) + // list items
    Number(count(prose, /^#{1,4} /gm) >= 3) + // headings
    Number(count(head, /^ {0,3}(?:```|~~~)/gm) >= 2) // a fenced block
  );
}

/** What a written name leads to: the file's folder, each folder above it, the one path that ends with it. */
function leadsTo(from: string, name: string): string {
  const here = path.posix.dirname(from);
  const has = (p: string): boolean => files.has(p) || folders.has(p);
  if (has(path.posix.normalize(path.posix.join(here, name)))) return 'its own folder';
  for (let up = here; up !== '.'; up = path.posix.dirname(up)) if (has(path.posix.join(up, name))) return 'a folder above';
  if (has(name)) return 'the root';
  const ends = (byName.get(path.posix.basename(name)) ?? []).filter((t) => t.endsWith(`/${name}`));
  return ends.length === 1 ? 'one path ends so' : ends.length > 1 ? 'several end so' : 'nothing';
}

const read = (p: string): { text: string; kind: string } => {
  const raw = readFileSync(path.join(root, p));
  return { text: raw.toString('utf8').replace(/\r\n?/g, '\n'), kind: detectKind({ path: `/${p}`, head: raw }).kind };
};
const markdown = tracked.filter((t) => t.endsWith('.md'));
const working = markdown.filter((t) => !/(^|\/)(sources|fixtures|commonplace)\//.test(t));
const pieces = markdown.filter((t) => t.includes('/commonplace/pieces/'));

const kinds: Record<string, number> = {};
let plain = 0;
let shaped = 0;
const leads = { path: {} as Record<string, number>, line: {} as Record<string, number> };
const links: Record<string, number> = {};
const lineFiles = new Set<string>();
const commits = new Set<string>();
for (const p of working) {
  const { text, kind } = read(p);
  kinds[kind] = (kinds[kind] ?? 0) + 1;
  if (kind === 'article' || kind === 'report') {
    plain++;
    if (kind === 'report' || signs(text) >= 3) shaped++;
  }
  const prose = text.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1.*$/gm, '');
  for (const m of prose.matchAll(/`(?:\.\/)?([\w@.~+\-/]*\w\.[A-Za-z]\w{0,6})(:\d+(?:-\d+)?)?`/g)) {
    if (!m[1]!.includes('/') && !m[2]) continue;
    if (m[2]) lineFiles.add(p);
    const of = m[2] ? leads.line : leads.path;
    const to = leadsTo(p, m[1]!);
    of[to] = (of[to] ?? 0) + 1;
  }
  for (const m of prose.matchAll(/`([0-9a-f]{7,40})`/g)) if (/\d/.test(m[1]!) && /[a-f]/.test(m[1]!)) commits.add(m[1]!);
  // A link to click, not a picture set in the page (`![…](…)`), and only one that leads to something here.
  for (const m of prose.matchAll(/(?<!!)\[(?:[^\[\]]|\[[^\]]*\])*\]\(<?([^)<>\s]+)>?(?:\s+"[^"]*")?\)/g)) {
    const href = m[1]!.split('#')[0]!;
    if (href === '' || /^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
    const to = path.posix.normalize(path.posix.join(path.posix.dirname(p), decodeURI(href))).replace(/\/$/, '');
    const what = folders.has(to) ? 'a folder' : !files.has(to) ? 'nothing here' : /\.(md|markdown|txt)$/i.test(to) ? 'Markdown or .txt' : path.posix.extname(to) || 'no extension';
    links[what] = (links[what] ?? 0) + 1;
  }
}
const asked = [...commits];
const there = execFileSync('git', ['cat-file', '--batch-check'], { cwd: root, encoding: 'utf8', input: `${asked.join('\n')}\n` }).split('\n').filter((l) => / commit \d+$/.test(l)).length;
const said = (of: Record<string, number>): string => {
  const all = Object.values(of).reduce((a, b) => a + b, 0);
  return `${all}: ${Object.entries(of).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round((100 * n) / all)}%`).join(', ')}`;
};
console.log(`working files ${working.length} · read today as ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`article or report ${plain} · report by shape ${shaped} (${Math.round((100 * shaped) / plain)}%)`);
console.log(`bundled pieces ${pieces.length} · report by shape ${pieces.filter((p) => signs(read(p).text) >= 3).join(', ') || 'none'}`);
console.log(`written paths ${said(leads.path)}`);
console.log(`path:line in ${lineFiles.size} files, ${said(leads.line)}`);
console.log(`local links ${Object.values(links).reduce((a, b) => a + b, 0)}: ${Object.entries(links).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`commit ids ${asked.length}, of which this clone holds ${there}`);
