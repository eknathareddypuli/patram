/* Patram tool: Form & exam sizes — photo / signature / ID image to a size limit, passport 35×45 mm, PDF to a size cap. */
(function (PL) {
  PL.register('forms', function (root) {
    const F = PL.forms, E = PL.el, t = PL.t;
    let file = null, kind = F.KINDS[0], preset = null, srcCanvas = null, last = null;

    root.appendChild(E('div', 'note', t('forms_note')));
    const kinds = E('div', 'chips'); kinds.setAttribute('role', 'radiogroup');
    F.KINDS.forEach(k => { const b = E('button', 'chip', t('fk_' + k.id)); b.type = 'button'; b.dataset.k = k.id; b.setAttribute('role', 'radio'); b.onclick = () => setKind(k); kinds.appendChild(b); });
    root.appendChild(kinds);
    const presetBox = E('div', 'preset-grid'); root.appendChild(presetBox);

    const ctl = E('div', 'ctl');
    ctl.innerHTML =
      '<div class="field"><label for="fm_kb">' + t('fm_kb') + '</label><input id="fm_kb" type="number" min="0" inputmode="decimal"></div>' +
      '<div class="field" id="fm_minw"><label for="fm_min">' + t('fm_min') + '</label><input id="fm_min" type="number" min="0" inputmode="decimal" value="0"></div>' +
      '<div class="field" id="fm_ww"><label for="fm_w">' + t('fm_w') + '</label><input id="fm_w" type="number" min="0" inputmode="numeric"></div>' +
      '<div class="field" id="fm_hw"><label for="fm_h">' + t('fm_h') + '</label><input id="fm_h" type="number" min="0" inputmode="numeric"></div>' +
      '<div class="field" id="fm_fw"><label for="fm_fit">' + t('fm_fit') + '</label><select id="fm_fit"><option value="crop">' + t('fm_crop') + '</option><option value="fit">' + t('fm_pad') + '</option></select></div>';
    root.appendChild(ctl);
    const $ = id => root.querySelector('#' + id);

    const dz = PL.dropZone(fs => setFile(fs[0]), 'image/*,.pdf,application/pdf', false); root.appendChild(dz);
    const actions = E('div', 'actions'); const go = E('button', 'btn', t('fm_go')); go.disabled = true; actions.appendChild(go); root.appendChild(actions);
    const log = PL.logger(root), pv = E('div', 'pvbox'), out = E('div', 'out'); root.append(pv, out);

    function setKind(k) {
      kind = k; kinds.querySelectorAll('.chip').forEach(b => { const on = b.dataset.k === k.id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      presetBox.innerHTML = '';
      k.presets.forEach(p => { const b = E('button', 'preset'); b.type = 'button'; b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = p.t; b.lastChild.textContent = p.w ? p.w + '×' + p.h + ' px' : (k.id === 'pdf' ? t('fm_pdf') : t('fm_keep')); b.onclick = () => setPreset(p, b); presetBox.appendChild(b); });
      const isPdf = k.id === 'pdf'; ['fm_ww', 'fm_hw', 'fm_fw', 'fm_minw'].forEach(id => { $(id).style.display = isPdf ? 'none' : ''; });
      dz.querySelector('input').accept = isPdf ? '.pdf,application/pdf' : 'image/*,.pdf,application/pdf';
      setPreset(k.presets[0], presetBox.firstChild);
    }
    function setPreset(p, btn) {
      preset = p; presetBox.querySelectorAll('.preset').forEach(b => b.classList.toggle('on', b === btn));
      $('fm_kb').value = p.kb || 0; $('fm_min').value = 0; $('fm_w').value = p.w || 0; $('fm_h').value = p.h || 0; $('fm_fit').value = kind.id === 'sign' ? 'fit' : 'crop';
    }
    async function setFile(f) {
      if (!f) return; file = f; out.innerHTML = ''; pv.innerHTML = ''; log.set(''); srcCanvas = null; go.disabled = false;
      const want = kind.id === 'pdf';
      if (want && !PL.isPdf(f)) { log.set('Failed: ' + t('fm_need_pdf'), 'err'); go.disabled = true; return; }
      if (!want && PL.isPdf(f) === false && !PL.isImg(f)) { log.set('Failed: ' + t('fm_need_img'), 'err'); go.disabled = true; }
    }
    kinds.addEventListener('click', () => { if (file) setFile(file); });

    go.onclick = async () => {
      if (!file) return; go.disabled = true; out.innerHTML = ''; pv.innerHTML = '';
      try {
        const kb = parseFloat($('fm_kb').value) || 0;
        if (kind.id === 'pdf') {
          if (!PL.isPdf(file)) throw new Error(t('fm_need_pdf')); if (kb < 10) throw new Error(t('fm_kb_min'));
          log.set('Reading file…'); const buf = await PL.readArrayBuffer(file); const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
          const r = await PL.ops.compress.run(buf, { mode: 'custom', custom: String(kb), raster: true, gray: true, keep: true }, { signal: ac.signal, name: file.name, progress: (f, m) => log.set('Compressing — ' + Math.round(f * 100) + '%') });
          const ok = r.bytes.length <= kb * 1024; PL.busy = null; PL.cleanup = null;
          out.appendChild(PL.download(r.bytes, file.name.replace(/\.pdf$/i, '') + '-' + (kb >= 1024 ? Math.round(kb / 1024) + 'MB' : kb + 'KB') + '.pdf'));
          log.set(ok ? 'Done — ' + PL.fmtBytes(r.bytes.length) : t('fm_notreached', { s: PL.fmtBytes(r.bytes.length) }), ok ? 'ok' : 'err');
        } else {
          log.set('Reading file…'); srcCanvas = await F.loadImage(file);
          const o = { kb, minKb: parseFloat($('fm_min').value) || 0, w: parseInt($('fm_w').value, 10) || 0, h: parseInt($('fm_h').value, 10) || 0, fit: $('fm_fit').value };
          log.set('Resizing and encoding…'); const r = await F.image(srcCanvas, o); last = r;
          const name = file.name.replace(/\.[^.]*$/, '') + '-' + (kind.id === 'passport' ? '35x45' : kb ? kb + 'KB' : 'form') + '.jpg';
          const im = E('img'); im.alt = ''; const u = URL.createObjectURL(new Blob([r.bytes], { type: 'image/jpeg' })); im.src = u;
          const so = E('img'); so.alt = ''; so.src = PL.isImg(file) ? URL.createObjectURL(file) : srcCanvas.toDataURL('image/jpeg', 0.5);
          const f1 = E('figure'); f1.append(so, E('figcaption', null, t('before') + ' · ' + PL.fmtBytes(file.size)));
          const f2 = E('figure'); f2.append(im, E('figcaption', null, t('after') + ' · ' + r.w + '×' + r.h + ' px · ' + PL.fmtBytes(r.bytes.length))); pv.append(f1, f2);
          const a = PL.download(r.bytes, name, 'image/jpeg'); out.appendChild(a);
          const msg = r.ok ? 'Done — ' + PL.fmtBytes(r.bytes.length) + ' · ' + r.w + '×' + r.h + ' px' : t('fm_notreached', { s: PL.fmtBytes(r.bytes.length) });
          log.set(msg + (r.shrunk && o.w ? ' · ' + t('fm_shrunk') : ''), r.ok ? 'ok' : 'err');
        }
      } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); }
      go.disabled = false;
    };
    setKind(F.KINDS[0]);
  });
})(window.PaperLab);
