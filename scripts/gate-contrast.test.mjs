// The contrast gate: floors compared unrounded, translucent colours composited
// first, an unparseable colour named, absent v2 roles reported and not failed, kind scopes walked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KINDS } from '../packages/core/src/contracts/kinds.ts';
import { LOOKS } from '../packages/theme/src/looks.ts';
import { FLOORS, HIGH_CONTRAST_FLOORS, MORE_FLOORS, moreOverrides, auditAll, auditTheme, findLooks, findThemes, over, parseColour, ratio } from './gate-contrast.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const hex = ([r, g, b]) => `#${[r, g, b].map(c => c.toString(16).padStart(2, '0')).join('')}`;
const css = (decls, ...more) => `:root { ${Object.entries(decls).map(([k, v]) => `--marxy-${k}: ${v};`).join(' ')} }\n${more.join('\n')}`;
const BASE = { 'color-bg': '#ffffff', 'color-text': '#000000', 'color-code-bg': '#ffffff', 'color-code-text': '#000000' };
const audit = (sheet, variants = ['dark']) => auditTheme('fx', sheet, variants);
const only = (r, fg, ground) => r.checks.filter(c => c.fg === fg && c.ground === ground);

// Grays on white, found rather than hard-coded so the two sit either side of 7:1 by a hair.
function straddle() {
  let below, above;
  for (let v = 0; v < 256; v++) {
    const r = ratio([v, v, v, 1], [255, 255, 255, 1]);
    if (r >= 7) above = { v, r };
    if (r < 7 && !below) below = { v, r };
  }
  return { below, above };
}
// A colour whose ratio on white lies in [6.995, 7): it rounds to 7.00 and must still fail.
function nearMiss() {
  for (let r = 0; r < 256; r++) for (let g = 0; g < 256; g++) for (const b of [0, 64, 128, 192, 255]) {
    const q = ratio([r, g, b, 1], [255, 255, 255, 1]);
    if (q >= 6.995 && q < 7) return { rgb: [r, g, b], q };
  }
}

test('body text at 6.99 fails the 7:1 floor and 7.00 passes, unrounded', () => {
  const miss = nearMiss();
  assert.ok(miss, 'fixture exists');
  assert.equal(miss.q.toFixed(2), '7.00', 'it would round to a pass');
  const failing = audit(css({ ...BASE, 'color-text': hex(miss.rgb) }));
  assert.ok(failing.failures.some(f => /text on bg = 6\.99 < 7$/.test(f)), failing.failures.join('\n'));
  const { above } = straddle();
  const passing = audit(css({ ...BASE, 'color-text': hex([above.v, above.v, above.v]) }));
  assert.equal(passing.failures.filter(f => /text on bg/.test(f)).length, 0);
  assert.ok(only(passing, 'text', 'bg')[0].ratio >= 7);
});

test('4.499 fails a 4.5 floor (secondary text on the ground)', () => {
  let near;
  for (let r = 0; r < 256 && !near; r++) for (let g = 0; g < 256 && !near; g++) {
    const q = ratio([r, g, 128, 1], [255, 255, 255, 1]);
    if (q < 4.5 && q > 4.499) near = [r, g, 128];
  }
  assert.ok(near, 'fixture exists');
  const sheet = css({ ...BASE, 'color-text-secondary': hex(near) });
  assert.ok(audit(sheet).failures.some(f => /text-secondary on bg = 4\.49 < 4\.5$/.test(f)));
});

test('the colour each changed word of a patch is written in is measured on its own tint', () => {
  const base = readFileSync(`${ROOT}packages/theme/src/base.css`, 'utf8');
  for (const word of ['diff-del-word', 'diff-add-word']) {
    const colours = [...base.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, sel]) => sel.replace(/\/\*[\s\S]*?\*\//g, '').trim().split(/\s*[,()]\s*/).includes(`.marxy-${word}`))
      .flatMap(([, , decls]) => /(?:^|[;\s])color:\s*var\(--marxy-color-([\w-]+)\)/.exec(decls)?.[1] ?? []);
    assert.ok(colours.length > 0, word);
    const fg = colours.at(-1);
    assert.ok(FLOORS.some(row => row.fg.includes(fg) && row.floor >= 4.5 && row.grounds.includes(`${word}@code-bg`)), `${fg} on ${word}`);
  }
});

