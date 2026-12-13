import { parseMessage } from '../../../../../packages/core/src/mail/mime.ts';
const raw = 'From: a@x.test\r\nTo: b@x.test\r\nSubject: Fwd wrapper\r\nContent-Type: message/rfc822\r\n\r\nFrom: c@x.test\r\nSubject: Inner subject\r\nContent-Type: text/plain\r\n\r\nInner body text\r\n';
const m = parseMessage(new TextEncoder().encode(raw));
console.log(JSON.stringify({ subject: m.subject, text: m.text?.type ?? null, html: !!m.html, attachments: m.attachments.map((a) => [a.type, a.filename, a.children.length]), kids: m.root.children.length }));
const mp = 'From: a@x.test\r\nSubject: Fwd\r\nContent-Type: multipart/mixed; boundary=B\r\n\r\n--B\r\nContent-Type: text/plain\r\n\r\nSee below\r\n--B\r\nContent-Type: message/rfc822\r\n\r\nFrom: c@x.test\r\nSubject: Inner\r\n\r\nInner body\r\n--B--\r\n';
const m2 = parseMessage(new TextEncoder().encode(mp));
console.log(JSON.stringify({ att: m2.attachments.map((a) => [a.type, a.filename, a.children.length]) }));
