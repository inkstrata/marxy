// One scenario, one cause: text typed in Source, not folded. Prints what each surface says.
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/v.txt', 'v line\nsecond\n');
  await open(page, '/demo/v.txt');
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); }, write: async (i) => { for (const x of i) window.__copied.push(await (await x.getType('text/plain')).text()); } }, configurable: true }); });
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home');
  await page.keyboard.press('End'); await page.keyboard.type('     ', { delay: 40 });
  await page.waitForTimeout(600);
  const out = (k, v) => console.log(k, JSON.stringify(v));
  out('unfolded', await page.evaluate(() => window.marxy.handle.hasUnfoldedSource()));
  out('editor', await page.evaluate(() => document.querySelector('.cm-content').innerText.slice(0, 20)));
  out('UNF02 tab', await page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('[data-marxy-dirty]') ? ' DIRTY' : ' clean'))));
  // UNF-04 palette
  await page.keyboard.press('Control+k'); await page.waitForTimeout(500);
  await page.keyboard.type('unsaved', { delay: 30 }); await page.waitForTimeout(800);
  out('UNF04 palette', await page.evaluate(() => [...document.querySelectorAll('[role=option]')].map(n => n.textContent.slice(0, 50))));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // UNF-02 versions
  await page.click('button[aria-label="Versions"]'); await page.waitForTimeout(800);
  out('UNF02 versions', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/NOW.{0,60}/)?.[0]));
  // UNF-06 transforms
  await page.click('button[aria-label="Transforms"]'); await page.waitForTimeout(800);
  out('UNF06 transforms', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/Trim trailing spaces.{0,30}/)?.[0]));
  // UNF-03 places
  await page.click('button[aria-label="Places"]'); await page.waitForTimeout(800);
  out('UNF03 places', await page.evaluate(() => [...document.querySelectorAll('[title*="v.txt"]')].map((n) => n.title + ' | ' + n.className)));
  // UNF-01 export
  await page.click('button[aria-label="Export"]'); await page.waitForTimeout(600);
  await page.getByText('Plain text', { exact: false }).first().click(); await page.waitForTimeout(300);
  await page.getByText('Copy instead', { exact: false }).first().click(); await page.waitForTimeout(800);
  out('UNF01 notices', await page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map(n => n.textContent)));
  out('still unfolded', await page.evaluate(() => window.marxy.handle.hasUnfoldedSource()));
};
