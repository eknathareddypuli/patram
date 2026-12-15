/* Patram — print layout: N-up, booklet, poster tiles, trim / crop margins. Units: PDF points (1 mm = 2.8346 pt). */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const P = PL.printlayout = {};
  const MM = 72 / 25.4;
  P.SIZES = { a4: [595.28, 841.89], letter: [612, 792], a3: [841.89, 1190.55], legal: [612, 1008] };
  const lib = () => window.PDFLib;
  async function open(bytes) { return lib().PDFDocument.load(bytes, { updateMetadata: false }); }
  const sheetSize = (key, land) => { const s = P.SIZES[key] || P.SIZES.a4; return land ? [s[1], s[0]] : [s[0], s[1]]; };
  const rgb = (r, g, b) => lib().rgb(r, g, b);

  /* n-up: n ∈ 2,4,6,8,9,16 */
  const GRID = { 2: [2, 1, true], 4: [2, 2, false], 6: [3, 2, true], 8: [4, 2, true], 9: [3, 3, false], 16: [4, 4, false] };
  P.nup = async function (bytes, o, ctx) {
    const src = await open(bytes), out = await lib().PDFDocument.create(), [cols, rows, land] = GRID[o.n] || GRID[4];
    const [W, H] = sheetSize(o.size, land), m = (o.margin == null ? 10 : o.margin) * MM, gap = (o.gap == null ? 4 : o.gap) * MM;
    const cw = (W - 2 * m - gap * (cols - 1)) / cols, ch = (H - 2 * m - gap * (rows - 1)) / rows, N = src.getPageCount();
    const emb = await out.embedPages(src.getPages());
    for (let s = 0; s < N; s += cols * rows) {
      PL.abortIf(ctx); if (ctx && ctx.progress) ctx.progress(s / N, (s + 1) + ' / ' + N);
      const pg = out.addPage([W, H]);
      for (let k = 0; k < cols * rows && s + k < N; k++) {
        const e = emb[s + k], sc = Math.min(cw / e.width, ch / e.height), c = k % cols, r = Math.floor(k / cols);
        const x = m + c * (cw + gap) + (cw - e.width * sc) / 2, y = H - m - r * (ch + gap) - ch + (ch - e.height * sc) / 2;
        pg.drawPage(e, { x, y, xScale: sc, yScale: sc });
        if (o.border) pg.drawRectangle({ x, y, width: e.width * sc, height: e.height * sc, borderColor: rgb(0.55, 0.55, 0.55), borderWidth: 0.5 });
      }
    }
    return { bytes: await out.save({ useObjectStreams: true }), pages: Math.ceil(N / (cols * rows)) };
  };

  /* booklet: landscape sheets, 2 pages per side, print double-sided "flip on short edge", fold in half */
  P.booklet = async function (bytes, o, ctx) {
    const src = await open(bytes), out = await lib().PDFDocument.create(), N0 = src.getPageCount(), N = Math.ceil(N0 / 4) * 4;
    const [W, H] = sheetSize(o.size, true), emb = await out.embedPages(src.getPages());
    const draw = (pg, idx, left) => {
      if (idx >= N0) return; const e = emb[idx], cw = W / 2, sc = Math.min((cw - 12) / e.width, (H - 12) / e.height);
      pg.drawPage(e, { x: (left ? 0 : cw) + (cw - e.width * sc) / 2, y: (H - e.height * sc) / 2, xScale: sc, yScale: sc });
    };
    for (let j = 0; j < N / 4; j++) {
      PL.abortIf(ctx);
      const f = out.addPage([W, H]), b = out.addPage([W, H]);
      draw(f, N - 1 - 2 * j, true); draw(f, 2 * j, false); draw(b, 2 * j + 1, true); draw(b, N - 2 - 2 * j, false);
      f.drawLine({ start: { x: W / 2, y: 0 }, end: { x: W / 2, y: 6 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
    }
    return { bytes: await out.save({ useObjectStreams: true }), sheets: N / 4, padded: N - N0 };
  };

  /* poster: one source page → cols × rows sheets with overlap, tile labels and corner marks */
  P.poster = async function (bytes, o) {
    const src = await open(bytes), out = await lib().PDFDocument.create(), pi = Math.min(Math.max(0, (o.page || 1) - 1), src.getPageCount() - 1);
    const [e] = await out.embedPages([src.getPage(pi)]), cols = o.cols, rows = o.rows, ov = (o.overlap == null ? 10 : o.overlap) * MM;
    const land = o.land === 'auto' ? e.width > e.height : o.land === 'land'; const [sw, sh] = sheetSize(o.size, land);
    const Wd = cols * sw - (cols - 1) * ov, Hd = rows * sh - (rows - 1) * ov, sc = Math.min(Wd / e.width, Hd / e.height);
    const ox = (Wd - e.width * sc) / 2, oy = (Hd - e.height * sc) / 2, font = await out.embedFont(lib().StandardFonts.Helvetica);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const pg = out.addPage([sw, sh]), x0 = c * (sw - ov), y0 = (rows - 1 - r) * (sh - ov);
      pg.drawPage(e, { x: ox - x0, y: oy - y0, xScale: sc, yScale: sc });
      pg.drawText('row ' + (r + 1) + ' / col ' + (c + 1), { x: 6, y: 5, size: 7, font, color: rgb(0.45, 0.45, 0.45) });
      const t = 10, line = (a, b, cc, d) => pg.drawLine({ start: { x: a, y: b }, end: { x: cc, y: d }, thickness: 0.4, color: rgb(0.5, 0.5, 0.5) });
      [[0, 0], [sw, 0], [0, sh], [sw, sh]].forEach(([x, y]) => { line(x, y, x + (x ? -t : t), y); line(x, y, x, y + (y ? -t : t)); });
    }
    return { bytes: await out.save({ useObjectStreams: true }), sheets: cols * rows, posterMm: [Math.round(e.width * sc / MM), Math.round(e.height * sc / MM)] };
  };

  /* trim: auto (content bounds from a render) or manual margins in mm. Sets CropBox + MediaBox. */
  P.trim = async function (bytes, o, ctx) {
    const doc = await open(bytes), pages = doc.getPages(), pdf = await PL.openPdfjs(bytes), pad = (o.pad == null ? 4 : o.pad) * MM; let changed = 0;
    try {
      for (let i = 0; i < pages.length; i++) {
        PL.abortIf(ctx); if (ctx && ctx.progress) ctx.progress(i / pages.length, (i + 1) + ' / ' + pages.length);
        const pg = await pdf.getPage(i + 1), v = pg.getViewport({ scale: 1 }); let L = 0, T = 0, R = v.width, B = v.height;
        if (o.mode === 'manual') { const m = o.m; L = m.l * MM; T = m.t * MM; R = v.width - m.r * MM; B = v.height - m.b * MM; }
        else {
          const sc = Math.min(1, 900 / Math.max(v.width, v.height)), r = await PL.renderPage(pg, sc), cv = r.cv, g = cv.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, cv.width, cv.height).data;
          let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
          for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const k = (y * cv.width + x) * 4; if (d[k] < 240 || d[k + 1] < 240 || d[k + 2] < 240) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
          PL.freeCanvas(cv); if (x1 < 0) continue; L = Math.max(0, x0 / sc - pad); T = Math.max(0, y0 / sc - pad); R = Math.min(v.width, (x1 + 1) / sc + pad); B = Math.min(v.height, (y1 + 1) / sc + pad);
        }
        if (R - L < 20 || B - T < 20) continue;
        const a = v.convertToPdfPoint(L, T), b = v.convertToPdfPoint(R, B), x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
        pages[i].setCropBox(x, y, w, h); pages[i].setMediaBox(x, y, w, h); changed++;
      }
    } finally { try { pdf.destroy(); } catch (e) { /* */ } }
    return { bytes: await doc.save({ useObjectStreams: true }), changed };
  };
})(window.PaperLab);
