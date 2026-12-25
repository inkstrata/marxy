// Light and dark variant, text size and the bundled themes. Each applies at once, is remembered in config.toml,
// and sets the page again on the grid with the reader on the same line.
import type { AppShell } from '../app.ts';
import { parseConfig } from '@marxy/theme';
import { bundledThemeName } from '../theme/bundled-themes.ts';
import { applyBundledTheme, currentThemeName } from '../theme/user-theme.ts';
import type { BundledThemeName } from '../theme/bundled-themes.ts';
import { openAppPageOnce } from './app-page-open.ts';
import { appHandle } from './app-handle.ts';
import type { AppContext, Command } from './registry.ts';
import { looksOn, turnLooksOff } from '../look/store.ts';
import { canResetSize, canStepSize, canUseVariant, remember, resetSize, stepSize, useVariant } from './size-and-variant.ts';
import { HUE_TEST_PAGE } from '../document/page-address.ts';

/** The theme folder a `theme` line of config.toml names (not a bundled name, not empty), or null. Never throws. */
async function themeFolderNamed(): Promise<string | null> {
  const shell = appHandle()?.shell as AppShell | undefined;
  if (!shell?.can.ownFolder) return null;
  try {
    const { config } = await shell.configPaths();
    const named = parseConfig(await shell.readFile(config)).config.theme?.trim() ?? '';
    return named === '' || bundledThemeName(named) !== null ? null : named;
  } catch {
    return null;
  }
}

/** The palette's theme commands: the one that paints the page is not offered. */
const THEME_COMMANDS: readonly { readonly id: string; readonly title: string; readonly name: BundledThemeName }[] = [
  { id: 'view.theme-default', title: 'Theme: Night and Paper', name: 'night-paper' },
  { id: 'view.theme-ink', title: 'Theme: Ink', name: 'ink' },
  { id: 'view.theme-warm', title: 'Theme: Dusk and Sepia', name: 'warm' },
  { id: 'view.theme-fjord', title: 'Theme: Fjord (dark only)', name: 'fjord' },
  { id: 'view.theme-high-contrast', title: 'Theme: High contrast', name: 'high-contrast' },
];

async function useTheme(ctx: AppContext, name: BundledThemeName): Promise<void> {
  const replaced = await themeFolderNamed();
  const named = replaced === null && currentThemeName() === name;
  await applyBundledTheme(name);
  // A theme chosen is a theme to see: the page goes from the look to it, as "Use the theme" does.
  turnLooksOff();
  await appHandle()?.relayout();
  // The theme that was under the look: config.toml says it already.
  const written = !named && (await remember(ctx, 'theme', `"${name}"`));
  // Nothing hidden silently: a `theme` line that named a folder is replaced, so say which, what is untouched, and the way back.
  if (written && replaced !== null) {
    ctx.showNotice(`Theme changed. config.toml no longer names the theme folder ${replaced}; the folder is untouched. To use it again, set theme = "${replaced}" in config.toml.`, { kind: 'done' });
  }
}

/** The hue test: the tab already showing it comes forward with its trials as they are, else it opens in the focused pane. */
async function openHueTestPage(): Promise<void> {
  const handle = appHandle();
  if (!handle) return;
  await openAppPageOnce(handle, HUE_TEST_PAGE);
}

export function appearanceCommands(): readonly Command[] {
  return [
    ...THEME_COMMANDS.map(
      (t): Command => ({
        id: t.id,
        title: t.title,
        global: true,
        group: 'view',
        when: () => looksOn() || currentThemeName() !== t.name,
        run: (ctx) => useTheme(ctx, t.name),
      }),
    ),
    {
      id: 'view.variant-light',
      title: 'Use light variant',
      global: true,
      group: 'view',
      when: () => canUseVariant('light'),
      run: (ctx) => useVariant(ctx, 'light'),
    },
    {
      id: 'view.variant-dark',
      title: 'Use dark variant',
      global: true,
      group: 'view',
      when: () => canUseVariant('dark'),
      run: (ctx) => useVariant(ctx, 'dark'),
    },
    {
      id: 'view.text-larger',
      title: 'Larger text',
      key: 'Mod+=',
      // The + of the same key and of the number pad.
      keys: ['Mod+Plus'],
      repeats: true,
      global: true,
      group: 'view',
      when: () => canStepSize(1),
      run: (ctx) => stepSize(ctx, 1),
    },
    {
      id: 'view.text-smaller',
      title: 'Smaller text',
      key: 'Mod+-',
      repeats: true,
      global: true,
      group: 'view',
      when: () => canStepSize(-1),
      run: (ctx) => stepSize(ctx, -1),
    },
    {
      id: 'view.hue-test',
      title: 'Run the hue test',
      global: true,
      group: 'view',
      when: () => true,
      run: async () => openHueTestPage(),
    },
    {
      id: 'view.text-default',
      title: 'Default text size',
      key: 'Mod+0',
      global: true,
      group: 'view',
      when: () => canResetSize(),
      run: resetSize,
    },
  ];
}
