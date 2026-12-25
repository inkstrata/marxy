// Marxy's own writes, said once each is on the disk: a folder on screen shows a file made by Save as, Fork or an export at
// once, where another program's file waits for the next look at the folder (explorer/again.ts).
import type { AppShell, RunningShell } from '../app-types.ts';

/** `injected`'s two writes, each telling whoever asked by `onWritten` the path it wrote. A write refused says nothing. */
export function sayingWrites(injected: Pick<AppShell, 'writeFileAtomic' | 'writeFileNew'>): Pick<RunningShell, 'writeFileAtomic' | 'writeFileNew' | 'onWritten'> {
  const heard = new Set<(path: string) => void>();
  const say = (path: string): void => {
    for (const cb of [...heard]) cb(path);
  };
  return {
    async writeFileAtomic(...args) {
      const done = await injected.writeFileAtomic(...args);
      say(args[0]);
      return done;
    },
    async writeFileNew(...args) {
      const done = await injected.writeFileNew(...args);
      say(args[0]);
      return done;
    },
    onWritten(cb) {
      heard.add(cb);
      return () => void heard.delete(cb);
    },
  };
}
