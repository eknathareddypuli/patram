/* Patram — offline Help & FAQ page (renders from the i18n dictionary + tool registry) */
(function () {
  const PL = window.PaperLab, T = PL.t, R = PL.registry || [];
  const E = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const doc = document.getElementById('doc'); doc.textContent = '';
  document.title = T('help_h_title') + ' — Patram';
  const back = E('a', '', T('help_h_back')); back.href = './';
  doc.append(back, E('h1', '', T('help_h_title')));

  // verify privacy
  doc.append(E('h2', '', T('help_h_verify')));
  const pv = E('div'); pv.innerHTML = T('proof_b'); doc.append(pv);          // static strings from our own dictionary

  // FAQ
  doc.append(E('h2', '', T('help_h_faq')));
  for (let i = 1; i <= 6; i++) {
    const d = E('details'), s = E('summary', '', T('faq_q' + i)), p = E('p', '', T('faq_a' + i)); p.style.padding = '0 16px 12px'; p.style.margin = '0';
    d.append(s, p); doc.append(d);
  }

  // tools + learning corner
  doc.append(E('h2', '', T('help_h_tools')));
  const en = (PL.i18nData && PL.i18nData.en) || {};
  R.filter(r => !r.soon).forEach(r => {
    const d = E('details'), s = E('summary', '', (r.ico || '') + '  ' + PL.tr(r.t)), box = E('div'); box.style.padding = '0 16px 12px';
    box.append(E('p', '', PL.tr(r.d)));
    if (en['learn_' + r.id]) box.append(E('p', '', 'ⓘ ' + T('learn_' + r.id)));
    const a = E('a', '', '→ ' + PL.tr(r.t)); a.href = './#/' + r.id; box.append(a);
    d.append(s, box); doc.append(d);
  });

  // shortcuts
  doc.append(E('h2', '', T('help_h_keys')));
  const CH = { c: 'compress', m: 'merge', s: 'split', o: 'searchable', p: 'secure', w: 'office', i: 'inspect', f: 'forms', d: 'data', r: 'rename', g: 'guided', b: 'batch', t: 'scan', n: 'numbers', x: 'extract', e: 'repair', v: 'compare', k: 'smartsplit', u: 'dupes', l: 'print', a: 'reader' };
  const rows = [['Ctrl / ⌘ + K', T('kb_pal')], ['/', T('kb_search')], ['?', T('kb_help')], ['Esc', T('kb_esc')], ['g  +  ' + '…', T('kb_chord')]];
  Object.keys(CH).forEach(c => { const t = R.find(x => x.id === CH[c]); if (t) rows.push(['g  ' + c, PL.tr(t.t)]); });
  const tb = E('table'); rows.forEach(r => { const tr = E('tr'), a = E('td'), b = E('td', '', r[1]); a.append(E('kbd', '', r[0])); tr.append(a, b); tb.append(tr); }); doc.append(tb);

  if (PL.applyDom) try { PL.applyDom(); } catch (e) { /* optional */ }
})();
