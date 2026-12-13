export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/fn.md', '# T\n\nNote[^1] and again[^1].\n\n[^1]: The note.\n\n## Last\n\nEnd.\n');
  await open(page, '/demo/fn.md');
  const r = await page.evaluate(() => {
    const a = document.querySelector('article');
    return a.innerHTML.replace(/ data-marxy-[a-z-]+="[^"]*"/g,'');
  });
  console.log(r);
};
