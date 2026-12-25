// The page's half of playing a file on Linux, with a stand-in for the page and for the shell. That WebKitGTK plays what comes
// of it can only be seen in the app's own window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playFromDisk } from './play-linux.ts';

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
