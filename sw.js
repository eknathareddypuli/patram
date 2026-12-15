/* Patram service worker — makes the site work offline after the first visit.
   • app shell: network-first (so updates arrive), cache fallback (so it works offline)
   • vendor/ (pdf engines, OCR, qpdf, fonts): cache-first, stored the first time a tool needs them
   • Android "Share → Patram": receives the shared file(s) and hands them to the page
   Nothing the visitor processes ever passes through here; only the site's own static files are cached. */
const VER = 'patram-v20261214a';
const SHELL = ['./', 'index.html', 'help.html', 'licenses.html', 'responsible-use.html', 'manifest.webmanifest',
  'css/styles.css', 'css/ux.css', 'assets/logo.svg', 'assets/icon-192.png',
  'js/theme.js', 'js/i18n.js', 'js/helpers.js', 'js/ops.js', 'js/registry.js', 'js/app.js', 'js/ethics.js', 'js/hero-demo.js', 'js/visitors.js', 'js/ux/core.js', 'js/ux/home.js', 'js/ux/pwa.js',
  'vendor/pdf-lib.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/fflate.js'];
const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'bn', 'or', 'pa', 'es', 'ru'];
LANGS.forEach(l => { SHELL.push('js/i18n/' + l + '.js', 'js/i18n/x-' + l + '.js'); });

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('patram-v') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const c = await caches.open(VER);
  try {
    const r = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 5000))]);
    if (r && r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const m = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
    if (m) return m;
    try { return await fetch(req); } catch (e2) { return Response.error(); }
  }
}
async function cacheFirst(req) {
  const c = await caches.open(VER);
  const m = await c.match(req, { ignoreSearch: true });
  if (m) return m;
  const r = await fetch(req);
  if (r && r.ok) c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(); const c = await caches.open('patram-share');
        for (const k of await c.keys()) await c.delete(k);
        let i = 0;
        for (const f of fd.getAll('files')) { if (f && f.name !== undefined) { await c.put(new Request(new URL('share/' + encodeURIComponent(f.name || ('shared-' + (++i))), location.href).href), new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream' } })); } }
      } catch (err) { /* fall through to the page */ }
      return Response.redirect(new URL('./?shared=1', location.href).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin) return;       // counter calls etc. are never intercepted
  if (url.pathname.indexOf('/vendor/') >= 0) e.respondWith(cacheFirst(req));
  else e.respondWith(networkFirst(req));
});
