// A kit's context: what a kit's page or panel is given to act in the app, and all it is given. It opens a path, here or
// beside; says a notice; runs a command by id; reads the focused document and the places. It holds no app handle and
// hands none out, so a kit reaches only what it is passed, and each new page or panel is given this one narrow
// context instead of inventing its own. The composition root builds it once from the handle (`kitContextOf`); the
// left frame spreads it into a panel's context (left/panel-context.ts), the open path hands it to a page.
import type { AppHandle } from '../app-types.ts';
import type { DocumentStore } from '../document/store.ts';
import { canRun, runCommand } from '../frame/branches/run.ts';
import { notify } from '../notices/index.ts';

/** The focused pane's open document: its path and its store. */
export interface KitDoc {
  readonly path: string;
  readonly store: DocumentStore;
}

export interface KitContext {
  /** Opens `path` in the focused pane, or in the pane beside it. Resolves once the open has been asked for. */
  open(path: string, o?: { readonly beside?: boolean }): Promise<void>;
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

/** The kit context over the app: each call reads the handle when it runs, so it is built once and stays true. */
export function kitContextOf(handle: AppHandle): KitContext {
  return Object.freeze({
    open: (path: string, o?: { readonly beside?: boolean }) => handle.open(path, o?.beside ? { target: 'other' } : {}),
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
