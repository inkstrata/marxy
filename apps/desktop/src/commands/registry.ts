// Command registry: palette and keyboard share one list.
import type { Buffer, Operation, OperationInput } from '@marxy/core';
import type { Shell, ShellNeed } from '@marxy/shell-api';
import type { Selection } from '../selection/selection.ts';
import type { DocumentStore } from '../document/store.ts';
import { attachDocumentEdits } from './edits.ts';
import { apply } from '../selection/apply.ts';
import type { NoticeKind } from '../notices/index.ts';

export interface AppContext {
  /**
   * `clipboardWrite` is the fallback where the shell has no native pasteboard; `writeCopy` writes through
   * `clipboardWriteItem`. `readFile` and `configPaths` let Copy as read `copy_format`, and `can` says what a command may be offered for. `clipboardTypes` and
   * `clipboardRead` are for a paste, and only a paste.
   */
  readonly shell: Pick<Shell, 'can' | 'clipboardWrite' | 'readFile' | 'configPaths'> &
    Partial<Pick<Shell, 'clipboardWriteItem' | 'clipboardTypes' | 'clipboardRead'>>;
  readonly selection: Selection;
  /** The open document's store, or null: operations, undo and save are its transitions. */
  readonly document: DocumentStore | null;
  operationInput(): OperationInput | null;
  /**
   * The selection's own input, then its widened ones: a cell's table, a task paragraph's item.
   * An operation runs on the first it accepts. Absent in a context with no selection runtime.
   */
  operationInputs?(): readonly OperationInput[];
  /** The page the selection was made on and the bytes it was rendered from: a drag's copies read it. */
  renderedPage?(): { readonly article: HTMLElement; readonly buffer: Buffer; readonly version: number } | null;
  closePalette(): void;
  /**
   * Says `text` in the focused pane. `kind` is what the news is (`done` fades; `refused` and `error` stay until
   * dismissed); with none it is `info`, or `done` when `transient`; `fades` lets an `info` fade and stay a Note.
   */
  showNotice(text: string, opts?: { transient?: boolean; fades?: boolean; kind?: NoticeKind }): void;
  applyBufferMutation?(input: {
    readonly range: OperationInput['range'];
    readonly replacement: string;
    readonly label: string;
  }): Promise<boolean | void>;
}

export interface Command {
  readonly id: string;
  readonly title: string;
  /** Its chord, shown wherever the command is (read through keys/keymap.ts, which owns which chord runs which command). */
  readonly key?: string;
  /** Further chords that run the same command, not shown. */
  readonly keys?: readonly string[];
  /** Runs even when focus is in an editable, such as Source mode's editor. */
  readonly global?: boolean;
  /** A held key runs it again for every repeat (movement, text size, tab cycling); without it only the first press of a held key runs. */
  readonly repeats?: true;
  /**
   * `line`: its chords are heard by the Line's own listener, at the window's capture phase and before the Line's code has
   * loaded (palette/chords.ts), so the registry's dispatcher leaves them to it.
   */
  readonly heardBy?: 'line';
  readonly group: 'document' | 'selection' | 'view' | 'app' | 'transform';
  /** `false`: a door with a row of its own elsewhere (the toolbar's Transform button), so the palette does not list it. */
  readonly listed?: false;
  /**
   * What it needs of the shell. Where the shell cannot, the command is absent: never offered, by a key, a menu or its name
   * (`offeredWhere`), so its `when` need not ask.
   */
  readonly needs?: readonly ShellNeed[];
  when(ctx: AppContext): boolean;
  /** Why the command is not offered now, when that is worth saying where its button is drawn (the strip's title); null when it is offered or there is nothing to say. */
  unavailable?(ctx: AppContext): string | null;
  /** Set on a palette row for a command asked for by name that cannot run now: why, said dimmed on the row. */
  readonly unavailableNow?: string;
  /** Quiet words at the end of its row in the verb menu, where a chord goes: what the selection is now ("terminal session"). */
  detail?(ctx: AppContext): string | null;
  run(ctx: AppContext): Promise<void>;
}

/** `cmd` as every caller has it: with nothing the shell cannot do among what it says it can run now, nor a reason for it. */
export function offeredWhere(cmd: Command): Command {
  const { needs } = cmd;
  if (needs === undefined) return cmd;
  const able = (ctx: AppContext): boolean => needs.every((need) => ctx.shell.can[need]);
  return {
    ...cmd,
    when: (ctx) => able(ctx) && cmd.when(ctx),
    unavailable: (ctx) => (able(ctx) ? (cmd.unavailable?.(ctx) ?? null) : null),
  };
}

/** The first of the context's inputs the operation accepts: its own node first, then the widened ones. */
function inputFor(op: Operation, ctx: AppContext): OperationInput | null {
  const inputs = ctx.operationInputs?.() ?? [ctx.operationInput()].filter((i): i is OperationInput => i !== null);
  return inputs.find((input) => op.canApply(input)) ?? null;
}

export function fromOperation(op: Operation): Command {
  return {
    id: `op.${op.id}`,
    title: op.title,
    group: 'selection',
    when(ctx) {
      return inputFor(op, ctx) !== null;
    },
    run(ctx) {
      const input = inputFor(op, ctx);
      if (!input) return Promise.resolve();
      return apply(op, attachDocumentEdits(ctx), input);
    },
  };
}
