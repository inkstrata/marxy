import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AppHandle } from '../../app-types.ts';
import type { HistoryListing } from '../../versions/history.ts';
import { load, newHistoryState } from './versions-history.ts';

const handleOf = (answers: Map<string, Promise<HistoryListing>>): AppHandle => ({ shell: { historyLog: (p: string) => answers.get(p)! } }) as unknown as AppHandle;
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

test('stepping A, B, A before A\'s dropped read returns draws again, and the draw reads A afresh', async () => {
  const st = newHistoryState();
  let drawn = 0;
  let dropA!: (l: HistoryListing) => void;
  const answers = new Map<string, Promise<HistoryListing>>([['/a', new Promise((r) => (dropA = r))]]);
  const handle = handleOf(answers);
  const redraw = (): void => {
    drawn++;
  };
  st.path = '/a';
  load(st, handle, '/a', '/a#0', redraw);
  st.path = '/b';
  st.path = '/a'; // back on A while its first read is still out: a draw finds it reading and starts nothing
  load(st, handle, '/a', '/a#0', redraw);
  assert.equal(st.reading.size, 1);
  dropA({ kind: 'superseded' });
  await flush();
  assert.equal(st.list, null, 'the dropped read shows nothing');
  assert.equal(drawn, 1, 'but the panel is drawn again, which starts a fresh read');
  assert.equal(st.reading.size, 0);
});

test('a read that lands after the panel moved to another file is dropped without a draw', async () => {
  const st = newHistoryState();
  let drawn = 0;
  const handle = handleOf(new Map([['/a', Promise.resolve<HistoryListing>({ kind: 'none' })]]));
  st.path = '/b';
  load(st, handle, '/a', '/a#0', () => drawn++);
  await flush();
  assert.equal(st.list, null);
  assert.equal(drawn, 0);
});
