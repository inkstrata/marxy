// "Is this Markdown" is one question asked of the registry (`isMarkdownPath`): Source structure, tab width, the minimap,
// Export, Look and links follow a new Markdown row (`.qmd`) with no list of their own to grow.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { AppHandle } from '../app-types.ts';
import { pointingHere } from '../left/doc-links.ts';
import { localLinkTarget } from '../names/link-target.ts';
import { structureKindFor } from './structure.ts';
import { updateTabWidthResolver } from './tab-width.ts';

const src = new URL('../', import.meta.url);

test('Source structure: a Markdown page has sections from the parse, any other file paragraphs', () => {
  for (const [path, want] of [
    ['/r/a.md', 'markdown'], ['/r/a.mdx', 'markdown'], ['/r/report.qmd', 'markdown'], ['/r/a.Rmd', 'markdown'], ['/r/.cursorrules', 'markdown'],
    ['/r/a.txt', 'text'], ['/r/README', 'text'], ['/r/a.ts', 'text'], ['/r/a.r', 'text'], ['/r/a.zzz', 'text'],
  ] as const) assert.equal(structureKindFor(path), want, path);
});

test('a link in a page leads to any file or folder under it, whatever its kind', () => {
  for (const href of ['b.md', 'b.qmd', 'b.txt', 'b.ts', 'b.rst', 'b.png', 'b.exe', 'b.zzz', 'NOTICE', 'COPYING.LESSER', 'sub', '.env']) {
    assert.deepEqual(localLinkTarget('/r/a.md', href, '/r'), { target: `/r/${href}`, fragment: undefined }, href);
  }
});

test('tab width: a Markdown page keeps the default and reads no .editorconfig; any other file looks for one', async () => {
  for (const [path, reads] of [['/r/q/report.qmd', false], ['/r/m/a.md', false], ['/r/t/main.ts', true], ['/r/n/NOTICE', true]] as const) {
    const asked: string[] = [];
    const read = async (p: string): Promise<Uint8Array> => { asked.push(p); throw new Error('none'); };
    const shell = { readFile: read, readHead: read, readDir: async () => [], markOpened: async () => undefined };
    // A folder each: the walk is kept per folder. The editor's own module needs a window; what matters here happened
    // before it is reached.
    await updateTabWidthResolver(path, shell).catch(() => undefined);
    assert.equal(asked.some((p) => p.endsWith('.editorconfig')), reads, path);
  }
});

test('Pointing here searches every Markdown page and prose name, and the text it searched before', async () => {
  const paths = ['/r/a.md', '/r/b.qmd', '/r/c.Rmd', '/r/NOTICE', '/r/NEWS', '/r/llms.txt', '/r/x.ts', '/r/y.conf', '/r/z.png', '/r/w.zzz', '/r/target.md'];
  let searched: readonly string[] = [];
  const handle = {
    index: { entries: () => paths.map((path) => ({ path })), roots: () => ['/r'] },
    panes: () => ({ panes: [] }),
    shell: { searchContent: async (files: readonly string[]) => { searched = files; return { hits: [] }; } },
  } as unknown as AppHandle;
  pointingHere(handle, '/r/target.md', 1, () => undefined);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual([...searched].sort(), ['/r/NEWS', '/r/NOTICE', '/r/a.md', '/r/b.qmd', '/r/c.Rmd', '/r/llms.txt', '/r/x.ts', '/r/y.conf']);
});

test('no Markdown extension list is left in the app: the minimap, Export and Look ask the registry too', () => {
  const files = (dir: URL, at = ''): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(new URL(`${e.name}/`, dir), `${at}${e.name}/`) : /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [`${at}${e.name}`] : []);
  const lists = files(src).filter((f) => /md\|markdown|markdown\|mdown|mdown\|mkd/.test(readFileSync(new URL(f, src), 'utf8')));
  // Pointing here keeps its wider list of text worth searching, beside the question (`linksFrom`).
  assert.deepEqual(lists, ['left/doc-links.ts']);
  for (const f of ['proposals/minimap.ts', 'left/panels/export.ts', 'look/kit/fit.ts', 'source/structure.ts', 'source/tab-width.ts']) {
    assert.match(readFileSync(new URL(f, src), 'utf8'), /isMarkdownPath\(/, f);
  }
});
