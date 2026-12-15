/* Patram tool: Auto-rename — name PDFs from their own text, deliver as a ZIP. */
(function (PL) {
  PL.register('rename', function (root) {
    const T = PL.textdata, E = PL.el, t = PL.t; let files = [], rows = [];
    root.appendChild(E('div', 'note', t('rn_note')));
    const dz = PL.dropZone(fs => { files = fs.filter(PL.isPdf); go.disabled = !files.length; list.innerHTML = ''; out.innerHTML = ''; rows = []; log.set(files.length ? t('n_files', { n: files.length }) : ''); }, '.pdf,application/pdf', true); root.appendChild(dz);
    const ctl = E('div', 'ctl');
    ctl.innerHTML = '<div class="field grow"><label for="rn_t">' + t('rn_tmpl') + '</label><select id="rn_t"><option value="{inv}_{date}">' + t('rn_t1') + '</option><option value="{vendor}_{inv}">' + t('rn_t2') + '</option><option value="{date}_{vendor}">' + t('rn_t3') + '</option><option value="{title}">' + t('rn_t4') + '</option><option value="{first}">' + t('rn_t5') + '</option><option value="custom">' + t('rn_t6') + '</option></select></div><div class="field grow" id="rn_cw" style="display:none"><label for="rn_c">' + t('rn_custom') + '</label><input id="rn_c" type="text" value="{date}_{inv}"></div>';
    root.appendChild(ctl); const $ = id => root.querySelector('#' + id); $('rn_t').onchange = () => { $('rn_cw').style.display = $('rn_t').value === 'custom' ? '' : 'none'; };
    root.appendChild(E('div', 'note', t('rn_tokens')));
    const act = E('div', 'actions'); const go = E('button', 'btn', t('rn_go')); go.disabled = true; const zip = E('button', 'btn ghost', t('ss_zip')); zip.style.display = 'none'; act.append(go, zip); root.appendChild(act);
    const log = PL.logger(root), list = E('div'), out = E('div', 'out'); root.append(list, out);
    go.onclick = async () => {
      go.disabled = true; out.innerHTML = ''; rows = []; list.innerHTML = ''; const tm = $('rn_t').value === 'custom' ? $('rn_c').value : $('rn_t').value; const used = new Set(); const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
      try {
        for (let i = 0; i < files.length; i++) {
          PL.abortIf({ signal: ac.signal }); log.set('Reading — ' + (i + 1) + ' / ' + files.length);
          const f = files[i], stem = f.name.replace(/\.pdf$/i, ''); let nm = stem, note = '';
          try { const bytes = new Uint8Array(await PL.readArrayBuffer(f)); const res = await T.lines(bytes, 3, { signal: ac.signal }); const s = T.suggest(res, tm, stem); nm = s.name; if (s.empty || !res.pages.some(p => p.lines.length)) note = t('rn_notext'); rows.push({ f, bytes, nm, note }); }
          catch (e) { rows.push({ f, bytes: null, nm: stem, note: t('rn_fail') }); }
        }
        rows.forEach(r => { let k = r.nm, n = 2; while (used.has(k.toLowerCase())) k = r.nm + '-' + n++; used.add(k.toLowerCase()); r.nm = k; });
        const tbl = E('table', 'tbl'); tbl.innerHTML = '<tr><th>' + t('rn_old') + '</th><th>' + t('rn_new') + '</th></tr>';
        rows.forEach(r => { const tr = E('tr'); const a = E('td'); a.textContent = r.f.name; const b = E('td'); const inp = E('input'); inp.type = 'text'; inp.value = r.nm; inp.style.cssText = 'width:100%;min-width:120px'; inp.oninput = () => { r.nm = PL.smartsplit.safeName(inp.value); }; inp.setAttribute('aria-label', t('rn_new')); b.appendChild(inp); if (r.note) b.appendChild(E('div', 'delta', r.note)); tr.append(a, b); tbl.appendChild(tr); });
        list.appendChild(tbl); zip.style.display = ''; log.set('Done — ' + t('n_files', { n: rows.length }), 'ok');
      } catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    };
    zip.onclick = async () => {
      out.innerHTML = ''; const fl = {}, used = new Set();
      for (const r of rows) { if (!r.bytes) continue; let k = PL.smartsplit.safeName(r.nm), n = 2, base = k; while (used.has(k.toLowerCase())) k = base + '-' + n++; used.add(k.toLowerCase()); fl[k + '.pdf'] = r.bytes; }
      out.appendChild(PL.download(fflate.zipSync(fl, { level: 0 }), 'patram-renamed.zip', 'application/zip'));
      if (rows.length === 1 && rows[0].bytes) out.appendChild(PL.download(rows[0].bytes, PL.smartsplit.safeName(rows[0].nm) + '.pdf'));
    };
  });
})(window.PaperLab);
