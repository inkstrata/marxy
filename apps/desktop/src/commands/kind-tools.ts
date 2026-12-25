// The tool commands of the kinds (terminal, changelog, docs, transcript): a kind's tools that read the open file and hand something to
// the pasteboard or move the view, one list here rather than a file for each kind (log.ts and data.ts keep theirs). Every tool is a view:
// it writes nothing to the file, and Copy is the only action. A transcript's filters act on the derived view, whose module
// is loaded only when one is shown: these commands reach it through the page, never through a static import.
import { newestRelease, type Release } from '@marxy/core/src/operations/release-notes.ts';
import { textOf, type Buffer, type Document } from '@marxy/core';
import { copyCommands, copyOutput, terminalGroups, textLines } from '@marxy/core/src/highlight/terminal-lines.ts';
import type { AppPane } from '../pane/index.ts';
import type { Pane } from '../pane/pane-set.ts';
import { appHandle } from './app-handle.ts';
import { writeCopy } from './copy-write.ts';
import { asTyped } from './edits.ts';
import type { DocumentSnapshot, DocumentStore } from '../document/store.ts';
import type { AppContext, Command } from './registry.ts';

/** The focused pane when it is a terminal session, with its store and the text the store has now. */
function focusedTerminal(): { readonly pane: Pane<AppPane>; readonly store: DocumentStore; readonly text: string } | null {
  const pane = appHandle()?.panes().focused;
  if (!pane || pane.kind() !== 'terminal') return null;
  const store = pane.view.store();
  const buffer = store?.snapshot().buffer;
  return !store || buffer === undefined ? null : { pane, store, text: buffer.text };
}

/** Whether the open terminal has a command to group: a text the kind chip calls Terminal may have none. */
const hasGroups = (text: string): boolean => terminalGroups(textLines(text)).groups.length > 0;

const NO_COMMANDS = 'No prompt line with a command in this file';

/** The tools are offered for a terminal with at least one command, or with typing that may hold one. */
const canCopy = (): boolean => {
  const found = focusedTerminal();
  return found !== null && (hasGroups(found.text) || found.pane.view.sourceHasUnfoldedEdits?.() === true);
};

/** Off, with its reason, for a terminal with no command (as the log's tools are for a log with no levels). */
const whyNot = (): string | null => (focusedTerminal() !== null && !canCopy() ? NO_COMMANDS : null);

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

async function copyOf(ctx: AppContext, pick: (text: string) => string, what: string): Promise<void> {
  const found = focusedTerminal();
  if (found === null) return;
  const text = pick((await asTyped(found.store)).buffer.text);
  if (text === '') {
    ctx.showNotice(`No ${what} in this session · nothing was copied · the file is unchanged`, { kind: 'info', fades: true });
    return;
  }
  const lines = text.split('\n').length;
  await writeCopy(ctx, { text }, `Copied ${count(lines, 'line', 'lines')} of ${what}`);
}

/** The focused pane's store, when the pane is a changelog. */
function changelogStore(): DocumentStore | null {
  const pane = appHandle()?.panes().focused;
  return pane && pane.kind() === 'changelog' ? (pane.view.store() ?? null) : null;
}

/** A changelog's buffer and the store's parse of that version. `parsed` says whether it exists yet: a lazy store parses when `ast` is first read. */
function changelogOf(store: DocumentStore, snap: DocumentSnapshot): Changelog {
  return { buffer: snap.buffer, parsed: store.parsed(), ast: () => snap.ast };
}

function focusedChangelog(): Changelog | null {
  const store = changelogStore();
  return store === null ? null : changelogOf(store, store.snapshot());
}

interface Changelog {
  readonly buffer: Buffer;
  readonly parsed: boolean;
  readonly ast: () => Document;
}

const releases = new WeakMap<Buffer, Release | null>();
/** The newest release of a buffer, read once per version of the file from the store's own parse. */
function releaseOf(found: Changelog): Release | null {
  const { buffer } = found;
  let release = releases.get(buffer);
  if (release === undefined) {
    release = newestRelease(found.ast());
    releases.set(buffer, release);
  }
  return release;
}
const NO_VERSION = 'No version heading in this file';
// Asked on every palette query, so it never makes the parse: until the store has one, the command is offered and running it
// reads the parse (once) and says if there is no version.
const hasRelease = (): boolean => {
  const found = focusedChangelog();
  if (found === null) return false;
  // Typing not yet folded may hold the heading: offered, and running it reads the typed text.
  return !found.parsed || releaseOf(found) !== null || appHandle()?.panes().focused.view.sourceHasUnfoldedEdits?.() === true;
};

