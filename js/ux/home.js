/* Patram — home experience: tool search, command palette (Ctrl/⌘-K), "I want to…" intents, smart drop,
   keyboard chords, privacy proof box, theme toggle, PWA file/share entry points. */
(function (PL) {
  const E = PL.el, $ = (s, r) => (r || document).querySelector(s);
  const tools = () => (PL.registry || []).filter(t => t.id && !t.soon);
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const label = t => PL.tr(t.t);
  function score(t, q) {
    q = norm(q).trim(); if (!q) return 1;
    const hay = [norm(label(t)), norm(t.t), norm(PL.tr(t.d)), norm(t.d), norm(t.k || '')];
    let best = 0; const words = q.split(/\s+/);
    words.forEach(w => { let ws = 0; hay.forEach((h, i) => { if (h.indexOf(w) >= 0) ws = Math.max(ws, i < 2 ? (h.indexOf(w) === 0 ? 6 : 4) : 2); }); best += ws || -100; });
    return best;
  }
  const search = q => tools().map(t => [score(t, q), t]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]);

  /* ---------- theme toggle ---------- */
  const tb = $('#themeBtn');
  function paintTheme() { if (!tb || !window.PLtheme) return; const l = PLtheme.get() === 'light'; tb.textContent = l ? '☾' : '☀'; tb.setAttribute('aria-label', PL.t(l ? 'theme_dark' : 'theme_light')); tb.title = tb.getAttribute('aria-label'); }
  if (tb) { tb.onclick = () => { PLtheme.toggle(); paintTheme(); }; paintTheme(); }

  /* ---------- home block: search + intents + smart drop ---------- */
  const primary = $('#primary');
  const home = E('div', 'home-tools');
  home.innerHTML =
    '<div class="srch"><span class="si" aria-hidden="true">⌕</span><input id="toolSearch" type="search" autocomplete="off" aria-label="" placeholder=""><kbd class="hide-m">/</kbd></div>' +
    '<div class="intents" id="intents"></div>' +
    '<div class="smartdrop" id="smartDrop" tabindex="0" role="button"><div class="sd-h"><b></b><span></span></div><div class="sd-res" id="sdRes"></div><input type="file" id="sdFile" multiple hidden></div>';
  primary.parentNode.insertBefore(home, primary);
  const inp = $('#toolSearch');
  inp.placeholder = PL.t('search_ph'); inp.setAttribute('aria-label', PL.t('search_ph'));
  $('.sd-h b', home).textContent = PL.t('sd_title'); $('.sd-h span', home).textContent = PL.t('sd_sub');

  const noRes = E('div', 'nores', PL.t('no_match')); noRes.hidden = true; $('#grid').after(noRes);
  function filterGrid() {
    const q = inp.value, ids = new Set(q.trim() ? search(q).map(t => t.id) : tools().map(t => t.id));
    document.querySelectorAll('.card[data-id],.ptool[data-id]').forEach(c => c.classList.toggle('hide', !ids.has(c.dataset.id)));
    document.querySelectorAll('#grid .section').forEach(s => s.classList.toggle('hide', !s.querySelector('.card:not(.hide)')));
    primary.hidden = !!(q.trim() && !primary.querySelector('.ptool:not(.hide)'));
    noRes.hidden = !!(!q.trim() || ids.size);
  }
  inp.oninput = filterGrid;
  inp.onkeydown = e => { if (e.key === 'Enter') { const r = search(inp.value)[0]; if (r) { inp.value = ''; filterGrid(); PL.openToolById(r.id); } } else if (e.key === 'Escape') { inp.value = ''; filterGrid(); inp.blur(); } };

  /* intents */
  const INTENTS = [['int_small', 'compress'], ['int_join', 'merge'], ['int_pages', 'split'], ['int_ocr', 'searchable'], ['int_form', 'forms'], ['int_lock', 'secure'], ['int_clean', 'inspect'], ['int_word', 'office'], ['int_data', 'data'], ['int_scan', 'scan']];
  const iw = $('#intents'); iw.appendChild(E('span', 'lbl', PL.t('int_lbl')));
  INTENTS.forEach(([id, tool]) => { const b = E('button', 'chip', PL.t(id)); b.type = 'button'; b.onclick = () => PL.openToolById(tool); iw.appendChild(b); });

  /* ---------- smart drop ---------- */
  const sd = $('#smartDrop'), sdFile = $('#sdFile'), sdRes = $('#sdRes');
  sd.onclick = e => { if (e.target.closest('button,a')) return; sdFile.click(); };
  sd.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sdFile.click(); } };
  sdFile.onchange = () => { if (sdFile.files.length) smart([...sdFile.files]); sdFile.value = ''; };
  sd.ondragover = e => { e.preventDefault(); sd.classList.add('drag'); };
  sd.ondragleave = () => sd.classList.remove('drag');
  sd.ondrop = e => { e.preventDefault(); sd.classList.remove('drag'); if (e.dataTransfer.files.length) smart([...e.dataTransfer.files]); };
  function openWith(id, files) { PL.handoff = { files, from: 'home' }; PL.openToolById(id); }
  let shown = new Set();
  function sug(id, files, why) {
    if (shown.has(id)) return document.createDocumentFragment(); shown.add(id);
    const t = PL.registry.find(x => x.id === id); const b = E('button', 'chip', '');
    b.type = 'button'; b.textContent = PL.tr(t.t) + (why ? ' — ' + why : ''); b.title = PL.tr(t.d); b.onclick = () => openWith(id, files); return b;
  }
  PL.smartDrop = async function smart(files) {
    sdRes.innerHTML = ''; shown = new Set(); if (!files.length) return;
    const pdfs = files.filter(PL.isPdf), imgs = files.filter(PL.isImg), other = files.filter(f => !PL.isPdf(f) && !PL.isImg(f));
    const facts = E('div', 'sd-facts'), sugs = E('div', 'sd-sug'); sdRes.append(facts, sugs);
    const add = (txt, warn) => { const s = E('span', warn ? 'warn' : ''); s.textContent = txt; facts.appendChild(s); };
    const MB = 1048576;
    if (pdfs.length > 1) { add(PL.t('n_files', { n: pdfs.length })); sugs.appendChild(sug('merge', pdfs)); sugs.appendChild(sug('dupes', pdfs)); sugs.appendChild(sug('batch', pdfs)); sugs.appendChild(sug('rename', pdfs)); }
    if (pdfs.length === 1) {
      const f = pdfs[0]; add(f.name + ' · ' + PL.fmtBytes(f.size)); const note = E('span'); note.textContent = PL.t('sd_reading'); facts.appendChild(note);
      const i = await PL.analyze(f, {}); note.remove();
      if (i.error) { add(PL.t('sd_broken'), true); sugs.appendChild(sug('repair', [f])); return; }
      if (i.encrypted) { add(PL.t('tag_enc'), true); sugs.appendChild(sug('secure', [f], PL.t('why_unlock'))); return; }
      add(PL.t('n_pages', { n: i.pages }));
      if (i.scanned) { add(PL.t('tag_scan')); sugs.appendChild(sug('searchable', [f], PL.t('why_scan'))); sugs.appendChild(sug('office', [f], PL.t('why_ocr_office'))); }
      else add(PL.t('tag_text'));
      if (f.size > 2 * MB) { add(PL.t('tag_large'), f.size > 20 * MB); sugs.appendChild(sug('compress', [f], PL.t('why_email'))); }
      if (i.pages > 20) sugs.appendChild(sug('smartsplit', [f], PL.t('why_long')));
      sugs.appendChild(sug('inspect', [f], PL.t('why_share'))); sugs.appendChild(sug('split', [f])); sugs.appendChild(sug('office', [f]));
      if (!i.scanned) sugs.appendChild(sug('data', [f], PL.t('why_data')));
    } else if (imgs.length && !pdfs.length) {
      add(PL.t('n_images', { n: imgs.length })); sugs.appendChild(sug('img2pdf', imgs)); sugs.appendChild(sug('forms', imgs, PL.t('why_form'))); sugs.appendChild(sug('searchable', imgs, PL.t('why_ocr_img')));
    }
    if (other.length) {
      add(PL.t('sd_other', { n: other.length }), true);
      if (other.some(f => /\.(epub|cbz)$/i.test(f.name))) sugs.appendChild(sug('books', other.filter(f => /\.(epub|cbz)$/i.test(f.name))));
    }
  };
  const smart = PL.smartDrop;

  /* ---------- command palette ---------- */
  const pal = E('div', 'pal'); pal.setAttribute('role', 'dialog'); pal.setAttribute('aria-modal', 'true');
  pal.innerHTML = '<div class="pal-box"><input type="text" id="palIn" autocomplete="off" spellcheck="false"><div class="pal-list" id="palList" role="listbox"></div><div class="pal-foot"><span>↑↓ ' + '</span><span>↵</span><span>esc</span><span id="palHint"></span></div></div>';
  document.body.appendChild(pal);
  const pin = $('#palIn', pal), plist = $('#palList', pal); let sel = 0, items = [];
  pin.placeholder = PL.t('pal_ph'); pin.setAttribute('aria-label', PL.t('pal_ph'));
  $('#palHint', pal).textContent = PL.t('pal_hint');
  const CHORD = { c: 'compress', m: 'merge', s: 'split', o: 'searchable', p: 'secure', w: 'office', i: 'inspect', f: 'forms', d: 'data', r: 'rename', g: 'guided', b: 'batch', t: 'scan', n: 'numbers', x: 'extract', e: 'repair', v: 'compare', k: 'smartsplit', u: 'dupes', l: 'print', a: 'reader', h: 'help' };
  function actions() {
    const a = [];
    a.push({ ico: '◐', t: PL.t('theme_toggle'), run: () => { PLtheme.toggle(); paintTheme(); }, k: 'theme dark light mode' });
    a.push({ ico: '?', t: PL.t('kb_help'), run: showHelp, k: 'keyboard shortcuts help' });
    a.push({ ico: 'ⓘ', t: PL.t('help_page'), run: () => { location.href = 'help.html'; }, k: 'faq learn help offline' });
    a.push({ ico: '⚖', t: PL.t('lic_page'), run: () => { location.href = 'licenses.html'; }, k: 'licences licenses open source' });
    (PL.LANGS || []).forEach(([c, n]) => { if (c !== PL.lang) a.push({ ico: '文', t: PL.t('lang_label') + ': ' + n, run: () => { try { localStorage.setItem('pl-lang', c); } catch (e) { /* */ } location.reload(); }, k: 'language ' + c + ' ' + n }); });
    return a;
  }
  function paintPal() {
    const q = pin.value; items = [];
    const key = {}; Object.keys(CHORD).forEach(c => { key[CHORD[c]] = c; });
    search(q).forEach(t => items.push({ ico: t.ico, t: label(t), d: PL.tr(t.d), run: () => PL.openToolById(t.id), kb: key[t.id] ? 'g ' + key[t.id] : '' }));
    if (q.trim()) actions().filter(a => norm(a.t + ' ' + a.k).indexOf(norm(q.trim())) >= 0).forEach(a => items.push(a)); else actions().slice(0, 4).forEach(a => items.push(a));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    plist.innerHTML = '';
    if (!items.length) plist.appendChild(E('div', 'nores', PL.t('no_match')));
    items.forEach((it, i) => {
      const r = E('div', 'pal-it' + (i === sel ? ' sel' : '')); r.setAttribute('role', 'option');
      r.innerHTML = '<span class="ico"></span><span><b></b></span><small></small>';
      $('.ico', r).textContent = it.ico; $('b', r).textContent = it.t; $('small', r).textContent = it.kb || '';
      r.onclick = () => run(i); r.onmousemove = () => { if (sel !== i) { sel = i; mark(); } }; plist.appendChild(r);
    });
  }
  function mark() { [...plist.children].forEach((c, i) => c.classList.toggle('sel', i === sel)); const s = plist.children[sel]; if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' }); }
  function run(i) { const it = items[i]; if (!it) return; closePal(); setTimeout(() => it.run(), 0); }
  let prevFocus = null;
  function openPal() { prevFocus = document.activeElement; pal.classList.add('open'); pin.value = ''; sel = 0; paintPal(); pin.focus(); }
  function closePal() { pal.classList.remove('open'); if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* */ } } }
  PL.openPalette = openPal;
  pal.onclick = e => { if (e.target === pal) closePal(); };
  pin.oninput = () => { sel = 0; paintPal(); };
  pin.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); closePal(); }
  };

  /* ---------- keyboard help ---------- */
  const help = E('div', 'pal'); help.setAttribute('role', 'dialog'); help.setAttribute('aria-modal', 'true');
  function showHelp() {
    help.innerHTML = '<div class="pal-box help-box"><h3></h3><table></table><button class="btn ghost sm pal-close" type="button"></button></div>';
    $('h3', help).textContent = PL.t('kb_help');
    const rows = [['Ctrl / ⌘ + K', PL.t('kb_pal')], ['/', PL.t('kb_search')], ['?', PL.t('kb_help')], ['Esc', PL.t('kb_esc')], ['g  then  letter', PL.t('kb_chord')]];
    Object.keys(CHORD).forEach(c => { const t = PL.registry.find(x => x.id === CHORD[c]); if (t) rows.push(['g ' + c, label(t)]); });
    const tbl = $('table', help); rows.forEach(r => { const tr = E('tr'); const a = E('td'); a.innerHTML = '<kbd></kbd>'; a.firstChild.textContent = r[0]; const b = E('td'); b.textContent = r[1]; tr.append(a, b); tbl.appendChild(tr); });
    const cb = $('.pal-close', help); cb.textContent = PL.t('close'); cb.onclick = () => help.classList.remove('open');
    help.classList.add('open'); cb.focus();
  }
  help.onclick = e => { if (e.target === help) help.classList.remove('open'); };
  document.body.appendChild(help);

  let chord = 0;
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '', typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.classList.contains('open') ? closePal() : openPal(); return; }
    if (e.key === 'Escape' && help.classList.contains('open')) { help.classList.remove('open'); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (pal.classList.contains('open')) return;
    if (e.key === '/') { e.preventDefault(); const ws = $('#ws'); if (!ws.classList.contains('open')) { inp.focus(); inp.select(); } return; }
    if (e.key === '?') { e.preventDefault(); showHelp(); return; }
    if (chord && Date.now() - chord < 1500) {
      chord = 0; const id = CHORD[e.key.toLowerCase()];
      if (id === 'help') { location.href = 'help.html'; return; }
      if (id && PL.tools[id]) { e.preventDefault(); PL.openToolById(id); } return;
    }
    if (e.key === 'g') chord = Date.now();
  });

  /* ---------- privacy proof box ---------- */
  const proof = E('details', 'proof');
  proof.innerHTML = '<summary></summary><div class="pb"></div>';
  $('summary', proof).textContent = '🔒 ' + PL.t('proof_h');
  $('.pb', proof).innerHTML = PL.t('proof_b');
  $('#grid').after(proof);
  proof.before(noRes);

  /* ---------- hero button + brand ---------- */
  const start = $('#startBtn'); if (start) start.onclick = () => { sd.scrollIntoView({ behavior: 'smooth', block: 'center' }); sdFile.click(); };

  /* ---------- installed-app entry points: file handler + share target ---------- */
  if ('launchQueue' in window) {
    launchQueue.setConsumer(async p => { if (!p || !p.files || !p.files.length) return; const fs = await Promise.all(p.files.map(h => h.getFile())); smart(fs); sd.scrollIntoView({ block: 'center' }); });
  }
  (async function takeShared() {
    if (!/[?&]shared=1/.test(location.search) || !window.caches) return;
    try {
      const c = await caches.open('patram-share'); const keys = await c.keys(); const files = [];
      for (const k of keys) { const r = await c.match(k); const b = await r.blob(); files.push(new File([b], decodeURIComponent(k.url.split('/').pop()), { type: b.type })); await c.delete(k); }
      history.replaceState(null, '', location.pathname);
      if (files.length) { smart(files); sd.scrollIntoView({ block: 'center' }); }
    } catch (e) { /* ignore */ }
  })();

  filterGrid();
  if (PL.hashStart) PL.hashStart();
})(window.PaperLab);
