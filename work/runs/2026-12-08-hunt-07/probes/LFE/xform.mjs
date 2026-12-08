import { TRANSFORMS, runTransform } from '../../../../../packages/core/src/index.ts';
const samples = {
  mixed: 'a  \r\nb\n\n\n- x\r\n- y\r\n\r\n\r\nc\rd\r\n',
  cr: 'a  \rb\r\r\r- x\r- y\r\r\rc\r',
  crlf: 'a  \r\nb\r\n\r\n\r\n- x\r\n- y\r\n',
  bom: '﻿a  \r\nb\r\n\r\n\r\n- x\r\n',
};
for (const t of TRANSFORMS) {
  if (t.kind !== 'edit') continue;
  for (const [k, s] of Object.entries(samples)) {
    let out; try { out = runTransform(t.id, s, {}); } catch (e) { out = 'ERR ' + e.message; }
    if (out === s) continue;
    // report line-ending changes outside what a normal change would be: count bare LF in a crlf input
    const lfBare = (out.match(/(?<!\r)\n/g) || []).length;
    const crs = (out.match(/\r(?!\n)/g) || []).length;
    const crlf = (out.match(/\r\n/g) || []).length;
    const sBare = (s.match(/(?<!\r)\n/g) || []).length, sCr=(s.match(/\r(?!\n)/g)||[]).length, sCrlf=(s.match(/\r\n/g)||[]).length;
    console.log(t.id.padEnd(28), k.padEnd(6), `in lf/cr/crlf ${sBare}/${sCr}/${sCrlf} -> ${lfBare}/${crs}/${crlf}`, out.startsWith('﻿') ? 'bom-kept' : (s.startsWith('﻿')?'BOM-DROPPED':''));
  }
}
