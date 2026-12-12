// Builds the prototype from prototype.src.html: Marxy's own look engine (packages/theme, as this checkout has it)
// bundled where the source says ENGINE, so the drawing resolves every look, rule and dial as the app does. The result
// holds a bundle, so it is not committed: it goes to work/shots/, which git ignores. Run from the repository's root:
//   node work/reports/2026-12-12-look-kit/build.mjs [--out <file>] [--no-fonts]
//   --out <file>   where it goes (default work/shots/look-kit/prototype.html, three folders down like this one, so the
//                  faces in the repository's fonts/ folder load by the same relative path)
//   --no-fonts     leave out the faces, for a copy that will not sit in a checkout (the system's faces stand in)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../../..');
export const DEFAULT_OUT = path.join(root, 'work/shots/look-kit/prototype.html');

const NAMES = [
  'resolve', 'resolveWindow', 'allLooks', 'lookById', 'merged', 'rulesOf', 'shownScheme', 'padFromTone', 'toneFromPad', 'toneHex', 'legible',
  'nearestLegible', 'hexRatio', 'LOOK_GROUPS', 'FACES', 'FACE_IDS', 'TONES', 'defaultLookState', 'setLook', 'setMode', 'tweak', 'toggleRule',
  'saveAs', 'toFile',
];

/** Writes the prototype and returns its text. */
export async function build({ out = DEFAULT_OUT, fonts = true } = {}) {
  // esbuild comes with Vite, the desktop app's dependency.
  const fromDesktop = createRequire(path.join(root, 'apps/desktop/package.json'));
  const esbuild = createRequire(fromDesktop.resolve('vite'))('esbuild');
  const entry = `export { ${NAMES.join(', ')} } from ${JSON.stringify(path.join(root, 'packages/theme/src/index.ts').replace(/\\/g, '/'))};`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'iife', globalName: 'LookEngine', platform: 'browser', target: 'es2022', write: false, legalComments: 'none',
  });
  const engine = bundle.outputFiles[0].text;
  let sha = 'unknown';
  try {
    sha = execFileSync('git', ['-C', root, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    /* not a checkout: the note says so */
  }
  let src = readFileSync(path.join(here, 'prototype.src.html'), 'utf8');
  if (!src.includes('/*ENGINE*/')) throw new Error('prototype.src.html has no ENGINE mark');
  if (!fonts) src = src.replace(/^@font-face .*\n/gm, '');
  const head = `/* Marxy's look engine, bundled from packages/theme at ${sha} by build.mjs: generated, do not edit. */\n`;
  // A function replacement: the engine's text holds dollar signs that a string replacement would read as patterns.
  const html = src.replace('/*ENGINE*/', () => head + engine.replace(/<\/script/gi, '<\\/script'));
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, html);
  return { html, sha, out };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const o = { out: DEFAULT_OUT, fonts: true };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') o.out = path.resolve(argv[++i]);
    else if (argv[i] === '--no-fonts') o.fonts = false;
    else throw new Error(`unknown option ${argv[i]}`);
  }
  const { html, sha, out } = await build(o);
  console.log(`${path.relative(root, out)}: ${Math.round(html.length / 1024)} KB, engine from ${sha}`);
}
