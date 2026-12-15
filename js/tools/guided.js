/* Patram tool: Guided mode — choose the outcome; Patram chains the right steps (clean → OCR → compress → …). */
(function (PL) {
  PL.register('guided', function (root) {
    const E = PL.el, t = PL.t; let goal = null, files = [], F = null;
    const KB = [['100', '100 KB'], ['200', '200 KB'], ['500', '500 KB'], ['1024', '1 MB'], ['2048', '2 MB'], ['5120', '5 MB'], ['10240', '10 MB']];
    const OCRL = () => PL.ops.searchable.fields[0].options;
    const comp = kb => ['compress', { mode: 'custom', custom: String(kb), raster: true, gray: true, keep: true }];
    const GOALS = [
      { id: 'email', fields: [{ id: 'kb', label: t('gd_f_limit'), type: 'select', value: '1024', options: KB.slice(3)}], steps: o => [comp(o.kb)] },
      { id: 'share', fields: [{ id: 'annots', label: t('gd_f_comments'), type: 'check', value: true }, { id: 'mark', label: t('gd_f_mark'), type: 'text', value: '' }, { id: 'pw', label: t('gd_f_pw'), type: 'password', value: '' }],
        steps: o => (o.mark ? [['watermark', { mode: 'visible', txt: o.mark, op: '0.15', ly: 'diag', sz: '48' }]] : []).concat([['clean', { meta: true, js: true, embedded: true, annots: !!o.annots, forms: true, history: true }]], o.pw ? [['protect', { password: o.pw, strength: '256', print: 'full', copy: true, edit: true }]] : []) },
      { id: 'scan', fields: [{ id: 'lang', label: t('gd_f_lang'), type: 'select', value: 'eng', options: null }, { id: 'kb', label: t('gd_f_limit'), type: 'select', value: '0', options: [['0', t('gd_nolimit')]].concat(KB.slice(2)) }],
        steps: o => [['searchable', { lang: o.lang, eng: true, dpi: '200', skipText: true, enhance: true }]].concat(+o.kb ? [comp(o.kb)] : []) },
      { id: 'portal', fields: [{ id: 'kb', label: t('gd_f_limit'), type: 'select', value: '200', options: KB.slice(0, 4) }], steps: o => [comp(o.kb)] },
      { id: 'combine', multi: true, fields: [{ id: 'num', label: t('gd_f_num'), type: 'check', value: true }], steps: o => [['merge', {}]].concat(o.num ? [['numbers', { fmt: 'not', pos: 'bc', start: '1', pre: '' }]] : []) },
      { id: 'lock', fields: [{ id: 'pw', label: t('gd_f_pw2'), type: 'password', value: '' }], steps: o => { if (!o.pw) throw new Error(t('gd_need_pw')); return [['clean', { meta: true, js: false, embedded: false, annots: false, history: false }], ['protect', { password: o.pw, strength: '256', print: 'full', copy: true, edit: true }]]; } },
      { id: 'phone', fields: [], open: 'reader' }
    ];
    root.appendChild(E('div', 'note', t('gd_note')));
    root.appendChild(E('div', 'chips-label', t('gd_pick')));
    const grid = E('div', 'guided-grid'); root.appendChild(grid);
    GOALS.forEach(g => { const b = E('button', 'preset'); b.type = 'button'; b.dataset.id = g.id; b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = t('gd_' + g.id); b.lastChild.textContent = t('gd_' + g.id + '_d'); b.onclick = () => pick(g, b); grid.appendChild(b); });
    const opt = E('div'), zone = E('div'); root.append(opt, zone);
    const log = PL.logger(root), out = E('div', 'out'); root.appendChild(out);
    function pick(g, btn) {
      goal = g; files = []; out.innerHTML = ''; log.set(''); grid.querySelectorAll('.preset').forEach(b => b.classList.toggle('on', b === btn));
      opt.innerHTML = ''; zone.innerHTML = '';
      if (g.fields.length) { const fl = g.fields.map(f => f.options === null ? Object.assign({}, f, { options: OCRL() }) : f); F = PL.buildFields(fl); opt.appendChild(F.el); } else F = null;
      zone.appendChild(PL.dropZone(fs => { files = fs.filter(PL.isPdf); go.disabled = !files.length; }, '.pdf,application/pdf', !!g.multi));
      const act = E('div', 'actions'); const go2 = E('button', 'btn', t('gd_go')); go2.disabled = true; act.appendChild(go2); zone.appendChild(act); go = go2; go.onclick = run;
    }
    let go = { disabled: true };
    async function run() {
      if (!files.length) return; go.disabled = true; out.innerHTML = ''; const ac = new AbortController(); PL.busy = () => true; PL.cleanup = () => ac.abort();
      try {
        const o = F ? F.values() : {};
        if (goal.open) { PL.handoff = { files, from: 'guided' }; PL.openToolById(goal.open); return; }
        const steps = goal.steps(o); let bytes = null; const ran = [];
        for (let i = 0; i < steps.length; i++) {
          const [id, so] = steps[i]; const ctx = { signal: ac.signal, name: files[0].name, progress: (f, m) => log.set(t('gd_step', { i: i + 1, n: steps.length, s: t('gds_' + id) }) + ' — ' + Math.round(f * 100) + '%') };
          log.set(t('gd_step', { i: i + 1, n: steps.length, s: t('gds_' + id) }));
          if (id === 'merge') { const r = await PL.ops.merge.runGroup(files.map(f => ({ file: f })), so, ctx); bytes = r.bytes; }
          else {
            if (!bytes) bytes = new Uint8Array(await PL.readArrayBuffer(files[0]));
            const r = id === 'clean' ? await PL.inspect.clean(bytes, so, ctx) : await PL.ops[id].run(bytes, so, ctx);
            if (r && r.bytes) bytes = r.bytes; if (r && r.skipped) ran.push(t('gds_' + id) + ' (' + t('gd_skipped') + ')'); else ran.push(t('gds_' + id));
          }
          if (id === 'merge') ran.push(t('gds_merge'));
        }
        PL.lastIn = { files: files.slice(0, 1), tool: 'guided', info: null };
        out.appendChild(PL.download(bytes, files[0].name.replace(/\.pdf$/i, '') + '-' + goal.id + '.pdf'));
        log.set('Done — ' + ran.join(' → '), 'ok');
      } catch (e) { log.set(e && e.name === 'AbortError' ? 'Cancelled.' : 'Failed: ' + PL.friendlyError(e), 'err'); }
      PL.busy = null; PL.cleanup = null; go.disabled = false;
    }
  });
})(window.PaperLab);
