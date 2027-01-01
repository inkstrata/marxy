// The page's half of playing a file on Linux, with a stand-in for the page and for the shell. That WebKitGTK plays what comes
// of it can only be seen in the app's own window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diskPlayer } from './play-linux.ts';

const playFromDisk = diskPlayer();

class Input extends EventTarget {
  type = '';
  accept = '';
  hidden = false;
  files: File[] = [];
  remove(): void {
    inputs.splice(inputs.indexOf(this), 1);
  }
}
const inputs: Input[] = [];
Object.assign(globalThis, {
  window: globalThis,
  document: { createElement: () => new Input(), body: { append: (i: Input) => inputs.push(i) } },
});

/** The shell's answer: the input it finds by its mark is given `file`, or the picker is cancelled. */
const give = (file: File | null) => async (mark: string) => {
  const input = inputs.find((i) => i.accept === `application/x-marxy-play-${mark}`);
  assert.ok(input?.hidden && input.type === 'file', 'the page holds a hidden file input with the mark');
  if (file) input.files = [file];
  queueMicrotask(() => input.dispatchEvent(new Event(file ? 'change' : 'cancel')));
};

test('a player is given an address of the very file handed over, and the address ends when it is let go', async () => {
  const played = await playFromDisk(give(new File(['bell'], 'bell.wav')));
  assert.equal(await (await fetch(played.url)).text(), 'bell');
  assert.equal(inputs.length, 0, 'the input is gone from the page');
  played.done();
  await assert.rejects(fetch(played.url));
});

test('each file has a mark of its own, hexadecimal as the shell will have it', async () => {
  const marks: string[] = [];
  for (let i = 0; i < 2; i++) await playFromDisk((mark) => (marks.push(mark), give(new File([], 'a'))(mark)));
  assert.notEqual(marks[0], marks[1]);
  for (const mark of marks) assert.match(mark, /^[0-9a-f]{32}$/);
});

test('a refusal is what the caller hears, and a picker that gave nothing is one too', async () => {
  await assert.rejects(playFromDisk(async () => Promise.reject(new Error('outside'))), /outside/);
  await assert.rejects(playFromDisk(give(null)), /not handed over/);
  assert.equal(inputs.length, 0);
});

test('a shell that never answers holds up its own file, not the next', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stuck = assert.rejects(playFromDisk(() => new Promise(() => {})), /in time/);
  const next = playFromDisk(give(new File(['bell'], 'bell.wav')));
  await new Promise((go) => setImmediate(go));
  t.mock.timers.tick(10_000);
  await stuck;
  assert.ok((await next).url);
  assert.equal(inputs.length, 0);
});

test('two files asked for at once are handed over one after the other, and a refusal holds up neither', async () => {
  // WebKit's own: a picker opened while another waits is dropped, with no event.
  let open = false;
  const asked: string[] = [];
  const webkit = (name: string) => async (mark: string) => {
    asked.push(name);
    if (name === 'refused') throw new Error('outside');
    if (open) return;
    open = true;
    setTimeout(() => {
      open = false;
      void give(new File([name], name))(mark);
    }, 5);
  };
  const [first, refused, second] = await Promise.allSettled(['one', 'refused', 'two'].map((name) => playFromDisk(webkit(name))));
  assert.equal(refused!.status, 'rejected');
  for (const [got, name] of [[first, 'one'], [second, 'two']] as const) {
    assert.equal(got!.status, 'fulfilled', name);
    if (got!.status === 'fulfilled') assert.equal(await (await fetch(got.value.url)).text(), name);
  }
  assert.deepEqual(asked, ['one', 'refused', 'two']);
});
