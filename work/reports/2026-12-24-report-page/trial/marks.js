// What the builder's pass would put on the page, before it is painted. PICTURES ONLY: in the page Marxy ships an id stays in the text.
(opts) => {
  const ID = /^[A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\d{1,4}[a-z]?(?![\w])/;
  const TAG = /^\s*\[([^\]\n]{1,24})\]/;
  const SEP = /^\s?[·:.\u2013\u2014-](?=\s)/;
  const firstText = (el) => { let n = el.firstChild; while (n && n.nodeType === 1 && !/^(UL|OL|PRE|TABLE|IMG|INPUT|BR)$/.test(n.nodeName)) n = n.firstChild; return n && n.nodeType === 3 ? n : null; };
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  const lead = (el) => { const t = firstText(el); if (!t) return null; const s = t.data.replace(/^\s+/, ''); const m = ID.exec(s); if (!m) return null; const rest = s.slice(m[0].length); const sep = SEP.exec(rest)?.[0] ?? ''; const tag = TAG.exec(rest); const after = t.parentNode.nodeName === 'CODE' && !rest ? t.parentNode.nextSibling : null; if (after?.nodeType === 3) after.data = after.data.replace(SEP, '').replace(/^\s+/, ''); return { t, id: m[0], sep, tag: tag?.[0] ?? '', rest: rest.slice(sep.length || (tag?.[0].length ?? 0)) }; };
  const mark = (el, l) => {
    const p = l.t.parentNode; const id = span('marxy-id', l.id + l.sep + (el.nodeName === 'LI' ? '' : ' ')); id.dataset.ch = String(l.id.length);
    const parts = [id]; if (l.tag) parts.push(...(el.nodeName === 'LI' && !opts.lift ? [document.createTextNode(' ')] : []), span('marxy-tag', l.tag.trim()));
    const rest = document.createTextNode((l.tag || (l.sep && el.nodeName === 'LI' && !opts.lift) ? ' ' : '') + l.rest.replace(/^\s+/, l.tag || l.sep || el.nodeName !== 'LI' || opts.lift ? '' : ' '));
    l.t.replaceWith(...parts, rest); el.classList.add('marxy-finding'); el.dataset.id = l.id; if (l.tag) el.dataset.tag = l.tag.trim().slice(1, -1);
    if (opts.lift && el.nodeName === 'LI') id.remove();
  };
  const run = (root) => {
    for (const list of root.querySelectorAll('ul')) {
      if (list.dataset.done) continue; list.dataset.done = '1';
      const ls = [...list.children].map((li) => [li, lead(li)]).filter(([, l]) => l);
      const stems = new Map(); for (const [, l] of ls) { const s = l.id.replace(/\d+[a-z]?$/, ''); stems.set(s, (stems.get(s) ?? 0) + 1); }
      if (![...stems.values()].some((n) => n > 1) && !ls.some(([, l]) => l.tag)) continue;
      if (ls.length * 2 < list.children.length) continue;
      list.dataset.marxyIds = String(Math.max(...ls.map(([, l]) => l.id.length))); list.style.setProperty('--ids', list.dataset.marxyIds);
      for (const [li, l] of ls) mark(li, l);
    }
    for (const h of root.querySelectorAll('h2,h3,h4')) { if (h.dataset.done) continue; h.dataset.done = '1'; const l = lead(h); if (l && (l.sep || l.tag)) { mark(h, l); h.style.setProperty('--ids', String(l.id.length)); } }
    for (const table of root.querySelectorAll('table')) {
      if (table.dataset.done) continue; table.dataset.done = '1';
      const rows = [...table.tBodies[0]?.rows ?? []]; const heads = [...table.rows[0].cells].map((c) => c.textContent.trim());
      const whole = rows.map((r) => (new RegExp(ID.source + '$').exec(r.cells[0]?.textContent.trim() ?? '') ?? [])[0]);
      const ids = rows.length > 0 && whole.filter(Boolean).length === rows.length;
      table.dataset.cols = String(heads.length);
      if (ids) { table.dataset.marxyIds = String(Math.max(...whole.map((w) => w.length))); table.style.setProperty('--ids', table.dataset.marxyIds); }
      const own = (c) => { if (!c) return ''; const k = c.cloneNode(true); for (const e of k.querySelectorAll('code')) e.remove(); return k.textContent.split(/\s+/).filter((w) => !w.includes('/') && (w.length <= 20 || /[\u3000-\u9fff\uac00-\ud7af]/.test(w))).join(' ').trim(); };
      const said = rows.length && ids ? heads.findIndex((_, i) => { if (i === 0) return false; const v = rows.map((r) => r.cells[i]?.textContent.trim() ?? '').filter(Boolean); return v.length > 0 && !v.every((x) => /^\[[^\]]{1,24}\]$/.test(x)) && rows.filter((r) => own(r.cells[i]).length > 20).length * 2 >= v.length; }) : -1;
      if (said > 0) table.dataset.says = String(said);
      for (const r of rows) [...r.cells].forEach((c, i) => {
        c.dataset.head = heads[i] ?? ''; if (i === said) c.classList.add('marxy-says');
        const txt = c.textContent.trim(); if (i > 0 && i !== said && txt.length <= 20) c.classList.add('marxy-short');
        if (/^\[[^\]]{1,24}\]$/.test(txt)) { c.classList.add('marxy-tagcell'); c.replaceChildren(span('marxy-tag', txt)); r.dataset.tag = txt.slice(1, -1); return; }
        if (ids && i === 0) { c.replaceChildren(span('marxy-id', txt)); return; }
        const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); const ns = []; while (w.nextNode()) ns.push(w.currentNode);
        for (const n of ns) {
          const out = []; let from = 0;
          for (const m of n.data.matchAll(/[^\s]+/g)) {
            const tok = m[0]; if (!(tok.includes('/') || (tok.includes('-') && (/[\d._]/.test(tok) || n.parentElement.closest('code'))))) continue;
            const segs = tok.split(/(?<=\/)/); if (Math.max(...segs.map((s) => s.length)) > 32) continue;
            out.push(document.createTextNode(n.data.slice(from, m.index))); const s = span('marxy-name', '');
            segs.forEach((g, k) => { if (k) s.append(document.createElement('wbr')); s.append(g); }); out.push(s); from = m.index + tok.length;
          }
          if (out.length) n.replaceWith(...out, document.createTextNode(n.data.slice(from)));
        }
      });
    }
  };
  window.__run = run; if (opts.noauto) return;
  const go = () => { const a = document.querySelector('.marxy-article'); if (a) run(a); };
  new MutationObserver(go).observe(document.body, { childList: true, subtree: true }); go();
  // The start side taken when the end side is not enough (what wide-tables.ts would measure).
  if (opts.left) { const place = () => { for (const t of document.querySelectorAll('.marxy-article table')) { t.style.removeProperty('--shift'); }
    const plan = [...document.querySelectorAll('.marxy-article table')].map((t) => { const a = t.closest('.marxy-article'); const cs = getComputedStyle(a); const col = parseFloat(cs.getPropertyValue('--marxy-column')); const lead = parseFloat(cs.getPropertyValue('--marxy-lead')); const room = parseFloat(cs.getPropertyValue('--marxy-free')) - lead; const inner = t.tBodies[0]?.getBoundingClientRect().width ?? 0; return [t, Math.max(0, Math.min(lead, inner - col - room)), opts.leftAll || t.scrollWidth > t.clientWidth + 1 ? lead : null]; });
    for (const [t, s, over] of plan) { t.style.setProperty('--shift', `${over ?? s}px`); } document.fonts.dispatchEvent(new Event('loadingdone')); }; window.__place = place; }
}
