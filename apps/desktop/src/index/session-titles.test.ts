// A session's own title in the index: read from the file's end when a row that names it is on screen, once per version,
// and kept with its entry. No walk and no launch reads one. The sessions are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIndexService } from './service.ts';
import { createMemoryShell } from '../shell/memory.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const line = (o: unknown) => `${JSON.stringify(o)}\n`;
const said = (content: string) => line({ type: 'user', message: { role: 'user', content }, sessionId: 's' });
const title = (aiTitle: string) => line({ type: 'ai-title', aiTitle, sessionId: 's' });
const TAIL = 64 * 1024;
const A = '/r/s/a1b2.jsonl';

const repo = (): Record<string, Uint8Array> => ({
  '/r/.git/HEAD': enc('ref: refs/heads/main\n'),
  [A]: enc(said('hello') + title('Plan the move')),
  '/r/s/c3d4.jsonl': enc(said('no title here')),
  '/r/notes.md': enc('# Notes\n'),
});

async function indexed(files: Record<string, Uint8Array>) {
  const shell = createMemoryShell(files);
  const index = createIndexService(shell);
  await index.ensureRoot('/r', { watch: true });
  await index.settled();
  const tails = () => shell.calls.filter((c) => c.method === 'readTail').map((c) => c.args);
  const titleIn = (path: string) => index.entries().find((e) => e.path === path)?.title;
  return { shell, index, tails, titleIn };
}

test('a walk reads no session, and a row on screen reads its end once', async () => {
  const { index, tails, titleIn } = await indexed(repo());
  assert.deepEqual(tails(), [], 'the walk read none');
  assert.equal(index.sessionTitle(A), undefined);
  const heard: string[][] = [];
  index.subscribe((_, patch) => void heard.push((patch?.upserted ?? []).map((e) => e.path)));
  heard.length = 0;
  for (let i = 0; i < 5; i++) index.askTitle(A);
  index.askTitle('/r/notes.md');
  await index.settled();
  assert.deepEqual(tails(), [[A, TAIL]]);
  assert.equal(index.sessionTitle(A), 'Plan the move');
  assert.equal(titleIn(A), 'Plan the move', 'the entry has it, so the Line finds it');
  assert.deepEqual(heard, [[A]]);
  index.askTitle(A);
  await index.settled();
  assert.equal(tails().length, 1, 'not read again');
});

test('a session with no title goes by its name, and is not asked twice', async () => {
  const { index, tails } = await indexed(repo());
  let heard = 0;
  index.subscribe(() => void heard++);
  index.askTitle('/r/s/c3d4.jsonl');
  await index.settled();
  index.askTitle('/r/s/c3d4.jsonl');
  await index.settled();
  assert.equal(index.sessionTitle('/r/s/c3d4.jsonl'), undefined);
  assert.equal(tails().length, 1);
  assert.equal(heard, 1, 'the subscribing itself: nothing to draw again');
});

test('a shown session that grows is read with the change, and keeps its title until then', async () => {
  const { shell, index, tails, titleIn } = await indexed(repo());
  index.askTitle(A);
  await index.settled();
  await shell.writeFileAtomic(A, enc(said('hello') + title('Plan the move') + said('x'.repeat(TAIL * 2)) + title('Move, done')));
  const seen: (string | undefined)[] = [];
  index.subscribe(() => void seen.push(index.sessionTitle(A)));
  index.applyEvents([{ kind: 'modified', path: A }, { kind: 'modified', path: '/r/s/c3d4.jsonl' }]);
  await index.settled();
  assert.deepEqual(seen, ['Plan the move', 'Move, done'], 'never its file name between');
  assert.equal(titleIn(A), 'Move, done');
  assert.deepEqual(tails(), [[A, TAIL], [A, TAIL]], 'the one no row has shown is not read');
});

test('the next launch has the title from the snapshot, without a read', async () => {
  const first = await indexed(repo());
  first.index.askTitle(A);
  await first.index.settled();
  const index = createIndexService(first.shell);
  first.shell.calls.length = 0;
  await index.ensureRoot('/r', { watch: true });
  await index.settled();
  assert.equal(index.sessionTitle(A), 'Plan the move');
  index.askTitle(A);
  await index.settled();
  assert.equal(first.shell.calls.filter((c) => c.method === 'readTail').length, 0);
});

test('a walk that was under way does not lose a title read meanwhile', async () => {
  const { shell, index, titleIn } = await indexed(repo());
  const real = shell.readDir.bind(shell);
  let walking = () => {};
  const begun = new Promise<void>((r) => (walking = r));
  let go = () => {};
  const held = new Promise<void>((r) => (go = r));
  shell.readDir = async (path) => {
    walking();
    await held;
    return real(path);
  };
  index.refresh('/r');
  await begun;
  index.askTitle(A);
  while (titleIn(A) !== 'Plan the move') await new Promise((r) => setTimeout(r, 1));
  go();
  await index.settled();
  assert.equal(titleIn(A), 'Plan the move');
});

