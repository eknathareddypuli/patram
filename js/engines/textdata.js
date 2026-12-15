/* Patram — text, fields and tables from PDFs (invoices, statements). Local; works on text-based PDFs
   (run Searchable/OCR first for scans). Results are best-effort: always check the numbers against the document. */
window.PaperLab = window.PaperLab || { tools: {} };
(function (PL) {
  const T = PL.textdata = {};

  T.lines = async function (bytes, maxPages, ctx) {
    const doc = await PL.openPdfjs(bytes), pages = [], n = Math.min(doc.numPages, maxPages || 9999);
    try {
      for (let p = 1; p <= n; p++) {
        PL.abortIf(ctx); const pg = await doc.getPage(p), tc = await pg.getTextContent({ disableCombineTextItems: true }), items = [];
        tc.items.forEach(it => { if (it.str === undefined || !it.str.trim()) return; items.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10 }); });
        items.sort((a, b) => b.y - a.y || a.x - b.x);
        const lines = []; items.forEach(it => { const L = lines.find(l => Math.abs(l.y - it.y) <= Math.max(2.5, it.h * 0.3)); if (L) { L.items.push(it); } else lines.push({ y: it.y, items: [it] }); });
        lines.sort((a, b) => b.y - a.y);
        lines.forEach(l => {
          l.items.sort((a, b) => a.x - b.x); l.cells = [];
          l.items.forEach(it => { const c = l.cells[l.cells.length - 1]; if (c && it.x - (c.x + c.w) < Math.max(2, it.h * 0.6)) { c.s += (it.x - (c.x + c.w) > it.h * 0.15 ? ' ' : '') + it.s; c.w = it.x + it.w - c.x; } else l.cells.push({ x: it.x, w: it.w, s: it.s, h: it.h }); });
          l.text = l.cells.map(c => c.s).join(' ').replace(/\s+/g, ' ').trim();
        });
        pages.push({ n: p, lines: lines.filter(l => l.text) });
      }
      const title = await doc.getMetadata().then(m => (m.info && m.info.Title) || '').catch(() => '');
      return { pages, numPages: doc.numPages, title };
    } finally { try { doc.destroy(); } catch (e) { /* */ } }
  };

  /* ---------- Indian tax identifiers ---------- */
  const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  T.gstinOk = g => { let s = 0; for (let i = 0; i < 14; i++) { const v = B36.indexOf(g[i]); if (v < 0) return false; const p = v * (i % 2 ? 2 : 1); s += Math.floor(p / 36) + (p % 36); } return B36[(36 - (s % 36)) % 36] === g[14]; };
  const GST_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const p2 = n => String(n).padStart(2, '0');
  const DATE_RES = [
    [/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/, m => [m[1], m[2], m[3]]],
    [/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\b/, m => [m[3], m[2], m[1]]],
    [/\b(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ ,.-]+(\d{4})\b/, m => [m[3], MON[m[2].toLowerCase()], m[1]]]
  ];
  function dateIn(s) {
    let best = null;
    for (const [re, f] of DATE_RES) { const m = re.exec(s); if (m && (!best || m.index < best.i)) { const [y, mo, d] = f(m); if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) best = { i: m.index, iso: y + '-' + p2(mo) + '-' + p2(d), raw: m[0] }; } }
    return best;
  }
  const AMT = /(?:₹|Rs\.?|INR)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g;
  function amountsIn(s) { const r = []; let m; AMT.lastIndex = 0; while ((m = AMT.exec(s))) { const v = parseFloat(m[1].replace(/,/g, '')); if (isFinite(v)) r.push(v); } return r; }
  T.num = amountsIn;

  /* ---------- invoice / statement fields ---------- */
  T.fields = function (res) {
    const lines = res.pages.reduce((a, p) => a.concat(p.lines.map(l => l.text)), []), all = lines.join('\n');
    const f = { invoiceNo: '', invoiceDate: '', dueDate: '', vendor: '', gstin: [], pan: [], subtotal: '', cgst: '', sgst: '', igst: '', total: '', currency: /₹|Rs\.?|INR/i.test(all) ? 'INR' : '' };
    let m;
    for (const l of lines) { m = /(?:tax\s*)?(?:invoice|bill|inv|receipt)\s*(?:no\.?|number|num|#|id)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9\-\/_.]{1,24})/i.exec(l) || /\b(INV[-\/]?\d[A-Z0-9\-\/]{2,20})\b/i.exec(l); if (m) { f.invoiceNo = m[1].replace(/[.,;:]+$/, ''); break; } }
    for (const l of lines) { if (/due\s*date|payment\s*due|pay\s*by/i.test(l)) { const d = dateIn(l); if (d) { f.dueDate = d.iso; break; } } }
    for (const l of lines) { if (/(invoice|bill|statement|issue|document)?\s*date|dated|\bdt\b/i.test(l) && !/due/i.test(l)) { const d = dateIn(l); if (d) { f.invoiceDate = d.iso; break; } } }
    if (!f.invoiceDate) { for (const l of lines) { const d = dateIn(l); if (d) { f.invoiceDate = d.iso; break; } } }
    f.vendor = (lines.find(l => l.length > 2 && !/^(tax\s*)?invoice|^bill|^statement|^page\s*\d|^original|^duplicate/i.test(l) && !/^[\d\s\-\/.:]+$/.test(l) && !/total|₹|\bRs\.?\s*\d/i.test(l) && !/\b(date|description|debit|credit|balance|qty|quantity|amount|particulars|item|rate|gstin|pan)\b/i.test(l)) || '').slice(0, 80);
    const gs = new Set(), ps = new Set(); (all.match(GST_RE) || []).forEach(g => gs.add(g)); f.gstin = [...gs].map(g => ({ v: g, ok: T.gstinOk(g) }));
    (all.match(PAN_RE) || []).forEach(p => { if (![...gs].some(g => g.indexOf(p) === 2)) ps.add(p); }); gs.forEach(g => ps.add(g.slice(2, 12)));
    f.pan = [...ps].map(p => ({ v: p, ok: 'PCHFATBLJG'.indexOf(p[3]) >= 0 }));
    const lastAmt = l => { const a = amountsIn(l.replace(/\b\d{1,2}(\.\d+)?\s*%/g, '')); return a.length ? a[a.length - 1] : null; };
    const grab = (re, exclude) => { let v = null; lines.forEach((l, i) => { if (re.test(l) && !(exclude && exclude.test(l))) { let a = lastAmt(l); if (a == null && lines[i + 1]) a = lastAmt(lines[i + 1]); if (a != null) v = a; } }); return v; };
    const g = grab(/grand\s*total|total\s*amount\s*(payable|due)?|amount\s*(payable|due)|net\s*payable|invoice\s*total|total\s*due|balance\s*due/i);
    const t2 = g != null ? g : grab(/^total\b/i, /sub/i);
    f.total = t2 == null ? '' : t2; const st = grab(/sub\s*total|taxable\s*(value|amount)/i); f.subtotal = st == null ? '' : st;
    ['cgst', 'sgst', 'igst'].forEach(k => { const v = grab(new RegExp('\\b' + k + '\\b', 'i')); f[k] = v == null ? '' : v; });
    return f;
  };

  /* ---------- tables ---------- */
  T.tables = function (res) {
    const out = [];
    res.pages.forEach(pg => {
      const rows = pg.lines.map((l, i) => ({ l, i })).filter(r => r.l.cells.length >= 2);
      let block = [];
      const flush = () => { if (block.length >= 3) { const t = toTable(block.map(b => b.l)); if (t && t.cols >= 2) out.push({ page: pg.n, rows: t.rows }); } block = []; };
      rows.forEach(r => { if (block.length && r.i - block[block.length - 1].i > 2) flush(); block.push(r); }); flush();
    });
    return out;
  };
  function toTable(lines) {
    let min = Infinity, max = -Infinity; lines.forEach(l => l.cells.forEach(c => { min = Math.min(min, c.x); max = Math.max(max, c.x + c.w); }));
    min = Math.floor(min); max = Math.ceil(max); const cov = new Array(max - min + 2).fill(0);
    lines.forEach(l => { const seen = new Set(); l.cells.forEach(c => { for (let x = Math.floor(c.x) - min; x <= Math.ceil(c.x + c.w) - min; x++) seen.add(x); }); seen.forEach(x => { cov[x]++; }); });
    const thr = Math.max(0, Math.floor(lines.length * 0.12));
    // segments of occupied x-range, separated by empty runs of >= 6 pt (a few stray rows are tolerated)
    const seg = []; { let s0 = null, last = null; for (let x = 0; x < cov.length; x++) { if (cov[x] > thr) { if (s0 == null) s0 = x; else if (x - last >= 6) { seg.push([s0, last]); s0 = x; } last = x; } } if (s0 != null) seg.push([s0, last]); }
    if (seg.length < 2) return null;
    const rows = lines.map(l => { const r = seg.map(() => ''); l.cells.forEach(c => { const mid = c.x + c.w / 2 - min; let k = seg.findIndex(m => mid >= m[0] - 3 && mid <= m[1] + 3); if (k < 0) k = seg.reduce((bb, m, j) => Math.abs((m[0] + m[1]) / 2 - mid) < Math.abs((seg[bb][0] + seg[bb][1]) / 2 - mid) ? j : bb, 0); r[k] = (r[k] ? r[k] + ' ' : '') + c.s; }); return r; });
    return { cols: seg.length, rows };
  }
  T.csv = rows => '﻿' + rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[",\n\r]/.test(c) || /^[=+\-@]/.test(c) && isNaN(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');

  /* ---------- rename suggestions ---------- */
  T.suggest = function (res, tmpl, fallback) {
    const f = T.fields(res), first = (res.pages[0] && res.pages[0].lines.find(l => l.text.length >= 4) || {}).text || '';
    const tok = { title: res.title || '', first: first.slice(0, 60), inv: f.invoiceNo, date: f.invoiceDate, vendor: f.vendor, gstin: (f.gstin[0] || {}).v || '', total: f.total === '' ? '' : String(f.total), orig: fallback };
    let s = tmpl.replace(/\{(\w+)\}/g, (_, k) => tok[k] || '');
    s = s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/(^[\s._-]+|[\s._-]+$)/g, '').replace(/[_\s]{2,}/g, '_').replace(/\s+/g, ' ').trim().slice(0, 90);
    return { name: s || fallback, empty: !s, tok };
  };
})(window.PaperLab);
