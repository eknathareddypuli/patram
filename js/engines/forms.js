/* Patram — Form & exam sizes. Photo / signature / ID image to an exact size limit (and optional pixel size),
   passport 35×45 mm, and PDFs to a size cap. All local.
   The presets are TYPICAL values only — every exam, bank and portal publishes its own limits. Always check the notification. */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const F = PL.forms = {};
  const KB = 1024;

  /* kind → presets. kb: max size; w/h: pixels (0 = keep shape); min: optional minimum KB. Labels say "typical". */
  F.KINDS = [
    { id: 'photo', label: 'Photo', presets: [
      { id: 'p20', t: 'Photo ≤ 20 KB', kb: 20, w: 100, h: 120 }, { id: 'p50', t: 'Photo ≤ 50 KB', kb: 50, w: 200, h: 230 },
      { id: 'p100', t: 'Photo ≤ 100 KB', kb: 100, w: 413, h: 531 }, { id: 'p200', t: 'Photo ≤ 200 KB', kb: 200, w: 413, h: 531 } ] },
    { id: 'sign', label: 'Signature', presets: [
      { id: 's20', t: 'Signature ≤ 20 KB', kb: 20, w: 140, h: 60 }, { id: 's50', t: 'Signature ≤ 50 KB', kb: 50, w: 300, h: 120 },
      { id: 's100', t: 'Signature ≤ 100 KB', kb: 100, w: 400, h: 160 } ] },
    { id: 'doc', label: 'ID / document image', presets: [
      { id: 'd200', t: 'Document ≤ 200 KB', kb: 200, w: 0, h: 0 }, { id: 'd500', t: 'Document ≤ 500 KB', kb: 500, w: 0, h: 0 },
      { id: 'd1024', t: 'Document ≤ 1 MB', kb: 1024, w: 0, h: 0 } ] },
    { id: 'passport', label: 'Passport 35×45 mm', presets: [
      { id: 'pp300', t: '35×45 mm @ 300 dpi (413×531 px)', kb: 0, w: 413, h: 531 }, { id: 'pp600', t: '35×45 mm @ 600 dpi (827×1063 px)', kb: 0, w: 827, h: 1063 },
      { id: 'pp100k', t: '35×45 mm, ≤ 100 KB', kb: 100, w: 413, h: 531 } ] },
    { id: 'pdf', label: 'PDF size', presets: [
      { id: 'f100', t: 'PDF ≤ 100 KB', kb: 100 }, { id: 'f200', t: 'PDF ≤ 200 KB', kb: 200 }, { id: 'f500', t: 'PDF ≤ 500 KB', kb: 500 }, { id: 'f1024', t: 'PDF ≤ 1 MB', kb: 1024 } ] }
  ];

  F.loadImage = async function (file) {
    if (PL.isPdf(file)) {                                          // first page of a PDF (e.g. a scanned signature)
      const doc = await PL.openPdfjs(new Uint8Array(await file.arrayBuffer()));
      const pg = await doc.getPage(1); const r = await PL.renderPage(pg, 2.2); try { doc.destroy(); } catch (e) { /* */ } return r.cv;
    }
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => rej(new Error('This image could not be read')); im.src = u; });
    }
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, c = document.createElement('canvas');
    c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close(); return c;
  };

  const enc = async (cv, q) => new Uint8Array(await (await PL.canvasToBlob(cv, 'image/jpeg', q)).arrayBuffer());
  function resized(src, w, h, mode) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    const sr = src.width / src.height, dr = w / h;
    if (mode === 'crop') { let sw = src.width, sh = src.height, sx = 0, sy = 0; if (sr > dr) { sw = src.height * dr; sx = (src.width - sw) / 2; } else { sh = src.width / dr; sy = (src.height - sh) / 2; } g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); }
    else { let dw = w, dh = h; if (sr > dr) dh = w / sr; else dw = h * sr; g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh); }
    return c;
  }
  /* add a JPEG comment segment so a file can reach a required MINIMUM size without changing the picture */
  function padTo(bytes, minBytes) {
    if (bytes.length >= minBytes) return bytes;
    let need = minBytes - bytes.length; const parts = []; const out = [bytes.subarray(0, 2)];
    while (need > 0) { const len = Math.min(65533, Math.max(need - 4, 0)); if (len <= 0) { out.push(new Uint8Array([0xFF, 0xFE, 0x00, 0x02])); need -= 4; continue; } const seg = new Uint8Array(4 + len); seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (len + 2) >> 8; seg[3] = (len + 2) & 255; out.push(seg); need -= seg.length; }
    out.push(bytes.subarray(2)); const n = out.reduce((a, b) => a + b.length, 0), r = new Uint8Array(n); let o = 0; out.forEach(b => { r.set(b, o); o += b.length; }); return r;
  }

  /* o: {kb (max, 0 = none), minKb, w, h (0 = keep), fit: 'crop'|'fit'|'keep'} → {bytes, w, h, q, ok, note} */
  F.image = async function (src, o) {
    const max = o.kb > 0 ? Math.floor(o.kb * KB * 0.985) : 0;
    let w = o.w > 0 ? o.w : src.width, h = o.h > 0 ? o.h : src.height;
    if (!(o.w > 0) && !(o.h > 0) && Math.max(w, h) > 4000) { const f = 4000 / Math.max(w, h); w = Math.round(w * f); h = Math.round(h * f); }
    const fixed = o.w > 0 && o.h > 0;
    let scale = 1, best = null, tries = 0;
    for (;;) {
      const cw = Math.max(16, Math.round(w * scale)), ch = Math.max(16, Math.round(h * scale));
      const cv = fixed || scale < 1 || cw !== src.width ? resized(src, cw, ch, fixed ? (o.fit || 'crop') : 'fit') : resized(src, src.width, src.height, 'fit');
      let bytes, q = 0.92;
      if (!max) bytes = await enc(cv, 0.92);
      else {
        let lo = 0.1, hi = 0.95, got = null;
        bytes = await enc(cv, hi); if (bytes.length <= max) got = { bytes, q: hi };
        else { bytes = await enc(cv, lo); if (bytes.length <= max) { got = { bytes, q: lo };
          for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, b = await enc(cv, m); if (b.length <= max) { lo = m; got = { bytes: b, q: m }; } else hi = m; } } }
        if (got) { bytes = got.bytes; q = got.q; } else { bytes = await enc(cv, 0.1); q = 0.1; }
      }
      PL.freeCanvas(cv);
      best = { bytes, w: cw, h: ch, q, ok: !max || bytes.length <= max, shrunk: scale < 1 };
      if (best.ok || fixed && scale <= 0.5 || scale <= 0.2 || ++tries > 8) break;
      if (best.ok) break; scale *= 0.85;                            // quality alone cannot reach the limit → make the picture a little smaller
    }
    if (best.ok && o.minKb > 0) best.bytes = padTo(best.bytes, Math.ceil(o.minKb * KB));
    return best;
  };
})(window.PaperLab);
