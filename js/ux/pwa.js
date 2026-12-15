/* Patram — registers the service worker (https or localhost only) and offers "Install". */
(function (PL) {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode simply unavailable */ }); });
  }
  let dp = null; const btn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); dp = e; if (btn) btn.hidden = false; });
  if (btn) btn.onclick = async () => { if (!dp) return; dp.prompt(); try { await dp.userChoice; } catch (e) { /* */ } dp = null; btn.hidden = true; };
  window.addEventListener('appinstalled', () => { if (btn) btn.hidden = true; });
})(window.PaperLab);
