import type { AppShell, OwnFolderShell } from '../app-types.ts';

/**
 * `configPaths` asked of the shell once per app: config.toml, frame.json and kinds.json all start from the same answer,
 * and the launch asks before first text. A failed answer is not kept, so a later read asks again.
 */
export function pathsOnce(shell: OwnFolderShell): AppShell['configPaths'] {
  let answer: ReturnType<AppShell['configPaths']> | null = null;
  return () => {
    // A shell that has since said no refuses for itself, whatever it answered before.
    if (!shell.can.ownFolder) return shell.configPaths();
    return (answer ??= shell.configPaths().catch((e: unknown) => {
      answer = null;
      throw e;
    }));
  };
}
