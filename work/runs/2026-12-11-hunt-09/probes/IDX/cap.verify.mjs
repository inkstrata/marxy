// verifier G: IDX-02 - what createContentSearch hands the shell when the scope holds 60,000 files
import { createContentSearch } from '../../../../../apps/desktop/src/palette/content.ts';
let got = null, note = null;
const shell = { searchContent: async (paths) => { got = paths.length; return { hits: [], truncated: false, skippedFiles: 0, stopped: null }; }, mark: () => {} };
const paths = Array.from({ length: 60000 }, (_, i) => `/r/f${i}.md`);
const s = createContentSearch(shell, () => ({ paths, roots: ['/r'] }), (st) => { note = st.notice; }, { debounceMs: 0 });
s.update('needle');
await new Promise((r) => setTimeout(r, 300));
console.log('scope 60000 files; shell was given', got, '; notice:', note);
