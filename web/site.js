// Where the Android app can be downloaded. /download/latest always points at the newest release
// published from /admin, so this never has to change when a new version comes out.
// The key below is the public (publishable) key: the same one inside the app. It can only read published releases.
window.MILKLOG = {
  apkUrl: 'https://milklog.refactrix.com/download/latest',
  supabaseUrl: 'https://fwmihskfqczbwmcfzbym.supabase.co',
  supabaseKey: 'sb_publishable_zd9aI4HyTceWlpEzczGwbg_c2N8Y37P',
  androidPackage: 'com.milklog.app',
  scheme: 'milklog',
};

// Hindi first, English on request. The choice is remembered on this phone.
(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('milklog.lang'); } catch (e) {}
  root.setAttribute('data-lang', saved === 'en' ? 'en' : 'hi');
  window.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('lang');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-lang') === 'hi' ? 'en' : 'hi';
      root.setAttribute('data-lang', next);
      try { localStorage.setItem('milklog.lang', next); } catch (e) {}
    });
  });
})();
