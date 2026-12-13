import { readEpub } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/book/index.ts';
const enc = new TextEncoder();
const files = {
  'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  'OEBPS/content.opf': '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>',
};
const read = async (n) => (files[n] ? enc.encode(files[n]) : null);
const MB = 1024 * 1024;
async function run(label, size) {
  const entries = [
    ...Object.keys(files).map((path) => ({ path, size: files[path].length, encrypted: false })),
    { path: 'OEBPS/ch1.xhtml', size, encrypted: false },
  ];
  const r = await readEpub(entries, read);
  console.log(label, JSON.stringify(r).slice(0, 400));
}
await run('chapter 16 MiB + 1 byte:', 16 * MB + 1);
await run('chapter 128 MiB + 1 byte:', 128 * MB + 1);
