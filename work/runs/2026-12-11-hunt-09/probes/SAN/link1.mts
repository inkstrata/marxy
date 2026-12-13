import { joinPath, dirname } from '../../../../../packages/core/src/index-model/paths.ts';
import { cleanPage } from '../../../../../packages/core/src/page/clean.ts';
for (const base of ['C:/docs/page.html', '//srv/share/page.html', '/home/u/p.html']) {
 for (const href of ['a/..//host/share/x.md','../../../x.md','..%5C..%5Cx.md','a/../../../../../../Windows/win.ini','x.md?%5C','\\\\host\\s\\x', '/\\host/s/x','./%2F%2Fhost/x', '..\\..\\x.md', '/etc/passwd', '%2e%2e/x']) {
  const c = cleanPage(`<a href="${href.replace(/\\/g,'\\')}">t</a>`);
  const kept = c.links[0]?.href;
  console.log(base.padEnd(22), JSON.stringify(href).padEnd(44), 'kept=', JSON.stringify(kept), 'join=', kept!==undefined && !/^[a-z][a-z0-9+.-]*:/i.test(kept) ? joinPath(dirname(base), kept.split(/[?#]/)[0]!) : '-');
 }
}
