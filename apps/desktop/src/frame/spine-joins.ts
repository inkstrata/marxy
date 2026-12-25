// The spine's marks: a mark at each stretch of lines the unsaved changes add or change, one at each margin note, and,
// while the marks of what another program changed are up, one at each of those, kept current as any of them changes.
import { changedLines, onChangesSummary } from '../changes/state.ts';
import { notesFor, onNotes } from '../notes/store.ts';
import { spineMarks } from './spine.ts';
import { lineRanges, lineStarts, runStarts } from './spine-lines.ts';
import type { SinceTracker } from '../since/since.ts';
import type { FramePane } from './types.ts';

export function followSpineJoins(pane: FramePane, since: SinceTracker): () => void {
  const marks = spineMarks(pane);
  const draw = (): void => {
    const path = pane.path();
    const bytes = pane.content.store()?.snapshot().buffer.bytes ?? null;
    if (path === null || bytes === null) {
      marks.set('edit', []);
      marks.set('note', []);
      return;
    }
    const edits = runStarts(changedLines(path));
    marks.set('edit', edits.length === 0 ? [] : lineRanges(edits, lineStarts(bytes)));
    const notes = notesFor(path);
    marks.set('note', notes.length === 0 ? [] : lineRanges(notes.map((n) => n.l0), lineStarts(bytes, true)));
  };
  const mine = (path: string): void => {
    if (path === pane.path()) draw();
  };
  const drawSince = (): void => {
    const path = pane.path();
    const now = path === null ? null : since.of(path);
    marks.set('since', now !== null && now.at !== null ? (now.places ?? []) : []);
  };
  const offSince = since.onChange((path) => {
    if (path === pane.path()) drawSince();
  });
  const offChanges = onChangesSummary(mine);
  const offNotes = onNotes(mine);
  const offDoc = pane.content.onDocumentChange(() => {
    draw();
    drawSince();
  });
  draw();
  drawSince();
  return () => {
    offSince();
    offChanges();
    offNotes();
    offDoc();
  };
}
