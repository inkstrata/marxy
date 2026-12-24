const b = (...p) => Buffer.concat(p.map((x) => (typeof x === 'string' ? Buffer.from(x, 'latin1') : x)));
const u32 = (n) => { const x = Buffer.alloc(4); x.writeUInt32LE(n >>> 0); return x; };
const u16 = (n) => { const x = Buffer.alloc(2); x.writeUInt16LE(n); return x; };
// a WAV claiming 8 GB... of data but holding 100 bytes; 16-bit stereo 44100
const wav = (dataLen, actual) => b('RIFF', u32(36 + dataLen), 'WAVEfmt ', u32(16), u16(1), u16(2), u32(44100), u32(176400), u16(4), u16(16), 'data', u32(dataLen), Buffer.alloc(actual));
const files0 = {
  '/demo/empty.pdf': Buffer.alloc(0),
  '/demo/stub.pdf': Buffer.from('%PDF-1.4\n'),
  '/demo/cut.pdf': Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'),
  '/demo/lie.wav': wav(0xfffffff0, 100),
  '/demo/zero.wav': wav(0, 0),
  '/demo/empty.wav': Buffer.alloc(0),
  '/demo/fake.mp3': Buffer.from('this is not an mp3 at all'),'/demo/id3.mp3': b('ID3\x03\x00\x00\x00\x00\x00\x00', Buffer.alloc(300)),
  '/demo/fake.mp4': Buffer.alloc(64),
  '/demo/empty.ttf': Buffer.alloc(0),
  '/demo/stub.ttf': b('\x00\x01\x00\x00', u16(0), Buffer.alloc(8)),
  '/demo/fake.woff2': b('wOF2', Buffer.alloc(60)),
  '/demo/cut.tar': Buffer.alloc(512, 0x41),
  '/demo/empty.tar': Buffer.alloc(1024),
  '/demo/fake.7z': b('7z\xBC\xAF\x27\x1C\x00\x04', Buffer.alloc(24)),
  '/demo/empty.gz': Buffer.alloc(0),
  '/demo/fake.gz': b('\x1f\x8b\x08\x00', Buffer.alloc(40, 7)),
};
const files = Object.fromEntries(Object.entries(files0).filter(([k])=>/wav|mp3|woff2|stub.ttf/.test(k)));
export default async ({ boot, shot, open, plantBytes, real }) => {
  if (real) return;
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [p, bytes] of Object.entries(files)) {
    await plantBytes(page, p, new Uint8Array(bytes));
    let t;
    try {
      await Promise.race([open(page, p), new Promise((_, r) => setTimeout(() => r(new Error('open stalled 10s')), 10000))]);
      await page.waitForTimeout(3500);
      t = await Promise.race([page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map((s) => s.innerText).join(' ## ').replace(/\n+/g, ' | ').slice(0, 900)), new Promise((r) => setTimeout(() => r('EVAL STALLED'), 10000))]);
    } catch (e) { t = 'ERR ' + e.message; }
    console.log(`\n== ${p}\n${t}`);
  }
};
