import { sniffFormat } from '../../../../../packages/core/src/kind/sniff.ts';
const enc = (s) => new TextEncoder().encode(s);
const cat = (...a) => { const n = a.reduce((x,y)=>x+y.length,0); const o=new Uint8Array(n); let i=0; for(const y of a){o.set(y,i);i+=y.length;} return o; };
const t = {
 'small json': enc('{"a":1}'),
 'small json+comment': enc('{\n // c\n "a":1}'),
 'big json+comment': enc('{\n // c\n "a":1,"pad":"'+'x'.repeat(300000)+'"\n}'),
 'ini': enc('[core]\nname=1\n'),
 'xml decl latin1 small': cat(enc('<?xml version="1.0" encoding="windows-1252"?>\n<a>'), new Uint8Array([0xe9]), enc('</a>')),
 'xml decl latin1 big': cat(enc('<?xml version="1.0" encoding="windows-1252"?>\n<a>'), new Uint8Array([0xe9]), enc('x'.repeat(300000)+'</a>')),
 'xml utf16le': cat(new Uint8Array([0xff,0xfe]), new Uint8Array([...'<?xml version="1.0"?><a/>'].flatMap(c=>[c.charCodeAt(0),0]))),
 'xml bom': cat(new Uint8Array([0xef,0xbb,0xbf]), enc('<configuration><a/></configuration>')),
 'xml with doctype': enc('<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict/></plist>'),
 'xml comment first': enc('<!-- c -->\n<configuration/>'),
 'xml pi stylesheet first': enc('<?xml-stylesheet href="a.css"?>\n<root/>'),
 'html fragment': enc('<p>hello</p>'),
 'two roots': enc('<a/><b/>'),
 'json bom': cat(new Uint8Array([0xef,0xbb,0xbf]), enc('{"a":1}')),
 'json array nums big': enc('[1,2,3'+',4'.repeat(100000)+']'),
 'json big last not close': enc('{"a":"'+'x'.repeat(300000)+'"}\n\n'),
 'text [bracket] note': enc('[todo] buy milk\n[x] done'),
 'array of arrays small big': enc('[[1,2],[3]]'),
};
for (const [k,v] of Object.entries(t)) console.log(k.padEnd(28), v.length, sniffFormat(v));
