async (o) => {
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  window.marxy.handle.frame().left.show('outline', undefined, false); await wait(900);
  if (o.today) return 'today';
  const ID = /^([A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\d{1,4}[a-z]?)(?!\w)(?:\s?[·:.\u2013\u2014-](?=\s))?\s*(?:\[([^\]]{1,24})\])?\s*(.*)$/s;
  const body = document.querySelector('.marxy-drawer .marxy-l-row').parentElement; const rows = () => [...body.querySelectorAll('.marxy-l-row')];
  const depth = (r) => Number(r.style.getPropertyValue('--marxy-l-depth'));
  const finding = (r, text) => { const m = ID.exec(text); if (!m) return false; const nm = r.querySelector('.marxy-l-nm'); nm.replaceChildren(); const id = document.createElement('span'); id.textContent = m[1]; id.style.cssText = 'font-family:var(--marxy-face-mono);font-size:.9em;color:var(--marxy-color-text-faint);margin-inline-end:8px'; const t = document.createElement('span'); t.textContent = m[3]; t.style.color = 'var(--marxy-color-text)'; nm.append(id, t); r.querySelector('.marxy-l-bar')?.remove(); r.querySelector('.marxy-l-n')?.remove(); r.dataset.finding = m[2] ?? ''; return true; };
  const shut = (r, on) => { const c = r.querySelector('.marxy-l-chev'); c?.classList.toggle('marxy-l-on', on); };
  if (o.ids) for (const r of rows()) finding(r, r.querySelector('.marxy-l-nm').textContent);
  // Findings that are no headings: rows under the section that holds them.
  if (o.inner) { const secs = [...document.querySelectorAll('.marxy-article :is(h1,h2,h3,h4)')]; const proto = rows().find((r) => depth(r) >= 1) ?? rows()[0];
    for (const h of secs) { const got = []; for (let e = h.nextElementSibling; e && !/^H[1-6]$/.test(e.nodeName); e = e.nextElementSibling) { if (e.matches('ul')) got.push(...[...e.children].filter((l) => l.matches('.marxy-finding')).map((l) => `${l.dataset.id} ${l.dataset.tag ? `[${l.dataset.tag}] ` : ''}${l.textContent.replace(/^\s*\[[^\]]*\]\s*/, '').replace(ID, '$3').trim()}`)); if (e.matches('table[data-marxy-ids]')) got.push(...[...e.tBodies[0].rows].map((x) => `${x.cells[0].textContent.trim()} ${x.cells[1].textContent.trim()}`)); }
      const row = rows().find((r) => r.querySelector('.marxy-l-nm').textContent.trim() === h.textContent.trim()); if (!row || !got.length) continue;
      if (!row.querySelector('.marxy-l-chev')) row.querySelector('.marxy-l-tw').replaceWith(rows().find((r) => r.querySelector('.marxy-l-chev')).querySelector('.marxy-l-tw').cloneNode(true));
      let at = row; for (const g of got) { const c = proto.cloneNode(true); c.removeAttribute('id'); c.classList.remove('marxy-l-at', 'marxy-l-prow'); c.classList.add('marxy-l-sub'); c.style.setProperty('--marxy-l-depth', String(depth(row) + 1)); const tw = c.querySelector('.marxy-l-tw'); tw.className = 'marxy-l-tw'; tw.replaceChildren(); finding(c, g.slice(0, 160)); at.after(c); at = c; } } }
  if (o.fold) { const all = rows(); const here = all.findIndex((r) => r.classList.contains('marxy-l-at')); let open = here; while (open > 0 && depth(all[open]) > 1) open--; let parent = -1;
    all.forEach((r, i) => { if (depth(r) <= 1) { parent = i; if (depth(r) === 1) shut(r, i === open); } else if (parent !== open) r.remove(); }); }
  if (o.group) { const f = rows().filter((r) => r.dataset.finding !== undefined); const tags = [...new Set(f.map((r) => r.dataset.finding))]; for (const t of tags) { const s = document.createElement('div'); s.className = 'marxy-l-sec'; const n = f.filter((r) => r.dataset.finding === t); s.innerHTML = `<span></span><em></em>`; s.firstChild.textContent = t || 'Findings'; s.lastChild.textContent = String(n.length); body.append(s); for (const r of n) { r.style.setProperty('--marxy-l-depth', '0'); body.append(r); } } }
  await wait(200); return rows().length;
}
