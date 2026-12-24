// Port of watch/mod.rs `diff` (the only source of a watch batch in the real app) to show a same-path remove+create or
// rename-away+create can never come out as {removed a, created a} or {renamed a->a.bak, created a}.
const diff = (prev, next) => {
  const ev = [], usedR = new Set(), usedA = new Set();
  for (const [from, id] of Object.entries(prev)) {
    if (from in next) continue;
    const to = Object.entries(next).find(([p, o]) => !(p in prev) && !usedA.has(p) && o.ino === id.ino)?.[0];
    if (to) { ev.push({ kind: 'renamed', path: from, to }); usedR.add(from); usedA.add(to); }
  }
  for (const p of Object.keys(prev)) if (!(p in next) && !usedR.has(p)) ev.push({ kind: 'removed', path: p });
  for (const p of Object.keys(next)) if (!(p in prev) && !usedA.has(p)) ev.push({ kind: 'created', path: p });
  for (const [p, b] of Object.entries(prev)) { const a = next[p]; if (!a) continue; if (b.ino !== a.ino) ev.push({ kind: 'renamed', path: p }); else if (b.mtime !== a.mtime || b.size !== a.size) ev.push({ kind: 'modified', path: p }); }
  return ev;
};
console.log('delete+create a:', JSON.stringify(diff({ '/r/a': { ino: 1 } }, { '/r/a': { ino: 2 } })));
console.log('mv a a.bak; new a:', JSON.stringify(diff({ '/r/a': { ino: 1 } }, { '/r/a': { ino: 2 }, '/r/a.bak': { ino: 1 } })));
