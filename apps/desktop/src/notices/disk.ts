// Live-reload notices when disk changes under a dirty buffer or the file is removed. Each is
// said in the pane that shows the file and in no other; with none named, the focused pane.
import { said } from './config-copy.ts';
import { dismiss, notify, type NoticeTarget } from './index.ts';

export const DISK_CHANGED_EDITS_KEPT = said('The file changed on disk', 'your edits were kept, so the screen was not reloaded');
/**
 * The file changed on disk while the reader has unsaved edits. It names both ways out: notices have no
 * buttons, so they are commands (palette). Begins with `DISK_CHANGED_EDITS_KEPT`: nothing was lost and the
 * title still shows unsaved.
 */
export const DISK_CHANGED_CHOOSE = `${DISK_CHANGED_EDITS_KEPT} · Choose "Keep my version as a copy" or "Take the version on disk" from the palette.`;
const REMOVED = 'The file was removed from disk';
export const FILE_REMOVED_ON_DISK = said(REMOVED, 'your open copy is unchanged', 'Save as to keep it.');
/** The same, when one new file has the bytes the file had: `name` is that one. */
export const fileRemovedNewPlaceText = (name: string): string =>
  said(REMOVED, `${name} is new and holds the same bytes`, 'Open it here, with whatever you have typed, or Save as to keep this copy.');
export const OPEN_IT_HERE = 'Open it here';

/**
 * The open file can no longer be opened: it grew past what Marxy opens, or stopped being a regular
 * file. Not "removed": the file is there. The template is what happened · what is unchanged · what to do.
 * `message` is the shell's refusal, which holds the sizes when the cause was size.
 */
export function fileRefusedText(name: string, message: string): string {
  const size = /too large to open \((\d+) MB; the most Marxy opens is (\d+) MB\)/.exec(message);
  if (size) {
    return `${name} grew to ${size[1]} MB, past the ${size[2]} MB Marxy opens · your open copy is unchanged · Make the file smaller on disk to reload it, or Save as to keep this copy.`;
  }
  if (/too large to open/.test(message)) {
    return `${name} grew past what Marxy opens · your open copy is unchanged · Make the file smaller on disk to reload it, or Save as to keep this copy.`;
  }
  return `${name} is no longer a regular file (it is now a folder, pipe or device) · your open copy is unchanged · Put the file back on disk to reload it, or Save as to keep this copy.`;
}

/** The open file is there but could not be read (another program holds it, or its encoding failed): the copy stays. */
export function fileUnreadableText(name: string): string {
  return `${name} could not be read just now (another program may be holding it) · your open copy is unchanged · It reloads at the next change on disk.`;
}

export function fileRefusedNotice(text: string, target?: NoticeTarget): void {
  // Not done (the reload), and the open copy is unchanged: it stays until dismissed, with the glyph and word of a refusal.
  notify({ kind: 'refused', text }, target);
}

export function diskChangedEditsKeptNotice(target?: NoticeTarget): void {
  // Not done: the reload (the reader's edits stand). It stays until dismissed.
  notify({ kind: 'refused', text: DISK_CHANGED_EDITS_KEPT }, target);
}

export function diskChangedChooseNotice(target?: NoticeTarget): void {
  notify({ kind: 'refused', text: DISK_CHANGED_CHOOSE }, target);
}

/** The choice was made (or the change went away): the line asking for it goes from every pane that said it. */
export function clearDiskChangedChooseNotices(): void {
  if (typeof document === 'undefined') return;
  for (const line of document.querySelectorAll<HTMLElement>('.marxy-notice[data-notice-id]')) {
    // scale: one query inside one notice line; notices are few
    if (line.querySelector('.marxy-notice-text')?.textContent === DISK_CHANGED_CHOOSE) dismiss(Number(line.dataset.noticeId));
  }
}

/** On a pane whose file is not on disk now: its tab says so (frame/head.ts), and nothing of it outlasts the file's return. */
export const GONE = 'data-marxy-gone';
const paneNamed = (target?: NoticeTarget): HTMLElement | null =>
  target?.pane ?? (typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('section.marxy-pane'));

/** Takes the notice that a pane's file is gone away; false when it was not up. */
function withdrawRemoved(target?: NoticeTarget): boolean {
  let was = false;
  for (const line of (target?.pane ?? document).querySelectorAll<HTMLElement>('.marxy-notice[data-notice-id]')) {
    // scale: one query inside one notice line; notices are few
    if (!line.querySelector('.marxy-notice-text')?.textContent?.startsWith(`${REMOVED} · `)) continue;
    dismiss(Number(line.dataset.noticeId));
    was = true;
  }
  return was;
}

/**
 * The file a pane shows is not on disk now: a state of the file, said while it lasts, not a report of a change. `place` is the one
 * new file that holds the same bytes, offered with a button (`document/gone.ts`); the reader goes there or does not.
 */
export function fileRemovedNotice(target?: NoticeTarget, place?: { readonly name: string; readonly go: () => void } | null): void {
  const pane = paneNamed(target);
  const up = withdrawRemoved(target);
  // Read and dismissed while the file is still gone: only a file to go to is news.
  if (!up && !place && pane?.hasAttribute(GONE)) return;
  if (place) notify({ kind: 'info', text: fileRemovedNewPlaceText(place.name), actions: [{ label: OPEN_IT_HERE, onClick: place.go }] }, target);
  else notify({ kind: 'info', text: FILE_REMOVED_ON_DISK }, target);
  pane?.setAttribute(GONE, '');
}

/** The file is on disk again: the notice saying it was not is withdrawn, and the tab's mark goes. */
export function fileOnDiskNotice(target?: NoticeTarget): void {
  const pane = paneNamed(target);
  if (!pane?.hasAttribute(GONE)) return;
  pane.removeAttribute(GONE);
  withdrawRemoved(target);
}

/**
 * The file was moved while a save of Marxy's wrote it, so the save made its name again and the page did not follow: `to` is the
 * file that moved, with the text from before the save. Nothing else would say there are two.
 */
export function movedWhileSavedNotice(name: string, to: string, target?: NoticeTarget): void {
  notify({ kind: 'info', text: said(`${name} was moved to ${to} while it was being saved`, `the page stays on ${name}, which has the text you saved`, 'The moved file has the text from before.') }, target);
}

/** `name` is another open document's now, and what the reader had typed in the one before it is kept with no file; `show` puts it on screen when no pane has it. Returns the way to take the notice back. */
export function displacedNotice(name: string, target?: NoticeTarget, show?: () => void): () => void {
  const text = said(`${name} is another document you have open now`, `your version, with what you typed, is kept ${show ? '' : 'here '}as a new document and is not saved yet`, show ? undefined : 'Save to choose where it goes.');
  const id = notify({ kind: 'info', text, actions: show && [{ label: 'Show it', onClick: show }] }, target);
  return () => dismiss(id);
}

/** The quiet mark a tab carries while its file is not on disk. */
export function goneMark(): HTMLElement {
  const mark = document.createElement('span');
  mark.className = 'marxy-tab-gone';
  mark.textContent = 'not on disk';
  return mark;
}
