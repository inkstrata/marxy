// The paper colours of print (frame.css): the block must name every colour a theme, a look or a language's palette can give,
// win over where each of them is written, and be readable on white. A colour it leaves out is a dark page's, pale on paper.
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SYNTAX_ROLES, syntaxCss } from './lang-palettes.ts';
import { hexRatio, palette, type Scheme } from './look.ts';
import { LOOKS } from './looks.ts';

const css = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const frame = css('./frame.css');
const base = css('./base.css');

const rule = /((?:[^{};]*:root\[data-marxy-print="paper"\][^{};]*))\{([^}]*)\}/.exec(frame);
assert.ok(rule, 'frame.css has the paper colours');
const selectors = rule[1]!.split(/,(?![^(]*\))/).map((s) => s.trim());
const paper = new Map([...rule[2]!.matchAll(/(--marxy-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
const hex = (name: string): string => paper.get(name)!.replace(/\s*!important$/, '');

const COLOUR = /^--marxy-(?:color|tok)-|^--marxy-lang$/;
const declared = (text: string): string[] => [...text.matchAll(/(--marxy-[\w-]+)\s*:/g)].map((m) => m[1]!);

/** Where a colour can come from: the contract, each theme's sheet, each look in both schemes, and colour by language. */
function given(): Map<string, string> {
  const out = new Map<string, string>();
  const add = (from: string, names: Iterable<string>): void => {
    for (const n of names) if (COLOUR.test(n) && !out.has(n)) out.set(n, from);
  };
  add('tokens.css', declared(css('./tokens.css')));
  let sheets = 0;
  for (const d of readdirSync(new URL('../', import.meta.url), { withFileTypes: true })) {
    if (!d.isDirectory() || !readdirSync(new URL(`../${d.name}/`, import.meta.url)).includes('theme.css')) continue;
    sheets++;
    add(`${d.name}/theme.css`, declared(css(`../${d.name}/theme.css`)));
  }
  assert.ok(sheets >= 10, `the built-in themes were read (${sheets})`);
  for (const l of LOOKS) for (const scheme of ['night', 'day'] as Scheme[]) add(`the look ${l.id}`, Object.keys(palette(l, scheme).tokens));
  const grounds = [[20, 20, 20]] as const;
  add('colour by language', declared(syntaxCss({ tokenGrounds: grounds, accentGrounds: grounds, floor: 4.5, byLanguage: true, accent: true, overrides: {} })));
  add('the syntax roles', SYNTAX_ROLES.map((r) => `--marxy-tok-${r}`));
  return out;
}

/** The names the page's own rules colour text with. */
const textNames = new Set([...`${base}\n${frame}`.matchAll(/(?<![\w-])color\s*:\s*var\((--marxy-[\w-]+)/g)].map((m) => m[1]!).filter((n) => COLOUR.test(n)));
for (const r of SYNTAX_ROLES) textNames.add(`--marxy-tok-${r}`);
textNames.add('--marxy-lang');
/** Text on a fill of its own, not on the page. */
const ON_A_FILL = new Map([['--marxy-color-bg', '--marxy-color-text-strong'], ['--marxy-color-accent-fg', '--marxy-color-accent']]);

test('on paper no colour of a theme, a look or a language is left as the screen has it', () => {
  const left = [...given()].filter(([n]) => !paper.has(n)).map(([n, from]) => `${n} (${from})`);
  assert.deepEqual(left, []);
});

test('the paper colours win where a look writes its own: on the window, on what a look paints, and in each language scope', () => {
  const root = ':root[data-marxy-print="paper"]';
  assert.deepEqual(selectors, [root, `${root} :is([data-marxy-look], [data-marxy-lang])`]);
  // A look's colours are inline styles: only an important rule is over them.
  assert.deepEqual([...paper].filter(([, v]) => !/^#[0-9a-f]{6} !important$/.test(v)), []);
});

test('code on paper wears the default light theme\'s colours', () => {
  const light = /:root\[data-marxy-variant="light"\]\s*\{([^}]*)\}/.exec(css('../default/theme.css'))![1]!;
  const day = [...light.matchAll(/(--marxy-tok-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()] as const);
  assert.ok(day.length > 15, String(day.length));
  assert.deepEqual(day.filter(([n, v]) => hex(n) !== v), []);
});

test('on paper every colour of text and code is 4.5 : 1 or more, on white and on the fills it can sit on', () => {
  assert.ok(textNames.size > 25, String(textNames.size));
  const fills = ['--marxy-color-bg', '--marxy-color-code-bg', '--marxy-color-surface', ...[...paper.keys()].filter((n) => /^--marxy-color-diff-/.test(n))];
  const low: string[] = [];
  for (const name of textNames) {
    if (!paper.has(name)) { low.push(`${name} is not set`); continue; }
    for (const on of ON_A_FILL.has(name) ? [ON_A_FILL.get(name)!] : fills) {
      const r = hexRatio(hex(name), hex(on));
      if (r < 4.5) low.push(`${name} on ${on}: ${r.toFixed(2)}`);
    }
  }
  assert.equal(hex('--marxy-color-bg'), '#ffffff');
  assert.deepEqual(low, []);
});
