import { strict as assert } from 'node:assert';
import { afterEach, test } from 'node:test';
import { PositionPersistence } from './persistence.ts';
import { asidePathFor, resetStateReports, setAsideAndRestart, setStateReporter, writeStateFile } from './state-file.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);

const said: string[] = [];
const was = setStateReporter((t) => said.push(t));
afterEach(() => {
  said.length = 0;
  resetStateReports();
});
process.on('exit', () => void setStateReporter(was));

/** A folder whose writes are refused while `refuse` says so. */
function folder(files: Record<string, string>, refuse: (path: string) => boolean = () => false) {
  const store = new Map(Object.entries(files).map(([k, v]) => [k, enc(v)]));
  return {
    store,
    io: {
      readFile: async (p: string) => {
        const b = store.get(p);
        if (!b) throw Object.assign(new Error('missing'), { code: 'not-found' });
        return b.slice();
      },
      writeFileAtomic: async (p: string, b: Uint8Array) => {
        if (refuse(p)) throw new Error('refused');
        store.set(p, b.slice());
      },
      dataDirectory: async () => '/data',
    },
  };
}

test('a lasting refusal is said once even when each attempt names a different temp file', async () => {
  let n = 0;
  const io = {
    writeFileAtomic: async () => {
      throw Object.assign(new Error(`cannot write /data/.marxy-tmp-77-${++n}-123456`), { code: 'io' });
    },
  };
  assert.equal(await writeStateFile(io, '/data/a.json', enc('1'), 'a.json'), false);
  assert.equal(await writeStateFile(io, '/data/a.json', enc('2'), 'a.json'), false);
  assert.equal(await writeStateFile(io, '/data/a.json', enc('3'), 'a.json'), false);
  assert.equal(said.length, 1);
});

test('a refused write is said once, and the next write is the retry', async () => {
  let refusing = true;
  const { io, store } = folder({}, () => refusing);
  assert.equal(await writeStateFile(io, '/data/a.json', enc('1'), 'a.json'), false);
  assert.equal(await writeStateFile(io, '/data/a.json', enc('2'), 'a.json'), false);
  assert.equal(said.length, 1, 'said once');
  refusing = false;
  assert.equal(await writeStateFile(io, '/data/a.json', enc('3'), 'a.json'), true);
  assert.equal(dec(store.get('/data/a.json')!), '3');
  refusing = true;
  await writeStateFile(io, '/data/a.json', enc('4'), 'a.json');
  assert.equal(said.length, 2, 'said again after a write has landed');
});

test('a damaged file is copied aside before the fresh one is written', async () => {
  const order: string[] = [];
  const { io, store } = folder({ '/data/a.json': '{{' });
  const write = io.writeFileAtomic;
  io.writeFileAtomic = async (p, b) => {
    order.push(p.includes('.bad-') ? 'aside' : 'fresh');
    return write(p, b);
  };
  assert.equal(await setAsideAndRestart(io, '/data/a.json', enc('{{'), enc('{}'), 'a.json'), true);
  assert.deepEqual(order, ['aside', 'fresh']);
  assert.equal(dec(store.get(asidePathFor('/data/a.json', Number(/bad-(\d+)/.exec([...store.keys()].find((k) => k.includes('.bad-'))!)![1])))!), '{{');
});

test('a copy that is refused leaves the damaged file as it is and says so', async () => {
  const { io, store } = folder({ '/data/a.json': '{{' }, (p) => p.includes('.bad-'));
  assert.equal(await setAsideAndRestart(io, '/data/a.json', enc('{{'), enc('{}'), 'a.json'), false);
  assert.equal(dec(store.get('/data/a.json')!), '{{', 'not written over');
  assert.equal(said.length, 1);
});

test('positions: a damaged file whose copy is refused is not written over, and a refused save is said once', async () => {
  const bad = folder({ '/data/positions.json': '{{' }, (p) => p.includes('.bad-'));
  const held = await PositionPersistence.open(bad.io);
  held.note('/a.md', { path: '/a.md', byteOffset: 1, fraction: 0, mode: 'rendered' });
  await held.flush();
  assert.equal(dec(bad.store.get('/data/positions.json')!), '{{');

  said.length = 0;
  resetStateReports();
  const good = folder({}, () => true);
  const p = await PositionPersistence.open(good.io);
  p.note('/a.md', { path: '/a.md', byteOffset: 1, fraction: 0, mode: 'rendered' });
  await p.flush();
  await p.flush();
  assert.equal(said.length, 1);
});

test('a second refusal for a different reason is said too', async () => {
  let why = 'disk full';
  const io = { writeFileAtomic: async () => Promise.reject(new Error(why)) };
  await writeStateFile(io, '/data/a.json', enc('1'), 'a.json');
  why = 'locked';
  await writeStateFile(io, '/data/a.json', enc('2'), 'a.json');
  assert.equal(said.length, 2);
});

test('a second damaged file in one session is said too', async () => {
  const { io } = folder({});
  await setAsideAndRestart(io, '/data/a.json', enc('{{'), null, 'a.json');
  await setAsideAndRestart(io, '/data/a.json', enc('[['), null, 'a.json');
  assert.equal(said.length, 2);
});

test('the set-aside copy uses the create-only write when the shell has one', async () => {
  const { io } = folder({});
  const made: string[] = [];
  const withNew = { ...io, writeFileNew: async (p: string) => void made.push(p) };
  await setAsideAndRestart(withNew, '/data/a.json', enc('{{'), null, 'a.json');
  assert.equal(made.length, 1);
  assert.ok(made[0]!.includes('.bad-'));
});
