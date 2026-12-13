// WindowTabs.trim() knows nothing of held (staged, unsaved) tabs: a held tab moved to the front is the first the cap closes.
import { WindowTabs } from '../../../../../apps/desktop/src/frame/window-tabs.ts';
const t = new WindowTabs(48);
t.landed(0, '/a');
t.adopt(['/held']);               // what onHeld does for a staged file no pane shows
t.move(t.byPath('/held').id, 0);  // dragged to the front (drag proposal), or any order that puts it before unshown ones
for (let i = 0; i < 47; i++) t.landed(0, '/n' + i, 'new');
console.log('tabs', t.tabs.length, 'held still there:', !!t.byPath('/held'), 'closed by cap:', t.takeClosedByCap());
