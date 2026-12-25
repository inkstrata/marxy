// Light and dark variant, text size and the bundled themes. Each applies at once, is remembered in config.toml,
// and sets the page again on the grid with the reader on the same line.
import type { AppShell } from '../app.ts';
import {
  DEFAULT_SIZE,
  MAX_SIZE,
  MIN_SIZE,
  applyReaderConfig,
  currentTextSize,
  currentVariant,
  writeReaderKey,
} from '../theme/reader-config.ts';
import { parseConfig } from '@marxy/theme';
import { bundledThemeName } from '../theme/bundled-themes.ts';
import { applyBundledTheme, currentThemeName } from '../theme/user-theme.ts';
import type { BundledThemeName } from '../theme/bundled-themes.ts';
import { openAppPageOnce } from './app-page-open.ts';
import { appHandle } from './app-handle.ts';
import type { AppContext, Command } from './registry.ts';
import { HUE_TEST_PAGE } from '../document/page-address.ts';

/** Writes one key; false (after an error notice) when config.toml could not be updated. */
async function remember(ctx: AppContext, key: 'variant' | 'size' | 'theme', tomlValue: string): Promise<boolean> {
  const shell = appHandle()?.shell as AppShell | undefined;
  if (!shell) return false;
  try {
    await writeReaderKey(shell, key, tomlValue);
    return true;
  } catch (e) {
    ctx.showNotice(`config.toml could not be updated: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' });
    return false;
  }
}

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

async function useVariant(ctx: AppContext, variant: 'light' | 'dark'): Promise<void> {
  applyReaderConfig(document.documentElement, { variant, size: currentTextSize() });
  await appHandle()?.relayout();
  await remember(ctx, 'variant', `"${variant}"`);
}

/** Whether the page in front has a zoom of its own on these keys (a PDF's), and no text the size would change. */
function pageZooms(): boolean {
  const pane = appHandle()?.panes().focused;
  return pane?.content.viewer()?.zooms?.(pane.view.mode) ?? false;
}

async function useSize(ctx: AppContext, size: number): Promise<void> {
  const next = Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));
  applyReaderConfig(document.documentElement, { variant: currentVariant(), size: next });
  await appHandle()?.relayout();
  await remember(ctx, 'size', String(next));
}

/** The palette's theme commands: the one in force is not offered. */
const THEME_COMMANDS: readonly { readonly id: string; readonly title: string; readonly name: BundledThemeName }[] = [
  { id: 'view.theme-default', title: 'Theme: Night and Paper', name: 'night-paper' },
  { id: 'view.theme-ink', title: 'Theme: Ink', name: 'ink' },
  { id: 'view.theme-warm', title: 'Theme: Dusk and Sepia', name: 'warm' },
  { id: 'view.theme-fjord', title: 'Theme: Fjord (dark only)', name: 'fjord' },
  { id: 'view.theme-high-contrast', title: 'Theme: High contrast', name: 'high-contrast' },
];

async function useTheme(ctx: AppContext, name: BundledThemeName): Promise<void> {
  const replaced = await themeFolderNamed();
  await applyBundledTheme(name);
  await appHandle()?.relayout();
  const written = await remember(ctx, 'theme', `"${name}"`);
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
        when: () => currentThemeName() !== t.name,
        run: (ctx) => useTheme(ctx, t.name),
      }),
    ),
    {
      id: 'view.variant-light',
      title: 'Use light variant',
      global: true,
      group: 'view',
      when: () => currentVariant() !== 'light',
      run: (ctx) => useVariant(ctx, 'light'),
    },
    {
      id: 'view.variant-dark',
      title: 'Use dark variant',
      global: true,
      group: 'view',
      when: () => currentVariant() !== 'dark',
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
      when: () => !pageZooms() && currentTextSize() < MAX_SIZE,
      run: (ctx) => useSize(ctx, currentTextSize() + 1),
    },
    {
      id: 'view.text-smaller',
      title: 'Smaller text',
      key: 'Mod+-',
      repeats: true,
      global: true,
      group: 'view',
      when: () => !pageZooms() && currentTextSize() > MIN_SIZE,
      run: (ctx) => useSize(ctx, currentTextSize() - 1),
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
      when: () => !pageZooms() && currentTextSize() !== DEFAULT_SIZE,
      run: (ctx) => useSize(ctx, DEFAULT_SIZE),
    },
  ];
}
