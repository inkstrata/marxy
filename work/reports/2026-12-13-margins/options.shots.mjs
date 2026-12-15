// The page under each placement this report weighs, drawn by the app itself: the placement is a style sheet laid over
// today's, so type, typesetting, margin notes and wide blocks are the app's own. From apps/desktop:
//   node scripts/shots.mjs ../../work/reports/2026-12-13-margins/options.shots.mjs --size 1920x1080
// Prints where the text sits in the pane for each picture.
const CSS = `
@property --mx-lead { syntax: '<length>'; inherits: true; initial-value: 0px; }
@property --mx-free { syntax: '<length>'; inherits: true; initial-value: 0px; }
/* free: what the pane leaves beside the column and its two gutters (the pane keeps 18 px at its right for the bar). */
:root[data-mx-opt] .marxy-article {
  --mx-free: max(0px, 100cqi - 18px - var(--marxy-column) - 2 * var(--marxy-gutter));
  margin-inline: var(--mx-lead) 0;
  --marxy-room: max(0px, var(--mx-free) - var(--mx-lead));
}
/* Markers hang into the margin on the column's left, which is now the lead, not half the free space. */
:root[data-mx-opt] .marxy-article > :is(ul, ol) { padding-inline-start: max(0em, 1.25em - var(--mx-lead)); }
:root[data-mx-opt] .marxy-article > ol, :root[data-mx-opt] .marxy-footnotes { padding-inline-start: max(0em, 2.25em - var(--mx-lead)); }
/* B. Anchored: a fixed lead, the rest at the right. */
:root[data-mx-opt="anchored"] .marxy-article { --mx-lead: min(var(--mx-free) / 2, 2.5em); }
/* C. Offset: the lead grows with the room at a fifth of it, between 2.5 em and 8 em, never past centred. */
:root[data-mx-opt="offset"] .marxy-article { --mx-lead: min(var(--mx-free) / 2, clamp(2.5em, var(--mx-free) * 0.2, 8em)); }
/* E. Fill: no measure; the text runs the pane's width after a 2.5 em lead. */
:root[data-mx-opt="fill"] .marxy-article { max-width: none; --mx-lead: min(var(--mx-free) / 2, 2.5em); --marxy-room: 0px; }
/* D. A file read as code or as a log fills the pane from its left, as Source does, whatever the prose placement. */
:root[data-mx-code="fill"] .marxy-article:has(pre.marxy-run) { max-width: none; --mx-lead: 0px; --marxy-room: 0px; margin-inline: 0; }
`;

const geometry = (page) => page.evaluate(() => {
  const a = document.querySelector('.marxy-pane:not([hidden]) > .marxy-article:not([hidden])');
  const p = a.closest('.marxy-pane');
  const r = a.getBoundingClientRect();
  const pr = p.getBoundingClientRect();
  const cs = getComputedStyle(a);
  const left = r.left + parseFloat(cs.paddingLeft);
  const right = r.right - parseFloat(cs.paddingRight);
  const notes = [...document.querySelectorAll('.marxy-note-margin, .marxy-fn-margin, [data-marxy-margin]')].filter((n) => n.getClientRects().length).length;
  return { pane: Math.round(pr.width), leftGap: Math.round(left - pr.left), text: Math.round(right - left), rightGap: Math.round(pr.right - right), notes };
});

async function place(page, opt, code) {
  await page.evaluate(([o, c]) => {
    const root = document.documentElement;
    if (o) root.dataset.mxOpt = o; else delete root.dataset.mxOpt;
    if (c) root.dataset.mxCode = c; else delete root.dataset.mxCode;
  }, [opt, code]);
  // A width change makes the typesetter and the margin notes lay out again, as a resize of the window would.
  const v = page.viewportSize();
  await page.setViewportSize({ width: v.width - 1, height: v.height });
  await page.waitForTimeout(250);
  await page.setViewportSize(v);
  await page.waitForTimeout(700);
}

const OPTIONS = [
  ['a-today', null, null],
  ['b-anchored', 'anchored', 'fill'],
  ['c-offset', 'offset', 'fill'],
  ['e-fill', 'fill', null],
];

// A note with a wide table and a long command, planted so a block wider than the measure is on the first screen.
const WIDE = [
  '# Replica lag, last night',
  '',
  'Lag stayed under a second until the vacuum on `audit_log` began; the table below is the hour around it, and the command after it is how the numbers were taken.',
  '',
  '| Time (UTC) | Host | Lag (ms) | WAL written (MB) | Replay (MB) | Vacuum phase | Autovacuum workers | Note |',
  '| --- | --- | ---: | ---: | ---: | --- | ---: | --- |',
  '| 02:00 | db-replica-2 | 140 | 812 | 811 | none | 0 | baseline |',
  '| 02:15 | db-replica-2 | 2,310 | 1,904 | 1,690 | scanning heap | 3 | vacuum starts on audit_log |',
  '| 02:30 | db-replica-2 | 9,870 | 3,120 | 2,415 | vacuuming indexes | 3 | lag alert fired |',
  '| 02:45 | db-replica-2 | 610 | 1,002 | 998 | none | 1 | caught up |',
  '',
  '```sh',
  "psql -h db-replica-2 -c \"select now(), pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn(), extract(epoch from now() - pg_last_xact_replay_timestamp()) * 1000 as lag_ms\" --csv >> lag.csv",
  '```',
  '',
  'The fix is to run the vacuum in the window before the nightly export, not after it.',
].join('\n');

export default async ({ boot, shot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/notes/replica-lag.md', WIDE);
  await page.addStyleTag({ content: CSS });
  await page.waitForTimeout(500);
  for (const [name, opt, code] of OPTIONS) {
    await open(page, '/demo/plans/pg16-upgrade-plan.md');
    await place(page, opt, code);
    console.log(`${name}-md`, JSON.stringify(await geometry(page)));
    await shot(page, `${name}-md`);
    // Down to the first code block, so a wide block is on screen.
    await page.evaluate(() => {
      const pre = document.querySelector('.marxy-article:not([hidden]) pre');
      if (!pre) return;
      let scroller = pre.parentElement;
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      (scroller ?? document.scrollingElement).scrollTop += pre.getBoundingClientRect().top - 330;
    });
    await page.waitForTimeout(500);
    await shot(page, `${name}-md-block`);
    await open(page, '/demo/notes/replica-lag.md');
    await place(page, opt, code);
    console.log(`${name}-wide`, JSON.stringify(await geometry(page)));
    await shot(page, `${name}-wide`);
    await open(page, '/demo/src/indexer.rs');
    await place(page, opt, code);
    console.log(`${name}-code`, JSON.stringify(await geometry(page)));
    await shot(page, `${name}-code`);
  }
};
