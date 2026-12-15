/* Patram tool: Reader — dark-mode reading, listen with text-to-speech, phone-friendly reflow. */
(function (PL) {
  PL.register('reader', function (root) {
    const E = PL.el, t = PL.t; let doc = null, bytes = null, file = null, view = 'pages', cur = 1, speaking = false, reflowDone = false, obs = null;
    const dz = PL.dropZone(fs => open(fs.find(PL.isPdf)), '.pdf,application/pdf', false); root.appendChild(dz);
    const bar = E('div', 'ctl');
    bar.innerHTML =
      '<div class="field"><label for="rd_view">' + t('rd_view') + '</label><select id="rd_view"><option value="pages">' + t('rd_pages') + '</option><option value="reflow">' + t('rd_reflow') + '</option></select></div>' +
      '<div class="field"><label for="rd_dark">' + t('rd_theme') + '</label><select id="rd_dark"><option value="">' + t('rd_light') + '</option><option value="1">' + t('rd_dark') + '</option></select></div>' +
      '<div class="field" id="rd_fsw" style="display:none"><label for="rd_fs">' + t('rd_fs') + '</label><input id="rd_fs" type="range" min="14" max="30" value="18"></div>';
    root.appendChild(bar);
    const tts = E('div', 'ctl'); tts.innerHTML =
      '<div class="field"><label for="rd_lang">' + t('rd_lang') + '</label><select id="rd_lang"></select></div>' +
      '<div class="field grow"><label for="rd_voice">' + t('rd_voice') + '</label><select id="rd_voice"></select></div>' +
      '<div class="field"><label for="rd_rate">' + t('rd_rate') + '</label><input id="rd_rate" type="range" min="0.6" max="1.6" step="0.1" value="1"></div>';
    root.appendChild(tts); const $ = id => root.querySelector('#' + id);
    const acts = E('div', 'actions'); const play = E('button', 'btn', '▶ ' + t('rd_play')), stop = E('button', 'btn ghost', '■ ' + t('rd_stop')); const dlt = E('button', 'btn ghost', t('rd_save_txt')); acts.append(play, stop, dlt); root.appendChild(acts);
    const info = E('div', 'note'); info.hidden = true; root.appendChild(info); const log = PL.logger(root), out = E('div', 'out');
    const pagesBox = E('div', 'reader-view'), reflow = E('div', 'reflow'); reflow.hidden = true; root.append(pagesBox, reflow, out);

    const LANGS = [['en-IN', 'English (India)'], ['en-US', 'English'], ['hi-IN', 'हिन्दी'], ['te-IN', 'తెలుగు'], ['ta-IN', 'தமிழ்'], ['kn-IN', 'ಕನ್ನಡ'], ['ml-IN', 'മലയാളം'], ['mr-IN', 'मराठी'], ['bn-IN', 'বাংলা'], ['pa-IN', 'ਪੰਜਾਬੀ'], ['or-IN', 'ଓଡ଼ିଆ'], ['es-ES', 'Español'], ['ru-RU', 'Русский']];
    LANGS.forEach(([v, n]) => $('rd_lang').appendChild(new Option(n, v)));
    const UI = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', kn: 'kn-IN', ml: 'ml-IN', mr: 'mr-IN', bn: 'bn-IN', pa: 'pa-IN', or: 'or-IN', es: 'es-ES', ru: 'ru-RU' };
    $('rd_lang').value = UI[PL.lang] || 'en-IN';
    const synth = window.speechSynthesis;
    function voices() {
      const sel = $('rd_voice'), lg = $('rd_lang').value.split('-')[0]; sel.innerHTML = ''; if (!synth) { sel.appendChild(new Option(t('rd_novoice'), '')); play.disabled = true; return; }
      const all = synth.getVoices(), m = all.filter(v => v.lang.toLowerCase().replace('_', '-').startsWith(lg)); m.sort((a, b) => (b.lang.toLowerCase().indexOf($('rd_lang').value.toLowerCase()) === 0) - (a.lang.toLowerCase().indexOf($('rd_lang').value.toLowerCase()) === 0));
      m.forEach(v => sel.appendChild(new Option(v.name + ' (' + v.lang + ')', v.voiceURI)));
      if (!m.length) { sel.appendChild(new Option(t('rd_novoice'), '')); } info.hidden = !!m.length || !doc; info.textContent = m.length ? '' : t('rd_novoice_h');
    }
    $('rd_lang').onchange = voices; if (synth) { synth.onvoiceschanged = voices; } voices();

    async function open(f) {
      if (!f) return; stopSpeak(); file = f; out.innerHTML = ''; pagesBox.innerHTML = ''; reflow.innerHTML = ''; reflowDone = false; log.set('Reading file…');
      try {
        bytes = new Uint8Array(await PL.readArrayBuffer(f)); if (doc) { try { doc.destroy(); } catch (e) { /* */ } } doc = await PL.openPdfjs(bytes); cur = 1;
        const holders = []; if (obs) obs.disconnect();
        obs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && !en.target.dataset.done) { en.target.dataset.done = '1'; draw(en.target); } }), { root: pagesBox, rootMargin: '400px' });
        for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 }); const h = E('div'); h.dataset.p = i; h.style.cssText = 'aspect-ratio:' + v.width + '/' + v.height + ';width:min(100%,' + Math.round(v.width * 1.4) + 'px);margin:8px auto;background:#fff'; if (i > 60 && doc.numPages > 400) { /* lazy anyway */ } pagesBox.appendChild(h); obs.observe(h); holders.push(h); }
        log.set(t('n_pages', { n: doc.numPages })); info.hidden = true; voices();
        const first = await doc.getPage(1), tc = await first.getTextContent(); if (tc.items.length === 0) { info.hidden = false; info.textContent = t('rd_scan_h'); const b = E('button', 'btn sm', t('rd_goto_ocr')); b.onclick = () => PL.sendTo('searchable', { bytes, name: file.name }); info.appendChild(E('br')); info.appendChild(b); }
      } catch (e) { log.set('Failed: ' + PL.friendlyError(e), 'err'); }
    }
    async function draw(h) { try { const pg = await doc.getPage(+h.dataset.p), r = await PL.renderPage(pg, Math.min(2, Math.max(1.2, (pagesBox.clientWidth || 600) / pg.getViewport({ scale: 1 }).width * (window.devicePixelRatio > 1 ? 1.5 : 1)))); r.cv.style.width = '100%'; r.cv.style.height = 'auto'; h.innerHTML = ''; h.appendChild(r.cv); } catch (e) { /* page render failed */ } }
    const applyTheme = () => { const d = !!$('rd_dark').value; pagesBox.classList.toggle('dark', d); reflow.style.cssText = (d ? 'background:#111;color:#e5e7eb;' : '') + 'font-size:' + $('rd_fs').value + 'px'; };
    $('rd_dark').onchange = applyTheme; $('rd_fs').oninput = applyTheme;
    $('rd_view').onchange = async () => { view = $('rd_view').value; pagesBox.hidden = view !== 'pages'; reflow.hidden = view !== 'reflow'; $('rd_fsw').style.display = view === 'reflow' ? '' : 'none'; if (view === 'reflow' && doc && !reflowDone) await buildReflow(); applyTheme(); };
    async function pageText(i) { const pg = await doc.getPage(i), tc = await pg.getTextContent(); let s = '', lastY = null; tc.items.forEach(it => { if (lastY != null && Math.abs(it.transform[5] - lastY) > 2) s += '\n'; else if (s && !/\s$/.test(s)) s += ' '; s += it.str; lastY = it.transform[5]; }); return s; }
    async function buildReflow() {
      reflow.innerHTML = ''; log.set('Preparing reflow…'); const res = await PL.textdata.lines(bytes, 400);
      res.pages.forEach(pg => { let para = '', prevY = null, prevH = 12; const flush = () => { if (para.trim()) { const p = E('p'); p.textContent = para.trim(); reflow.appendChild(p); } para = ''; };
        pg.lines.forEach(l => { const h = (l.cells[0] && l.cells[0].h) || 12; if (prevY != null && (prevY - l.y) > prevH * 1.75) flush(); const tx = l.text; if (para && /-$/.test(para) && /^[a-z]/.test(tx)) para = para.slice(0, -1) + tx; else para += (para ? ' ' : '') + tx; prevY = l.y; prevH = h; }); flush(); });
      if (!reflow.children.length) reflow.appendChild(E('p', null, t('rd_notext'))); reflowDone = true; log.set('');
    }
    /* ---- speech ---- */
    let chunks = [], ci = 0, token = 0;
    function split(s) { const out = []; s.replace(/\s+/g, ' ').split(/(?<=[.!?।॥])\s+/).forEach(x => { while (x.length > 220) { let k = x.lastIndexOf(' ', 220); if (k < 60) k = 220; out.push(x.slice(0, k)); x = x.slice(k).trim(); } if (x) out.push(x); }); return out; }
    async function speak() {
      if (!doc || !synth) return; if (speaking) { synth.cancel(); }
      speaking = true; const my = ++token; play.textContent = '❚❚ ' + t('rd_pause'); let p = view === 'pages' ? Math.max(1, nearestPage()) : 1;
      try {
        for (; p <= doc.numPages && my === token; p++) {
          const txt = await pageText(p); chunks = split(txt); if (view === 'pages') { const h = pagesBox.querySelector('[data-p="' + p + '"]'); if (h) h.scrollIntoView({ block: 'nearest' }); }
          log.set(t('rd_reading', { p, n: doc.numPages }));
          for (ci = 0; ci < chunks.length && my === token; ci++) await new Promise(res => { const u = new SpeechSynthesisUtterance(chunks[ci]); const v = synth.getVoices().find(x => x.voiceURI === $('rd_voice').value); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = $('rd_lang').value; u.rate = +$('rd_rate').value; u.onend = res; u.onerror = res; synth.speak(u); });
        }
      } finally { if (my === token) { speaking = false; play.textContent = '▶ ' + t('rd_play'); log.set(''); } }
    }
    function nearestPage() { const hs = [...pagesBox.querySelectorAll('[data-p]')], top = pagesBox.getBoundingClientRect().top; let best = 1; for (const h of hs) { if (h.getBoundingClientRect().bottom > top + 20) { best = +h.dataset.p; break; } } return best; }
    function stopSpeak() { token++; if (synth) synth.cancel(); speaking = false; play.textContent = '▶ ' + t('rd_play'); }
    play.onclick = () => { if (!synth) return; if (speaking && !synth.paused) { synth.pause(); play.textContent = '▶ ' + t('rd_play'); } else if (synth.paused) { synth.resume(); play.textContent = '❚❚ ' + t('rd_pause'); } else speak(); };
    stop.onclick = stopSpeak;
    dlt.onclick = async () => { if (!doc) return; out.innerHTML = ''; let s = ''; for (let i = 1; i <= doc.numPages; i++) s += (await pageText(i)) + '\n\n'; out.appendChild(PL.download(new Blob([s], { type: 'text/plain' }), file.name.replace(/\.pdf$/i, '') + '.txt', 'text/plain')); };
    PL.cleanup = () => { stopSpeak(); if (obs) obs.disconnect(); if (doc) { try { doc.destroy(); } catch (e) { /* */ } } };
  });
})(window.PaperLab);
