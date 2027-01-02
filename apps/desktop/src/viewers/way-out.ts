// Whether the engine leaves a page that runs a way to the network that no policy of ours closes. WebRTC is one: Chromium
// sends it past `connect-src 'none'`, and only the window's own browser arguments stop it (src-tauri/tauri.windows.conf.json).
// WebView2 updates itself and has renamed one of those arguments before, without a word, so the engine is asked each time
// Marxy runs rather than trusted to be the one that was tried.

/** An answer that does not come in this long is no answer. */
const ASK_MS = 3000;

interface Peer {
  iceGatheringState: string;
  onicecandidate: ((e: { candidate: { candidate: string } | null }) => void) | null;
  onicegatheringstatechange: (() => void) | null;
  createDataChannel(label: string): unknown;
  createOffer(): Promise<unknown>;
  setLocalDescription(offer: unknown): Promise<void>;
  close(): void;
}
export interface Engine {
  readonly RTCPeerConnection?: new () => Peer;
  readonly navigator: { readonly userAgent: string };
}

/**
 * True when a page cannot reach the network through the engine.
 * - **No WebRTC at all** (WebKitGTK as it ships) is closed.
 * - **Chromium** gathers the addresses it could be reached at for a connection with no servers: none where the arguments
 *   hold, at least one where they do not.
 * - **Any other engine that has it** (WebKit on a Mac) is open: it gathers nothing before a camera is allowed, and sends
 *   all the same, so gathering nothing says nothing there.
 */
export async function noWayOut(engine: Engine = globalThis as unknown as Engine, ms = ASK_MS): Promise<boolean> {
  const Connection = engine.RTCPeerConnection;
  if (typeof Connection !== 'function') return true;
  if (!/\b(?:Chrome|Chromium|Edg)\//.test(engine.navigator.userAgent)) return false;
  let peer: Peer | null = null;
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    const asked = new Connection();
    peer = asked;
    return await new Promise<boolean>((resolve, reject) => {
      late = setTimeout(() => resolve(false), ms);
      asked.onicecandidate = (e) => {
        if (e.candidate?.candidate) resolve(false);
      };
      asked.onicegatheringstatechange = () => {
        if (asked.iceGatheringState === 'complete') resolve(true);
      };
      asked.createDataChannel('');
      asked.createOffer().then((offer) => asked.setLocalDescription(offer)).catch(reject);
    });
  } catch {
    // An engine that refuses the question has not said no.
    return false;
  } finally {
    clearTimeout(late);
    peer?.close();
  }
}
