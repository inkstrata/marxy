import { EditorState, Transaction, MapMode } from 'file:///D:/Dev/marxy-wt/hunt-07/apps/desktop/node_modules/@codemirror/state/dist/index.js';
import { lineEndingGuard } from '/d:/Dev/marxy-wt/hunt-07/apps/desktop/src/source/line-ending-guard.ts';
let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd()*a.length)];
const atoms = ['a','b',' ','\r\n','\n','\r','x\r\n'];
let bad = 0, n = 0;
for (let i=0;i<20000 && bad<6;i++){
  let s=''; const k=1+Math.floor(rnd()*7); for(let j=0;j<k;j++) s+=pick(atoms);
  if (!/\r\n/.test(s) || !/(?<!\r)\n/.test(s)) continue; // mixed
  const st = EditorState.create({ doc: s, extensions: [EditorState.lineSeparator.of('\n'), lineEndingGuard()] });
  const nCh = 1+Math.floor(rnd()*2); const specs=[]; let pos=0;
  for (let c=0;c<nCh;c++){ const a=Math.min(s.length,pos+Math.floor(rnd()*(s.length-pos+1))); const b=Math.min(s.length,a+Math.floor(rnd()*3)); let ins=''; const m=Math.floor(rnd()*3); for(let j=0;j<m;j++) ins+=pick(['x','\n','\r','\r\n','']); specs.push({from:a,to:b,insert:ins}); pos=b; if(pos>=s.length) break; }
  let tr; try { tr = st.update({ changes: specs, userEvent: pick(['input.type','delete.backward','input.paste']) }); } catch(e){ continue; }
  n++;
  const out = tr.state.doc.toString();
  // original CRLF pairs
  for (let p=0;p<s.length-1;p++) if (s[p]==='\r'&&s[p+1]==='\n') {
    const c = tr.changes.mapPos(p, 1, MapMode.TrackDel), l = tr.changes.mapPos(p+1, -1, MapMode.TrackDel);
    const cDel = tr.changes.mapPos(p, 1, MapMode.TrackDel)===null, lDel = tr.changes.mapPos(p+1,1,MapMode.TrackDel)===null;
    // survival test by char
  }
  // simpler: a CR followed by something other than LF where original had CRLF at that CR and result differs from the plain edit
  const plain = EditorState.create({ doc: s, extensions:[EditorState.lineSeparator.of('\n')] }).update({changes: specs}).state.doc.toString();
  // orphan check: count lone \n that is directly preceded by a char which is not \r where original LF was preceded by \r
  const orphanPlain = (plain.match(/\r[^\n\r]/g)||[]).length, orphanGuard=(out.match(/\r[^\n\r]/g)||[]).length;
  const lfOnly = (t)=> (t.match(/(?<!\r)\n/g)||[]).length;
  if (out.length>0 && /\r(?=[^\n])/.test(out) && !/\r(?=[^\n])/.test(s) && false) {}
  // invariant: no original CRLF pair lost its LF while its CR stays (or vice versa) -> compare lone-LF count growth beyond inserted lone LFs
  const insLoneLf = specs.reduce((a,sp)=>a+(sp.insert.match(/(?<!\r)\n/g)||[]).length,0);
  const insCr = specs.reduce((a,sp)=>a+(sp.insert.match(/\r(?!\n)/g)||[]).length,0);
  const delLoneLf = 0;
  const loneLfOut = lfOnly(out), loneLfIn = lfOnly(s);
  const crOut=(out.match(/\r(?!\n)/g)||[]).length, crIn=(s.match(/\r(?!\n)/g)||[]).length;
  if (loneLfOut > loneLfIn + insLoneLf + 0 && specs.every(sp=>!sp.insert.includes('\n')||true)) {
    // a lone LF appeared that wasn't inserted: only possible if a CR of a CRLF was deleted without its LF
    bad++; console.log('ORPHAN LF', JSON.stringify({s,specs,out}));
  }
}
console.log('n',n,'bad',bad);
