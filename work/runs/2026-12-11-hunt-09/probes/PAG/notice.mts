import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { blockedImagesFrom } from '../../../../../packages/core/src/render/images.ts';
import { blockedTrustNoticeText, htmlGrantWouldChangeForNotice } from '../../../../../apps/desktop/src/notices/trust-copy.ts';
const src = '# T\n\n<div style="color:red" onclick="x()">d <span>s</span></div>\n\n![r](https://e.test/a.png) ![h](http://e.test/b.png)\n';
const r = renderSafeHtml(new TextEncoder().encode(src), {file:'t.md'} as any);
console.log(JSON.stringify(r.removed.map(x=>[x.what,x.name,x.on,x.reason]),null,0));
const bi = blockedImagesFrom(r.removed as any);
console.log(JSON.stringify(bi));
console.log(blockedTrustNoticeText(r.removed as any, bi), htmlGrantWouldChangeForNotice(r.removed as any));
