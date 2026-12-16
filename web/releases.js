// Public releases page. Reads the published rows of app_releases (public read) and draws them.
// Everything is written with textContent, so release notes can never inject markup.
(function () {
  var cfg = window.MILKLOG;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // A pair of spans, one per language; the CSS shows the one that is switched on.
  function bi(tag, cls, hi, en) {
    var box = el(tag, cls);
    var a = el('span', null, hi || en || ''); a.lang = 'hi';
    var b = el('span', null, en || hi || ''); b.lang = 'en';
    box.appendChild(a); box.appendChild(b);
    return box;
  }
  function date(iso) {
    var d = new Date(iso);
    var f = function (loc) { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(d); };
    return [f('hi-IN'), f('en-IN')];
  }
  function mb(bytes) { return (bytes / 1048576).toFixed(1) + ' MB'; }
  function cmp(a, b) {
    var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) { var d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
    return 0;
  }
  function list(items) {
    var ul = el('ul', 'notes');
    items.forEach(function (x) { ul.appendChild(el('li', null, x)); });
    return ul;
  }
  function notes(title_hi, title_en, hi, en) {
    var wrap = el('div', 'notegroup');
    if (!hi.length && !en.length) return null;
    wrap.appendChild(bi('h3', null, title_hi, title_en));
    var a = list(hi.length ? hi : en); a.lang = 'hi';
    var b = list(en.length ? en : hi); b.lang = 'en';
    wrap.appendChild(a); wrap.appendChild(b);
    return wrap;
  }

  function latestCard(r) {
    var card = el('div', 'card');
    var tags = el('div', 'tags');
    tags.appendChild(bi('span', 'tag', 'नया', 'Latest'));
    if (r.required) tags.appendChild(bi('span', 'tag warn', 'ज़रूरी अपडेट', 'Required update'));
    card.appendChild(tags);
    var h = el('h2', null, 'v' + r.version);
    card.appendChild(h);
    var d = date(r.created_at);
    var meta = bi('p', 'sub', d[0] + ' · ' + mb(r.file_size) + ' · Android ' + r.min_android + '+', d[1] + ' · ' + mb(r.file_size) + ' · Android ' + r.min_android + '+');
    card.appendChild(meta);
    if (r.summary_hi || r.summary_en) card.appendChild(bi('p', 'summary', r.summary_hi, r.summary_en));
    var a = el('a', 'btn'); a.href = '/download/' + r.version;
    a.appendChild(bi('span', null, 'ऐप डाउनलोड करें', 'Download the app'));
    card.appendChild(a);
    var major = notes('बड़े बदलाव', 'Major changes', r.major_hi, r.major_en); if (major) card.appendChild(major);
    var minor = notes('छोटे बदलाव', 'Minor changes', r.minor_hi, r.minor_en); if (minor) card.appendChild(minor);
    var sha = el('div', 'sha');
    sha.appendChild(el('span', 'k', 'SHA-256'));
    sha.appendChild(el('code', null, r.sha256));
    var copy = el('button', 'copy'); copy.type = 'button';
    copy.appendChild(bi('span', null, 'कॉपी', 'Copy'));
    copy.addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(r.sha256).catch(function () {});
    });
    sha.appendChild(copy);
    card.appendChild(sha);
    return card;
  }

  function olderCard(rows) {
    var card = el('div', 'card');
    card.appendChild(bi('h2', null, 'पुराने वर्ज़न', 'Earlier versions'));
    rows.forEach(function (r) {
      var row = el('a', 'oldrow'); row.href = '/download/' + r.version;
      row.appendChild(el('b', null, 'v' + r.version));
      var d = date(r.created_at);
      row.appendChild(bi('span', 'sub', d[0] + ' · ' + mb(r.file_size), d[1] + ' · ' + mb(r.file_size)));
      row.appendChild(el('span', 'apk', 'APK'));
      card.appendChild(row);
    });
    return card;
  }

  var url = cfg.supabaseUrl + '/rest/v1/app_releases?select=*&published=eq.true&order=created_at.desc&limit=100';
  fetch(url, { headers: { apikey: cfg.supabaseKey } })
    .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function (rows) {
      rows.sort(function (a, b) { return cmp(b.version, a.version); });
      var state = $('state');
      if (!rows.length) {
        state.textContent = '';
        state.appendChild(bi('p', 'sub', 'अभी कोई वर्ज़न नहीं है।', 'No versions yet.'));
        return;
      }
      state.hidden = true;
      $('latest').appendChild(latestCard(rows[0]));
      if (rows.length > 1) $('older').appendChild(olderCard(rows.slice(1)));
    })
    .catch(function () {
      var state = $('state');
      state.textContent = '';
      state.appendChild(bi('p', 'sub', 'वर्ज़न की सूची नहीं खुल पाई। इंटरनेट जाँचकर पेज दोबारा खोलें।', 'Could not load the versions. Check the internet and reload.'));
    });
})();
