/**
 * Runs `fn` now, or, while `el` is inside something hidden, once when it next shows. Answers what stops the wait. It
 * reads no layout: a hidden Source is asked about after every edit made in Read.
 */
export function whenShown(el: Element, fn: () => void): () => void {
  if (el.closest('[hidden]') === null) {
    fn();
    return () => {};
  }
  const shown = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    shown.disconnect();
    fn();
  });
  shown.observe(el);
  return () => shown.disconnect();
}
