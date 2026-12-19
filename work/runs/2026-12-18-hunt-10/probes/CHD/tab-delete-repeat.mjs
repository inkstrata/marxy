export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const n of ['a', 'b', 'c', 'd']) { await plantText(page, `/demo/${n}.md`, `# ${n}\n`); await open(page, `/demo/${n}.md`, 500); }
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('.marxy-tab')].map((t) => t.textContent.trim().slice(0, 12)));
  console.log('tabs before', await tabs());
  await page.focus('.marxy-tab');
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', repeat: true, bubbles: true, cancelable: true })));
    await page.waitForTimeout(400);
  }
  console.log('tabs after 3 auto-repeats of Delete', await tabs());
};
