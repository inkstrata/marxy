// A page's own use of localStorage, as a survey would: read what was kept, write an answer.
const seeded = localStorage.getItem('seed');
localStorage.setItem('answer', '42');
const back = localStorage.getItem('answer');
parent.postMessage({ kind: 'probe', case: 'shim', results: { shim: window.__shim, seeded, back, length: localStorage.length } }, '*');
