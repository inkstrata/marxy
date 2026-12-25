// A link is Marxy's to follow, never the webview's. Left to it, a link that is pressed loads in the app's own window or
// opens a new one, and an address written in a file (`other.md`) is read against the app's own. One owner for the window:
// it takes the webview's part away from every link, whatever page draws it, and hands a middle click to the page as the
// Mod+click it stands for, so what a link does is written once, where that page hears its clicks (selection/view.ts, a
// book's, a document's). A link no page follows does nothing.
import { isMac } from '../platform.ts';

const linkOf = (e: Event): HTMLAnchorElement | null => {
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  return a instanceof HTMLAnchorElement ? a : null;
};

/** Every link in `doc`, for the app's lifetime. */
export function keepLinks(doc: Document, signal: AbortSignal): void {
  // In the capture phase: a page that stops a click it has dealt with must not leave the webview its part.
  const on = { capture: true, signal };
  doc.addEventListener('click', (e) => {
    if (linkOf(e)) e.preventDefault();
  }, on);
  doc.addEventListener('auxclick', (e) => {
    const a = linkOf(e);
    if (!a || e.button !== 1) return;
    e.preventDefault();
    // The page follows no link while text is selected (the end of a drag looks like a click), and a middle press leaves
    // the selection a left one would have taken away.
    doc.getSelection()?.removeAllRanges();
    const at = e.target as Element;
    const mac = isMac();
    at.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, ctrlKey: !mac, metaKey: mac }));
  }, on);
  // Dragged, a link carries the address the webview made of it. For a web address that is the link's; for any other it is
  // a place in the app, which means nothing where it is dropped (a browser, the desktop, a line in Source).
  doc.addEventListener('dragstart', (e) => {
    const a = linkOf(e);
    if (a && a.protocol === doc.location.protocol && a.host === doc.location.host && e.dataTransfer?.types.includes('text/uri-list')) e.preventDefault();
  }, on);
}
