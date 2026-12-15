/* Patram tool: Check & clean — pre-share privacy scan with one-click clean, accessibility check, integrity report. */
(function (PL) {
  PL.register('inspect', function (root) {
    const I = PL.inspect, E = PL.el, t = PL.t;
    let file = null, bytes = null, rep = null, textChars = null;
    const dz = PL.dropZone(fs => load(fs.find(PL.isPdf) || fs[0]), '.pdf,application/pdf', false); root.appendChild(dz);
    const tabs = E('div', 'chips'); const TAB = ['privacy', 'access', 'integrity']; let tab = 'privacy';
    TAB.forEach(k => { const b = E('button', 'chip', t('ins_tab_' + k)); b.type = 'button'; b.dataset.k = k; b.onclick = () => { tab = k; paint(); }; tabs.appendChild(b); });
    root.appendChild(tabs);
    const body = E('div', 'ins-body'); root.appendChild(body); const log = PL.logger(root), out = E('div', 'out'); root.appendChild(out);
    body.appendChild(E('div', 'nores', t('ins_empty')));

    async function load(f) {
      if (!f) return; file = f; out.innerHTML = ''; log.set('Reading file…');
      try {
        bytes = new Uint8Array(await PL.readArrayBuffer(f)); rep = await I.scan(bytes); textChars = null;
        if (!rep.encrypted) { const a = await PL.analyze(f, {}); textChars = a.textChars; }
        log.set(''); paint();
      } catch (e) { rep = null; body.innerHTML = ''; log.set('Failed: ' + PL.friendlyError(e), 'err'); }
    }
    const row = (cls, a, b) => { const tr = E('tr'); const td1 = E('td'), td2 = E('td'); td1.innerHTML = '<span class="' + cls + '"></span>'; td1.firstChild.textContent = a; td2.textContent = b || ''; tr.append(td1, td2); return tr; };
    function paint() {
      tabs.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b.dataset.k === tab)); body.innerHTML = ''; out.innerHTML = '';
      if (!rep) { body.appendChild(E('div', 'nores', t('ins_empty'))); return; }
      if (rep.encrypted) { body.appendChild(E('div', 'note', t('ins_enc'))); const b = E('button', 'btn ghost sm', t('ins_goto_unlock')); b.onclick = () => { PL.sendTo ? PL.sendTo('secure', { bytes, name: file.name }) : PL.openToolById('secure'); }; body.appendChild(b); if (tab !== 'integrity') return; }
      ({ privacy, access, integrity })[tab]();
    }

    /* ---- privacy ---- */
    function privacy() {
      const fnd = I.findings(rep), tbl = E('table', 'tbl'); tbl.innerHTML = '<tr><th>' + t('ins_found') + '</th><th>' + t('ins_detail') + '</th></tr>';
      if (!fnd.length) tbl.appendChild(row('pill-ok', t('ins_clean_ok'), ''));
      fnd.forEach(f => tbl.appendChild(row('pill-warn', t('ins_f_' + f.id) + ' (' + f.n + ')', f.d || '')));
      body.appendChild(tbl);
      if (rep.fonts && rep.fonts.some(f => !f.embedded)) body.appendChild(E('div', 'note', t('ins_fonts_note')));
      const opts = [['meta', 'ins_o_meta', true], ['annots', 'ins_o_annots', rep.comments > 0], ['embedded', 'ins_o_embedded', rep.embedded.length > 0], ['js', 'ins_o_js', rep.jsCount > 0], ['forms', 'ins_o_forms', false], ['history', 'ins_o_history', rep.revisions > 1], ['raster', 'ins_o_raster', false]];
      const wrap = E('div', 'ctl'); const cb = {};
      opts.forEach(([id, key, on]) => { const f = E('div', 'field check'); const i = E('input'); i.type = 'checkbox'; i.id = 'ico_' + id; i.checked = on; const l = E('label', null, t(key)); l.htmlFor = i.id; f.append(i, l); wrap.appendChild(f); cb[id] = i; });
      body.appendChild(wrap); body.appendChild(E('div', 'note', t('ins_layers_note', { n: rep.layers || 0 })));
      const act = E('div', 'actions'); const go = E('button', 'btn', t('ins_clean')); act.appendChild(go); body.appendChild(act);
      go.onclick = async () => {
        go.disabled = true; out.innerHTML = '';
        try {
          const o = {}; Object.keys(cb).forEach(k => { o[k] = cb[k].checked; });
          log.set('Cleaning…'); const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
          const r = await I.clean(bytes, o, { signal: ac.signal, progress: (f, m) => log.set('Cleaning — ' + m) }); PL.busy = null; PL.cleanup = null;
          const d = r.done, parts = []; Object.keys(d).forEach(k => parts.push(t('ins_d_' + k, { n: d[k] })));
          out.appendChild(PL.download(r.bytes, file.name.replace(/\.pdf$/i, '') + '-clean.pdf'));
          log.set('Done — ' + (parts.join(' · ') || t('ins_nothing')), 'ok');
          const again = await I.scan(r.bytes); const left = I.findings(again);
          if (left.length) out.appendChild(E('div', 'note', t('ins_left') + ' ' + left.map(f => t('ins_f_' + f.id)).join(', ')));
        } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); }
        go.disabled = false;
      };
    }

    /* ---- accessibility ---- */
    function access() {
      const ch = I.access(rep, textChars), tbl = E('table', 'tbl'); tbl.innerHTML = '<tr><th>' + t('acc_check') + '</th><th>' + t('acc_result') + '</th></tr>';
      ch.forEach(c => { const tr = E('tr'); const a = E('td', null, t(c.id)); const b = E('td'); b.innerHTML = '<span class="' + (c.st === 'ok' ? 'pill-ok' : c.st === 'warn' ? 'pill-warn' : 'pill-bad') + '"></span>'; b.firstChild.textContent = t('ast_' + c.st) + (c.fix && c.st !== 'ok' ? ' · ' + t('acc_fixable') : ''); tr.append(a, b); tbl.appendChild(tr); });
      body.appendChild(tbl);
      const ctl = E('div', 'ctl'); ctl.innerHTML = '<div class="field"><label for="ac_lang">' + t('acc_lang') + '</label><select id="ac_lang"></select></div><div class="field grow"><label for="ac_title">' + t('acc_title') + '</label><input id="ac_title" type="text"></div><div class="field check"><input id="ac_dt" type="checkbox" checked><label for="ac_dt">' + t('acc_dt') + '</label></div>';
      body.appendChild(ctl);
      const sel = ctl.querySelector('#ac_lang'); [['', t('acc_keep')], ['en', 'English'], ['en-IN', 'English (India)'], ['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['mr', 'मराठी'], ['bn', 'বাংলা'], ['or', 'ଓଡ଼ିଆ'], ['pa', 'ਪੰਜਾਬੀ'], ['es', 'Español'], ['ru', 'Русский']].forEach(([v, n]) => sel.appendChild(new Option(n, v))); sel.value = rep.lang ? '' : (PL.lang === 'en' ? 'en' : PL.lang);
      ctl.querySelector('#ac_title').value = (rep.meta && rep.meta.Title) || file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
      body.appendChild(E('div', 'note', t('acc_limits')));
      const act = E('div', 'actions'); const go = E('button', 'btn', t('acc_fix')); act.appendChild(go); body.appendChild(act);
      go.onclick = async () => {
        go.disabled = true; out.innerHTML = '';
        try { const r = await I.fixAccess(bytes, { lang: sel.value, title: (rep.meta && rep.meta.Title) ? '' : ctl.querySelector('#ac_title').value.trim(), dtitle: ctl.querySelector('#ac_dt').checked }); out.appendChild(PL.download(r.bytes, file.name.replace(/\.pdf$/i, '') + '-access.pdf')); log.set('Done', 'ok'); }
        catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); } go.disabled = false;
      };
    }

    /* ---- integrity ---- */
    function integrity() {
      const tbl = E('table', 'tbl'); const add = (k, v) => { const tr = E('tr'); const a = E('td', null, t(k)); const b = E('td'); b.textContent = v; if (k === 'ig_sha') b.style.cssText = 'font-family:var(--mono);word-break:break-all;font-size:12px'; tr.append(a, b); tbl.appendChild(tr); };
      add('ig_size', PL.fmtBytes(rep.size) + ' (' + rep.size + ' B)'); add('ig_sha', rep.sha256); add('ig_ver', rep.version + (rep.linearized ? ' · linearized' : '')); add('ig_enc', rep.encrypted ? t('yes') : t('no'));
      if (!rep.encrypted) { add('ig_pages', String(rep.pages)); add('ig_fonts', rep.fonts.length ? rep.fonts.map(f => f.name + (f.embedded ? '' : ' ⚠ ' + t('ig_noemb'))).join(', ') : '—'); add('ig_rev', String(rep.revisions)); add('ig_obj', String(rep.objects)); add('ig_tag', rep.tagged ? t('yes') : t('no')); }
      body.appendChild(tbl);
      const act = E('div', 'actions'); const dl = E('button', 'btn', t('ig_save')), cp = E('button', 'btn ghost', t('ig_copy')); act.append(dl, cp); body.appendChild(act);
      const txt = () => I.reportText(file.name, rep);
      dl.onclick = () => { out.innerHTML = ''; out.appendChild(PL.download(new Blob([txt()], { type: 'text/plain' }), file.name.replace(/\.pdf$/i, '') + '-integrity.txt', 'text/plain')); };
      cp.onclick = async () => { try { await navigator.clipboard.writeText(rep.sha256); log.set('Done', 'ok'); } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); } };
      body.appendChild(E('div', 'note', t('ig_note')));
    }
    paint();
  });
})(window.PaperLab);
