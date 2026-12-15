/* Patram — visitor counter.
   Total: a free, keyless, CORS-enabled counting service (tries the providers below in order).
   Today: localStorage (once per calendar day per browser).
   History: the original counterapi.dev v1 API was switched off on 7 Aug 2026 (that is why the number stopped moving).
   Set BASELINE to the last total you saw before then, so the new counter continues from it. */
(function () {
  const BASELINE = 0;                       // ← add your old total here (e.g. 4210); it is added to every provider's count
  const NS = 'patram.eknathalabs.com', KEY = 'visits';
  const PROVIDERS = [
    { name: 'abacus',
      hit: k => 'https://abacus.jasoncameron.dev/hit/' + NS + '/' + k,
      get: k => 'https://abacus.jasoncameron.dev/get/' + NS + '/' + k },
    { name: 'countapi',
      hit: k => 'https://countapi.mileshilliard.com/api/v1/hit/' + NS.replace(/\./g, '_') + '_' + k,
      get: k => 'https://countapi.mileshilliard.com/api/v1/get/' + NS.replace(/\./g, '_') + '_' + k }
  ];
  const S = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    sget: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };
  function fmt(n) {
    if (n == null || isNaN(n)) return '—';
    return Number(n).toLocaleString();
  }
  const totalEl = document.getElementById('totalCount');
  const todayEl = document.getElementById('todayBadge');

  function setTotal(val) {
    if (!totalEl) return;
    totalEl.textContent = fmt(val);
    totalEl.classList.remove('loading');
  }
  function setToday(n) {
    if (!todayEl) return;
    if (n == null) { todayEl.hidden = true; return; }       // never show a made-up number
    todayEl.hidden = false;
    todayEl.textContent = '+' + fmt(n) + ' ' + (window.PaperLab && PaperLab.t ? PaperLab.t('today') : 'today');
  }
  if (todayEl) todayEl.hidden = true;                       // hidden until a real site-wide daily count arrives
  const todayKey = 'd-' + new Date().toISOString().slice(0, 10);   // one counter per UTC day, shared by every visitor

  // ── TOTAL count ──
  function readCount(d) {
    const v = d && (d.value != null ? d.value : d.count != null ? d.count : d.hits);
    const n = Number(v);
    return isFinite(n) && n >= 0 ? n : null;
  }
  async function call(url) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
    try {
      const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
      if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      const n = readCount(await r.json());
      if (n == null) throw new Error('no count in response');
      return n;
    } finally { clearTimeout(t); }
  }
  /* hit once per browser session, read otherwise; a missing counter (404) is read instead of failing */
  async function count(key, flag) {
    const needHit = S.sget(flag) !== '1';
    for (const p of PROVIDERS) {
      try {
        let n;
        if (needHit) {
          try { n = await call(p.hit(key)); S.sset(flag, '1'); }
          catch (e) {
            if (e.status !== 404) throw e;
            n = await call(p.get(key));
          }
        } else n = await call(p.get(key));
        return n;
      } catch (e) { /* try next provider */ }
    }
    return null;
  }
  const total = () => count(KEY, 'pl-total-hit2');
  count(todayKey, 'pl-day-hit-' + todayKey).then(n => setToday(n == null ? null : n)).catch(() => setToday(null));
  const cached = Number(S.get('pl-total-cache2'));
  if (cached > 0) setTotal(cached);                       // show last known value immediately, then refresh
  total().then(n => {
    if (n == null) { if (!(cached > 0)) setTotal(BASELINE > 0 ? BASELINE : null); return; }
    const val = n + BASELINE;
    setTotal(val);
    S.set('pl-total-cache2', String(val));
  });
})();
