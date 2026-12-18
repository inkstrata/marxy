// An address names a page of the app's own, and a page about one thing carries it after the name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appPageLabel, appPageName, appPageSubject, isAppPage, replyPageOf, SIDE_STAND_IN, TRAY_PAGE } from './page-address.ts';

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

test('the page that stands in the Side while a kit’s panel has it is a page of the app’s own with a name', () => {
  assert.equal(isAppPage(SIDE_STAND_IN), true);
  assert.equal(appPageName(SIDE_STAND_IN), 'side');
  assert.equal(appPageLabel(SIDE_STAND_IN), 'The Side');
});
