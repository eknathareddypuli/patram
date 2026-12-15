/* Patram — Check & clean: privacy scan + one-click clean, accessibility check (+ the fixes that can honestly be automated),
   and an integrity report with SHA-256. Local only. */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const I = PL.inspect = {};
  const L = () => window.PDFLib;
  const STD14 = /^(Helvetica|Times|Courier|Symbol|ZapfDingbats|Arial(MT)?$)/;
  const MARKUP = ['Text', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'FreeText', 'Ink', 'Stamp', 'Caret', 'Line', 'Square', 'Circle', 'Polygon', 'PolyLine', 'Popup', 'FileAttachment', 'Sound', 'Movie', 'Redact'];

  /* ---------- SHA-256 (WebCrypto, with a small fallback for non-secure contexts) ---------- */
  const hex = u => Array.prototype.map.call(u, b => b.toString(16).padStart(2, '0')).join('');
  function sha256js(d) {
    const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const n = d.length, tot = ((n + 9 + 63) >> 6) << 6, m = new Uint8Array(tot); m.set(d); m[n] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(tot - 8, Math.floor(n / 0x20000000)); dv.setUint32(tot - 4, (n << 3) >>> 0);
    const w = new Uint32Array(64), rr = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < tot; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const a = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), b = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + a + w[i - 7] + b) | 0; }
      let [a, b, c, dd, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (dd + t1) | 0; dd = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += dd; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    const out = new Uint8Array(32), o2 = new DataView(out.buffer); for (let i = 0; i < 8; i++) o2.setUint32(i * 4, H[i]); return hex(out);
  }
  PL.sha256 = async function (u8) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) { try { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', u8))); } catch (e) { /* fall through */ } }
    return sha256js(u8);
  };
  I._sha256js = sha256js;

  /* ---------- helpers over pdf-lib's object model ---------- */
  function ctxOf(doc) {
    const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFRef, PDFStream, PDFBool } = L();
    const lk = o => { try { return o instanceof PDFRef ? doc.context.lookup(o) : o; } catch (e) { return undefined; } };
    const get = (d, k) => (d && d.get ? lk(d.get(PDFName.of(k))) : undefined);
    const nm = o => (o && o.asString ? o.asString().replace(/^\//, '') : '');
    const txt = o => { try { return o && o.decodeText ? o.decodeText() : (o && o.asString ? o.asString() : ''); } catch (e) { return ''; } };
    const arr = o => (o instanceof PDFArray ? o.asArray().map(lk) : []);
    return { lk, get, nm, txt, arr, PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFRef, PDFStream, PDFBool };
  }
  const latin = u => new TextDecoder('latin1').decode(u);
  async function load(bytes) { return L().PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); }

  function walkFields(h, doc, fn) {
    const af = h.get(doc.catalog, 'AcroForm'); if (!af) return; const seen = new Set();
    (function rec(list, depth) {
      if (depth > 12) return;
      h.arr(list).forEach(f => { if (!(f instanceof h.PDFDict) || seen.has(f)) return; seen.add(f); fn(f); rec(h.get(f, 'Kids'), depth + 1); });
    })(h.get(af, 'Fields'), 0);
  }
  function walkNameTree(h, node, fn, depth) {
    depth = depth || 0; if (!(node instanceof h.PDFDict) || depth > 10) return;
    const names = h.get(node, 'Names'); if (names) { const a = names.asArray ? names.asArray() : []; for (let i = 0; i + 1 < a.length; i += 2) fn(h.txt(h.lk(a[i])), h.lk(a[i + 1])); }
    h.arr(h.get(node, 'Kids')).forEach(k => walkNameTree(h, k, fn, depth + 1));
  }

  /* ---------- scan ---------- */
  I.scan = async function (bytes) {
    const head = latin(bytes.subarray(0, 16)); const r = { size: bytes.length, version: (/%PDF-(\d\.\d)/.exec(head) || [])[1] || '?', sha256: await PL.sha256(bytes) };
    const tail = latin(bytes.subarray(Math.max(0, bytes.length - 4096))); r.linearized = /\/Linearized/.test(latin(bytes.subarray(0, 2048)));
    let eof = 0; { const s = latin(bytes); let i = -1; while ((i = s.indexOf('%%EOF', i + 1)) >= 0) eof++; } r.revisions = eof;
    r.encrypted = !!(PL.secure && PL.secure.looksEncrypted && PL.secure.looksEncrypted(bytes));
    if (r.encrypted) return r;
    const doc = await load(bytes), h = ctxOf(doc), cat = doc.catalog;
    r.pages = doc.getPageCount(); r.objects = doc.context.enumerateIndirectObjects().length;
    // info
    const trailer = doc.context.trailerInfo, info = h.lk(trailer.Info); r.meta = {};
    ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate'].forEach(k => { const v = h.txt(h.get(info, k)); if (v) r.meta[k] = v; });
    r.xmp = !!h.get(cat, 'Metadata'); r.pieceInfo = !!h.get(cat, 'PieceInfo');
    // names: embedded files + javascript
    const names = h.get(cat, 'Names'); r.embedded = []; r.jsCount = 0; r.jsWhere = [];
    walkNameTree(h, h.get(names, 'EmbeddedFiles'), n => r.embedded.push(n || '(unnamed)'));
    walkNameTree(h, h.get(names, 'JavaScript'), () => { r.jsCount++; }); if (r.jsCount) r.jsWhere.push('document');
    const isJs = a => a instanceof h.PDFDict && h.nm(h.get(a, 'S')) === 'JavaScript';
    const oa = h.get(cat, 'OpenAction'); if (isJs(oa)) { r.jsCount++; r.jsWhere.push('open-action'); }
    if (h.get(cat, 'AA')) { r.jsCount++; r.jsWhere.push('document events'); }
    // pages: annotations, actions, fonts
    r.annots = {}; r.links = 0; r.comments = 0; const fonts = new Map();
    doc.getPages().forEach(pg => {
      const n = pg.node; if (h.get(n, 'AA')) { r.jsCount++; r.jsWhere.push('page events'); }
      h.arr(h.get(n, 'Annots')).forEach(a => {
        if (!(a instanceof h.PDFDict)) return; const st = h.nm(h.get(a, 'Subtype'));
        if (st === 'Link') r.links++; else if (st !== 'Widget') { r.annots[st] = (r.annots[st] || 0) + 1; if (MARKUP.indexOf(st) >= 0 && st !== 'Popup') r.comments++; }
        if (st === 'FileAttachment') r.embedded.push('(attachment annotation)');
        if (isJs(h.get(a, 'A')) || h.get(a, 'AA')) { r.jsCount++; r.jsWhere.push('annotation'); }
      });
      const res = h.get(n, 'Resources'), fd = h.get(res, 'Font');
      if (fd instanceof h.PDFDict) fd.entries().forEach(([k, v]) => {
        const f = h.lk(v); if (!(f instanceof h.PDFDict)) return; let base = h.nm(h.get(f, 'BaseFont')).replace(/^[A-Z]{6}\+/, '') || '(unnamed)', desc = h.get(f, 'FontDescriptor');
        if (!desc) { const df = h.arr(h.get(f, 'DescendantFonts'))[0]; if (df) desc = h.get(df, 'FontDescriptor'); }
        const emb = !!(desc && (h.get(desc, 'FontFile') || h.get(desc, 'FontFile2') || h.get(desc, 'FontFile3')));
        if (!fonts.has(base)) fonts.set(base, emb || STD14.test(base));
      });
    });
    r.fonts = [...fonts.entries()].map(([n, e]) => ({ name: n, embedded: e }));
    // forms
    r.fields = 0; r.filled = 0; r.fieldJs = 0;
    walkFields(h, doc, f => { if (h.get(f, 'FT') || h.get(f, 'T')) { r.fields++; const v = h.get(f, 'V'); if (v && (v.decodeText ? v.decodeText() : (v.asString ? v.asString() : ' ')) !== '') r.filled++; } if (h.get(f, 'AA') || isJs(h.get(f, 'A'))) { r.fieldJs++; r.jsCount++; r.jsWhere.push('form field'); } });
    // layers
    const oc = h.get(cat, 'OCProperties'); r.layers = oc ? h.arr(h.get(oc, 'OCGs')).length : 0; r.layersOff = oc ? h.arr(h.get(h.get(oc, 'D'), 'OFF')).length : 0;
    // structure / accessibility facts
    r.tagged = !!h.get(cat, 'StructTreeRoot'); const mi = h.get(cat, 'MarkInfo'); r.marked = !!(mi && h.get(mi, 'Marked') && h.get(mi, 'Marked').asBoolean && h.get(mi, 'Marked').asBoolean());
    const lang = h.get(cat, 'Lang'); r.lang = lang ? h.txt(lang) : '';
    const vp = h.get(cat, 'ViewerPreferences'), ddt = vp && h.get(vp, 'DisplayDocTitle'); r.displayTitle = !!(ddt && ddt.asBoolean && ddt.asBoolean());
    r.bookmarks = !!h.get(cat, 'Outlines') && h.arr(h.get(h.get(cat, 'Outlines'), 'First') ? [h.get(h.get(cat, 'Outlines'), 'First')] : []).length > 0;
    r.figures = 0; r.figuresNoAlt = 0;
    const root = h.get(cat, 'StructTreeRoot');
    if (root) {
      const seen = new Set(); let cnt = 0;
      (function rec(node, d) {
        if (!node || d > 40 || cnt > 30000) return;
        const list = node instanceof h.PDFArray ? h.arr(node) : [node];
        list.forEach(e => {
          if (!(e instanceof h.PDFDict) || seen.has(e)) return; seen.add(e); cnt++;
          if (h.nm(h.get(e, 'S')) === 'Figure') { r.figures++; if (!h.txt(h.get(e, 'Alt'))) r.figuresNoAlt++; }
          rec(h.get(e, 'K'), d + 1);
        });
      })(h.get(root, 'K'), 0);
    }
    r.fieldsNoTip = 0; walkFields(h, doc, f => { if (h.get(f, 'FT') && !h.txt(h.get(f, 'TU'))) r.fieldsNoTip++; });
    return r;
  };

  /* what is risky, in plain order */
  I.findings = function (r) {
    const f = [];
    if (r.encrypted) return f;
    const m = Object.keys(r.meta || {}).filter(k => k !== 'Producer' && k !== 'Creator' || true);
    if (m.length) f.push({ id: 'meta', n: m.length, d: m.map(k => k + ': ' + String(r.meta[k]).slice(0, 60)).join(' · ') });
    if (r.xmp) f.push({ id: 'xmp', n: 1 });
    if (r.comments) f.push({ id: 'annots', n: r.comments, d: Object.keys(r.annots).map(k => k + '×' + r.annots[k]).join(', ') });
    if (r.embedded.length) f.push({ id: 'embedded', n: r.embedded.length, d: r.embedded.slice(0, 5).join(', ') });
    if (r.jsCount) f.push({ id: 'js', n: r.jsCount, d: [...new Set(r.jsWhere)].join(', ') });
    if (r.fields) f.push({ id: 'forms', n: r.fields, d: r.filled + ' filled' });
    if (r.layers) f.push({ id: 'layers', n: r.layers, d: r.layersOff + ' hidden' });
    if (r.revisions > 1) f.push({ id: 'history', n: r.revisions });
    return f;
  };

  /* ---------- clean ---------- */
  I.clean = async function (bytes, o, ctx) {
    ctx = ctx || {}; const prog = ctx.progress || (() => {});
    PL.abortIf(ctx);
    if (PL.secure && PL.secure.looksEncrypted(bytes)) throw new Error('This PDF is password-protected — unlock it first');
    if (o.raster) return I.flatten(bytes, o, ctx);
    const doc = await load(bytes), h = ctxOf(doc), cat = doc.catalog, done = {};
    const { PDFName } = h, N = k => PDFName.of(k);
    const isJs = a => a instanceof h.PDFDict && h.nm(h.get(a, 'S')) === 'JavaScript';
    if (o.meta) {
      const info = h.lk(doc.context.trailerInfo.Info);
      if (info instanceof h.PDFDict) { let c = 0; [...info.keys()].forEach(k => { info.delete(k); c++; }); done.meta = c; }
      if (cat.get(N('Metadata'))) { cat.delete(N('Metadata')); done.xmp = 1; }
      cat.delete(N('PieceInfo')); doc.getPages().forEach(p => { p.node.delete(N('PieceInfo')); p.node.delete(N('Metadata')); });
    }
    if (o.js) {
      let c = 0; const names = h.get(cat, 'Names'); if (names instanceof h.PDFDict && names.get(N('JavaScript'))) { names.delete(N('JavaScript')); c++; }
      if (isJs(h.get(cat, 'OpenAction'))) { cat.delete(N('OpenAction')); c++; } if (cat.get(N('AA'))) { cat.delete(N('AA')); c++; }
      doc.getPages().forEach(pg => { if (pg.node.get(N('AA'))) { pg.node.delete(N('AA')); c++; }
        h.arr(h.get(pg.node, 'Annots')).forEach(a => { if (!(a instanceof h.PDFDict)) return; if (isJs(h.get(a, 'A'))) { a.delete(N('A')); c++; } if (a.get(N('AA'))) { a.delete(N('AA')); c++; } }); });
      walkFields(h, doc, f => { if (f.get(N('AA'))) { f.delete(N('AA')); c++; } if (isJs(h.get(f, 'A'))) { f.delete(N('A')); c++; } });
      done.js = c;
    }
    if (o.embedded) {
      let c = 0; const names = h.get(cat, 'Names'); if (names instanceof h.PDFDict && names.get(N('EmbeddedFiles'))) { names.delete(N('EmbeddedFiles')); c++; }
      cat.delete(N('AF')); done.embedded = c;
    }
    if (o.annots || o.embedded) {
      let c = 0;
      doc.getPages().forEach(pg => {
        const a = h.get(pg.node, 'Annots'); if (!(a instanceof h.PDFArray)) return;
        const keep = []; a.asArray().forEach(ref => { const d = h.lk(ref); const st = d instanceof h.PDFDict ? h.nm(h.get(d, 'Subtype')) : '';
          const drop = (o.annots && MARKUP.indexOf(st) >= 0) || (o.embedded && st === 'FileAttachment'); if (drop) c++; else keep.push(ref); });
        if (keep.length !== a.size()) pg.node.set(N('Annots'), doc.context.obj(keep));
      });
      if (o.annots) done.annots = c;
    }
    if (o.forms) { try { const nF = doc.getForm().getFields().length; if (nF) { doc.getForm().flatten(); done.forms = nF; } } catch (e) { done.formsErr = 1; } }
    prog(0.6, 'saving');
    let out = await doc.save({ useObjectStreams: false });
    if (o.history && PL.secure && PL.secure.qpdf) {                        // rewrite with QPDF: drops old revisions and orphaned objects
      try { const q = await PL.secure.qpdf(['/in.pdf', '--object-streams=generate', '/out.pdf'], out); if (q.output && q.output.length > 1000) { out = q.output; done.history = 1; } } catch (e) { /* keep pdf-lib output */ }
    }
    return { bytes: out, done };
  };

  /* every page → picture → new PDF: removes everything hidden (text, layers, old revisions) — at the cost of selectable text */
  I.flatten = async function (bytes, o, ctx) {
    const prog = (ctx && ctx.progress) || (() => {}); const doc = await PL.openPdfjs(bytes); const out = await L().PDFDocument.create(); const n = doc.numPages;
    for (let i = 1; i <= n; i++) {
      PL.abortIf(ctx); prog((i - 1) / n, i + ' / ' + n);
      const pg = await doc.getPage(i), v1 = pg.getViewport({ scale: 1 }), { cv } = await PL.renderPage(pg, 150 / 72);
      const jb = new Uint8Array(await (await PL.canvasToBlob(cv, 'image/jpeg', 0.85)).arrayBuffer()); PL.freeCanvas(cv);
      const im = await out.embedJpg(jb), p = out.addPage([v1.width, v1.height]); p.drawImage(im, { x: 0, y: 0, width: v1.width, height: v1.height });
    }
    try { doc.destroy(); } catch (e) { /* */ }
    return { bytes: await out.save(), done: { raster: n } };
  };

  /* ---------- accessibility ---------- */
  I.access = function (r, textChars) {
    const c = [];
    const add = (id, st, fix) => c.push({ id, st, fix: !!fix });
    add('a_tags', r.tagged && r.marked ? 'ok' : r.tagged ? 'warn' : 'fail', false);
    add('a_lang', r.lang ? 'ok' : 'fail', true);
    add('a_title', r.meta && r.meta.Title ? 'ok' : 'fail', true);
    add('a_dtitle', r.displayTitle ? 'ok' : 'warn', true);
    add('a_text', textChars == null ? 'warn' : textChars >= 10 ? 'ok' : 'fail', false);
    add('a_alt', !r.figures ? (r.tagged ? 'ok' : 'warn') : r.figuresNoAlt ? 'fail' : 'ok', false);
    add('a_marks', r.pages > 4 ? (r.bookmarks ? 'ok' : 'warn') : 'ok', false);
    add('a_fields', !r.fields ? 'ok' : r.fieldsNoTip ? 'warn' : 'ok', false);
    return c;
  };
  I.fixAccess = async function (bytes, o) {
    const doc = await load(bytes), h = ctxOf(doc), N = h.PDFName.of;
    if (o.lang) doc.catalog.set(N('Lang'), h.PDFString.of(o.lang));
    if (o.title) { const info = h.lk(doc.context.trailerInfo.Info); if (info instanceof h.PDFDict) info.set(N('Title'), h.PDFHexString.fromText(o.title)); else doc.setTitle(o.title); }
    if (o.dtitle) { let vp = h.get(doc.catalog, 'ViewerPreferences'); if (!(vp instanceof h.PDFDict)) { vp = doc.context.obj({}); doc.catalog.set(N('ViewerPreferences'), vp); } vp.set(N('DisplayDocTitle'), h.PDFBool.True); }
    return { bytes: await doc.save({ useObjectStreams: false, updateMetadata: false }) };
  };

  /* ---------- integrity report (plain text) ---------- */
  I.reportText = function (name, r, extra) {
    const L2 = [];
    L2.push('PATRAM INTEGRITY REPORT'); L2.push('File: ' + name); L2.push('Created: ' + new Date().toISOString()); L2.push('');
    L2.push('Size: ' + r.size + ' bytes'); L2.push('SHA-256: ' + r.sha256); L2.push('PDF version: ' + r.version + (r.linearized ? ' (linearized)' : ''));
    L2.push('Encrypted: ' + (r.encrypted ? 'yes' : 'no'));
    if (!r.encrypted) {
      L2.push('Pages: ' + r.pages); L2.push('Objects: ' + r.objects); L2.push('Revisions (incremental saves): ' + r.revisions);
      L2.push('Fonts: ' + (r.fonts.length ? r.fonts.map(f => f.name + (f.embedded ? '' : ' (NOT embedded)')).join(', ') : 'none'));
      L2.push('Tagged: ' + (r.tagged ? 'yes' : 'no') + ' · Language: ' + (r.lang || 'not set') + ' · Title: ' + ((r.meta && r.meta.Title) || 'not set'));
      L2.push('Form fields: ' + r.fields + ' · Annotations (markup): ' + r.comments + ' · Embedded files: ' + r.embedded.length + ' · JavaScript actions: ' + r.jsCount);
    }
    if (extra) L2.push(extra);
    L2.push(''); L2.push('A SHA-256 proves the file is byte-for-byte unchanged; it does not prove who made it. Created locally by Patram — nothing was uploaded.');
    return L2.join('\n');
  };
})(window.PaperLab);
