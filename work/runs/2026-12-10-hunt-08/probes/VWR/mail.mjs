import { parseMessage, parseMailDate } from '../../../../../packages/core/src/mail/mime.ts';
const enc = (s) => new TextEncoder().encode(s);
const p = (raw) => parseMessage(enc(raw.replace(/\n/g, '\r\n')));
const bodyOf = (m) => m.text ? new TextDecoder().decode(m.text.body ?? new Uint8Array()) : null;
let m = p(`From: =?UTF-8?B?w4lsw6g=?= <a@x.test>, "Doe, Jo" <jo@x.test>
To: undisclosed-recipients:;
Subject: =?UTF-8?Q?Caf=C3=A9_?= =?UTF-8?Q?cr=C3=A8me?=
Date: Tue, 1 Dec 2026 10:00:00 +0100
Content-Type: text/plain; charset=iso-8859-1
Content-Transfer-Encoding: quoted-printable

caf=E9 long =
line=3D done
`);
console.log(JSON.stringify({ subject: m.subject, from: m.from, to: m.to, keys: Object.keys(m.text ?? {}) }));
console.log(JSON.stringify(m.text && (m.text.decoded ?? m.text.text ?? null)));
for (const d of ['Fri, 30 Feb 2026 10:00:00 +0000', 'Mon, 1 Dec 126 10:00 +0000', '1 Dec 2026 10:00:00 (UTC)', 'Tue, 1 Dec 2026 10:00:00 +0100 (CET)', 'Tue, 1 Dec 2026 10:00:00 Z', 'Tue, 1 Dec 2026 10:00:00 +0530']) console.log(d, '->', JSON.stringify(parseMailDate(d).when));
