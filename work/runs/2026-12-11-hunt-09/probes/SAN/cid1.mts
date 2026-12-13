import { parseMessage } from '../../../../../packages/core/src/mail/mime.ts';
import { cleanPage } from '../../../../../packages/core/src/page/clean.ts';
const eml = [
'From: a@b.c','To: d@e.f','Subject: s','MIME-Version: 1.0','Content-Type: multipart/related; boundary="B"','',
'--B','Content-Type: text/html; charset=utf-8','',
'<html><head><style>.k{background:url(cid:evil)}</style></head><body><p class="k">hello</p><div style="background:url(cid:evil)">x</div><img src="cid:evil"><table background="cid:evil"><tr><td>t</td></tr></table></body></html>',
'--B','Content-Type: image/png")}body{background:red}.k{color:blue}/*','Content-ID: <evil>','Content-Transfer-Encoding: base64','','AAAA','--B--',''].join('\r\n');
const bytes = new TextEncoder().encode(eml);
const m = parseMessage(bytes);
console.log('inline keys', [...m.inline.keys()], 'types', [...m.inline.values()].map((p) => JSON.stringify(p.type)));
const cid = (id: string) => { const p = m.inline.get(id); return p && /^image\//.test(p.type) ? `data:${p.type};base64,AAAA` : null; };
const c = cleanPage(m.html!.text() ?? '', { cid });
console.log('css:', JSON.stringify(c.css));
console.log('html:', c.html);
