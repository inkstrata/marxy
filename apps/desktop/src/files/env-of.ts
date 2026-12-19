// The file menu's calls for a module that holds the app handle: `fileEnvIn` with the focused pane's command context.
import type { AppHandle } from '../app-types.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { FileEnv } from './commands.ts';
import { fileEnvIn } from './env.ts';

export const fileEnvOf = (handle: AppHandle): FileEnv => fileEnvIn(handle, () => buildAppContext(handle));
