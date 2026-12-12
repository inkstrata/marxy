// Builds this report as one HTML page: README.md through Marxy's own renderer, in the Indigo look's colours and faces
// (its night by default, its day when the viewer asks for light), with the pictures and the prototype in it. The faces
// come from Google Fonts, so the page and the prototype show Marxy's bundled faces on any machine. Nothing it writes is
// committed.
//   node --experimental-strip-types work/reports/2026-12-12-look-kit/page.mjs [--out <dir>] [--single] [--link <url>]
//   --out <dir>    where it goes (default work/shots/look-kit-page, which git ignores)
//   --single       one file, look-kit.html, with the pictures and the prototype inside it; without it, index.html with
//                  prototype.html and the pictures beside it
//   --link <url>   where the report lives (its pull request, or its folder on main), linked under the title
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const { renderSafeHtml } = await import(new URL('../../../packages/core/src/render/index.ts', import.meta.url).href);

const o = { out: join(root, 'work/shots/look-kit-page'), single: false, link: '' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--out') o.out = argv[++i];
  else if (argv[i] === '--single') o.single = true;
  else if (argv[i] === '--link') o.link = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const PICTURES = ['today.png', 'kit.png', 'preview.png', 'narrow.png', 'swap.png', 'code.png', 'fit.png'];
const HERO = 'kit.png';
// Marxy's bundled faces: Inter, Source Serif 4 and JetBrains Mono for the page (Indigo's), Literata and Atkinson
// Hyperlegible Next as well for the prototype's looks and its specimen.
const FONTS = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:ital,wght@0,200..800;1,200..800&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=JetBrains+Mono:ital,wght@0,100..800;1,100..800&family=Literata:ital,opsz,wght@0,7..72,200..900;1,7..72,200..900&family=Source+Serif+4:ital,opsz,wght@0,8..60,200..900;1,8..60,200..900&display=swap';
const fontLink = `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${esc(FONTS)}">`;

mkdirSync(o.out, { recursive: true });
const built = await build({ out: join(o.out, 'prototype.html'), fonts: false });
const prototype = built.html.replace('</head>', `${fontLink}\n</head>`);
writeFileSync(built.out, prototype, 'utf8');

let html = renderSafeHtml(readFileSync(join(here, 'README.md'), 'utf8')).html;
// The renderer marks every element with the bytes it came from; a page nobody edits has no use for them.
html = html.replace(/ data-marxy-[se]="\d+"/g, '');

// Every section heading gets a short name to link to, one that starts with a letter ("s1-today").
html = html.replace(/<(h[23]) id="([^"]+)"/g, (all, tag, id) => `<${tag} id="${(/^\d/.test(id) ? 's' + id : id).slice(0, 36).replace(/-$/, '')}"`);
const used = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
html = html.replace(/<(h[23])((?![^>]* id=)[^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
  const words = inner.replace(/<[^>]+>/g, '').toLowerCase().replace(/&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let id = (/^[a-z]/.test(words) ? words : 's' + words).slice(0, 36).replace(/-$/, '');
  while (used.has(id)) id += '-x';
  used.add(id);
  return `<${tag} id="${id}"${attrs}>${inner}</${tag}>`;
});

// "section 7" and "decision 6" in the text become links to them; not inside a heading or a link.
const numbered = new Map([...html.matchAll(/<h2 id="(s(\d+)-[^"]*)"/g)].map((m) => [m[2], m[1]]));
const decisions = [...numbered.values()].find((id) => id.includes('decisions'));
let shut = 0;
html = html.split(/(<[^>]+>)/).map((part) => {
  if (part.startsWith('<')) {
    if (/^<(a|h[1-3])[\s>]/.test(part)) shut += 1;
    else if (/^<\/(a|h[1-3])>/.test(part)) shut -= 1;
    return part;
  }
  if (shut > 0) return part;
  return part
    .replace(/\bsection\s+(\d+)\b/g, (all, n) => (numbered.has(n) ? `<a href="#${numbered.get(n)}">${all}</a>` : all))
    .replace(/\b([Dd]ecisions?\s+\d+)\b/g, (all) => (decisions ? `<a href="#${decisions}">${all}</a>` : all));
}).join('');

// On a page the prototype can run, so its section moves up from the end to stand right after the bottom line.
const protoAt = html.search(/<h2 id="the-prototype"/);
const firstAt = html.search(/<h2 id="s1-/);
if (protoAt < 0 || firstAt < 0 || protoAt < firstAt) throw new Error('the report no longer has the sections this script moves');
const live = o.single
  ? `<iframe title="The prototype" srcdoc="${esc(prototype)}"></iframe>`
  : '<iframe title="The prototype" src="prototype.html"></iframe>';
const proto = `${html.slice(protoAt)}\n<div class="live">${live}</div>\n<p class="unfit">The prototype draws a desktop window and needs a screen at least 1,100 pixels wide. The pictures show it.</p>\n`;
html = html.slice(0, firstAt) + proto + html.slice(firstAt, protoAt);

// Wide things get a box of their own to scroll in, so the page never scrolls sideways; pictures get their words.
html = html.replace(/<table[\s\S]*?<\/table>/g, (t) => `<div class="wide">${t}</div>`);
const src = (name) => (o.single ? `data:image/png;base64,${readFileSync(join(here, name)).toString('base64')}` : name);
let hero = '';
html = html.replace(/<p>\s*<img src="([^"]+)" alt="([^"]*)"\s*\/?>\s*<\/p>/g, (all, name, alt) => {
  if (!PICTURES.includes(name)) throw new Error(`a picture this script does not know: ${name}`);
  const figure = `<figure${name === HERO ? ' class="hero"' : ''}><img src="${src(name)}" alt="${alt}" width="1440" height="900"><figcaption>${alt}</figcaption></figure>`;
  if (name !== HERO) return figure;
  hero = figure;
  return '';
});
if (!hero) throw new Error(`the report no longer has ${HERO}`);
// The owner's decisions are boxes to tick on paper, not controls.
html = html.replace(/<li>\s*<input type="checkbox"[^>]*>\s*/g, '<li class="open"><span class="box" aria-hidden="true"></span>');

// The title, where the report lives, the opening paragraph, the picture that sums it up, then the contents.
const h2s = [...html.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2].replace(/<[^>]+>/g, '') }));
const short = (t) => t.replace(/^(\d+)\. /, '$1 ').replace(/:.*$/, '');
const toc = `<nav class="toc" aria-label="Contents">${h2s.map((h) => `<a href="#${h.id}">${short(h.text)}</a>`).join('')}</nav>`;
const where = o.link ? `<p class="where"><a href="${esc(o.link)}">${esc(o.link.replace(/^https:\/\//, ''))}</a></p>` : '';
html = html.replace(/(<h1[\s\S]*?<\/h1>)\s*(<p[\s\S]*?<\/p>)/, (all, h1, p) => `${h1}\n${where}\n${hero}\n${p.replace('<p', '<p class="lede"')}\n${toc}`);

// The Indigo look's colours, solved by Marxy's engine: its night (the default) and its day.
const NIGHT = '--bg: #11131b; --text: #dedcd5; --strong: #e8e6df; --second: #a9a8b6; --accent: #9daafa; --accent-strong: #c4ceff; --wash: #222536; --rule: #2a2e3d; --edge: #6c7184; --surface: #181b26; --code: #151823; color-scheme: dark;';
const DAY = '--bg: #f3f4f6; --text: #1c1e26; --strong: #0d0f16; --second: #5c5e6b; --accent: #3c4ed0; --accent-strong: #2a3799; --wash: #e4e7f3; --rule: #d9dbe2; --edge: #828693; --surface: #ffffff; --code: #ebedf1; color-scheme: light;';
const css = `:root {
  ${NIGHT}
  --font-text: Inter, "Segoe UI Variable Text", system-ui, -apple-system, sans-serif;
  --font-head: "Source Serif 4", Literata, Georgia, serif;
  --font-mono: "JetBrains Mono", "Cascadia Mono", Consolas, "SF Mono", Menlo, monospace;
  --measure: 35rem;
}
:root[data-theme="light"] { ${DAY} }
* { box-sizing: border-box; min-width: 0; }
html { -webkit-text-size-adjust: 100%; scroll-padding-top: 1rem; }
body { margin: 0; background: var(--bg); color: var(--text); font: 400 17px/1.62 var(--font-text); font-optical-sizing: auto; overflow-wrap: break-word; overflow-x: clip; }
main { max-width: 62rem; margin: 0 auto; padding: 3rem 20px 6rem; }
main > p, main > ul, main > ol, main > h3, main > blockquote { max-width: var(--measure); }
p, ul, ol { margin: 0 0 1em; }
ul, ol { padding-left: 1.3em; }
li { margin-bottom: 0.45em; }
li > ul, li > ol { margin-top: 0.45em; }
a { color: var(--accent); text-underline-offset: 3px; text-decoration-thickness: 1px; }
a:hover { color: var(--accent-strong); }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 2px; }
strong { font-weight: 640; color: var(--strong); }
h1, h2, h3 { color: var(--strong); font-family: var(--font-head); text-wrap: balance; }
h1 { font-size: clamp(2rem, 1.3rem + 2.6vw, 3rem); font-weight: 600; line-height: 1.06; letter-spacing: -0.012em; margin: 0 0 1rem; max-width: 48rem; }
h2 { font-size: 1.6rem; font-weight: 600; line-height: 1.2; margin: 3.2rem 0 0.9rem; padding-top: 1.4rem; border-top: 1px solid var(--rule); }
h3 { font-size: 1.15rem; font-weight: 600; line-height: 1.3; margin: 2rem 0 0.5rem; }
.toc + h2 { margin-top: 0; border-top: 0; }
.where { font-size: 0.8rem; margin: 0 0 1.2rem; }
.lede { font-size: 0.88rem; line-height: 1.55; color: var(--second); max-width: 46rem; }
.toc { display: flex; flex-wrap: wrap; gap: 0.35rem 1.2rem; margin: 0 0 2.4rem; padding: 0.85rem 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); font-size: 0.82rem; }
.toc a { color: var(--second); text-decoration: none; white-space: nowrap; }
.toc a:hover { color: var(--accent); text-decoration: underline; }
code { font: 0.84em var(--font-mono); background: var(--code); padding: 0.08em 0.3em; border-radius: 3px; overflow-wrap: anywhere; }
pre { margin: 0 0 1.2em; padding: 0.9rem 1.1rem; background: var(--code); border-radius: 6px; overflow-x: auto; font: 0.78rem/1.45 var(--font-mono); }
pre code { font: inherit; background: none; padding: 0; }
.wide { overflow-x: auto; margin: 0 0 1.4em; }
table { border-collapse: collapse; width: 100%; font-size: 0.82rem; line-height: 1.45; font-variant-numeric: tabular-nums; }
th, td { text-align: left; vertical-align: top; padding: 0.5rem 1.1rem 0.5rem 0; border-bottom: 1px solid var(--rule); }
th { font-size: 0.74rem; font-weight: 600; color: var(--second); white-space: nowrap; }
td:first-child { color: var(--strong); }
td code, th code { font-size: 0.9em; }
table:has(th:nth-child(4)) { min-width: 44rem; }
figure { margin: 1.6rem 0 2.2rem; }
figure img { display: block; max-width: 100%; height: auto; border: 1px solid var(--rule); border-radius: 6px; }
figcaption { margin-top: 0.55rem; font-size: 0.8rem; line-height: 1.45; color: var(--second); max-width: 46rem; }
figure.hero { margin: 1.8rem 0 1.6rem; }
figure.hero img { border-color: var(--edge); box-shadow: 0 18px 50px -24px rgba(0, 0, 0, 0.6); }
li.open { list-style: none; margin-left: -1.3em; padding-left: 1.9em; position: relative; }
li.open .box { position: absolute; left: 0; top: 0.38em; width: 0.95em; height: 0.95em; border: 1.5px solid var(--accent); border-radius: 3px; }
.live { display: none; }
.unfit { font-size: 0.85rem; color: var(--second); }
@media (min-width: 1100px) {
  .live { display: block; width: min(1500px, 100vw - 40px); margin: 1.6rem 0 2rem calc((100% - min(1500px, 100vw - 40px)) / 2); border: 1px solid var(--edge); border-radius: 8px; overflow: hidden; background: #0f0e1a; }
  /* Tall enough for the drawn window at the width it is given, with the drawing's controls above it. */
  .live iframe { display: block; width: 100%; height: calc(min(1500px, 100vw - 40px) * 0.625 + 100px); border: 0; }
  .unfit { display: none; }
}
.built { margin: 4rem 0 0; padding-top: 1rem; border-top: 1px solid var(--rule); font-size: 0.78rem; color: var(--second); max-width: none; }
@media (max-width: 600px) { body { font-size: 16px; } main { padding-top: 2rem; } h2 { font-size: 1.4rem; } table { font-size: 13px; } }
@media print { .live, .unfit, .toc { display: none; } }
`;

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Look as a kit for Marxy</title>
<meta name="claude:search" content="A design report for Marxy, a desktop reader: its Look feature redesigned as a kit, with the looks in a drawer panel, the dials in a side panel and the open document as the live preview. A clickable prototype of the window, pictures, tables of what moves and stays, build pieces and decisions to tick. Dark indigo, set like a long-form spec or design RFC.">
${fontLink}
<style>
${css}</style>
</head>
<body>
<main>
${html}
<p class="built">Built from the report's <code>README.md</code> by <code>page.mjs</code>, through Marxy's own renderer, in the colours of its Indigo look.</p>
</main>
</body>
</html>
`;

const file = join(o.out, o.single ? 'look-kit.html' : 'index.html');
writeFileSync(file, page, 'utf8');
if (!o.single) for (const name of PICTURES) copyFileSync(join(here, name), join(o.out, name));
console.log(`${file}: ${Math.round(page.length / 1024)} KB, ${h2s.length} sections; prototype.html: ${Math.round(prototype.length / 1024)} KB`);
