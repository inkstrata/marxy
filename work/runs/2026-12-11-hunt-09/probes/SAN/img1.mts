import { resolveImageSrc } from '../../../../../packages/core/src/render/images.ts';
import { localLinkTarget } from '../../../../../apps/desktop/src/selection/link-target.ts';
const o = { documentDir: 'C:/docs/sub', imageRoot: 'C:/docs' };
const srcs = ['a.png','../a.png','../../a.png','%2e%2e/%2e%2e/a.png','..%5c..%5ca.png','%5C%5Chost%5Cshare%5Ca.png','\\\\host\\share\\a.png','\\host\\share\\a.png','/a.png','//host/a.png','/\\host/a.png','%2F%2Fhost/a.png','C:/Windows/a.png','%43:/Windows/a.png','C%3A/Windows/a.png','a.png:stream','a.png::$DATA','a/..\\..\\..\\a.png','.\\..\\..\\a.png','sub/%2e%2e%2f..%2fa.png','a.png%00.txt','a.png\u0000','..%c0%afa.png','file:///C:/a.png','a.png?x=../../..','a.png#../..','%2e%2e%2f%2e%2e%2fa.png','….//a.png','..;/a.png','\u2025/a.png','／／host／a.png','\uff0e\uff0e/\uff0e\uff0e/a.png','%EF%BC%8E%EF%BC%8E/a.png','CON','a.png.','..../a.png','.. /a.png','... /a.png'];
for (const s of srcs) console.log(JSON.stringify(s).padEnd(40), JSON.stringify(resolveImageSrc(s, o)));
console.log('--- links');
for (const h of ['x.md','../x.md','../../x.md','..%5Cx.md','%5C%5Chost%5Cs%5Cx.md','..\\..\\x.md','x.md:ads','//host/s/x.md','C:/x.md','%2e%2e/%2e%2e/x.md','a/..//host/s/x.md','a/..//..//host/s/x.md','\\\\host\\s\\x.md','..%2f..%2fx.md','x.md%00','..%252f..%252fx.md','/x.md','/%5C%5Chost%5Cs%5Cx.md','a%5C..%5C..%5Cx.md', '.. /x.md']) {
  console.log(JSON.stringify(h).padEnd(32), JSON.stringify(localLinkTarget('C:/docs/sub/doc.md', h, 'C:/docs')));
}
