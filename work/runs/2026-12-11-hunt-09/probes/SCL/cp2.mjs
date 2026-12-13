const MD = `# Find after post-passes

Alpha frac text and Delta here.

$$\\frac{alpha}{delta}$$

Inline $\\frac{a}{b}$ and alpha again.

\`\`\`mermaid
graph TD
  A[Zebra start] --> B[Zebra end]
\`\`\`

\`\`\`js
const longline = "${'zz '.repeat(500)}";
function alpha() { return 1 }
\`\`\`

Final alpha line. Zebra in prose.
`;
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md'); await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await plantText(page, '/demo/f.md', MD); await open(page, '/demo/f.md');
  await page.waitForTimeout(3000);
  await page.locator('#doc p').first().click();
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c'); await page.waitForTimeout(800);
  const got = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e.message)); console.log('writes', await page.evaluate(() => window.marxy.handle.shell.pasteboardNativeWrites), 'sel', await page.evaluate(() => getSelection().toString().length));
  console.log(JSON.stringify(got)?.slice(0, 1600));
};
