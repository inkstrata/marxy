// Builds this report as one HTML page: README.md through Marxy's own renderer, in the Ink look's colours (paper by
// day), with the pictures and the prototype in it. Nothing it writes is committed.
//   node --experimental-strip-types work/reports/2026-12-04-mods/page.mjs [--out <dir>] [--single] [--link <url>]
//   --out <dir>    where it goes (default work/shots/mods-page, which git ignores)
//   --single       one file, mods.html, with the pictures and the prototype inside it; without it, index.html with
//                  prototype.html and the pictures copied beside it
//   --link <url>   where the report lives (its pull request, or its folder on main), linked under the title
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const { renderSafeHtml } = await import(new URL('../../../packages/core/src/render/index.ts', import.meta.url).href);

const o = { out: join(root, 'work/shots/mods-page'), single: false, link: '' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--out') o.out = argv[++i];
  else if (argv[i] === '--single') o.single = true;
  else if (argv[i] === '--link') o.link = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const PICTURES = ['look.png', 'side.png', 'kind.png', 'git.png'];

let html = renderSafeHtml(readFileSync(join(here, 'README.md'), 'utf8')).html;
// The renderer marks every element with the bytes it came from; a page nobody edits has no use for them.
html = html.replace(/ data-marxy-[se]="\d+"/g, '');

// Every section heading gets a name to link to. The renderer's allow-list drops an id that starts with a digit.
const used = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
html = html.replace(/<(h[23])((?![^>]* id=)[^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
  const words = inner.replace(/<[^>]+>/g, '').toLowerCase().replace(/&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let id = (/^[a-z]/.test(words) ? words : 's' + words).slice(0, 36).replace(/-$/, '');
  while (used.has(id)) id += '-x';
  used.add(id);
  return `<${tag} id="${id}"${attrs}>${inner}</${tag}>`;
});

// On a page the prototype can run, so its section moves up from the end to stand right after the bottom line.
const protoAt = html.search(/<h2 id="the-prototype"/);
const firstAt = html.search(/<h2 id="s1-/);
if (protoAt < 0 || firstAt < 0 || protoAt < firstAt) throw new Error('the report no longer has the sections this script moves');
const live = o.single
  ? `<iframe title="The prototype" srcdoc="${esc(readFileSync(join(here, 'prototype.html'), 'utf8'))}"></iframe>`
  : '<iframe title="The prototype" src="prototype.html"></iframe>';
const alone = o.single ? '' : ' <a href="prototype.html">Open it on its own.</a>';
const proto = `${html.slice(protoAt)}\n<div class="live">${live}</div>\n<p class="unfit">The prototype draws a desktop window and needs a screen at least 1,100 pixels wide.${alone}</p>\n`;
html = html.slice(0, firstAt) + proto + html.slice(firstAt, protoAt);

// Contents, after the opening paragraph.
const h2s = [...html.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2].replace(/<[^>]+>/g, '') }));
const short = (t) => t.replace(/^(\d+)\. /, '$1 ').replace(/[:,].*$/, '');
const toc = `<nav class="toc" aria-label="Contents">${h2s.map((h) => `<a href="#${h.id}">${short(h.text)}</a>`).join('')}</nav>`;
const where = o.link ? `<p class="where"><a href="${esc(o.link)}">${esc(o.link.replace(/^https:\/\//, ''))}</a></p>` : '';
html = html.replace(/(<h1[\s\S]*?<\/h1>)\s*(<p[\s\S]*?<\/p>)/, (all, h1, p) => `${h1}\n${where}\n${p.replace('<p', '<p class="lede"')}\n${toc}`);

// Wide things get a box of their own to scroll in, so the page never scrolls sideways.
html = html.replace(/<table[\s\S]*?<\/table>/g, (t) => `<div class="wide">${t}</div>`);
const src = (name) => (o.single ? `data:image/png;base64,${readFileSync(join(here, name)).toString('base64')}` : name);
html = html.replace(/<p>\s*<img src="([^"]+)" alt="([^"]*)"\s*\/?>\s*<\/p>/g, (all, name, alt) => {
  if (!PICTURES.includes(name)) throw new Error(`a picture this script does not know: ${name}`);
  return `<figure><img src="${src(name)}" alt="${alt}" width="1800" height="1080"></figure>`;
});
// The owner's decisions are boxes to tick on paper, not controls.
html = html.replace(/<li>\s*<input type="checkbox"[^>]*>\s*/g, '<li class="open"><span class="box" aria-hidden="true"></span>');

const css = `:root {
  /* One reading column at Marxy's measure, set left; tables, code and pictures run wider on the same left edge.
     The colours are the Ink look's: its paper by day, its near-black by night. */
  --bg: #faf8f4; --text: #1f1d1a; --strong: #0f0e0d; --second: #56524b; --accent: #285a84; --rule: #e4e0d8; --surface: #f2efe9;
  --font-text: Literata, "Iowan Old Style", Charter, "Sitka Text", Cambria, Georgia, serif;
  --font-ui: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", sans-serif;
  --font-mono: "JetBrains Mono", "Cascadia Mono", Consolas, "SF Mono", Menlo, monospace;
  --measure: 34rem;
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg: #151412; --text: #e0dbd1; --strong: #f3eee5; --second: #b1ab9f; --accent: #8fb4dd; --rule: #2c2a27; --surface: #24221f; color-scheme: dark; }
}
:root[data-theme="dark"] { --bg: #151412; --text: #e0dbd1; --strong: #f3eee5; --second: #b1ab9f; --accent: #8fb4dd; --rule: #2c2a27; --surface: #24221f; color-scheme: dark; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font: 400 18px/1.6 var(--font-text); overflow-wrap: break-word; }
main { max-width: 62rem; margin: 0 auto; padding: 3.5rem 20px 6rem; }
main > p, main > ul, main > ol, main > h3, main > blockquote { max-width: var(--measure); }
p, ul, ol { margin: 0 0 1em; }
ul, ol { padding-left: 1.3em; }
li { margin-bottom: 0.45em; }
li > ul, li > ol { margin-top: 0.45em; }
a { color: var(--accent); text-underline-offset: 3px; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 2px; }
strong { font-weight: 680; color: var(--strong); }
h1, h2, h3 { color: var(--strong); text-wrap: balance; }
h1 { font: 600 2.3rem/1.15 var(--font-text); letter-spacing: -0.011em; margin: 0 0 0.9rem; max-width: 46rem; }
h2 { font: 600 1.55rem/1.25 var(--font-text); letter-spacing: -0.011em; margin: 3.2rem 0 0.9rem; padding-top: 1.5rem; border-top: 1px solid var(--rule); scroll-margin-top: 1rem; }
h3 { font: 600 1.1rem/1.35 var(--font-text); margin: 2rem 0 0.5rem; scroll-margin-top: 1rem; }
.toc + h2 { margin-top: 0; }
.where, .lede, .toc, .unfit, .built { font-family: var(--font-ui); }
.where { font-size: 0.8rem; margin: 0 0 1.4rem; }
.lede { font-size: 0.9rem; line-height: 1.55; color: var(--second); max-width: 44rem; }
.toc { display: flex; flex-wrap: wrap; gap: 0.3rem 1.25rem; margin: 1.6rem 0 0; padding: 0.9rem 0; border-top: 1px solid var(--rule); font-size: 0.82rem; }
.toc a { color: var(--second); text-decoration: none; white-space: nowrap; }
.toc a:hover { color: var(--accent); text-decoration: underline; }
code { font: 0.84em var(--font-mono); background: var(--surface); padding: 0.08em 0.3em; border-radius: 3px; }
pre { margin: 0 0 1.2em; padding: 0.9rem 1.1rem; background: var(--surface); border-radius: 6px; overflow-x: auto; font: 0.78rem/1.45 var(--font-mono); }
pre code { font: inherit; background: none; padding: 0; }
pre:not([class]) { line-height: 1.3; }
.wide { overflow-x: auto; margin: 0 0 1.4em; }
table { border-collapse: collapse; width: 100%; font: 0.82rem/1.45 var(--font-ui); font-variant-numeric: tabular-nums; }
th, td { text-align: left; vertical-align: top; padding: 0.5rem 1.1rem 0.5rem 0; border-bottom: 1px solid var(--rule); }
th { font-size: 0.68rem; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--second); white-space: nowrap; }
td:first-child { color: var(--strong); }
td code, th code { font-size: 0.9em; }
table:has(th:nth-child(4)) { min-width: 44rem; }
figure { margin: 1.6rem 0 2rem; }
figure img { display: block; max-width: 100%; height: auto; border: 1px solid var(--rule); border-radius: 6px; }
li.open { list-style: none; margin-left: -1.3em; padding-left: 1.9em; position: relative; }
li.open .box { position: absolute; left: 0; top: 0.36em; width: 0.95em; height: 0.95em; border: 1.5px solid var(--second); border-radius: 3px; }
.live { display: none; }
.unfit { font-size: 0.85rem; color: var(--second); }
@media (min-width: 1100px) {
  .live { display: block; width: min(1500px, 100vw - 40px); margin: 1.6rem 0 2rem calc((100% - min(1500px, 100vw - 40px)) / 2); border: 1px solid var(--rule); border-radius: 8px; overflow: hidden; background: #0c0b0a; }
  .live iframe { display: block; width: 100%; height: 780px; border: 0; }
  .unfit { display: none; }
}
.built { margin: 4rem 0 0; padding-top: 1rem; border-top: 1px solid var(--rule); font-size: 0.78rem; color: var(--second); max-width: none; }
@media (max-width: 520px) { body { font-size: 17px; } h1 { font-size: 1.8rem; } }
@media print { .live, .unfit, .toc { display: none; } }
`;

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mods for Marxy</title>
<style>
${css}</style>
</head>
<body>
<main>
${html}
<p class="built">Built from the report's <code>README.md</code> by <code>page.mjs</code>, through Marxy's own renderer.</p>
</main>
</body>
</html>
`;

mkdirSync(o.out, { recursive: true });
const file = join(o.out, o.single ? 'mods.html' : 'index.html');
writeFileSync(file, page, 'utf8');
if (!o.single) for (const name of ['prototype.html', ...PICTURES]) copyFileSync(join(here, name), join(o.out, name));
console.log(`${file}: ${Math.round(page.length / 1024)} KB, ${h2s.length} sections`);
