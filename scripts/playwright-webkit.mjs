// Shared WebKit launch for gates and browser tests — headless by default so local precheck does
// not flash a browser window. `MARXY_BROWSER_HEADED=1` opens a real window when you want to watch.
import { chromium, webkit } from 'playwright';

/** @param {import('playwright').LaunchOptions} [overrides] */
export function launchOptions(overrides = {}) {
  const headless = process.env.MARXY_BROWSER_HEADED !== '1';
  return { headless, ...overrides };
}

/** @param {import('playwright').LaunchOptions} [overrides] */
export async function launchWebkit(overrides = {}) {
  return webkit.launch(launchOptions(overrides));
}

/**
 * Chromium, the engine of the app's real window: the system Edge, else Playwright's own Chromium. Throws when neither
 * can start; a test that must skip then (`MARXY_BROWSER_TESTS_REQUIRED=1` makes that a failure) checks `noChromium(error)`.
 * @param {import('playwright').LaunchOptions} [overrides]
 */
export async function launchChromium(overrides = {}) {
  try {
    return await chromium.launch(launchOptions({ channel: 'msedge', ...overrides }));
  } catch {
    return chromium.launch(launchOptions(overrides));
  }
}

/** The reason to skip when `launchChromium` could not start a browser, or false where the run requires one. */
export const noChromium = () => (process.env.MARXY_BROWSER_TESTS_REQUIRED === '1' ? false : 'neither a system Edge nor Playwright Chromium is here');

/** Thrown by `launchChromiumSkippable` when no browser can start and the run does not require one. */
export class NoChromium extends Error {}

/** `launchChromium` that throws `NoChromium` (not the launch error) where a test may skip; pair it with `skippingWithoutChromium`. */
export async function launchChromiumSkippable(overrides = {}) {
  try {
    return await launchChromium(overrides);
  } catch (e) {
    throw noChromium() ? new NoChromium(String(e)) : e;
  }
}

/** Runs `fn`; a `NoChromium` from it skips the test `t` with the shared reason, anything else is thrown. */
export async function skippingWithoutChromium(t, fn) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof NoChromium) t.skip(noChromium());
    else throw e;
  }
}

/** The browser from `launchChromium`, or null after skipping `t` where none can start (and the run does not require one). */
export async function launchChromiumOrSkip(t, overrides = {}) {
  let browser = null;
  await skippingWithoutChromium(t, async () => { browser = await launchChromiumSkippable(overrides); });
  return browser;
}
