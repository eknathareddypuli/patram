/* Patram — Smart split: by bookmarks, blank pages, QR separator sheets, file size, or every N pages. */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const S = PL.smartsplit = {};
  const safe = s => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'part';
  S.safeName = safe;

  async function inkOf(doc, i, w) {
    const pg = await doc.getPage(i + 1), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: w / v0.width });
    const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(v.width)); c.height = Math.max(8, Math.round(v.height));
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: v }).promise; return { c, g };
  }
  S.isBlank = async function (doc, i) {
    const { c, g } = await inkOf(doc, i, 64); const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k] < 235 || d[k + 1] < 235 || d[k + 2] < 235) ink++;
    const r = ink / (c.width * c.height) < 0.0015; PL.freeCanvas(c); return r;
  };
  S.readQr = async function (doc, i) {
    if (!window.jsQR) throw new Error('The QR reader could not be loaded');
    const { c, g } = await inkOf(doc, i, 900); const im = g.getImageData(0, 0, c.width, c.height);
    let r = window.jsQR(im.data, c.width, c.height, { inversionAttempts: 'dontInvert' }); PL.freeCanvas(c); return r ? r.data : null;
  };

  const ranges = (starts, n) => { const s = [...new Set(starts)].filter(x => x >= 0 && x < n).sort((a, b) => a - b); if (!s.length || s[0] > 0) s.unshift(0); return s.map((a, k) => ({ from: a, to: (k + 1 < s.length ? s[k + 1] : n) - 1 })); };

  /* → [{ name, pages: [0-based], bytes? }]  — mode: bookmarks | blank | qr | size | every */
  S.plan = async function (bytes, mode, o, ctx) {
    o = o || {}; ctx = ctx || {}; const prog = ctx.progress || (() => {});
    const doc = await PL.openPdfjs(bytes), n = doc.numPages; let parts = [];
    try {
      if (mode === 'every') {
        const k = Math.max(1, parseInt(o.n, 10) || 1); for (let a = 0; a < n; a += k) parts.push({ pages: range(a, Math.min(n, a + k) - 1) });
      } else if (mode === 'bookmarks') {
        const ol = await doc.getOutline(); if (!ol || !ol.length) throw new Error('This PDF has no bookmarks');
        const lvl = Math.max(1, parseInt(o.level, 10) || 1); let list = ol, d = 1; while (d < lvl) { list = list.reduce((a, it) => a.concat(it.items || []), []); d++; }
        const st = [];
        for (const it of list) {
          let dest = it.dest; try { if (typeof dest === 'string') dest = await doc.getDestination(dest); if (Array.isArray(dest)) { const idx = typeof dest[0] === 'object' ? await doc.getPageIndex(dest[0]) : dest[0]; st.push({ i: idx, t: it.title }); } } catch (e) { /* unresolved destination */ }
        }
        if (!st.length) throw new Error('The bookmarks do not point to pages');
        st.sort((a, b) => a.i - b.i); const seen = new Set(), uniq = st.filter(x => !seen.has(x.i) && seen.add(x.i));
        const rg = ranges(uniq.map(x => x.i), n); parts = rg.map(r => { const t = uniq.find(x => x.i === r.from); return { pages: range(r.from, r.to), title: t ? t.t : 'Front matter' }; });
      } else if (mode === 'blank' || mode === 'qr') {
        const seps = new Set(), names = {};
        for (let i = 0; i < n; i++) {
          PL.abortIf(ctx); prog(i / n, (mode === 'qr' ? 'looking for QR codes ' : 'looking for blank pages ') + (i + 1) + ' / ' + n);
          if (mode === 'blank') { if (await S.isBlank(doc, i)) seps.add(i); }
          else { const q = await S.readQr(doc, i); if (q != null && (!o.prefix || q.indexOf(o.prefix) === 0)) { seps.add(i); names[i] = q; } }
        }
        let cur = [], lastSep = -1;
        const flush = () => { if (cur.length) parts.push({ pages: cur, title: names[lastSep] ? names[lastSep].replace(/^[^:]*:?\s*/, '').trim() || '' : '' }); cur = []; };
        for (let i = 0; i < n; i++) { if (seps.has(i)) { flush(); lastSep = i; } else cur.push(i); } flush();
        parts.sepCount = seps.size;
        if (!seps.size) throw new Error(mode === 'qr' ? 'No QR separator sheets found' : 'No blank pages found');
      } else if (mode === 'size') {
        parts = await bySize(bytes, n, Math.max(0.05, parseFloat(o.mb) || 5) * 1048576, ctx);
      }
    } finally { try { doc.destroy(); } catch (e) { /* */ } }
    parts.forEach((p, k) => { p.name = (mode === 'bookmarks' || mode === 'qr') && p.title && safe(p.title) !== 'part' ? safe(p.title) : 'part-' + String(k + 1).padStart(2, '0'); });
    return parts;
  };
  const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };

  async function make(src, pages) {
    const out = await PDFLib.PDFDocument.create(); const cp = await out.copyPages(src, pages); cp.forEach(p => out.addPage(p));
    return await out.save({ useObjectStreams: true });
  }
  async function bySize(bytes, n, limit, ctx) {
    const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
    const est = []; for (let i = 0; i < n; i++) { PL.abortIf(ctx); (ctx.progress || (() => {}))(i / n / 2, 'measuring pages ' + (i + 1) + ' / ' + n); est.push((await make(src, [i])).length); }
    const parts = []; let i = 0;
    while (i < n) {
      PL.abortIf(ctx); (ctx.progress || (() => {}))(0.5 + i / n / 2, 'building parts ' + (i + 1) + ' / ' + n);
      let pages = [i], bytesOut = await make(src, pages), j = i + 1, guard = 0;
      while (j < n && guard++ < 400) {
        const ratio = bytesOut.length / Math.max(1, pages.reduce((a, p) => a + est[p], 0));
        if (bytesOut.length + est[j] * ratio > limit * 0.985) break;
        const tryPages = pages.concat([j]), b = await make(src, tryPages);
        if (b.length > limit) break; pages = tryPages; bytesOut = b; j++;
      }
      parts.push({ pages, bytes: bytesOut, over: bytesOut.length > limit }); i = pages[pages.length - 1] + 1;
    }
    return parts;
  }

  S.build = async function (bytes, parts, ctx) {
    const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false }), out = [];
    for (let k = 0; k < parts.length; k++) { PL.abortIf(ctx); if (ctx && ctx.progress) ctx.progress(k / parts.length, (k + 1) + ' / ' + parts.length); out.push({ name: parts[k].name, bytes: parts[k].bytes || await make(src, parts[k].pages) }); }
    return out;
  };
})(window.PaperLab);
