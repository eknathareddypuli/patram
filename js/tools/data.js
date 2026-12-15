/* Patram tool: Extract data — invoice / statement fields and tables → CSV. */
(function (PL) {
  PL.register('data', function (root) {
    const T = PL.textdata, E = PL.el, t = PL.t; let files = [], results = [];
    root.appendChild(E('div', 'note', t('dt_note')));
    const dz = PL.dropZone(fs => { files = fs.filter(PL.isPdf); go.disabled = !files.length; box.innerHTML = ''; out.innerHTML = ''; log.set(files.length ? t('n_files', { n: files.length }) : ''); }, '.pdf,application/pdf', true); root.appendChild(dz);
    const act = E('div', 'actions'); const go = E('button', 'btn', t('dt_go')); go.disabled = true; act.appendChild(go); root.appendChild(act);
    const log = PL.logger(root), box = E('div'), out = E('div', 'out'); root.append(box, out);
    const COLS = ['file', 'invoiceNo', 'invoiceDate', 'dueDate', 'vendor', 'gstin', 'pan', 'subtotal', 'cgst', 'sgst', 'igst', 'total', 'currency'];
    go.onclick = async () => {
      go.disabled = true; box.innerHTML = ''; out.innerHTML = ''; results = []; const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
      try {
        for (let i = 0; i < files.length; i++) {
          log.set('Reading — ' + (i + 1) + ' / ' + files.length); const f = files[i];
          try { const bytes = new Uint8Array(await PL.readArrayBuffer(f)); const res = await T.lines(bytes, 60, { signal: ac.signal }); const textual = res.pages.some(p => p.lines.length); results.push({ f, textual, fields: textual ? T.fields(res) : null, tables: textual ? T.tables(res) : [] }); }
          catch (e) { if (e && e.name === 'AbortError') throw e; results.push({ f, err: PL.friendlyError(e) }); }
        }
        render(); log.set('Done — ' + t('n_files', { n: results.length }), 'ok');
      } catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    };
    const fv = (r, c) => { if (c === 'file') return r.f.name; const v = r.fields[c]; return Array.isArray(v) ? v.map(x => x.v).join(' ') : v; };
    function render() {
      box.innerHTML = ''; const ok = results.filter(r => r.fields);
      results.filter(r => !r.fields).forEach(r => box.appendChild(E('div', 'note', r.f.name + ' — ' + (r.err ? t('rn_fail') : t('dt_notext')))));
      if (ok.length) {
        const tbl = E('table', 'tbl'); const th = E('tr'); COLS.forEach(c => th.appendChild(E('th', null, t('dtc_' + c)))); tbl.appendChild(th);
        ok.forEach(r => { const tr = E('tr'); COLS.forEach(c => { const td = E('td', /^(subtotal|cgst|sgst|igst|total)$/.test(c) ? 'num' : ''); td.textContent = fv(r, c); if (c === 'gstin' && r.fields.gstin.some(g => !g.ok)) { td.title = t('dt_badgstin'); td.style.color = 'var(--err)'; } tr.appendChild(td); }); tbl.appendChild(tr); });
        const wrap = E('div'); wrap.style.overflowX = 'auto'; wrap.appendChild(tbl); box.appendChild(wrap);
        const nt = ok.reduce((a, r) => a + r.tables.length, 0); box.appendChild(E('div', 'note', t('dt_tables', { n: nt }) + ' ' + t('dt_check')));
        const row = E('div', 'actions'); const b1 = E('button', 'btn', t('dt_csv')); row.appendChild(b1);
        b1.onclick = () => { out.innerHTML = ''; out.appendChild(PL.download(new Blob([T.csv([COLS.map(c => t('dtc_' + c))].concat(ok.map(r => COLS.map(c => fv(r, c)))))], { type: 'text/csv' }), 'patram-invoices.csv', 'text/csv')); };
        if (nt) { const b2 = E('button', 'btn ghost', t('dt_tcsv')); row.appendChild(b2); b2.onclick = () => { out.innerHTML = ''; const fl = {}; let k = 0; ok.forEach(r => r.tables.forEach(tb => { k++; fl[r.f.name.replace(/\.pdf$/i, '') + '-p' + tb.page + '-table' + k + '.csv'] = new TextEncoder().encode(T.csv(tb.rows)); })); if (k === 1) { const n = Object.keys(fl)[0]; out.appendChild(PL.download(new Blob([fl[n]], { type: 'text/csv' }), n, 'text/csv')); } else out.appendChild(PL.download(fflate.zipSync(fl, { level: 0 }), 'patram-tables.zip', 'application/zip')); }; }
        box.appendChild(row);
      }
    }
  });
})(window.PaperLab);
