import type { AppShell } from '../app-types.ts';

/**
 * `configPaths` asked of the shell once per app: config.toml, frame.json and kinds.json all start from the same answer,
 * and the launch asks before first text. A failed answer is not kept, so a later read asks again.
 */
export function pathsOnce(configPaths: AppShell['configPaths']): AppShell['configPaths'] {
  let answer: ReturnType<AppShell['configPaths']> | null = null;
  return () =>
    (answer ??= configPaths().catch((e: unknown) => {
      answer = null;
      throw e;
    }));
}
