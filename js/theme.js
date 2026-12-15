/* Patram — theme bootstrap. Runs in <head> before first paint so there is no dark/light flash. */
(function () {
  var s = null;
  try { s = localStorage.getItem('pl-theme'); } catch (e) { /* storage blocked */ }
  var dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  var t = (s === 'light' || s === 'dark') ? s : (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', t);
  window.PLtheme = {
    get: function () { return document.documentElement.getAttribute('data-theme'); },
    set: function (v) {
      document.documentElement.setAttribute('data-theme', v);
      try { localStorage.setItem('pl-theme', v); } catch (e) { /* ignore */ }
      var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = v === 'light' ? '#f6f8fb' : '#0b0d14';
    },
    toggle: function () { this.set(this.get() === 'light' ? 'dark' : 'light'); }
  };
})();