test('a tab asked about before the index began waits for it; a file no root holds is read once, and again when it changes', async () => {
  const files = { ...repo(), '/r/.gitignore': enc('hidden/\n'), '/r/hidden/e.jsonl': enc(title('Kept out')) };
  const shell = createMemoryShell(files);
  const index = createIndexService(shell);
  const tails = () => shell.calls.filter((c) => c.method === 'readTail').map((c) => c.args[0]);
  index.askTitle(A);
  index.askTitle('/r/hidden/e.jsonl');
  await index.settled();
  assert.deepEqual(tails(), [], 'nothing at launch');
  await index.ensureRoot('/r');
  await index.settled();
  await index.settled();
  assert.deepEqual(tails().sort(), ['/r/hidden/e.jsonl', A]);
  assert.equal(index.sessionTitle('/r/hidden/e.jsonl'), 'Kept out');
  assert.ok(!index.entries().some((e) => e.path === '/r/hidden/e.jsonl'), 'it is still left out of the index');
  index.askTitle('/r/hidden/e.jsonl');
  await index.settled();
  assert.equal(tails().length, 2);
  await shell.writeFileAtomic('/r/hidden/e.jsonl', enc(title('Kept out, and renamed')));
  index.applyEvents([{ kind: 'modified', path: '/r/hidden/e.jsonl' }]);
  await index.settled();
  assert.equal(index.sessionTitle('/r/hidden/e.jsonl'), 'Kept out, and renamed');
});

test('an end that says no title leaves the one it had, and so does a failed read; a session begun again loses it', async () => {
  const { shell, index, titleIn } = await indexed(repo());
  index.askTitle(A);
  await index.settled();
  const change = async () => {
    index.applyEvents([{ kind: 'modified', path: A }]);
    await index.settled();
    return [index.sessionTitle(A), titleIn(A)];
  };
  await shell.writeFileAtomic(A, enc(title('Plan the move') + said('x'.repeat(TAIL * 2)) + said('y')));
  assert.deepEqual(await change(), ['Plan the move', 'Plan the move']);
  const real = shell.readTail;
  shell.readTail = () => Promise.reject(new Error('out of reach'));
  await shell.writeFileAtomic(A, enc(title('Unread') + said('y')));
  assert.deepEqual(await change(), ['Plan the move', 'Plan the move']);
  shell.readTail = real;
  await shell.writeFileAtomic(A, enc(said('from the start, with no title')));
  assert.deepEqual(await change(), [undefined, 'a1b2.jsonl']);
});

test('a session that grew while Marxy was shut goes by its old title until a row shows it', async () => {
  const first = await indexed(repo());
  first.index.askTitle(A);
  await first.index.settled();
  await first.shell.writeFileAtomic(A, enc(said('hello') + title('Move, done')));
  const index = createIndexService(first.shell);
  await index.ensureRoot('/r', { watch: true });
  await index.settled();
  assert.equal(index.sessionTitle(A), 'Plan the move');
  index.askTitle(A);
  await index.settled();
  assert.equal(index.sessionTitle(A), 'Move, done');
});

test('of a longer file the first line read is passed over, wherever it was cut', async () => {
  const cut = title('Not whole');
  const rest = (n: number) => said('é'.repeat(n));
  // The last 64 KB begin inside the title's line in one file, and inside a character of a prompt in the other.
  const inTitle = `${said('x')}${cut}${said('y'.repeat(TAIL - said('').length - 20))}`;
  const inCharacter = `${rest(TAIL)}${title('Zwölf')}`;
  const { index } = await indexed({ ...repo(), '/r/s/t.jsonl': enc(inTitle), '/r/s/c.jsonl': enc(inCharacter), '/r/s/c2.jsonl': enc(`${inCharacter} `) });
  for (const name of ['t', 'c', 'c2']) index.askTitle(`/r/s/${name}.jsonl`);
  await index.settled();
  assert.deepEqual(['t', 'c', 'c2'].map((name) => index.sessionTitle(`/r/s/${name}.jsonl`)), [undefined, 'Zwölf', 'Zwölf']);
});

test('a session that cannot be read goes by its name', async () => {
  const { shell, index } = await indexed(repo());
  shell.remove(A);
  index.askTitle(A);
  await index.settled();
  assert.equal(index.sessionTitle(A), undefined);
});

test('a screen of sessions is read a few at a time', async () => {
  const files = repo();
  for (let i = 0; i < 100; i++) files[`/r/many/${i}.jsonl`] = enc(title(`Session ${i}`));
  const { shell, index } = await indexed(files);
  let now = 0;
  let most = 0;
  const real = shell.readTail.bind(shell);
  shell.readTail = async (path, max) => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 1));
    now--;
    return real(path, max);
  };
  for (let i = 0; i < 100; i++) index.askTitle(`/r/many/${i}.jsonl`);
  await index.settled();
  assert.ok(most <= 16, `${most} at once`);
  assert.equal(index.sessionTitle('/r/many/99.jsonl'), 'Session 99');
});
