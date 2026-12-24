// Look opened as the reader opens it (its button's own command) and read as they see it: the looks in the drawer, the dials
// in the Side, and the page between them, painted by the look painter.
import { idle } from './kit.mjs';

/** What the page is painted with: its look, its scheme, a token. */
export const PAGE = '[data-marxy-pane="0"]';
export const DIALS = '[data-marxy-side-panel="look"]';
export const LOOKS = '.marxy-drawer[data-marxy-branch="look"]';

/** Opens Look and waits for both its panels; with `section`, that section of the dials is the one open. */
export async function openLook(page, section) {
  await page.evaluate(() => window.__marxyHandle.frame().left.openExtra('look'));
  await page.waitForSelector(`${DIALS} .marxy-lk-section`);
  await page.waitForSelector(`.marxy-lk-themerow`);
  if (section) await openSection(page, section);
  await idle(page);
}

export async function openSection(page, section) {
  const head = page.locator(`.marxy-lk-section[data-marxy-lk-section="${section}"]`);
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
}

/** The open section's body. */
export const dock = (page) => page.locator('.marxy-lk-section-body:not([hidden])');

export const store = (page) => page.evaluate(async () => (await import('/src/look/store.ts')).lookState());
export const looksOn = (page) => page.evaluate(async () => (await import('/src/look/store.ts')).looksOn());
/** A token the page is painted with now. */
export const pageTok = (page, k) => page.evaluate(([sel, k]) => document.querySelector(sel).style.getPropertyValue(k), [PAGE, k]);
/** Waits until the page is in look `id`. */
export const pageIn = (page, id) => page.waitForFunction(([sel, id]) => document.querySelector(sel).getAttribute('data-marxy-look') === id, [PAGE, id]);
export const pageLook = (page) => page.getAttribute(PAGE, 'data-marxy-look');
export const windowLook = (page) => page.evaluate(() => document.documentElement.getAttribute('data-marxy-look'));
/** Waits until token `k` of the page is no longer `from`. */
export const tokChanged = (page, k, from) => page.waitForFunction(([sel, k, from]) => document.querySelector(sel).style.getPropertyValue(k) !== from, [PAGE, k, from]);
/** Moves a dial as a hand would: the value, then its input event. */
export const dialTo = (page, label, v) =>
  page.evaluate(
    ({ label, v }) => {
      const i = document.querySelector(`.marxy-lk-section-body:not([hidden]) input[aria-label="${label}"]`);
      i.value = String(v);
      i.dispatchEvent(new Event('input', { bubbles: true }));
    },
    { label, v },
  );
/** The line in the page's head, or null while it says nothing. */
export const seeing = (page) => page.evaluate((sel) => { const l = document.querySelector(`${sel} > .marxy-head .marxy-lk-seeing`); return l && !l.hidden ? l.textContent.replace(/\s+/g, ' ').trim() : null; }, PAGE);
