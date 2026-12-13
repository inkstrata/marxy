import { isWindowsPath } from '@marxy/core/src/index-model/paths.ts';

/**
 * A volume root as the page spells it. Only a Windows path is converted (`C:\` to `C:/`, keeping its slash: `C:` alone
 * names the drive's current folder, which `normalizePath` would leave); on macOS and Linux a backslash is part of a name.
 */
export function volumeRoot(path: string): string {
  return isWindowsPath(path) ? path.replace(/\\/g, '/') : path;
}
