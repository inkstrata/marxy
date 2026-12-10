// A kit's context: what a kit's page or panel is given to act in the app, and all it is given. It opens a path, here or
// beside; says a notice; runs a command by id; reads the focused document and the places. It holds no app handle and
// hands none out, so a kit reaches only what it is passed, and each new page or panel is given this one narrow
// context instead of inventing its own. The composition root builds it once from the handle (`kitContextOf`); the
// left frame spreads it into a panel's context (left/panel-context.ts), the open path hands it to a page.
import type { AppHandle } from '../app-types.ts';
import type { DocumentStore } from '../document/store.ts';
import { storeFor } from '../changes/state.ts';
import { canRun, runCommand } from '../frame/branches/run.ts';
import { byteOfLine } from '../line/refs.ts';
import { notify } from '../notices/index.ts';

/** The focused pane's open document: its path and its store. */
export interface KitDoc {
  readonly path: string;
  readonly store: DocumentStore;
}

/** Where `open` shows a file: beside the focused pane, and at a line (1-based) rather than at its kept place. */
export interface KitOpen {
  readonly beside?: boolean;
  readonly line?: number;
}

export interface KitContext {
  /** Opens `path` in the focused pane, or in the pane beside it, at `line` when given. Resolves once the open has been asked for. */
  open(path: string, o?: KitOpen): Promise<void>;
  /** A notice in the focused pane that fades, as a command's outcome does. */
  say(text: string): void;
  /** Runs the registered command `id` in the focused pane's context; false when there is none or it cannot run now. */
  run(id: string): Promise<boolean>;
  /** The focused pane's document; null when it shows a page of the app's own or nothing. */
  doc(): KitDoc | null;
  /** The folders in Places, in their order. */
  places(): readonly string[];
}

/** The context's members, all of them: a test holds the context to these, so a new one is a decision made here. */
export const KIT_CONTEXT_KEYS = ['open', 'say', 'run', 'doc', 'places'] as const satisfies readonly (keyof KitContext)[];

/** The byte line `line` (1-based) of `path` starts at, read from the pane that holds it; null when none does yet. */
function byteAt(path: string, line: number): number | null {
  const bytes = storeFor(path)?.snapshot().buffer.bytes;
  return bytes ? (byteOfLine(bytes, Math.max(1, line)) ?? 0) : null;
}

/** The kit context over the app: each call reads the handle when it runs, so it is built once and stays true. */
export function kitContextOf(handle: AppHandle): KitContext {
  return Object.freeze({
    async open(path: string, o?: KitOpen) {
      const where = o?.beside ? { target: 'other' as const } : {};
      if (o?.line === undefined) return handle.open(path, where);
      // A line is a byte offset only once the file's bytes are here: open it first when no pane holds it yet.
      let at = byteAt(path, o.line);
      if (at === null) {
        await handle.open(path, where);
        at = byteAt(path, o.line);
        if (at === null) return;
        // Opened beside, the file's pane took the focus: it is now "here", and beside would be back where we started.
        if (handle.panes().focused.path() === path) return handle.open(path, { at });
      }
      await handle.open(path, { ...where, at });
    },
    say: (text: string) => void notify({ kind: 'info', fades: true, text }),
    async run(id: string) {
      if (!canRun(handle, id)) return false;
      await runCommand(handle, id);
      return true;
    },
    doc() {
      const pane = handle.panes().focused;
      const path = pane.path();
      const store = pane.content.store();
      return path !== null && store ? { path, store } : null;
    },
    places: () => handle.index.roots(),
  });
}
