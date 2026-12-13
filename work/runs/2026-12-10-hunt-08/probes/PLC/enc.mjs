const body = (tag) => `# ${tag}\n\n` + Array.from({ length: 300 }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} par ünïcode text long enough to wrap onto a line or two in the reading column ✓.`).join('\n\n') + '\n';
const u16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const u16be = (s) => { const b = Buffer.from(s, 'utf16le'); b.swap16(); return Buffer.concat([Buffer.from([0xfe, 0xff]), b]); };
const l1 = (s) => Buffer.from(s.replace(/[^\x00-\xff]/g, '?'), 'latin1');
const bom = (s) => Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(s, 'utf8')]);
const crlf = (s) => Buffer.from(s.replace(/\n/g, '\r\n'), 'utf8');
export default async ({ boot, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/z.md', '# Z\n\nz\n');
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1300); };
  const at = () => page.evaluate(() => { const y = innerHeight * 0.4; const el = [...document.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); return [Math.round(scrollY), el?.textContent.slice(0, 8)]; });
  const variants = { u16le: u16, u16be, latin1: l1, bom, crlf };
  for (const [k, f] of Object.entries(variants)) {
    const p = `/demo/${k}.md`;
    await plantBytes(page, p, f(body(k)));
    await o(p);
    await page.evaluate(() => scrollTo(0, 9000)); await sleep(900);
    const a = await at();
    await o('/demo/z.md'); await o(p);
    const b = await at();
    // Source round trip
    await page.keyboard.press('Control+e'); await sleep(1500);
    const s = await page.evaluate(() => { const y = innerHeight * 0.4; const l = [...document.querySelectorAll('#marxy-source .cm-line')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); return l?.textContent.slice(0, 8); });
    await page.keyboard.press('Control+e'); await sleep(1500);
    const c = await at();
    console.log(k, JSON.stringify(a), JSON.stringify(b), 'src', s, 'rendered again', JSON.stringify(c));
  }
};
