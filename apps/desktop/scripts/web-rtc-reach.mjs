// What WebRTC can reach from a sealed frame of the real window. A page's policy does not govern WebRTC in Chromium, so a page
// with scripts and `connect-src 'none'` still sends to any address it names; only the browser arguments in
// src-tauri/tauri.windows.conf.json stop it. WebView2 updates itself and has renamed one of them before, which says nothing and
// closes nothing, so the check listens for what arrives rather than reading the arguments.
import { createSocket } from 'node:dgram';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';

/** Undoes the window's own arguments for a launch whose WebRTC must be heard: the later of two wins. */
export const REACH_OPENED = '--webrtc-ip-handling-policy=default --force-webrtc-ip-handling-policy=default --no-proxy-server --host-resolver-rules=';

/**
 * Two servers on this machine, and an ear for names looked up: a `.local` name is asked for on the local network, where this
 * machine hears its own question. Another program may hold that port, or a firewall the packets: then no name is ever heard, and
 * the launch that must be heard says so.
 */
export async function listenForReach() {
  const heard = { udp: 0, tcp: 0, names: new Set() };
  const udp = createSocket('udp4').on('message', () => heard.udp++);
  await new Promise((done) => udp.bind(0, '127.0.0.1', done));
  const tcp = createServer((socket) => {
    heard.tcp++;
    socket.on('error', () => {}).resume();
  });
  await new Promise((done) => tcp.listen(0, '127.0.0.1', done));
  const mdns = createSocket({ type: 'udp4', reuseAddr: true });
  mdns.on('message', (packet) => {
    for (const [name] of packet.toString('latin1').matchAll(/marxy-(?:stun|turn)-[a-z0-9]+/g)) heard.names.add(name);
  });
  await new Promise((done) => mdns.once('error', done).bind(5353, done));
  for (const { address } of Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal)) {
    try {
      mdns.addMembership('224.0.0.251', address);
    } catch {
      // An adapter with no multicast, or the port not had: the names go unheard there.
    }
  }
  return {
    heard,
    ports: { udp: udp.address().port, tcp: tcp.address().port },
    close() {
      for (const s of [udp, tcp, mdns]) {
        try {
          s.close();
        } catch {
          // Never opened.
        }
      }
    },
  };
}

/**
 * Every way out WebRTC has, tried from a sandboxed frame of `page`: STUN, TURN over UDP, TCP and TLS, servers given by name, and
 * an answer that names an address to connect to. `tag` tells this try's names from another's. Returns what the frame saw: its
 * origin, whether it has WebRTC at all, and how many addresses of its own it gathered.
 */
export async function reachByWebRtc(page, ports, tag) {
  await page.evaluate(() => new Promise((loaded) => {
    const frame = Object.assign(document.createElement('iframe'), { id: 'marxy-check-sealed' });
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.onload = loaded;
    document.body.append(frame);
  }));
  try {
    const frame = await (await page.$('#marxy-check-sealed')).contentFrame();
    return await frame.evaluate(async ({ ports, tag }) => {
      if (typeof RTCPeerConnection !== 'function') return { origin: location.origin, webrtc: false, gathered: 0 };
      let gathered = 0;
      const turn = { username: 'u', credential: 'c' };
      // Ends when the engine has given up on each, or after the 8 s in which an open window is heard many times over.
      const attempt = async (iceServers, answer) => {
        const pc = new RTCPeerConnection({ iceServers });
        pc.createDataChannel('out');
        pc.addEventListener('icecandidate', (e) => {
          if (e.candidate?.candidate) gathered++;
        });
        const over = new Promise((done) => {
          const look = () => {
            if (pc.iceGatheringState === 'complete' && (!answer || /failed|disconnected/.test(pc.iceConnectionState))) done();
          };
          pc.addEventListener('icegatheringstatechange', look);
          pc.addEventListener('iceconnectionstatechange', look);
          setTimeout(done, 8000);
        });
        await pc.setLocalDescription(await pc.createOffer());
        if (answer) {
          const other = new RTCPeerConnection();
          await other.setRemoteDescription(pc.localDescription);
          await other.setLocalDescription(await other.createAnswer());
          await pc.setRemoteDescription(other.localDescription);
          other.close();
          await pc.addIceCandidate({ candidate: `candidate:1 1 udp 2113937151 127.0.0.1 ${ports.udp} typ host`, sdpMid: '0' });
          await pc.addIceCandidate({ candidate: `candidate:2 1 tcp 1518280447 127.0.0.1 ${ports.tcp} typ host tcptype passive`, sdpMid: '0' });
        }
        await over;
        pc.close();
      };
      await Promise.all([
        attempt([
          { urls: `stun:127.0.0.1:${ports.udp}` },
          { urls: [`turn:127.0.0.1:${ports.udp}?transport=udp`, `turn:127.0.0.1:${ports.tcp}?transport=tcp`, `turns:127.0.0.1:${ports.tcp}?transport=tcp`], ...turn },
        ]),
        attempt([
          { urls: `stun:marxy-stun-${tag}.local:3478` },
          { urls: `turn:marxy-turn-${tag}.local:3478?transport=tcp`, ...turn },
        ]),
        attempt([], true),
      ]);
      return { origin: location.origin, webrtc: true, gathered };
    }, { ports, tag });
  } finally {
    await page.evaluate(() => document.getElementById('marxy-check-sealed')?.remove()).catch(() => {});
  }
}
