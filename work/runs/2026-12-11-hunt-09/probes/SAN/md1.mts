import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { WIDE_POLICY, DEFAULT_POLICY } from '../../../../../packages/core/src/sanitize/policy.ts';
const vecs = [
 '[a](javascript:alert(1))','[a](JaVa\tScRiPt:alert(1))','[a](<java\nscript:alert(1)>)','[a](data:text/html;base64,PHNjcmlwdD4=)','[a](vbscript:x)','[a](file:///C:/Windows/win.ini)','[a](\\\\host\\share\\x)','[a](//host/x)','[a](/\\host/x)','[a](marxy-file://localhost/C%3A%2Fx)','[a](tauri://localhost/x)','[a](asset://localhost/x)','[a](ms-msdt:/id)','[a](search-ms:query=x&crumb=location:\\\\host\\share)','[a](http://x/"onmouseover="alert(1))',
 '<javascript:alert(1)>','<http://x/y>','![x](\\\\host\\share\\a.png)','![x](//host/a.png)','![x](file://host/share/a.png)','![x](file:///C:/a.png)','![x](http://host/a.png)','![x](https://host/a.png)','![x](data:image/svg+xml,<svg onload=alert(1)>)','![x](data:image/png;base64,AAAA)','![x](marxy-file://localhost/C%3A%2Fsecret.png)','![x](http://marxy-file.localhost/C%3A%2Fsecret.png)','![x](a.png "t" onerror=alert(1))',
 '<img src=x onerror=alert(1)>','<img srcset="https://h/a.png 1x" src="a.png">','<img src="a.png" data-marxy-remote="https://evil/a.png">','<img src="a.png" data-marxy-s="1" data-marxy-e="2">','<picture><source srcset="https://h/x"><img src="a.png"></picture>','<svg onload=alert(1)><a xlink:href="javascript:1"><text>x</text></a></svg>','<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>','<iframe src="https://h"></iframe>','<base href="https://evil/">','<meta http-equiv=refresh content="0;url=https://evil">','<link rel=stylesheet href="https://evil/a.css">','<style>@import "https://evil/a.css"</style>','<p style="background:url(https://evil/x)">x</p>','<a href="javascript:alert(1)">x</a>','<a href="&#106;avascript:alert(1)">x</a>','<a href="\\\\host\\share">x</a>','<form action="https://evil"><input type=submit></form>','<details open ontoggle=alert(1)>x</details>','<a name="cookie" id="x">','<div id="marxy-x" class="marxy-foo">x</div>','<input type=checkbox checked formaction=x>','<video src="https://h/v"></video>','<object data="x"></object>',
 '```mermaid\ngraph TD; A["<img src=x onerror=alert(1)>"]-->B\n```','```mermaid\n%%{init:{"securityLevel":"loose"}}%%\ngraph TD; A-->B; click A "javascript:alert(1)"\n```',
 '$$\\href{javascript:alert(1)}{x}$$','$\\url{https://evil/}$','$\\includegraphics{https://evil/a.png}$','$\\htmlStyle{background:url(https://evil/)}{x}$',
 '---\ntitle: "<img src=x onerror=alert(1)>"\nauthor: [a](javascript:1)\n---\nx',
 '[ref]: javascript:alert(1)\n\n[x][ref]','[^1]: <img src=x onerror=1>\n\nx[^1]',
];
const bad = /<script|\son\w+=|javascript:|vbscript:|srcset|<iframe|<base|<meta|<link|<style|\ssrc="(?!data:image)|href="(?!https?:|mailto:|#)/i;
for (const [name, policy] of [['default', DEFAULT_POLICY], ['wide', WIDE_POLICY]] as const) {
 console.log('=====', name);
 for (const v of vecs) {
  const r = renderSafeHtml(v, { policy } as any);
  const flag = bad.test(r.html) ? 'SUSPECT ' : '';
  console.log(flag + JSON.stringify(v).slice(0, 90));
  console.log('   ', JSON.stringify(r.html).slice(0, 400));
 }
}
