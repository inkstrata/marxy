import { ansiRuns } from '../../../../../packages/core/src/log/ansi.ts';
const E='\x1b';
for (const s of [`${E}[31 text`,`${E}[Hello world`,`${E}[38;5;Error here`,`${E}[31`,`${E}[1;3 done`,`${E}[31mred${E}[0`,`${E}[38;5;208mx`,`${E}[4:3mx`,`${E}[1;mx`,`${E}[mx`,`${E}[0;1;32mok${E}[0m`, `${E}[90mdim${E}[0m`,`${E}]8;;http://x${'a'.repeat(300)}\x07link${E}]8;;\x07`, `${E}[2mdim${E}[1mbold${E}[22mnone`, `${E}[38;5;1;4mx`, `${E}[3`+'1mfoo']) {
  console.log(JSON.stringify(s.slice(0,40)), JSON.stringify(ansiRuns(s).map(r=>[r.text.slice(0,12),r.esc,r.style&&(r.style.tone||'')+(r.style.bold?'B':'')+(r.style.dim?'D':'')])));
}
