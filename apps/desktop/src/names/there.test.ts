// Where a followed path really leads: a file, a folder's column page, or the words that say why nothing opens. The path is
// judged after every symlink and junction on it, and nothing but one byte of a file is read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesPageOf } from '../document/page-address.ts';
import { LEADS_OUT, lookAt, NOT_READABLE, NOT_THERE, type LookShell } from './there.ts';

/** A disk of files and folders, and links by the path they stand at; it answers as the desktop shell does. */
function disk(o: { files?: string[]; folders?: string[]; links?: Record<string, string>; outside?: string[]; locked?: string[] }) {
  const calls: string[] = [];
  const real = (path: string): string => {
    for (const [at, to] of Object.entries(o.links ?? {})) if (path === at || path.startsWith(`${at}/`)) return real(to + path.slice(at.length));
    return path;
  };
  const code = (c: string): Error => Object.assign(new Error(c), { code: c });
  const known = (p: string): boolean => (o.files ?? []).includes(p) || (o.folders ?? []).includes(p);
  const shell: LookShell = {
    async realPath(path) {
      calls.push(`realPath ${path}`);
      const at = real(path);
      if ((o.outside ?? []).some((d) => at.startsWith(d))) throw code('outside');
      if (!known(at)) throw code('not-found');
      return at;
    },
    async stat(path) {
      calls.push(`stat ${path}`);
      if (o.links?.[path] !== undefined) return null;
      const at = real(path);
      if ((o.files ?? []).includes(at)) return { isDir: false };
      return (o.folders ?? []).includes(at) && !/\/(?:dist|node_modules)$/.test(at) ? { isDir: true } : null;
    },
    async readHead(path, max) {
      calls.push(`readHead ${path} ${max}`);
      if (o.links?.[path] !== undefined) throw code('refused');
      if ((o.locked ?? []).includes(path)) throw code('permission');
      return new Uint8Array(max);
    },
  };
  return { shell, calls };
}

test('a file opens as itself and a folder as its column page, one with a build\'s name too', async () => {
  const { shell, calls } = disk({ files: ['/r/data.json'], folders: ['/r', '/r/src', '/r/dist'] });
  assert.deepEqual(await lookAt(shell, '/r/data.json', '/r'), { open: '/r/data.json', folder: false });
  assert.deepEqual(calls.filter((c) => c.startsWith('readHead')), ['readHead /r/data.json 1'], 'one byte, not the file');
  assert.deepEqual(await lookAt(shell, '/r/src', '/r'), { open: filesPageOf('/r/src'), folder: true });
  assert.deepEqual(await lookAt(shell, '/r/dist', '/r'), { open: filesPageOf('/r/dist'), folder: true });
});

test('a symlink is followed inside the repository and refused where it leads out of it', async () => {
  const { shell, calls } = disk({
    files: ['/r/AGENTS.md', '/elsewhere/key', '/r2/x.md'],
    folders: ['/r', '/r/real', '/elsewhere', '/r2'],
    links: { '/r/CLAUDE.md': '/r/AGENTS.md', '/r/there': '/r/real', '/r/key': '/elsewhere/key', '/r/up': '/elsewhere', '/r/next': '/r2' },
  });
  assert.deepEqual(await lookAt(shell, '/r/CLAUDE.md', '/r'), { open: '/r/CLAUDE.md', folder: false });
  assert.deepEqual(await lookAt(shell, '/r/there', '/r'), { open: filesPageOf('/r/there'), folder: true });
  calls.length = 0;
  for (const out of ['/r/key', '/r/up', '/r/up/key', '/r/next/x.md']) assert.deepEqual(await lookAt(shell, out, '/r'), { refused: LEADS_OUT }, out);
  assert.deepEqual(calls.filter((c) => !c.startsWith('realPath')), [], 'nothing outside is asked about or read');
});

test('a repository that is itself reached through a link is judged by where it is', async () => {
  const { shell } = disk({ files: ['/disk/r/a.json'], folders: ['/disk/r'], links: { '/r': '/disk/r' } });
  assert.deepEqual(await lookAt(shell, '/r/a.json', '/r'), { open: '/r/a.json', folder: false });
});

test('what is not there, what the shell keeps from the page and what cannot be read each say so', async () => {
  const { shell } = disk({ files: ['/r/locked.json', '/secret/x'], folders: ['/r'], links: { '/r/s': '/secret' }, outside: ['/secret'], locked: ['/r/locked.json'] });
  assert.deepEqual(await lookAt(shell, '/r/gone.json', '/r'), { refused: NOT_THERE });
  assert.deepEqual(await lookAt(shell, '/r/s/x', '/r'), { refused: LEADS_OUT });
  assert.deepEqual(await lookAt(shell, '/r/locked.json', '/r'), { refused: NOT_READABLE });
});
