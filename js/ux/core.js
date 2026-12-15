/* Patram — shared tool UX: file cards with thumbnails, result preview + size delta, "Send to" chaining,
   recent-results tray (memory only), before-you-send safety net, progress with ETA.
   Everything here wraps the existing helpers (PL.dropZone / PL.download / PL.logger), so every tool gets it. */
(function (PL) {
  const E = PL.el, MAXRECENT = 8, MAXBYTES = 250 * 1024 * 1024;
  const isPdfName = n => /\.pdf$/i.test(n || '');
  const isPdf = f => f && (f.type === 'application/pdf' || isPdfName(f.name));
  const isImg = f => f && (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name || ''));
  PL.isPdf = isPdf; PL.isImg = isImg;

  /* ---------- analysis of a PDF (used by file cards, smart drop, tools) ---------- */
  PL.analyze = async function (file, opts) {
    opts = opts || {};
    const info = { name: file.name, size: file.size, pages: null, encrypted: false, scanned: false, textChars: 0, error: null, w: 0, h: 0 };
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      info.bytes = bytes;
      const head = PL.sniff ? PL.sniff(bytes) : null;
      let doc;
      try { doc = await PL.openPdfjs(bytes); }
      catch (e) {
        if (e && (e.name === 'PasswordException' || /password/i.test(e.message || ''))) { info.encrypted = true; return info; }
        info.error = e; return info;
      }
      info.pages = doc.numPages;
      const n = Math.min(3, doc.numPages); let chars = 0, imgs = 0;
      for (let i = 1; i <= n; i++) {
        const pg = await doc.getPage(i);
        if (i === 1) { const v = pg.getViewport({ scale: 1 }); info.w = v.width; info.h = v.height; }
        const tc = await pg.getTextContent(); chars += tc.items.reduce((a, it) => a + (it.str || '').length, 0);
        if (opts.thumb && i === 1) info.thumb = await thumbOf(pg, opts.thumb);
      }
      info.textChars = chars; info.scanned = chars < 25 * n && doc.numPages > 0;
      try { doc.destroy(); } catch (e) { /* ignore */ }
    } catch (e) { info.error = e; }
    return info;
  };
  async function thumbOf(page, w) {
    const v0 = page.getViewport({ scale: 1 }), sc = (w * 2) / v0.width, v = page.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    c.className = 'th'; c.style.width = w + 'px'; c.style.height = Math.round(w * v.height / v.width) + 'px';
    return c;
  }
  PL.firstPageCanvas = async function (bytes, w) {
    const doc = await PL.openPdfjs(bytes); const pg = await doc.getPage(1); const c = await thumbOf(pg, w || 84); try { doc.destroy(); } catch (e) { /* */ } return c;
  };

  /* ---------- dropZone wrapper: remembers the inputs + shows file cards ---------- */
  const rawDrop = PL.dropZone;
  PL.lastIn = null;
  PL.dropZone = function (onFiles, accept, multi) {
    const d = rawDrop(onFiles, accept, multi);
    const inp = d.querySelector('input[type=file]');
    const run = files => { PL.lastIn = { files: files.slice(), tool: PL.currentTool, info: null }; showCards(d, files); onFiles(files); };
    // re-wire the two entry points so both file-picker and drag/drop go through run()
    inp.onchange = () => { if (inp.files.length) run([...inp.files]); };
    d.ondrop = e => { e.preventDefault(); d.classList.remove('drag'); if (e.dataTransfer.files.length) run([...e.dataTransfer.files]); };
    return d;
  };
  function showCards(drop, files) {
    let box = drop.nextElementSibling && drop.nextElementSibling.classList.contains('fileinfo') ? drop.nextElementSibling : null;
    if (!box) { box = E('div', 'fileinfo'); drop.after(box); }
    box.innerHTML = '';
    if (PL.currentTool === 'batch' || files.length > 8) {
      const tot = files.reduce((a, f) => a + f.size, 0);
      box.appendChild(E('div', 'fi', '<div class="meta"><b></b><span>' + PL.t('files_total', { n: files.length, s: PL.fmtBytes(tot) }) + '</span></div>'));
      box.firstChild.querySelector('b').textContent = PL.t('n_files', { n: files.length });
      return;
    }
    files.forEach(f => {
      const row = E('div', 'fi'); const meta = E('div', 'meta'); const b = E('b'); b.textContent = f.name;
      const sp = E('span'); sp.textContent = PL.fmtBytes(f.size);
      meta.append(b, sp); row.append(meta); box.appendChild(row);
      const big = PL.env && PL.env.mobile && f.size > 40 * 1048576;
      if (big) box.appendChild(E('div', 'bigwarn', PL.t('big_phone', { s: PL.fmtBytes(f.size) })));
      if (isImg(f)) {
        const im = E('img', 'th'); im.alt = ''; const u = URL.createObjectURL(f); im.src = u; im.onload = () => URL.revokeObjectURL(u); row.prepend(im);
      } else if (isPdf(f) && f.size < 150 * 1048576) {
        const ph = E('div'); ph.style.cssText = 'width:44px;height:58px;flex:none'; row.prepend(ph);
        PL.analyze(f, { thumb: 44 }).then(i => {
          if (i.thumb) { i.thumb.style.width = '44px'; ph.replaceWith(i.thumb); } else ph.remove();
          const tags = [];
          if (i.pages) tags.push(PL.t('n_pages', { n: i.pages }));
          if (i.encrypted) tags.push('<span class="tag warn">' + PL.t('tag_enc') + '</span>');
          else if (i.scanned && i.pages) tags.push('<span class="tag">' + PL.t('tag_scan') + '</span>');
          sp.innerHTML = PL.fmtBytes(f.size) + (i.pages ? ' · ' + PL.t('n_pages', { n: i.pages }) : '') + tags.slice(1).join('');
          if (PL.lastIn) PL.lastIn.info = i;
        }).catch(() => ph.remove());
      }
    });
  }

  /* ---------- progress bar + ETA (hooks the logger's "x / y" and "x%" messages) ---------- */
  const rawLogger = PL.logger;
  PL.logger = function (parent) {
    const base = rawLogger(parent);
    let bar = null, txt = null, t0 = 0, last = 0;
    const ensure = () => {
      if (bar) return;
      const l = parent.lastElementChild;                       // the .log div just appended
      bar = E('div', 'prog', '<i></i>'); txt = E('div', 'prog-t'); bar.hidden = true; txt.hidden = true;
      l.after(bar); bar.after(txt);
    };
    return {
      set(m, cls) {
        base.set(m, cls); ensure();
        const s = String(m); let f = null, mm;
        if ((mm = s.match(/(\d+(?:\.\d+)?)\s*%/))) f = parseFloat(mm[1]) / 100;
        else if ((mm = s.match(/(\d+)\s*(?:\/|of)\s*(\d+)/)) && +mm[2] > 1) f = +mm[1] / +mm[2];
        if (cls || f == null || f >= 1 || f < 0) { bar.hidden = true; txt.hidden = true; if (cls) { t0 = 0; } return; }
        if (!t0 || f < last) t0 = Date.now(); last = f;
        bar.hidden = false; bar.firstChild.style.width = Math.round(f * 100) + '%';
        const el = (Date.now() - t0) / 1000;
        if (f > 0.04 && el > 1.5) { const left = Math.round(el / f * (1 - f)); txt.hidden = false; txt.textContent = Math.round(f * 100) + '% · ' + PL.t('eta', { s: left < 60 ? left + 's' : Math.round(left / 60) + ' min' }); }
        else { txt.hidden = false; txt.textContent = Math.round(f * 100) + '%'; }
      }
    };
  };

  /* ---------- recent results (RAM only; gone when the tab closes) ---------- */
  PL.recent = [];
  function addRecent(r) {
    PL.recent.unshift(r);
    let tot = 0; PL.recent = PL.recent.filter((x, i) => { tot += x.size; return i < MAXRECENT && tot <= MAXBYTES; });
    renderTray();
  }
  const SENDTO = ['compress', 'split', 'merge', 'secure', 'searchable', 'office', 'watermark', 'numbers', 'organize', 'rotate', 'inspect', 'meta', 'print', 'reader'];
  PL.sendTo = function (id, rec) {
    const f = new File([rec.bytes], rec.name, { type: 'application/pdf' });
    PL.handoff = { files: [f], from: PL.currentTool };
    PL.openToolById(id);
  };
  PL.applyHandoff = function (root) {
    const h = PL.handoff; PL.handoff = null; if (!h) return;
    setTimeout(() => {
      const inp = root.querySelector('.drop input[type=file]'); if (!inp) return;
      try { const dt = new DataTransfer(); h.files.forEach(f => dt.items.add(f)); inp.files = dt.files; inp.dispatchEvent(new Event('change')); } catch (e) { console.warn('handoff failed', e); }
    }, 30);
  };
  function toolList(excl) { return (PL.registry || []).filter(t => t.id && !t.soon && SENDTO.indexOf(t.id) >= 0 && t.id !== excl); }
  function sendMenu(rec, host, cur) {
    const w = E('div', 'sendto'); w.appendChild(E('span', 'lbl', PL.t('send_to')));
    const sel = E('select'); sel.setAttribute('aria-label', PL.t('send_to'));
    sel.appendChild(new Option('…', ''));
    toolList(cur).forEach(t => sel.appendChild(new Option(PL.tr(t.t), t.id)));
    sel.onchange = () => { if (sel.value) PL.sendTo(sel.value, rec); };
    w.appendChild(sel); host.appendChild(w);
  }

  /* ---------- PL.download wrapper ---------- */
  const rawDownload = PL.download;
  const CHECK_TOOLS = { compress: 1, searchable: 1, repair: 1, rotate: 1, numbers: 1, watermark: 1, secure: 1, meta: 1, inspect: 1, forms: 1, rename: 0 };
  PL.download = function (bytes, name, type) {
    const a = rawDownload(bytes, name, type);
    const isPdfOut = (!type || type === 'application/pdf') && /\.pdf$/i.test(name);
    if (!isPdfOut) return a;
    let u8 = bytes instanceof Blob ? null : (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    const blob = bytes instanceof Blob ? bytes : null;
    const tool = PL.currentTool, inFiles = PL.lastIn && PL.lastIn.files || [];
    setTimeout(async () => {
      if (!a.isConnected || a.dataset.dec) return; a.dataset.dec = '1';
      try {
        if (!u8) u8 = new Uint8Array(await blob.arrayBuffer());
        const rec = { name, bytes: u8, size: u8.length, t: Date.now(), tool };
        addRecent(rec);
        const wrap = E('div', 'dlwrap');
        const pv = E('div', 'pv'); const main = E('div', 'main');
        a.after(wrap); wrap.append(pv, main);
        // size delta
        const inSize = inFiles.length === 1 ? inFiles[0].size : 0;
        if (inSize > 0 && tool !== 'merge') {
          const pct = Math.round((u8.length - inSize) / inSize * 100);
          main.appendChild(E('div', 'delta', PL.fmtBytes(inSize) + ' → <b class="' + (pct < 0 ? 'good' : pct > 0 ? 'bad' : '') + '">' + PL.fmtBytes(u8.length) + '</b> (' + (pct > 0 ? '+' : '') + pct + '%)'));
        } else main.appendChild(E('div', 'delta', PL.fmtBytes(u8.length)));
        const safety = E('div', 'safety'); main.appendChild(safety);
        sendMenu(rec, main, tool);
        try { const c = await PL.firstPageCanvas(u8, 84); pv.appendChild(c); } catch (e) { pv.remove(); }
        if (isFinite(inSize)) runSafety(u8, inFiles, tool, inSize, safety);
      } catch (e) { console.warn('result decorate', e); }
    }, 0);
    return a;
  };

  /* ---------- before-you-send safety net ---------- */
  async function runSafety(u8, inFiles, tool, inSize, host) {
    const items = [];
    try {
      const doc = await PL.openPdfjs(u8);
      const np = doc.numPages;
      // blank pages (sampled at tiny scale; capped for speed)
      let blanks = [], tiny = 0;
      const lim = Math.min(np, 40);
      for (let i = 1; i <= lim; i++) {
        const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), sc = 64 / v0.width, v = pg.getViewport({ scale: sc });
        const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(v.width)); c.height = Math.max(8, Math.round(v.height));
        const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: v }).promise;
        const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0;
        for (let k = 0; k < d.length; k += 4) if (d[k] < 235 || d[k + 1] < 235 || d[k + 2] < 235) ink++;
        if (ink / (c.width * c.height) < 0.0015) blanks.push(i);
        PL.freeCanvas && PL.freeCanvas(c);
      }
      // page-count mismatch vs input for tools that must keep every page
      let inInfo = PL.lastIn && PL.lastIn.info;
      if (CHECK_TOOLS[tool] && inFiles.length === 1 && inInfo && inInfo.pages && inInfo.pages !== np)
        items.push(['bad', PL.t('sf_pages', { a: inInfo.pages, b: np })]);
      if (blanks.length) items.push(['bad', PL.t('sf_blank', { n: blanks.length, p: blanks.slice(0, 8).join(', ') + (blanks.length > 8 ? '…' : '') })]);
      // heavy shrink / text lost (compress)
      if (tool === 'compress' && inSize > 0) {
        const pct = (inSize - u8.length) / inSize;
        if (pct > 0.85) items.push(['bad', PL.t('sf_tiny')]);
        if (inInfo && inInfo.textChars > 200) {
          let out = 0; for (let i = 1; i <= Math.min(3, np); i++) { const tc = await (await doc.getPage(i)).getTextContent(); out += tc.items.reduce((s, it) => s + (it.str || '').length, 0); }
          if (out < inInfo.textChars * 0.2) items.push(['bad', PL.t('sf_text')]);
        }
      }
      if (np > lim) items.push(['ok', PL.t('sf_sampled', { n: lim })]);
      try { doc.destroy(); } catch (e) { /* */ }
    } catch (e) {
      if (e && (e.name === 'PasswordException' || /password/i.test(e.message || ''))) items.push(['ok', PL.t('sf_enc')]);
      else items.push(['bad', PL.t('sf_open')]);
    }
    if (!items.some(x => x[0] === 'bad')) items.unshift(['ok', PL.t('sf_ok')]);
    items.forEach(([k, m]) => host.appendChild(E('div', k === 'ok' ? 'ok' : '', m)));
  }

  /* ---------- learning corner: one short explainer per tool (collapsed under the caution) ---------- */
  PL.learn = function (id) {
    const en = (PL.i18nData && PL.i18nData.en) || {}; if (!en['learn_' + id]) return null;
    const d = E('details', 'learn'); const s = E('summary'); s.textContent = 'ⓘ ' + PL.t('learn_h'); const p = E('p'); p.textContent = PL.t('learn_' + id); d.append(s, p); return d;
  };

  /* ---------- recent-results tray ---------- */
  let tray = null;
  function renderTray() {
    if (!tray) {
      tray = E('div', 'tray'); tray.hidden = true;
      tray.innerHTML = '<div class="tray-list"></div><button class="tbtn tray-btn" type="button"></button>';
      document.body.appendChild(tray);
      tray.querySelector('.tray-btn').onclick = () => tray.classList.toggle('open');
    }
    tray.hidden = !PL.recent.length;
    tray.querySelector('.tray-btn').textContent = '🗂 ' + PL.t('recent') + ' (' + PL.recent.length + ')';
    const list = tray.querySelector('.tray-list'); list.innerHTML = '';
    PL.recent.forEach(r => {
      const it = E('div', 'tray-it'); const n = E('span', 'n'); n.textContent = r.name; const sm = E('small'); sm.textContent = PL.fmtBytes(r.size);
      const dl = E('a', 'btn ghost sm', PL.t('dl')); dl.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })); dl.download = r.name; dl.style.textDecoration = 'none';
      const sel = E('select'); sel.setAttribute('aria-label', PL.t('send_to')); sel.appendChild(new Option(PL.t('send_to') + '…', ''));
      toolList().forEach(t => sel.appendChild(new Option(PL.tr(t.t), t.id)));
      sel.onchange = () => { if (sel.value) { tray.classList.remove('open'); PL.sendTo(sel.value, r); } };
      it.append(n, sm, sel, dl); list.appendChild(it);
    });
  }
  PL.recentClear = () => { PL.recent = []; renderTray(); };
})(window.PaperLab);