test('a translucent selection is composited over the code ground before it is measured', () => {
  const sheet = css({ ...BASE, 'color-code-bg': '#000000', 'color-bg': '#000000', 'color-text': '#ffffff', 'color-code-text': '#e0e0e0', 'color-selection': 'rgba(255, 255, 255, 0.1)' });
  const r = audit(sheet);
  const composited = over([255, 255, 255, 0.1], [0, 0, 0, 1]);
  const [sel] = only(r, 'code-text', 'selection@code-bg');
  assert.ok(Math.abs(sel.ratio - ratio([224, 224, 224, 1], composited)) < 1e-9);
  assert.ok(sel.ratio > 10, 'passes composited');
  assert.ok(ratio([224, 224, 224, 1], [255, 255, 255, 1]) < 1.4, 'and would fail were the alpha ignored');
  assert.deepEqual(r.failures, []);
  // and the other way: a heavy overlay that passes only if its alpha is ignored fails
  const heavy = audit(css({ ...BASE, 'color-code-bg': '#ffffff', 'color-selection': 'rgba(0, 0, 0, 0.8)', 'color-code-text': '#222222' }));
  assert.ok(heavy.failures.some(f => /code-text on selection@code-bg/.test(f)), heavy.failures.join('\n'));
});

test("the active-line ground is the selection mixed 40 % toward transparent over the code ground", () => {
  const r = audit(css({ ...BASE, 'color-code-bg': '#ffffff', 'color-selection': 'rgba(0, 0, 255, 0.5)', 'color-code-text': '#303030' }));
  const [line] = only(r, 'code-text', 'line@code-bg');
  const ground = over([0, 0, 255, 0.5 * 0.6], [255, 255, 255, 1]);
  assert.ok(Math.abs(line.ratio - ratio([48, 48, 48, 1], ground)) < 1e-9);
});

test('an unparseable colour fails and names its token; so does a var() to nothing', () => {
  const r = audit(css({ ...BASE, 'tok-string': 'chartreuse-ish', 'tok-number': 'var(--marxy-nope)' }));
  assert.ok(r.failures.some(f => /--marxy-tok-string: unparseable/.test(f)), r.failures.join('\n'));
  assert.ok(r.failures.some(f => /--marxy-tok-number: unparseable/.test(f)));
  const cyc = audit(css({ ...BASE, 'color-accent': 'var(--marxy-color-link)', 'color-link': 'var(--marxy-color-accent)' }));
  assert.ok(cyc.failures.some(f => /--marxy-color-(accent|link): unparseable/.test(f)));
});

test('a v2 role a theme leaves out is reported as not declared and does not fail; declared, it is checked', () => {
  const r = audit(css(BASE));
  assert.deepEqual(r.failures, []);
  const roles = r.undeclared[0].roles;
  for (const want of ['surface', 'text-strong', 'accent-wash', 'status-ok', 'status-err-wash', 'tok-marker', 'edge']) assert.ok(roles.includes(want), want);
  assert.equal(only(r, 'text-strong', 'bg').length, 0, 'not counted as a pass');
  const weak = audit(css({ ...BASE, 'color-text-strong': '#cccccc', 'color-surface': '#ffffff' }));
  assert.ok(weak.failures.some(f => /text-strong on bg = 1\.\d+ < 7$/.test(f)));
  assert.ok(weak.failures.some(f => /text-strong on surface/.test(f)));
  assert.ok(!weak.undeclared[0].roles.includes('surface'));
});

