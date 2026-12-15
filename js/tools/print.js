/* Patram tool: Print layout — N-up, booklet, poster tiles, trim / crop. */
(function (PL) {
  PL.register('print', function (root) {
    const P = PL.printlayout, E = PL.el, t = PL.t; let file = null, bytes = null, mode = 'nup', pages = 0;
    const dz = PL.dropZone(async fs => { file = fs.find(PL.isPdf); if (!file) return; bytes = new Uint8Array(await PL.readArrayBuffer(file)); try { const d = await PL.openPdfjs(bytes); pages = d.numPages; d.destroy(); } catch (e) { pages = 0; } go.disabled = false; out.innerHTML = ''; pv.innerHTML = ''; log.set(''); }, '.pdf,application/pdf', false); root.appendChild(dz);
    const MODES = ['nup', 'booklet', 'poster', 'trim']; const chips = E('div', 'chips'); chips.setAttribute('role', 'radiogroup');
    MODES.forEach(m => { const b = E('button', 'chip', t('pr_' + m)); b.type = 'button'; b.dataset.m = m; b.setAttribute('role', 'radio'); b.onclick = () => setMode(m); chips.appendChild(b); }); root.appendChild(chips);
    const hint = E('div', 'note'); root.appendChild(hint);
    const ctl = E('div', 'ctl'); const sizeSel = '<option value="a4">A4</option><option value="letter">Letter</option><option value="a3">A3</option><option value="legal">Legal</option>';
    ctl.innerHTML =
      '<div class="field" data-m="nup"><label for="pr_n">' + t('pr_per') + '</label><select id="pr_n"><option>2</option><option selected>4</option><option>6</option><option>8</option><option>9</option><option>16</option></select></div>' +
      '<div class="field" data-m="nup"><label for="pr_b">' + t('pr_border') + '</label><select id="pr_b"><option value="1">' + t('yes') + '</option><option value="">' + t('no') + '</option></select></div>' +
      '<div class="field" data-m="nup booklet poster"><label for="pr_s">' + t('pr_size') + '</label><select id="pr_s">' + sizeSel + '</select></div>' +
      '<div class="field" data-m="poster"><label for="pr_pg">' + t('pr_page') + '</label><input id="pr_pg" type="number" min="1" value="1"></div>' +
      '<div class="field" data-m="poster"><label for="pr_g">' + t('pr_grid') + '</label><select id="pr_g"><option value="2x2">2 × 2</option><option value="3x3">3 × 3</option><option value="2x3">2 × 3</option><option value="3x2">3 × 2</option><option value="4x4">4 × 4</option></select></div>' +
      '<div class="field" data-m="poster"><label for="pr_ov">' + t('pr_overlap') + '</label><input id="pr_ov" type="number" min="0" value="10"></div>' +
      '<div class="field" data-m="trim"><label for="pr_tm">' + t('pr_tmode') + '</label><select id="pr_tm"><option value="auto">' + t('pr_auto') + '</option><option value="manual">' + t('pr_manual') + '</option></select></div>' +
      '<div class="field" data-m="trim" data-t="auto"><label for="pr_pad">' + t('pr_pad') + '</label><input id="pr_pad" type="number" min="0" value="4"></div>' +
      ['l', 't', 'r', 'b'].map(k => '<div class="field" data-m="trim" data-t="manual"><label for="pr_m' + k + '">' + t('pr_m_' + k) + '</label><input id="pr_m' + k + '" type="number" min="0" value="0"></div>').join('');
    root.appendChild(ctl); const $ = id => root.querySelector('#' + id);
    function sync() { ctl.querySelectorAll('.field').forEach(f => { const ms = f.dataset.m.split(' '); let show = ms.indexOf(mode) >= 0; if (show && f.dataset.t) show = $('pr_tm').value === f.dataset.t; f.style.display = show ? '' : 'none'; }); }
    $('pr_tm').onchange = sync;
    function setMode(m) { mode = m; chips.querySelectorAll('.chip').forEach(b => { const on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); hint.textContent = t('pr_h_' + m); sync(); }
    const act = E('div', 'actions'); const go = E('button', 'btn', t('pr_go')); go.disabled = true; act.appendChild(go); root.appendChild(act);
    const log = PL.logger(root), pv = E('div', 'sheetpv'), out = E('div', 'out'); root.append(pv, out);
    go.onclick = async () => {
      go.disabled = true; out.innerHTML = ''; pv.innerHTML = ''; const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort(); const ctx = { signal: ac.signal, progress: (f, m) => log.set(m) }, stem = file.name.replace(/\.pdf$/i, '');
      try {
        let r, suffix, extra = '';
        if (mode === 'nup') { r = await P.nup(bytes, { n: +$('pr_n').value, size: $('pr_s').value, border: !!$('pr_b').value }, ctx); suffix = '-' + $('pr_n').value + 'up'; extra = t('pr_sheets', { n: r.pages }); }
        else if (mode === 'booklet') { r = await P.booklet(bytes, { size: $('pr_s').value }, ctx); suffix = '-booklet'; extra = t('pr_sheets', { n: r.sheets * 2 }) + (r.padded ? ' · ' + t('pr_padded', { n: r.padded }) : ''); }
        else if (mode === 'poster') { const [c, rr] = $('pr_g').value.split('x').map(Number); r = await P.poster(bytes, { page: +$('pr_pg').value || 1, cols: c, rows: rr, overlap: +$('pr_ov').value, size: $('pr_s').value, land: 'auto' }); suffix = '-poster'; extra = t('pr_sheets', { n: r.sheets }) + ' · ' + r.posterMm[0] + '×' + r.posterMm[1] + ' mm'; }
        else { const m = { l: +$('pr_ml').value || 0, t: +$('pr_mt').value || 0, r: +$('pr_mr').value || 0, b: +$('pr_mb').value || 0 }; r = await P.trim(bytes, { mode: $('pr_tm').value, pad: +$('pr_pad').value, m }, ctx); suffix = '-trimmed'; extra = t('pr_trimmed', { n: r.changed }); }
        out.appendChild(PL.download(r.bytes, stem + suffix + '.pdf')); log.set('Done — ' + extra, 'ok');
        const d = await PL.openPdfjs(r.bytes); const n = Math.min(d.numPages, 4);
        for (let i = 1; i <= n; i++) { const pg = await d.getPage(i), c = await PL.renderPage(pg, 0.35); c.cv.style.width = '100%'; pv.appendChild(c.cv); } try { d.destroy(); } catch (e) { /* */ }
      } catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    };
    setMode('nup');
  });
})(window.PaperLab);
