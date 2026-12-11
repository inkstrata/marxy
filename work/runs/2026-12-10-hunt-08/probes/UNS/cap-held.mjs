// Stage an edit into a file no pane shows, then open 50 more files: does the held file's tab survive the 48-tab cap?
const T = (p, ms = 10000, what = '') => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stalled ' + what)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (let i = 0; i < 52; i++) await plantText(page, `/demo/f${i}.txt`, `file ${i}\n`);
  await open(page, '/demo/f0.txt');
  const staged = await T(page.evaluate(async () => {
    const h = window.__marxyHandle;
    const held = await import('/src/left/held.ts');
    const s = await held.storeToStage(h, '/demo/f0.txt');
    if (typeof s === 'string') return s;
    s.apply?.length; return Object.keys(s).join(',');
  }), 10000, 'stage');
  console.log('store api:', staged);
};
