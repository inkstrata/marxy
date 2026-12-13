// A hostile .html page opened in Read: which requests leave the sandbox frame, which of the CSS escapes reach the network.
const hostile = `<!doctype html><html><head><title>t</title>
<style>
.a{background:u\\72l(https://css-esc.example/a.png);width:50px;height:50px;display:block}
.b{background:image-set("https://image-set.example/b.png" 1x);width:50px;height:50px;display:block}
.c{background:-webkit-image-set("https://webkit-set.example/c.png" 1x);width:50px;height:50px;display:block}
.d{list-style-image:\\75rl(https://list-esc.example/d.png)}
@font-face{font-family:f;src:u\\72l(https://font-esc.example/f.woff2)}
.e{font-family:f}
</style></head><body>
<p class="a">a</p><p class="b">b</p><p class="c">c</p><ul class="d"><li>d</li></ul><p class="e">e</p>
<img src="https://img.example/i.png"><img src="//proto.example/i.png"><img src="\\\\\\\\unc.example\\\\share\\\\i.png">
<table background="https://tb.example/bg.png"><tr><td>x</td></tr></table>
<video poster="https://poster.example/p.png"></video>
<input type="image" src="https://inputimg.example/i.png">
<svg><image href="https://svgimg.example/i.png"/></svg>
<a href="https://a.example/x">link</a>
</body></html>`;
export default async ({ boot, open, plantText, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const reqs = [];
  page.on('request', (r) => { const u = r.url(); if (!/localhost|127\.0\.0\.1|^data:|^blob:/.test(u)) reqs.push(u); }); const fails = []; page.on('requestfailed', (r) => { if (!/localhost|^data:/.test(r.url())) fails.push(r.url() + ' => ' + (r.failure()?.errorText)); }); const done = []; page.on('requestfinished', (r) => { if (!/localhost|^data:/.test(r.url())) done.push(r.url()); }); globalThis.__f = { fails, done };
  await plantText(page, '/demo/hostile.html', hostile);
  await open(page, '/demo/hostile.html');
  await new Promise((r) => setTimeout(r, 2500));
  await shot(page, 'html-hostile', { wait: 500 });
  const info = await page.evaluate(() => {
    const f = document.querySelector('iframe.marxy-sandbox');
    return { frame: !!f, sandbox: f?.getAttribute('sandbox'), csp: f?.srcdoc?.match(/Content-Security-Policy" content="([^"]*)"/)?.[1], bodyHtml: f?.contentDocument?.body?.innerHTML?.slice(0, 1500) };
  });
  console.log('INFO', JSON.stringify(info, null, 1));
  console.log('EXTERNAL REQUESTS', JSON.stringify(reqs)); console.log('FAILED', JSON.stringify(globalThis.__f.fails)); console.log('FINISHED', JSON.stringify(globalThis.__f.done));
};
