// What Keep state would serve before the page's own scripts: localStorage over values the app keeps, every write sent
// to the page above. The values arrive in the address here; the app would write them into the script it serves.
(() => {
  let native = 'readable';
  try {
    void window.localStorage.length;
  } catch (e) {
    native = `threw ${e.name}`;
  }
  const seed = new URLSearchParams(location.hash.slice(1)).get('state');
  const store = new Map(Object.entries(seed ? JSON.parse(seed) : {}));
  const tell = (op, key, value) => parent.postMessage({ kind: 'storage', op, key, value }, '*');
  const api = {
    getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => {
      store.set(String(k), String(v));
      tell('set', String(k), String(v));
    },
    removeItem: (k) => {
      store.delete(String(k));
      tell('remove', String(k));
    },
    clear: () => {
      store.clear();
      tell('clear');
    },
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  let replaced = 'no';
  try {
    Object.defineProperty(window, 'localStorage', { value: api, configurable: false, writable: false });
    replaced = window.localStorage === api ? 'yes' : 'no';
  } catch (e) {
    replaced = `threw ${e.name}`;
  }
  window.__shim = { native, replaced };
})();