test('a ground whose own role is missing is skipped and counted, not passed', () => {
  const r = audit(css({ ...BASE, 'color-accent': '#000000' }));
  assert.equal(only(r, 'accent', 'accent-wash').length, 0);
  assert.ok(r.undeclared[0].roles.includes('accent-wash'));
  assert.equal(only(r, 'accent', 'bg').length, 1);
});

test('surface-glass is held to the surface floors once composited over the ground', () => {
  const sheet = css({ ...BASE, 'color-surface': '#ffffff', 'color-surface-glass': 'rgba(0, 0, 0, 0.55)', 'color-text': '#000000' });
  const r = audit(sheet);
  assert.ok(r.failures.some(f => /text on surface-glass/.test(f)), r.failures.join('\n'));
  assert.equal(only(r, 'text', 'surface-glass')[0].ratio, ratio([0, 0, 0, 1], over([0, 0, 0, 0.55], [255, 255, 255, 1])));
});

test('variants and kind scopes are each walked, and a kind inherits the root', () => {
  const sheet = css({ ...BASE, 'color-text-secondary': '#555555' },
    ':root[data-marxy-variant="light"] { --marxy-color-text-secondary: #bbbbbb; }',
    '[data-marxy-kind="report"] { --marxy-color-text-secondary: #aaaaaa; }',
    ':root[data-marxy-variant="light"] [data-marxy-kind="log"] { --marxy-color-text-secondary: #999999; }');
  const r = audit(sheet, ['dark', 'light']);
  const f = r.failures.join('\n');
  assert.match(f, /^fx · light · root: text-secondary on bg/m);
  assert.match(f, /^fx · dark · kind=report: text-secondary on bg/m);
  assert.match(f, /^fx · light · kind=log: text-secondary on bg/m);
  assert.doesNotMatch(f, /fx · dark · root/);
  assert.doesNotMatch(f, /fx · dark · kind=log/, 'a variant-qualified kind scope is inert in the other variant');
  assert.equal(only(r, 'text', 'bg').filter(c => c.scope === 'kind=report').length, 2, 'kind scopes check inherited roles too, in each variant');
});

test('colour syntaxes resolve: rgb, hsl, 8-digit hex, var() fallback, color-mix with transparent', () => {
  const eq = (a, b) => assert.deepEqual(a.map(Math.round), b.map(Math.round));
  eq(parseColour('rgb(255 0 0 / 50%)').slice(0, 3), [255, 0, 0]);
  assert.equal(parseColour('rgb(255 0 0 / 50%)')[3], 0.5);
  eq(parseColour('hsl(120 100% 25%)').slice(0, 3), [0, 128, 0]);
  assert.equal(parseColour('#ff000080')[3], 128 / 255);
  eq(parseColour('var(--x, #123456)').slice(0, 3), [0x12, 0x34, 0x56]);
  const m = parseColour('color-mix(in srgb, #000000 60%, transparent)');
  assert.deepEqual([m[0], m[3]], [0, 0.6]);
  eq(parseColour('color-mix(in srgb, #ffffff, #000000)').slice(0, 3), [128, 128, 128]);
  assert.throws(() => parseColour('color-mix(in oklab, red, blue)'));
});

test('the bundled themes are found, every variant is audited, and today none fails', () => {
  const themes = findThemes();
  assert.ok(themes.some(t => t.name === 'default' && t.variants.join() === 'dark,light'));
  const all = auditAll();
  assert.ok(all.checks.some(c => c.variant === 'light') && all.checks.some(c => c.variant === 'dark'));
  assert.deepEqual(all.failures, []);
  // Every contract-2 role is declared in tokens.css (as its v1 fallback), so the default theme has none undeclared.
  assert.ok(all.undeclared.length > 0 && all.undeclared.every(u => u.roles.length === 0), JSON.stringify(all.undeclared));
  assert.ok(all.checks.some(c => c.fg === 'text-strong') && all.checks.some(c => c.fg === 'accent-fg'), 'the v2 roles are now checked');
  // the "not yet declared" path stays live for a theme that does not import tokens.css
  assert.ok(audit(css(BASE)).undeclared[0].roles.includes('surface'));
});

