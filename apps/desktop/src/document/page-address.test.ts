// An address names a page of the app's own, and a page about one thing carries it after the name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appPageLabel, appPageName, appPageSubject, filesPageOf, filesSubjectOf, fitPageOf, fitSubjectOf, isAppPage, replyPageOf, SIDE_STAND_IN, SPECIMEN_PAGE, TRAY_PAGE } from './page-address.ts';

test('a page has a name, a subject after it when it is about one thing, and a label a tab says', () => {
  assert.equal(isAppPage(TRAY_PAGE), true);
  assert.equal(appPageName(TRAY_PAGE), 'tray');
  assert.equal(appPageSubject(TRAY_PAGE), null);
  assert.equal(appPageLabel(TRAY_PAGE), 'Tray');
  for (const file of ['/r/plan.md', 'C:/r/plan.md', 'untitled:2']) {
    const address = replyPageOf(file);
    assert.equal(appPageName(address), 'reply');
    assert.equal(appPageSubject(address), file);
  }
  assert.equal(appPageLabel(replyPageOf('C:\\r\\plan.md')), 'Reply to plan.md');
  assert.equal(appPageLabel('marxy:files'), 'This computer');
  assert.equal(appPageLabel('marxy:files:C:/Users/ada'), 'ada');
  assert.equal(appPageLabel('marxy:files:/'), '/');
  assert.equal(appPageLabel('marxy:no-such'), null);
  assert.equal(appPageLabel('/r/plan.md'), null);
});

test('a column page can name the entry its cursor starts on, and its tab is still named for the folder', () => {
  const address = filesPageOf('C:/Users/ada/Documents', 'notes #1.md');
  assert.deepEqual(filesSubjectOf(appPageSubject(address)), { folder: 'C:/Users/ada/Documents', pick: 'notes #1.md' });
  assert.equal(appPageLabel(address), 'Documents');
  assert.equal(filesPageOf('/r'), 'marxy:files:/r');
  assert.deepEqual(filesSubjectOf('/r/a#pick=x/b'), { folder: '/r/a#pick=x/b', pick: null }, 'a folder whose name holds the mark is a folder');
  assert.deepEqual(filesSubjectOf('/r#pick=%E0'), { folder: '/r#pick=%E0', pick: null }, 'a mark that does not decode is part of the folder');
  assert.deepEqual(filesSubjectOf(null), { folder: null, pick: null });
});

test('the page that stands in the Side while a kit’s panel has it is a page of the app’s own with a name', () => {
  assert.equal(isAppPage(SIDE_STAND_IN), true);
  assert.equal(appPageName(SIDE_STAND_IN), 'side');
  assert.equal(appPageLabel(SIDE_STAND_IN), 'The Side');
});

test('Fit’s address carries the document it is for and the kind that document was read as', () => {
  for (const doc of [{ path: '/r/plan.md', kind: 'plan' }, { path: 'C:/r/a#kind=log.md', kind: null }, { path: 'C:\\r\\notes.md', kind: 'notes' }]) {
    const page = fitPageOf(doc);
    assert.equal(appPageName(page), 'fit');
    assert.deepEqual(fitSubjectOf(page), doc);
  }
  assert.equal(appPageLabel(fitPageOf({ path: 'C:\\r\\notes.md', kind: 'notes' })), 'Fit for notes.md');
  assert.equal(fitSubjectOf(fitPageOf(null)), null);
  assert.equal(appPageLabel(fitPageOf(null)), 'Fit');
  assert.equal(fitSubjectOf('/r/fit:plan.md'), null);
  assert.equal(fitSubjectOf(replyPageOf('/r/plan.md')), null);
  assert.equal(appPageLabel(SPECIMEN_PAGE), 'The specimen');
});
