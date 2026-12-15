/* Patram — duplicate finder: identical files (SHA-256) and repeated / look-alike pages (text match + perceptual hash). */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const D = PL.dupes = {};
  const ham = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) { let x = a[i] ^ b[i]; while (x) { d += x & 1; x >>= 1; } } return d; };

  /* 17×16 difference hash of the rendered page (256 bits) + normalised text + blank flag */
  D.pages = async function (bytes, ctx) {
    const doc = await PL.openPdfjs(bytes), n = doc.numPages, out = [];
    try {
      for (let i = 1; i <= n; i++) {
        PL.abortIf(ctx); if (ctx && ctx.progress) ctx.progress(i / n, i + ' / ' + n);
        const pg = await doc.getPage(i), tc = await pg.getTextContent();
        const text = tc.items.map(it => it.str).join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
        const v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 160 / v0.width });
        const c = document.createElement('canvas'); c.width = Math.max(17, Math.round(v.width)); c.height = Math.max(16, Math.round(v.height));
        const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: v }).promise;
        let ink = 0; { const d = g.getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < d.length; k += 4) if (d[k] < 235 || d[k + 1] < 235 || d[k + 2] < 235) ink++; ink /= c.width * c.height; }
        const s = document.createElement('canvas'); s.width = 17; s.height = 16; const sg = s.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, 17, 16);
        const px = sg.getImageData(0, 0, 17, 16).data, bits = new Uint8Array(32);
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const a = px[(y * 17 + x) * 4], b = px[(y * 17 + x + 1) * 4]; if (a > b) bits[(y * 16 + x) >> 3] |= 1 << ((y * 16 + x) & 7); }
        PL.freeCanvas(c); PL.freeCanvas(s);
        out.push({ i: i - 1, text, hasText: text.length > 20, blank: ink < 0.0015, bits });
      }
    } finally { try { doc.destroy(); } catch (e) { /* */ } }
    return out;
  };

  /* → { groups: [[pageIdx, ...]], blanks: [pageIdx] }  (pages within one list) */
  D.group = function (ps) {
    const blanks = ps.filter(p => p.blank).map(p => p.i), rest = ps.filter(p => !p.blank), parent = rest.map((_, i) => i);
    const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
      const A = rest[a], B = rest[b]; let same;
      if (A.hasText && B.hasText) same = A.text === B.text && ham(A.bits, B.bits) <= 40;
      else if (!A.hasText && !B.hasText) same = ham(A.bits, B.bits) <= 10;
      else same = false;
      if (same) parent[find(b)] = find(a);
    }
    const m = new Map(); rest.forEach((p, i) => { const r = find(i); if (!m.has(r)) m.set(r, []); m.get(r).push(p.i); });
    return { groups: [...m.values()].filter(g => g.length > 1), blanks };
  };

  D.removePages = async function (bytes, remove) {
    const src = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false }), out = await PDFLib.PDFDocument.create(), rm = new Set(remove), keep = [];
    for (let i = 0; i < src.getPageCount(); i++) if (!rm.has(i)) keep.push(i);
    if (!keep.length) throw new Error('That would remove every page');
    (await out.copyPages(src, keep)).forEach(p => out.addPage(p)); return out.save({ useObjectStreams: true });
  };
})(window.PaperLab);