test('the CLI exits 0 and prints the not-declared count; --md prints a table', () => {
  const run = a => spawnSync(process.execPath, [`${ROOT}scripts/gate-contrast.mjs`, ...a], { cwd: ROOT, encoding: 'utf8' });
  const cli = run([]);
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assert.match(cli.stdout, /gate-contrast: \d+ pairs checked, 0 failing, 0 roles not yet declared/);
  assert.match(run(['--md']).stdout, /\| Role \| Against \| Floor \| dark \| light \|/);
});

test('every theme directory is audited and passes, each variant of each', () => {
  const themes = findThemes();
  const dirs = readdirSync(`${ROOT}packages/theme`, { withFileTypes: true })
    .filter(e => e.isDirectory() && existsSync(`${ROOT}packages/theme/${e.name}/theme.css`)).map(e => e.name).sort();
  assert.ok(dirs.length >= 5);
  assert.deepEqual(themes.map(t => t.name).sort(), dirs);
  assert.deepEqual(themes.find(t => t.name === 'warm').variants, ['dark', 'light']);
  assert.deepEqual(themes.find(t => t.name === 'fjord').variants, ['dark']);
  assert.deepEqual(themes.find(t => t.name === 'high-contrast').variants, ['dark', 'light']);
  const all = auditAll(themes);
  assert.deepEqual(all.failures, []);
  for (const { name } of themes) assert.ok(all.byTheme[name].checks.length > 200, name);
  assert.ok(all.undeclared.every(u => u.roles.length === 0), 'every theme declares every role');
});

