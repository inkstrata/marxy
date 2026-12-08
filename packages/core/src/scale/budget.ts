// The node budget: how many nodes a page may hold under its article (elements and text nodes) before only the blocks near
// the viewport are mounted. One number for every engine: WebKit's whole-article layout reaches 16-18 ms at this count and
// grows linearly, about 20-30 times Chromium's cost per node, so the slowest engine sets it. Raising it later is this one
// constant. It is measured in headless WebKit and Chromium, not yet in the real WKWebView and WebView2 windows.

/** Nodes under the article above which a page is not mounted whole. Compared with `ScaleRecord.predictedNodes`. */
export const NODE_BUDGET = 10_000;
