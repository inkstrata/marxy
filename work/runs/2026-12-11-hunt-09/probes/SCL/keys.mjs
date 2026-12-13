export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  console.log(await page.evaluate(() => JSON.stringify([Object.keys(window.marxy), Object.keys(window.marxy.handle), Object.keys(window.marxy.handle.shell ?? {}), typeof window.__marxyShell, Object.keys(window).filter(k=>/marxy/i.test(k))])));
};
