import { WindowTabs } from '../../../../../apps/desktop/src/frame/window-tabs.ts';
const w = new WindowTabs();
w.landed(0, '/X.md', 'new');
w.landed(0, '/A.md', 'new');
w.landed(0, '/B.md', 'new');
w.renamed('/B.md', '/A.md');
const show = (l) => console.log(l, JSON.stringify(w.views.get(0)), 'canBack', w.canBack(0));
show('after rename');
for (let i = 0; i < 3; i++) {
  const to = w.step(0, -1);
  if (to === null) { console.log('no step'); break; }
  w.landed(0, to, 'back');
  show('back ' + i + ' -> ' + to);
}
