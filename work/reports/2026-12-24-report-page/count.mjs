// How the finding rule reads every Markdown page of the repository. node count.mjs <checkout>
import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const root = process.argv[2]; const core = await import(pathToFileURL(root + '/packages/core/src/index.ts').href);
const ID = /^[A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\d{1,4}[a-z]?(?!\w)/; const TAG = /^\s*\[[^\]\n]{1,24}\]/; const SEP = /^\s?[·:.\u2013\u2014-](?=\s)/;
const text = (n) => n.value ?? (n.children ?? []).map(text).join('');
const files = execSync('git ls-files "*.md"', { cwd: root, encoding: 'utf8' }).trim().split('\n').filter((f) => !f.startsWith('fixtures/corpus'));
const n = { pages: 0, lists: 0, items: 0, heads: 0, tables: 0, rows: 0, one: 0 }; const odd = new Map(); const pages = new Set(); let headsBySection = [];
const read = (s) => { const m = ID.exec(s); if (!m) return null; const rest = s.slice(m[0].length); return { id: m[0], stem: m[0].replace(/\d+[a-z]?$/, ''), sep: SEP.test(rest), tag: TAG.test(rest), end: rest.trim() === '' }; };
const note = (l, f) => { if (/^(UTF|SHA|ISO|H|MP|ES|A|B|X|P|M|RFC|HTTP|WCAG)-?$/.test(l.stem)) odd.set(l.stem, (odd.get(l.stem) ?? new Set()).add(f + ' ' + l.id)); };
for (const f of files) {
  const bytes = readFileSync(root + '/' + f); let ast; try { ast = core.parseMarkdown(new Uint8Array(bytes), { file: f }); } catch (e) { if (!n.err) console.log(f, e.message, Object.keys(core).filter((k) => /parse|buffer/i.test(k)).join(' ')); n.err = (n.err ?? 0) + 1; if (n.err > 2) process.exit(1); continue; }
  const doc = ast.ast ?? ast; let hit = false; let hs = 0;
  const go = (x) => {
    if (x.type === 'list' && !x.ordered) { const ls = x.children.map((c) => read(text(c.children[0] ?? {}).trimStart())).filter(Boolean); const st = new Map(); for (const l of ls) st.set(l.stem, (st.get(l.stem) ?? 0) + 1); if (ls.length * 2 >= x.children.length && ([...st.values()].some((v) => v > 1) || ls.some((l) => l.tag))) { n.lists++; n.items += ls.length; if (ls.length === 1) n.one++; ls.forEach((l) => note(l, f)); hit = true; } }
    if (x.type === 'heading') { const l = read(text(x).trimStart()); if (l && (l.sep || l.tag)) { n.heads++; hs++; note(l, f); hit = true; } }
    if (x.type === 'table') { const b = x.children.slice(1); const ls = b.map((r) => read(text(r.children[0] ?? {}).trim())); if (b.length && ls.every((l) => l?.end)) { n.tables++; n.rows += b.length; hit = true; ls.forEach((l) => note(l, f)); } }
    for (const c of x.children ?? []) if (c.children) go(c);
  };
  go(doc); n.pages++; if (hit) pages.add(f); if (hs) headsBySection.push(hs);
}
headsBySection.sort((a, b) => a - b); console.log(files.length, n, 'pages with findings', pages.size, 'heading findings per page: median', headsBySection[headsBySection.length >> 1], 'max', headsBySection.at(-1));
for (const [k, v] of odd) console.log(k, v.size, [...v].slice(0, 4).join(' | '));
