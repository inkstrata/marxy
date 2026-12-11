// Verifier M: ANC-06. Run: cd apps/desktop && node --experimental-strip-types ../../work/runs/2026-12-10-hunt-08/probes/ANC/anc06.verify.mjs
import { installChangesWatch } from 'file:///D:/Dev/marxy-wt/hunt-08/apps/desktop/src/changes/state.ts';
const enc = new TextEncoder();
async function run(label, content) {
  const mod = await import(`file:///D:/Dev/marxy-wt/hunt-08/apps/desktop/src/notes/store.ts?${Math.random()}`);
  const writes = []; const sidecar = []; const warns = [];
  const w = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  const shell = {
    readFile: async () => enc.encode(content),
    writeFileAtomic: async (p, b) => writes.push(p),
    configPaths: async () => ({ data: '/data' }),
  };
  const handle = { shell, panes: () => ({ panes: [], onChange: () => () => {}, onAnyDocumentChange: () => () => {} }) };
  const off1 = installChangesWatch(handle); const off2 = mod.installNotesStore(handle);
  await mod.notesLoaded();
  mod.setNotes('/r/a.md', [{ l0: 1, l1: 2, key: 'x', text: 'my note' }]);
  await mod.flushNotes();
  await new Promise((r) => setTimeout(r, 600));
  console.warn = w;
  console.log(label, '| in memory:', mod.notesFor('/r/a.md').length, '| writes (any path):', writes.length, '| warns:', warns.length ? warns[0].slice(0, 70) : 'none');
  off1(); off2();
}
await run('truncated json', '{"version":1,"files":{"/r/a.md":[');
await run('version 2', '{"version":2,"files":{}}');
await run('valid file (control)', '{"version":1,"files":{}}');
