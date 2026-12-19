import { test as nodeTest } from 'node:test';
import { showPanel, skip, withFrame } from './support/frame.mjs';
const key = (page, sel, k, repeat) => page.evaluate(([sel, k, repeat]) => { const el = document.querySelector(sel); el.dispatchEvent(new KeyboardEvent('keydown', { key: k, repeat, bubbles: true, cancelable: true })); }, [sel, k, repeat]);
nodeTest('hky verify', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/a.md': '# a\n\nfind find find\n' }, open: ['/r/a.md'] }, async (p) => {
    const text = () => p.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().stores.held('/r/a.md').snapshot().buffer.bytes));
    // HKY-01: one press (repeat false) then three repeats of u
    await p.evaluate(async () => { const s = window.__marxyHandle.panes().stores.held('/r/a.md'); for (let i = 1; i <= 5; i++) { const sn = s.snapshot(); await s.apply({ range: { file: '/r/a.md', start: sn.buffer.bytes.length, end: sn.buffer.bytes.length }, replacement: new TextEncoder().encode(`E${i}\n`), label: `e${i}`, baseVersion: sn.version }); } });
    await showPanel(p, 'transforms');
    await p.focus('.marxy-drawer .marxy-l-body');
    for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')); if (c?.startsWith('t:')) break; await p.keyboard.press('j'); }
    const n = async () => (await text()).split('\n').filter((l) => /^E\d/.test(l)).length;
    console.log('HKY-01 edits before', await n());
    await key(p, '.marxy-drawer .marxy-l-body', 'u', false); console.log('after 1 press', await n());
    for (let i = 0; i < 3; i++) await key(p, '.marxy-drawer .marxy-l-body', 'u', true);
    console.log('after 3 repeat=true events', await n());
    // HKY-03: notes
    await p.evaluate(async () => { const { collect } = await import('/src/tray/tray.ts'); for (let k = 1; k <= 6; k++) collect({ path: '/r/a.md', first: k, last: k, text: `P${k}`, note: '' }); const s = await import('/src/proposals/state.ts'); s.setProposals({ ...s.proposalsNow(), notes: true }); });
    await new Promise((r) => setTimeout(r, 500));
    await showPanel(p, 'notes');
    await p.focus('.marxy-drawer .marxy-l-body');
    for (let i = 0; i < 20; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')); if (c?.startsWith('t|')) break; await p.keyboard.press('j'); }
    const tray = () => p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().length);
    console.log('HKY-03 tray before', await tray());
    await key(p, '.marxy-drawer .marxy-l-body', 'd', false); console.log('after 1 press', await tray());
    for (let i = 0; i < 3; i++) await key(p, '.marxy-drawer .marxy-l-body', 'd', true);
    console.log('after 3 repeat events', await tray());
    // HKY-04: Find with isComposing / 229
    await p.focus('.marxy-pane, body').catch(() => {});
    await p.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f');
    await p.keyboard.type('find');
    const cnt = () => p.evaluate(() => document.querySelector('.marxy-find')?.textContent?.replace(/\s+/g, ' ') ?? 'CLOSED');
    console.log('find', await cnt());
    const fire = (init) => p.evaluate((init) => { const i = document.querySelector('.marxy-find input'); i.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })); }, init);
    await fire({ key: 'Enter', isComposing: true }); console.log('after Enter composing', await cnt());
    await fire({ key: 'Enter', keyCode: 229 }); console.log('after Enter 229', await cnt());
    await fire({ key: 'Escape', isComposing: true }); console.log('after Esc composing', await cnt());
  });
});
