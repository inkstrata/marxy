import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noWayOut, type Engine } from './way-out.ts';

const EDGE = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0';
const SAFARI = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko)';

/** An engine whose connections gather `found`, then say they are done unless `silent`. `closed` counts the ones let go. */
function engine(userAgent: string, found: readonly string[], silent = false): Engine & { closed: number } {
  const at = {
    closed: 0,
    navigator: { userAgent },
    RTCPeerConnection: class {
      iceGatheringState = 'new';
      onicecandidate: ((e: { candidate: { candidate: string } | null }) => void) | null = null;
      onicegatheringstatechange: (() => void) | null = null;
      createDataChannel(): void {}
      async createOffer(): Promise<unknown> {
        return {};
      }
      async setLocalDescription(): Promise<void> {
        for (const candidate of found) this.onicecandidate?.({ candidate: { candidate } });
        if (silent) return;
        this.iceGatheringState = 'complete';
        this.onicegatheringstatechange?.();
      }
      close(): void {
        at.closed++;
      }
    },
  };
  return at;
}

test('an engine with no WebRTC leaves no way out', async () => {
  assert.equal(await noWayOut({ navigator: { userAgent: SAFARI } }), true);
});

test('Chromium leaves none when it gathers no address, and one when it gathers any', async () => {
  const shut = engine(EDGE, []);
  assert.equal(await noWayOut(shut), true);
  assert.equal(shut.closed, 1);
  assert.equal(await noWayOut(engine(EDGE, ['candidate:1 1 udp 1 a.local 5000 typ host'])), false);
});

test('an engine that does not answer, or will not be asked, is taken to leave one', async () => {
  const silent = engine(EDGE, [], true);
  assert.equal(await noWayOut(silent, 5), false);
  assert.equal(silent.closed, 1);
  const refuses: Engine = {
    navigator: { userAgent: EDGE },
    RTCPeerConnection: class {
      constructor() {
        throw new Error('no');
      }
    } as unknown as NonNullable<Engine['RTCPeerConnection']>,
  };
  assert.equal(await noWayOut(refuses), false);
});

test('WebKit with WebRTC leaves one, whatever it gathers', async () => {
  assert.equal(await noWayOut(engine(SAFARI, [])), false);
});