test('a value lowered below its floor in warm/theme.css fails the gate (a fixture of the real theme)', () => {
  const warm = findThemes().find(t => t.name === 'warm');
  const lowered = warm.css.replace(/(--marxy-color-text-secondary:\s*)#[0-9a-f]{6}/i, '$1#5a5045');
  assert.notEqual(lowered, warm.css);
  const r = auditTheme('warm', lowered, ['dark']);
  assert.ok(r.failures.some(f => /warm · dark · root: text-secondary on bg/.test(f)), r.failures.join('\n'));
});

test('high contrast holds 7:1 where the others hold 4.5, and 4.5:1 for edges where the others hold 3', () => {
  assert.equal(HIGH_CONTRAST_FLOORS.length, FLOORS.length);
  for (const [i, row] of FLOORS.entries()) assert.equal(HIGH_CONTRAST_FLOORS[i].floor, row.floor === 4.5 ? 7 : row.floor === 3 ? 4.5 : row.floor);
  // #6b6b6b on white is about 5.3, above 4.5 and below 7: the same sheet passes as an ordinary theme and fails as high contrast.
  const sheet = css({ ...BASE, 'color-text-secondary': '#6b6b6b' });
  const text = r => r.failures.filter(f => /text-secondary on bg/.test(f));
  assert.equal(text(audit(sheet)).length, 0);
  assert.equal(text(auditTheme('high-contrast', sheet, ['dark'])).length, 1);
  const edge = css({ ...BASE, 'color-edge': '#8a8a8a' });
  assert.equal(audit(edge).failures.filter(f => /edge on bg/.test(f)).length, 0);
  assert.equal(auditTheme('high-contrast', edge, ['dark']).failures.filter(f => /edge on bg/.test(f)).length, 1);
});

// ---- the "more" pass --------------------------------------------------------------------------------------
test('base.css carries the more-contrast declarations the gate reads, under the attribute and the media query', () => {
  const overrides = moreOverrides();
  assert.deepEqual(Object.keys(overrides).sort(), [
    '--marxy-color-divider', '--marxy-color-quote-rule', '--marxy-color-rule', '--marxy-color-rule-strong',
    '--marxy-color-text-faint', '--marxy-color-text-secondary',
  ]);
  const base = readFileSync(`${ROOT}packages/theme/src/base.css`, 'utf8');
  assert.match(base, /@media \(prefers-contrast: more\) \{\s*html:root:not\(\[data-marxy-contrast="normal"\]\) \{\s*--marxy-color-text-secondary: var\(--marxy-color-text\)/);
});

test('without the block, secondary text is under 7:1 in some bundled themes and rules are under 3:1 in every theme in at least one variant; with it, every theme and variant passes', () => {
  const themes = findThemes();
  const without = auditAll(themes, {}).failures.filter(f => / more contrast: /.test(f));
  assert.ok(without.some(f => /^[\w-]+ · (dark|light) · root · more contrast: text-secondary on bg = \d\.\d\d < 7$/.test(f)), 'some theme leaves secondary text under 7:1 at rest');
  // High contrast dark already holds its rules at 3:1, so the claim is per theme, not per variant.
  for (const { name } of themes) assert.ok(without.some(f => f.startsWith(`${name} · `) && / rule on bg = /.test(f)), `${name}: rule under 3:1 at rest`);
  const withBlock = auditAll();
  assert.deepEqual(withBlock.failures, []);
  const more = withBlock.checks.filter(c => c.mode === 'more');
  assert.ok(more.length > 1000);
  for (const { name } of themes) assert.ok(more.some(c => c.theme === name && c.variant === 'dark'), name);
  assert.ok(more.some(c => c.theme === 'default' && c.variant === 'light' && c.fg === 'text-faint' && c.ground === 'code-bg' && c.floor === 7));
});

test('the more pass is unrounded, and a kind scope that sets its own secondary text keeps it', () => {
  assert.ok(MORE_FLOORS.some(r => r.fg.includes('text-secondary') && r.floor === 7 && r.grounds.join() === 'bg,surface,code-bg'));
  const sheet = css({ ...BASE, 'color-surface': '#ffffff', 'color-edge': '#767676', 'color-rule': '#eeeeee', 'color-text-secondary': '#999999' },
    '[data-marxy-kind="log"] { --marxy-color-text-secondary: #888888; --marxy-color-text-faint: #888888; }');
  const overrides = { '--marxy-color-text-secondary': 'var(--marxy-color-text)', '--marxy-color-text-faint': 'var(--marxy-color-text)', '--marxy-color-rule': 'var(--marxy-color-edge)' };
  const r = auditTheme('fx', sheet, ['dark'], { mode: 'more', overrides });
  assert.ok(r.failures.some(f => /kind=log · more contrast: text-secondary on bg = 3\.\d\d < 7/.test(f)), r.failures.join('\n'));
  assert.ok(!r.failures.some(f => /root · more contrast: text-secondary/.test(f)), 'the root takes the text colour');
  assert.ok(!r.failures.some(f => /root · more contrast: rule on bg/.test(f)), 'the rule takes the edge: 4.54:1 on white');
});

// ---- the looks -------------------------------------------------------------------------
test('looks: each is audited by day and night, as the window and every kind scope, with and without more contrast, and none fails', () => {
  const looks = findLooks();
  assert.equal(looks.length, LOOKS.length * 2 * 2);
  const all = auditAll([], {}, looks);
  assert.deepEqual(all.failures, []);
  assert.equal(Object.keys(all.byLook).length, LOOKS.length);
  const scopes = new Set(all.checks.map(c => c.scope));
  for (const kind of KINDS) assert.ok(scopes.has(`kind=${kind}`), kind);
  assert.ok(all.checks.some(c => c.mode === 'more' && c.fg === 'text-faint' && c.floor === 7));
});

test("looks: a colour a look painted below its floor fails the gate (the audit is the gate's own)", () => {
  const look = findLooks()[0];
  const lowered = look.css.replace(/(:root \{[^}]*--marxy-color-text: )#[0-9a-f]{6}/, '$1#9a9a9a');
  assert.notEqual(lowered, look.css);
  const r = auditTheme('look:paper · day', lowered, ['dark']);
  assert.ok(r.failures.some(f => /root: text on bg/.test(f)), r.failures.join('\n'));
});
