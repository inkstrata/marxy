import { render } from '../../../../../apps/desktop/src/render/vendor/md-mermaid.js';
const vecs = [
 'graph TD\n A["<img src=x onerror=alert(1)>"]-->B',
 'graph TD\n A[x" onload="alert(1)]-->B',
 'graph TD\n A"onload="alert(1)-->B',
 'graph TD\n "A onmouseover=alert(1)"-->B',
 'graph TD\n A-->B\n style A fill:red" onload="alert(1)',
 'graph TD\n A-->B\n style A fill:url(https://evil/x)',
 'graph TD\n A-->B\n style A fill:url(#a);stroke:url(https://evil/y)',
 'graph TD\n A-->B\n classDef c fill:url(https://evil/x)\n class A c',
 'graph TD\n A-->B\n class A "><script>alert(1)</script>',
 'graph TD\n A-->B\n click A "javascript:alert(1)"',
 'graph TD\n A-->B\n click A href "https://evil" _blank',
 'graph TD\n A-->B\n linkStyle 0 stroke:red" onload="1',
 'graph TD\n subgraph "<script>alert(1)</script>"\n A-->B\n end',
 'graph TD\n A--"</text><script>alert(1)</script>"-->B',
 'graph TD\n A-->|"<b>x</b>"|B',
 'sequenceDiagram\n participant A as <img src=x onerror=alert(1)>\n A->>B: <script>alert(1)</script>',
 'sequenceDiagram\n A->>B: x" onload="alert(1)',
 'sequenceDiagram\n Note over A,B: </text><script>1</script>',
 'sequenceDiagram\n title: <svg onload=alert(1)>',
 '---\ntitle: <svg onload=alert(1)>\n---\ngraph TD\n A-->B',
 'graph TD\n A[(db)]-->B{{x}}\n B-->C((y))\n C-->D>z]',
 'graph TD\n A-->B\n accTitle: <script>1</script>\n accDescr: "x" onload="1',
 '%%{init: {"themeVariables":{"primaryColor":"red\\" onload=\\"alert(1)"}}}%%\ngraph TD\n A-->B',
 'graph TD\n A@{ shape: rect, label: "<img onerror=1 src=x>" }',
];
const bad = /<script|\son[a-z]+\s*=|javascript:|<img|<foreignObject|href=|xlink|url\(https?:|<style|<iframe|<a\s/i;
for (const v of vecs) {
  let r; try { r = render(v, { fontPx: 14, idPrefix: 'mm1-' }); } catch (e) { console.log('THROW', JSON.stringify(v).slice(0,60), String(e)); continue; }
  const svg = r.svg ?? '';
  console.log((bad.test(svg) ? 'SUSPECT ' : '') + JSON.stringify(v).slice(0, 80), 'ok=', r.ok, 'note=', r.note);
  if (bad.test(svg)) console.log('    ', svg.match(/.{0,80}(<script|\son[a-z]+\s*=|javascript:|<img|<foreignObject|href=|xlink|url\(https?:|<style|<iframe|<a\s).{0,80}/i)?.[0]);
}
