/* Patram tool: Find duplicates — identical files (SHA-256) and repeated pages. */
(function (PL) {
  PL.register('dupes', function (root) {
    const D = PL.dupes, E = PL.el, t = PL.t; let files = [];
    root.appendChild(E('div', 'note', t('dp_note')));
    const dz = PL.dropZone(fs => { files = fs.filter(PL.isPdf); go.disabled = !files.length; box.innerHTML = ''; out.innerHTML = ''; log.set(files.length ? t('n_files', { n: files.length }) : ''); }, '.pdf,application/pdf', true); root.appendChild(dz);
    const act = E('div', 'actions'); const go = E('button', 'btn', t('dp_go')); go.disabled = true; act.appendChild(go); root.appendChild(act);
    const log = PL.logger(root), box = E('div'), out = E('div', 'out'); root.append(box, out);
    go.onclick = async () => {
      go.disabled = true; box.innerHTML = ''; out.innerHTML = ''; const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort(); const ctx = { signal: ac.signal };
      try {
        const hashes = new Map(), datas = [];
        for (let i = 0; i < files.length; i++) { PL.abortIf(ctx); log.set('Hashing — ' + (i + 1) + ' / ' + files.length); const b = new Uint8Array(await PL.readArrayBuffer(files[i])); const h = await PL.sha256(b); datas.push({ f: files[i], b, h }); if (!hashes.has(h)) hashes.set(h, []); hashes.get(h).push(files[i].name); }
        const fd = [...hashes.values()].filter(g => g.length > 1);
        if (files.length > 1) { const h = E('h3', null, t('dp_files')); h.style.margin = '14px 0 6px'; box.appendChild(h); if (!fd.length) box.appendChild(E('div', 'delta', t('dp_nofile'))); fd.forEach(g => { const d = E('div', 'safety'); const x = E('div'); x.textContent = g.join('  =  '); d.appendChild(x); box.appendChild(d); }); }
        for (let k = 0; k < datas.length; k++) {
          const d = datas[k]; const ps = await D.pages(d.b, { signal: ac.signal, progress: (f, m) => log.set('Comparing pages — ' + d.f.name + ' ' + m) });
          const gr = D.group(ps); const h = E('h3'); h.textContent = d.f.name + ' · ' + t('n_pages', { n: ps.length }); h.style.margin = '16px 0 6px'; box.appendChild(h);
          if (!gr.groups.length && !gr.blanks.length) { box.appendChild(E('div', 'delta', t('dp_nopage'))); continue; }
          const remove = new Set(); const wrap = E('div', 'safety');
          gr.groups.forEach(g => { const r = E('div'); r.textContent = t('dp_group', { p: g.map(x => x + 1).join(', ') }); wrap.appendChild(r); g.slice(1).forEach(x => remove.add(x)); });
          if (gr.blanks.length) { const r = E('div'); r.textContent = t('dp_blank', { p: gr.blanks.map(x => x + 1).join(', ') }); wrap.appendChild(r); }
          box.appendChild(wrap);
          const row = E('div', 'ctl'); const c1 = E('div', 'field check'), i1 = E('input'); i1.type = 'checkbox'; i1.checked = gr.groups.length > 0; i1.id = 'dr_' + k; const l1 = E('label', null, t('dp_rm_rep')); l1.htmlFor = i1.id; c1.append(i1, l1);
          const c2 = E('div', 'field check'), i2 = E('input'); i2.type = 'checkbox'; i2.checked = false; i2.id = 'db_' + k; const l2 = E('label', null, t('dp_rm_blank')); l2.htmlFor = i2.id; c2.append(i2, l2); row.append(c1); if (gr.blanks.length) row.append(c2); box.appendChild(row);
          const b = E('button', 'btn sm', t('dp_make')); box.appendChild(b);
          b.onclick = async () => { out.innerHTML = ''; const rm = new Set(); if (i1.checked) remove.forEach(x => rm.add(x)); if (i2.checked) gr.blanks.forEach(x => rm.add(x)); try { if (!rm.size) throw new Error(t('dp_none_sel')); const nb = await D.removePages(d.b, [...rm]); out.appendChild(PL.download(nb, d.f.name.replace(/\.pdf$/i, '') + '-deduped.pdf')); log.set('Done — ' + t('dp_removed', { n: rm.size }), 'ok'); } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); } };
        }
        log.set('Done', 'ok');
      } catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    };
  });
})(window.PaperLab);
