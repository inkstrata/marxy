// The file verbs the Line lists (Copy the file's path, Reveal it, Open it with the system), on the file in front: the file
// commands of files/commands.ts, given the app's calls when they run.
import { fileCommands } from '../files/commands.ts';
import { fileEnvOf } from '../files/env.ts';
import { appHandle } from './app-handle.ts';
import type { Command } from './registry.ts';

export function fileVerbCommands(): readonly Command[] {
  return fileCommands(() => {
    const handle = appHandle();
    return handle ? fileEnvOf(handle) : null;
  });
}
