// One parse, one sanitiser: leftover markdown-it or DOMPurify must not return, and the desktop app
// and the scripts render Markdown through @marxy/core.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, walk, fail, fix } from './lib/repo.mjs';

/** Names that were removed. A return in any manifest or the lockfile is a second parser. */
export const LEFTOVER_DEPENDENCIES = [
  'markdown-it',
  'dompurify',
  '@types/markdown-it',
  '@types/dompurify',
];

const LEFTOVER_DEP = /^(markdown-it(?:-[A-Za-z0-9._-]*)?|dompurify|@types\/markdown-it|@types\/dompurify)$/;
const LEFTOVER_IMPORT = /^(markdown-it(?:\/|$|-)|dompurify(?:\/|$)|@types\/(?:markdown-it|dompurify)|isomorphic-dompurify|sanitize-html|xss|rehype-sanitize|marked(?:\/|$)|showdown|remark(?:-|$)|rehype(?:-|$)|unified(?:\/|$))/;
const SOURCE = /\.(m?[jt]sx?|cjs)$/;
const SCAN_UNDER = ['apps/desktop/src', 'scripts'];

/**
 * The files of the desktop app that may call `parseMarkdown(`: the store (the one parse of a version of the open file), the
 * parse worker, and three that parse a bounded piece of their own: the head of a file for its metadata, a frontispiece's
 * front matter. Anything else reads the store's parse (`snapshot().ast`) or, for another version of the bytes,
 * `reparseMarkdown`. A whole-file parse on the main thread is seconds on a 2 MB file.
 */
export const PARSE_ALLOWED_IN = [
  'apps/desktop/src/document/store.ts',
  'apps/desktop/src/document/parse.worker.ts',
  'apps/desktop/src/frame/model/metadata.ts',
  'apps/desktop/src/frontispiece/index.ts',
];

/** Whether `text` (comments and strings aside, roughly) calls `parseMarkdown(`. */
export function callsParseMarkdown(text) {
  return /(^|[^\w.])parseMarkdown\(/m.test(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''));
}

export function leftoverDependencyName(name) {
  return LEFTOVER_DEP.test(name) ? name : null;
}

export function leftoverImportSpecifier(specifier) {
  if (specifier === '@marxy/core' || specifier.startsWith('@marxy/core/')) return null;
  if (/(^|\/)packages\/core(\/|$)/.test(specifier)) return null;
  return LEFTOVER_IMPORT.test(specifier) ? specifier : null;
}

export function leftoverDependenciesInManifest(manifest) {
  const found = [];
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const name of Object.keys(manifest[key] || {})) {
      const hit = leftoverDependencyName(name);
      if (hit) found.push(hit);
    }
  }
  return found;
}

export function leftoverDependenciesInLockfile(text) {
  const found = new Set();
  for (const match of text.matchAll(/(?:^|[\s"'/])(@types\/(?:markdown-it|dompurify)|markdown-it(?:-[A-Za-z0-9._-]*)?|dompurify)(?=@|:|'|"|\s|$)/gm)) {
    found.add(match[1]);
  }
  return [...found];
}

export function leftoverImportsInSource(text) {
  const specs = [
    ...text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"\n]*?\bfrom\s+['"]([^'"]+)['"]/g),
    ...text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
    ...text.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g),
  ].map(m => m[1]);
  return specs.map(leftoverImportSpecifier).filter(Boolean);
}

export function manifestsUnder(root) {
  const out = ['package.json'];
  for (const dir of ['packages', 'apps']) {
    const full = join(root, dir);
    if (!existsSync(full)) continue;
    for (const entry of readdirSync(full)) {
      const rel = `${dir}/${entry}/package.json`;
      if (existsSync(join(root, rel))) out.push(rel);
    }
  }
  return out;
}

export function check(root = ROOT) {
  const problems = [];
  for (const rel of manifestsUnder(root)) {
    const hits = leftoverDependenciesInManifest(JSON.parse(readFileSync(join(root, rel), 'utf8')));
    for (const name of hits) {
      problems.push(`${rel}: leftover parser/sanitiser dependency "${name}"${fix('remove it; render through @marxy/core')}`);
    }
  }
  const lock = join(root, 'pnpm-lock.yaml');
  if (existsSync(lock)) {
    for (const name of leftoverDependenciesInLockfile(readFileSync(lock, 'utf8'))) {
      problems.push(`pnpm-lock.yaml: leftover parser/sanitiser "${name}"${fix('drop it from every package.json and run pnpm install')}`);
    }
  }
  for (const under of SCAN_UNDER) {
    const dir = join(root, under);
    if (!existsSync(dir)) continue;
    for (const file of walk(dir, f => SOURCE.test(f) && !/\.(test|spec)\.[mc]?[jt]sx?$/.test(f))) {
      const rel = relative(root, file);
      for (const spec of leftoverImportsInSource(readFileSync(file, 'utf8'))) {
        problems.push(`${rel}: imports leftover parser/sanitiser "${spec}"${fix('import renderSafeHtml from @marxy/core instead')}`);
      }
      if (under === 'apps/desktop/src' && !PARSE_ALLOWED_IN.includes(rel.split('\\').join('/')) && callsParseMarkdown(readFileSync(file, 'utf8'))) {
        problems.push(`${rel}: calls parseMarkdown( outside the store${fix("read the store's parse (snapshot().ast), or reparseMarkdown for other bytes")}`);
      }
    }
  }
  return problems;
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(pathToFileURL(resolve(process.argv[1])));
if (invoked) {
  const problems = check();
  if (fail(problems)) process.exit(1);
  console.log('one-parse ok (no leftover markdown-it or DOMPurify)');
}
