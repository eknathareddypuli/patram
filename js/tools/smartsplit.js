/* Patram tool: Smart split — bookmarks · blank pages · QR separator sheets · size · every N pages. */
(function (PL) {
  PL.register('smartsplit', function (root) {
    const S = PL.smartsplit, E = PL.el, t = PL.t;
    let file = null, bytes = null, parts = null, mode = 'bookmarks', ac = null;
    const dz = PL.dropZone(fs => { file = fs.find(PL.isPdf); if (!file) return; parts = null; out.innerHTML = ''; list.innerHTML = ''; log.set(''); PL.readArrayBuffer(file).then(b => { bytes = new Uint8Array(b); go.disabled = false; }); }, '.pdf,application/pdf', false);
    root.appendChild(dz);
    const MODES = ['bookmarks', 'blank', 'qr', 'size', 'every'];
    const chips = E('div', 'chips'); chips.setAttribute('role', 'radiogroup');
    MODES.forEach(m => { const b = E('button', 'chip', t('ss_' + m)); b.type = 'button'; b.dataset.m = m; b.setAttribute('role', 'radio'); b.onclick = () => setMode(m); chips.appendChild(b); });
    root.appendChild(chips); const hint = E('div', 'note'); root.appendChild(hint);
    const ctl = E('div', 'ctl');
    ctl.innerHTML = '<div class="field" id="ss_lv"><label for="ss_level">' + t('ss_level') + '</label><select id="ss_level"><option value="1">1</option><option value="2">2</option></select></div>' +
      '<div class="field" id="ss_mb"><label for="ss_mbv">' + t('ss_mb') + '</label><input id="ss_mbv" type="number" min="0.1" step="0.1" value="5"></div>' +
      '<div class="field" id="ss_n"><label for="ss_nv">' + t('ss_n') + '</label><input id="ss_nv" type="number" min="1" value="10"></div>';
    root.appendChild(ctl); const $ = id => root.querySelector('#' + id);
    const act = E('div', 'actions'); const go = E('button', 'btn', t('ss_find')); go.disabled = true; const dlz = E('button', 'btn ghost', t('ss_zip')); dlz.style.display = 'none'; act.append(go, dlz); root.appendChild(act);
    const log = PL.logger(root), list = E('div'), out = E('div', 'out'); root.append(list, out);
    function setMode(m) { mode = m; chips.querySelectorAll('.chip').forEach(b => { const on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); hint.textContent = t('ss_h_' + m); $('ss_lv').style.display = m === 'bookmarks' ? '' : 'none'; $('ss_mb').style.display = m === 'size' ? '' : 'none'; $('ss_n').style.display = m === 'every' ? '' : 'none'; parts = null; list.innerHTML = ''; out.innerHTML = ''; dlz.style.display = 'none'; }
    const rng = p => { const a = p.pages[0] + 1, b = p.pages[p.pages.length - 1] + 1; return p.pages.length === b - a + 1 ? (a === b ? '' + a : a + '–' + b) : p.pages.map(x => x + 1).join(', '); };
    function show() {
      list.innerHTML = ''; const tbl = E('table', 'tbl'); tbl.innerHTML = '<tr><th>#</th><th>' + t('ss_name') + '</th><th>' + t('ss_pages') + '</th><th></th></tr>';
      parts.forEach((p, i) => { const tr = E('tr'); const a = E('td', null, String(i + 1)); const b = E('td'); const inp = E('input'); inp.type = 'text'; inp.value = p.name; inp.style.cssText = 'width:100%;min-width:90px'; inp.setAttribute('aria-label', t('ss_name')); inp.oninput = () => { p.name = S.safeName(inp.value); }; b.appendChild(inp);
        const c = E('td', 'num'); c.textContent = rng(p) + ' (' + p.pages.length + ')'; const d = E('td'); if (p.bytes) d.textContent = PL.fmtBytes(p.bytes.length); if (p.over) d.innerHTML = '<span class="pill-warn">' + t('ss_over') + '</span>'; tr.append(a, b, c, d); tbl.appendChild(tr); });
      list.appendChild(tbl); dlz.style.display = ''; dlz.disabled = false;
    }
    go.onclick = async () => {
      if (!bytes) return; go.disabled = true; out.innerHTML = ''; parts = null; list.innerHTML = ''; dlz.style.display = 'none';
      ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
      try { parts = await S.plan(bytes, mode, { level: $('ss_level').value, mb: $('ss_mbv').value, n: $('ss_nv').value }, { signal: ac.signal, progress: (f, m) => log.set(m) }); show(); log.set('Done — ' + t('ss_found', { n: parts.length }), 'ok'); }
      catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    };
    dlz.onclick = async () => {
      dlz.disabled = true; out.innerHTML = '';
      try {
        const res = await S.build(bytes, parts, { progress: (f, m) => log.set('Building — ' + m) }), files = {}, used = new Set(), stem = file.name.replace(/\.pdf$/i, '');
        res.forEach(r => { let n = S.safeName(r.name), k = n, i = 2; while (used.has(k.toLowerCase())) k = n + '-' + i++; used.add(k.toLowerCase()); files[stem + ' - ' + k + '.pdf'] = r.bytes; });
        out.appendChild(PL.download(fflate.zipSync(files, { level: 0 }), stem + '-parts.zip', 'application/zip'));
        if (res.length <= 6) res.forEach(r => out.appendChild(PL.download(r.bytes, stem + ' - ' + S.safeName(r.name) + '.pdf')));
        log.set('Done — ' + t('ss_found', { n: res.length }), 'ok');
      } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); }
      dlz.disabled = false;
    };
    setMode('bookmarks');
  });
})(window.PaperLab);
