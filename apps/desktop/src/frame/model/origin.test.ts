import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostOf, originSignal, originWords } from './origin.ts';

test('a Windows mark says the host, the zone and the page it was linked from', () => {
  const w = originWords({ zoneId: 3, hostUrl: 'https://www.claude.ai/d/page.html', referrerUrl: 'https://claude.ai/chat/1', whereFroms: [], quarantined: false });
  assert.equal(w?.from, 'claude.ai · zone: the internet');
  assert.equal(w?.via, 'claude.ai');
  assert.match(w?.title ?? '', /From: https:\/\/www\.claude\.ai\/d\/page\.html\nLinked from: https:\/\/claude\.ai\/chat\/1\n.*not proof/);
});

test('a Mac record says the host and who quarantined it', () => {
  const w = originWords({ whereFroms: ['https://example.org/a.html', 'https://example.org/'], quarantined: true, quarantineAgent: 'Safari' });
  assert.equal(w?.from, 'example.org · quarantined by Safari');
  assert.equal(originSignal({ whereFroms: ['https://example.org/a.html'], quarantined: false }), 'the system records it as downloaded from example.org');
});

test('an address that is not a web page, and nothing at all', () => {
  assert.equal(originWords({ zoneId: 3, hostUrl: 'about:internet', whereFroms: [], quarantined: false })?.from, 'an address that is not a web page · zone: the internet');
  assert.equal(originSignal({ zoneId: 3, hostUrl: 'about:internet', whereFroms: [], quarantined: false }), 'the system marks it as from outside this computer');
  assert.equal(originWords(null), null);
  assert.equal(originWords({ whereFroms: [], quarantined: false }), null);
  assert.equal(hostOf('javascript:alert(1)'), null);
});
