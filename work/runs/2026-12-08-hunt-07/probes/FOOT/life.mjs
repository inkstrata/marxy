export default async ({ boot, shot, open }) => {
  const page = await boot('data/journal.sqlite');
  const st = (l) => page.evaluate((l) => ({ l, foots: document.querySelectorAll('.marxy-foot').length, attr: document.querySelectorAll('[data-marxy-foot]').length, items: document.querySelectorAll('.marxy-foot-item').length, mount: [...document.querySelectorAll('.marxy-viewer-mount')].map(m=>m.hidden+':'+m.getBoundingClientRect().height).join(',') , vh: innerHeight, foot: [...document.querySelectorAll('.marxy-foot')].map(f=>JSON.stringify(f.getBoundingClientRect())).join(';')}), l);
  const race = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  console.log(JSON.stringify(await race(st('sqlite'))));
  await shot(page, 'sqlite');
  await race(open(page, '/demo/plans/pg16-upgrade-plan.md'));
  console.log(JSON.stringify(await race(st('md'))));
  await race(open(page, '/demo/data/journal.sqlite'));
  console.log(JSON.stringify(await race(st('sqlite2'))));
  await page.keyboard.press('Control+Shift+e').catch(()=>{});
};
