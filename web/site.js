// Where the Android app can be downloaded. Change it here and both pages follow.
window.MILKLOG = {
  apkUrl: 'https://github.com/ShadowNinja1210/milk-log/releases/latest',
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
