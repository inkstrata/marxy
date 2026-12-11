// The lens's slow work: reading the file a slice at a time, then ordering and counting columns, each given back to the loop.
import {
  fieldsOf,
  fieldValue,
  FIELD_DECODED,
  inferHeader,
  recordCount,
  RECORD_ROW,
  scanSome,
} from '@marxy/core/src/data/delimited.ts';
import {
  columnStatsSliced,
  compareByKeys,
  profileRecord,
  sortKeysSliced,
  sortSliced,
  type ColumnStats,
  type Pace,
} from '@marxy/core/src/data/table-view.ts';
import { base, colWindow, FIRST_RECORDS, SLICE_MS, typeOf, yieldNow, type Core } from './model.ts';

export function installWork(m: Core): void {
  const { fn, table, slices } = m;

  /** What each newly read record adds to the counts the header line gives and the column types. */
  fn.account = (): void => {
    const scan = m.scan;
    const n = recordCount(scan);
    for (let r = m.counted; r < n; r++) {
      if (scan.records.kind.data[r] !== RECORD_ROW) continue;
      const [first, end] = fieldsOf(scan, r);
      m.fieldCounts.set(end - first, (m.fieldCounts.get(end - first) ?? 0) + 1);
      for (let f = first; f < end; f++) if (scan.fields.flags.data[f]! & FIELD_DECODED) m.decodedFields++;
      if (r === 0) profileRecord(scan, 0, m.profileRow0);
      else profileRecord(scan, r, m.profiles);
    }
    m.counted = n;
    if (scan.widest > m.columns) {
      m.columns = scan.widest;
      fn.chooseWidths();
      fn.drawHead();
    }
  };

  function chooseHeader(): void {
    const scan = m.scan;
    if (m.headerChosen !== null) {
      m.header = m.headerChosen;
      return;
    }
    if (recordCount(scan) === 0 || scan.records.kind.data[0] !== RECORD_ROW) {
      m.header = false;
      return;
    }
    const [first, end] = fieldsOf(scan, 0);
    const values: string[] = [];
    for (let f = first; f < end; f++) values.push(fieldValue(scan, f));
    m.header = inferHeader(values);
  }

  /** Reads the file from its start: the first screen now, the rest a slice at a time. */
  fn.read = (): void => {
    const mine = ++m.generation;
    scanSome(m.scan, { records: FIRST_RECORDS });
    chooseHeader();
    fn.account();
    fn.drawAll();
    m.firstDraw = { bytesRead: m.scan.pos, bytes: m.scan.bytes.length, records: recordCount(m.scan) };
    slices.read = 0;
    slices.widestRead = m.scan.pos;
    m.reading = (async () => {
      while (!m.scan.done) {
        await yieldNow();
        if (m.closed || mine !== m.generation) return;
        const began = performance.now();
        const from = m.scan.pos;
        scanSome(m.scan, { until: () => performance.now() - began > SLICE_MS });
        slices.read++;
        slices.widestRead = Math.max(slices.widestRead, m.scan.pos - from);
        fn.account();
        fn.scheduleDraw();
      }
      if (m.closed || mine !== m.generation) return;
      fn.drawInfo();
      fn.scheduleDraw();
    })();
  };

  const pace = (mine: number, count: 'sort' | 'stats'): Pace => ({
    yieldNow,
    budgetMs: SLICE_MS,
    aborted: () => m.closed || mine !== m.generation,
    onSlice: () => {
      slices[count]++;
    },
  });

  /** The record indexes in the file's order, header left out. */
  const fileOrder = (): Int32Array => Int32Array.from({ length: Math.max(0, recordCount(m.scan) - base(m)) }, (_, i) => i + base(m));

  fn.applySort = async (): Promise<void> => {
    const mine = m.generation;
    await m.reading;
    if (m.closed || mine !== m.generation) return;
    if (m.sort === null) {
      m.order = null;
    } else {
      const want = m.sort;
      m.busy = `Sorting by ${fn.headerLabel(want.col)}…`;
      table.setAttribute('aria-busy', 'true');
      fn.drawInfo();
      const rows = fileOrder();
      slices.sort = 0;
      const keys = await sortKeysSliced(m.scan, rows, want.col, typeOf(m, want.col) === 'number', pace(mine, 'sort'));
      const sorted = keys ? await sortSliced(rows, compareByKeys(keys, want.dir === 'desc'), pace(mine, 'sort')) : null;
      m.busy = null;
      table.removeAttribute('aria-busy');
      if (!sorted || m.closed || mine !== m.generation || m.sort !== want) return;
      m.order = sorted;
    }
    m.selected = null;
    m.version++;
    fn.drawHead();
    fn.drawBody(true);
    fn.drawInfo();
  };

  /**
   * Counts the columns in view that are not yet counted, one column at a time and each in slices, and again for the
   * columns a scroll brings in. A file of thousands of columns is never counted whole: the foot shows what is
   * in view, and the rest is counted when it is.
   */
  fn.applyStats = async (): Promise<void> => {
    m.statsQueued = false;
    const mine = m.generation;
    if (!m.statsOn) {
      m.stats = null;
      fn.drawFoot();
      return;
    }
    if (m.stats === null) {
      m.stats = new Array<ColumnStats | null>(m.columns).fill(null);
      fn.drawFoot();
    }
    await m.reading;
    if (m.closed || mine !== m.generation || !m.statsOn) return;
    if (m.stats.length !== m.columns) {
      const prior = m.stats;
      m.stats = Array.from({ length: m.columns }, (_, c) => prior[c] ?? null);
    }
    const rows = fileOrder();
    slices.stats = 0;
    for (;;) {
      const here = colWindow(m);
      let c = here.first;
      while (c < here.last && m.stats![c] !== null) c++;
      if (c >= here.last) break;
      const s = await columnStatsSliced(m.scan, rows, c, pace(mine, 'stats'));
      if (s === null || !m.statsOn || m.closed || mine !== m.generation || m.stats === null) return;
      m.stats[c] = s;
      fn.drawFoot();
    }
  };

  /** Asks for the columns now in view to be counted, once, after any count under way. */
  fn.wantStats = (): void => {
    if (m.statsQueued || !m.statsOn) return;
    m.statsQueued = true;
    void fn.queue(fn.applyStats);
  };

  fn.queue = (run: () => Promise<void>): Promise<void> => {
    m.work = m.work.then(run, run);
    return m.work;
  };

  fn.cycleSort = async (c: number): Promise<void> => {
    const next: 'asc' | 'desc' | null = m.sort?.col !== c ? 'asc' : m.sort.dir === 'asc' ? 'desc' : null;
    await m.lens.sortBy(c, next);
  };
}
