// Real held keys: keyboard.down repeated without up sends repeat:true from the second press on.
export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const hold = async (key, n) => { for (let i = 0; i < n; i++) { await page.keyboard.down(key); await page.waitForTimeout(250); } await page.keyboard.up(key); };
  // CHD-04 tray
  await page.evaluate(async () => {
    const { collect } = await import('/src/tray/tray.ts');
    for (let n = 1; n <= 5; n++) collect({ path: '/demo/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });
  });
  await page.evaluate(() => window.marxy.handle.open('marxy:tray'));
  await page.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 5);
  await page.focus('[data-marxy-app-page="tray"] .marxy-piece[data-marxy-piece="1"]');
  const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().length);
  console.log('CHD-04 pieces before', await pieces());
  await hold('d', 4);
  console.log('CHD-04 pieces after one held d (4 events)', await pieces());
  // CHD-05 tabs
  for (const n of ['a', 'b', 'c', 'd']) { await plantText(page, `/demo/${n}.md`, `# ${n}\n`); await open(page, `/demo/${n}.md`, 500); }
  const tabs = () => page.evaluate(() => document.querySelectorAll('.marxy-tab').length);
  console.log('CHD-05 tabs before', await tabs());
  await page.focus('.marxy-tab');
  await hold('Delete', 3);
  await page.waitForTimeout(500);
  console.log('CHD-05 tabs after one held Delete (3 events)', await tabs());
  // CHD-02 explorer
  await plantText(page, '/demo/x/a.md', '# a\n'); await plantText(page, '/demo/x/b.md', '# b\n');
  await page.evaluate(() => window.marxy.handle.open('marxy:files:/demo/x'));
  await page.waitForSelector('[data-marxy-app-page="files"] [role="option"]');
  await page.waitForTimeout(800);
  await page.focus('[data-marxy-app-page="files"] [data-marxy-ex-col="/demo/x"] .marxy-ex-body');
  const h = () => page.evaluate(() => document.querySelector('[title^="Show or hide hidden"]').getAttribute('aria-pressed'));
  console.log('CHD-02 hidden before', await h());
  for (let n = 1; n <= 4; n++) { await hold('.', n); console.log(`CHD-02 after one hold of ${n} events`, await h()); }
};
