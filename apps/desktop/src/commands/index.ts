// Concatenates feature command lists; operations come from core.
import { OPERATIONS } from '@marxy/core/src/operations/index.ts';
import { appearanceCommands } from './appearance.ts';
import { besideCommands } from './beside.ts';
import { showRenderedCommands } from '../read-as/show-rendered.ts';
import { blockEditCommands } from './block-edit.ts';
import { collectionCommands } from './collection.ts';
import { columnsCommands } from './columns.ts';
import { fileVerbCommands } from './file.ts';
import { compareCommands } from './compare.ts';
import { whatChangedCommands } from './what-changed.ts';
import { configCommands } from './config.ts';
import { exportCommands } from './export.ts';
import { printCommands } from './print.ts';
import { dataCommands } from './data.ts';
import { kindCommands } from './kind.ts';
import { kindToolCommands } from './kind-tools.ts';
import { logCommands } from './log.ts';
import { copyAsCommands } from './copy-as.ts';
import { copyTextCommands } from './copy-text.ts';
import { selectAllCommands } from './select-all.ts';
import { documentCommands } from './document.ts';
import { editorCommands } from './editor.ts';
import { findCommands } from './find.ts';
import { navigationCommands } from './navigation.ts';
import { noticeCommands } from './notices.ts';
import { outlineCommands } from './outline.ts';
import { pasteCommands } from './paste.ts';
import { readPartCommands } from './read-part.ts';
import { paneLayoutCommands } from './pane-layout.ts';
import { paneFocusCommands } from './pane-focus.ts';
import { paneCloseCommands } from './pane-close.ts';
import { paneOpenCommands } from './pane-open.ts';
import { paneSplitSameCommands } from './pane-split-same.ts';
import { fromOperation, offeredWhere, type Command } from './registry.ts';
import { selectionNavigationCommands } from './selection-nav.ts';
import { cursorCommands } from './cursor.ts';
import { linkCommands } from './link.ts';
import { depthCommands } from './depths.ts';
import { changesCommands } from './changes.ts';
import { sourceEditCommands } from './source-edit.ts';
import { sourceViewCommands } from './source-view.ts';
import { transformCommands } from './transform.ts';
import { transformClipboardCommands } from './transform-clipboard.ts';
import { trustRevokeCommands } from './trust.ts';
import { viewModeCommands } from './view-mode.ts';
import { frameCommands } from './frame.ts';
import { partsAware, partsCommands } from '../parts/commands.ts';
import { lookCommands } from '../look/commands.ts';
import { lineCommands } from '../line/commands.ts';
import { menuCommands } from './menu.ts';

export type { AppContext, Command } from './registry.ts';
export { fromOperation } from './registry.ts';

export function commands(): readonly Command[] {
  // The cursor's commands answer for a kind's parts too (parts/commands.ts).
  return partsAware([
    ...selectionNavigationCommands(),
    ...cursorCommands(),
    ...linkCommands(),
    ...depthCommands(),
    ...partsCommands(),
    ...changesCommands(),
    ...documentCommands(),
    ...sourceViewCommands(),
    ...sourceEditCommands(),
    ...blockEditCommands(),
    ...readPartCommands(),
    ...trustRevokeCommands(),
    ...navigationCommands(),
    ...besideCommands(),
    ...showRenderedCommands(),
    ...noticeCommands(),
    ...paneFocusCommands(),
    ...appearanceCommands(),
    ...outlineCommands(),
    ...paneLayoutCommands(),
    ...paneCloseCommands(),
    ...paneOpenCommands(),
    ...paneSplitSameCommands(),
    ...viewModeCommands(),
    ...frameCommands(),
    ...editorCommands(),
    ...collectionCommands(),
    ...columnsCommands(),
    ...fileVerbCommands(),
    ...kindCommands(),
    ...logCommands(),
    ...kindToolCommands(),
    ...dataCommands(),
    ...copyTextCommands(),
    ...selectAllCommands(),
    ...copyAsCommands(),
    ...pasteCommands(),
    ...findCommands(),
    ...compareCommands(),
    ...whatChangedCommands(),
    ...configCommands(),
    ...exportCommands(),
    ...printCommands(),
    ...transformCommands(),
    ...transformClipboardCommands(),
    ...lookCommands(),
    ...menuCommands(),
    ...lineCommands(),
    ...OPERATIONS.map(fromOperation),
  ].map(offeredWhere));
}