/**
 * Copy release notes: the newest version's section, the file's own bytes from its heading to the line before the next
 * version heading. A derived copy: it takes one section, so the notice says which and how much, and the file is unchanged.
 */
async function copyReleaseNotes(ctx: AppContext): Promise<void> {
  const store = changelogStore();
  if (store === null) return;
  const found = changelogOf(store, await asTyped(store));
  const release = releaseOf(found);
  if (release === null) {
    ctx.showNotice(`${NO_VERSION} · nothing was copied · the file is unchanged`, { kind: 'info', fades: true });
    return;
  }
  const text = textOf(found.buffer, release.range);
  const lines = text.replace(/(?:\r\n|\r|\n)$/, '').split(/\r\n|\r|\n/).length;
  await writeCopy(ctx, { text }, `Copied the notes for ${release.label}, ${count(lines, 'line', 'lines')}, the newest version`);
}


/** The focused pane when it shows a JSONL session's derived view in Read. */
function focusedTranscript(): Pane<AppPane> | null {
  const pane = appHandle()?.panes().focused;
  if (!pane || pane.kind() !== 'transcript' || pane.view.mode !== 'rendered') return null;
  return pane.parts.article.querySelector(':scope > [data-marxy-derived="jsonl-transcript"]') === null ? null : pane;
}

/** Why a transcript's tool is off: said on the strip's button. */
function whyNoTurns(): string | null {
  const pane = appHandle()?.panes().focused;
  if (!pane || pane.kind() !== 'transcript' || focusedTranscript() !== null) return null;
  return /\.jsonl$/i.test(pane.path() ?? '') ? 'Read shows the turns: ⌘E' : 'only a JSONL session is read as turns';
}

/** Turns the derived view's filter `which` on, or off when it is on. Writes nothing; forgotten when the file is opened again. */
async function toggleTranscript(which: 'tools' | 'you' | 'agent'): Promise<void> {
  const pane = focusedTranscript();
  if (!pane) return;
  const { transcriptIn } = await import('../kinds/transcript-view.ts');
  const view = transcriptIn(pane.parts.article);
  if (!view) return;
  const state = view.state();
  if (which === 'tools') view.setToolsCollapsed(!state.toolsCollapsed);
  else view.setOnly(state.only === which ? null : which);
}

export function kindToolCommands(): readonly Command[] {
  return [
    {
      id: 'inspector.show-outline',
      title: 'Show the page\'s headings in the panel',
      group: 'view',
      when: () => appHandle()?.openDocument() != null,
      run: async (ctx) => {
        ctx.closePalette();
        appHandle()?.frame().showPanel({ card: 'contents' });
      },
    },
    {
      id: 'changelog.copy-release-notes',
      title: 'Copy release notes',
      group: 'view',
      when: hasRelease,
      unavailable: () => (focusedChangelog() !== null && !hasRelease() ? NO_VERSION : null),
      run: (ctx) => copyReleaseNotes(ctx),
    },
    {
      id: 'transcript.collapse-tools',
      title: 'Collapse tools',
      group: 'view',
      when: () => focusedTranscript() !== null,
      unavailable: whyNoTurns,
      run: () => toggleTranscript('tools'),
    },
    {
      id: 'transcript.only-you',
      title: 'Only you',
      group: 'view',
      when: () => focusedTranscript() !== null,
      unavailable: whyNoTurns,
      run: () => toggleTranscript('you'),
    },
    {
      id: 'transcript.only-assistant',
      title: 'Only assistant',
      group: 'view',
      when: () => focusedTranscript() !== null,
      unavailable: whyNoTurns,
      run: () => toggleTranscript('agent'),
    },
    {
      id: 'terminal.copy-commands',
      title: 'Copy commands',
      group: 'view',
      when: canCopy,
      unavailable: whyNot,
      run: (ctx) => copyOf(ctx, copyCommands, 'commands'),
    },
    {
      id: 'terminal.copy-output',
      title: 'Copy output',
      group: 'view',
      when: canCopy,
      unavailable: whyNot,
      run: (ctx) => copyOf(ctx, copyOutput, 'output'),
    },
  ];
}
