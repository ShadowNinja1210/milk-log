// Owner-only release publisher. Everything is checked again by the database (row level security),
// so a stranger who opens this page can look at it but cannot upload or publish anything.
(function () {
  var cfg = window.MILKLOG;
  var MAX_BYTES = 52428800; // 50 MiB, the free plan's limit for one file
  var MIME = 'application/vnd.android.package-archive';
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'milklog-admin-auth' },
  });
  var $ = function (id) { return document.getElementById(id); };
  var session = null;
  var busy = false;

  function say(id, text, bad) {
    var n = $(id); n.textContent = text || ''; n.className = 'msg' + (bad ? ' bad' : '');
  }
  function lines(id) {
    return $(id).value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function cmp(a, b) {
    var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) { var d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
    return 0;
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
  function explain(err) {
    var m = (err && (err.message || err.error_description || err.error)) || String(err);
    if (/row-level security|violates row|42501|not allowed|Unauthorized|403/i.test(m)) return 'This Google account is not allowed to publish.';
    if (/duplicate|already exists|23505|409/i.test(m)) return 'That version already exists. Use a new version number.';
    if (/exceeded the maximum|too large|413|payload/i.test(m)) return 'The file is over 50 MB. Build a smaller APK.';
    return m;
  }

  /* ---------- sign in ---------- */
  function show(signedIn) { $('signin').hidden = signedIn; $('app').hidden = !signedIn; }
  $('signin-btn').addEventListener('click', function () {
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/admin' } })
      .then(function (r) { if (r.error) say('signin-msg', explain(r.error), true); });
  });
  $('signout').addEventListener('click', function () { sb.auth.signOut().then(function () { location.reload(); }); });

  /* ---------- list ---------- */
  function row(r) {
    var box = document.createElement('div'); box.className = 'rel';
    var head = document.createElement('div'); head.className = 'relhead';
    var b = document.createElement('b'); b.textContent = 'v' + r.version;
    var meta = document.createElement('span'); meta.className = 'sub';
    meta.textContent = new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + mb(r.file_size);
    head.appendChild(b); head.appendChild(meta);
    if (!r.published) { var d = document.createElement('span'); d.className = 'tag warn'; d.textContent = 'Hidden'; head.appendChild(d); }
    if (r.required) { var q = document.createElement('span'); q.className = 'tag warn'; q.textContent = 'Required'; head.appendChild(q); }
    box.appendChild(head);

    var acts = document.createElement('div'); acts.className = 'acts';
    function act(label, fn, danger) {
      var x = document.createElement('button'); x.type = 'button'; x.className = 'mini' + (danger ? ' danger' : ''); x.textContent = label;
      x.addEventListener('click', function () { if (!busy) fn(); });
      acts.appendChild(x);
    }
    act(r.published ? 'Hide from public' : 'Publish', function () { patch(r.id, { published: !r.published }); });
    act(r.required ? 'Make optional' : 'Make required', function () { patch(r.id, { required: !r.required }); });
    act('Delete', function () {
      if (!window.confirm('Delete v' + r.version + ' and its APK file? Phones that already have it keep working.')) return;
      remove(r);
    }, true);
    box.appendChild(acts);
    return box;
  }
  function patch(id, change) {
    sb.from('app_releases').update(change).eq('id', id).then(function (r) {
      if (r.error) say('msg', explain(r.error), true); else load();
    });
  }
  function remove(r) {
    sb.from('app_releases').delete().eq('id', r.id).then(function (res) {
      if (res.error) { say('msg', explain(res.error), true); return; }
      return sb.storage.from('releases').remove([r.file_path]).then(function () { say('msg', 'Deleted v' + r.version + '.'); load(); });
    });
  }
  function load() {
    return sb.from('app_releases').select('*').order('created_at', { ascending: false }).then(function (r) {
      var list = $('list'); list.textContent = '';
      if (r.error) { var e = document.createElement('p'); e.className = 'msg bad'; e.textContent = explain(r.error); list.appendChild(e); return; }
      var rows = r.data.sort(function (a, b) { return cmp(b.version, a.version); });
      if (!rows.length) { var p = document.createElement('p'); p.className = 'sub'; p.textContent = 'Nothing published yet.'; list.appendChild(p); return; }
      rows.forEach(function (x) { list.appendChild(row(x)); });
      if (!$('version').value) {
        var top = rows[0].version.split('.').map(Number);
        $('version').value = top[0] + '.' + top[1] + '.' + (top[2] + 1);
      }
    });
  }

  /* ---------- publish ---------- */
  function upload(path, file, token, onProgress) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('POST', cfg.supabaseUrl + '/storage/v1/object/releases/' + encodeURIComponent(path));
      x.setRequestHeader('apikey', cfg.supabaseKey);
      x.setRequestHeader('Authorization', 'Bearer ' + token);
      x.setRequestHeader('Content-Type', MIME);
      x.setRequestHeader('x-upsert', 'false');
      x.setRequestHeader('cache-control', 'max-age=3600');
      x.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = function () { if (x.status >= 200 && x.status < 300) resolve(); else reject(new Error(x.status + ' ' + x.responseText)); };
      x.onerror = function () { reject(new Error('The upload could not start. Check the internet.')); };
      x.send(file);
    });
  }
  function setBusy(on) { busy = on; $('publish').disabled = on; $('publish').textContent = on ? 'Publishing…' : 'Upload and publish'; }
  function progress(f) { $('bar').hidden = f == null; $('fill').style.width = Math.round((f || 0) * 100) + '%'; }

  $('publish').addEventListener('click', function () {
    if (busy) return;
    var file = $('file').files[0];
    var version = $('version').value.trim();
    say('msg', '');
    if (!file) return say('msg', 'Pick the APK file first.', true);
    if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)) return say('msg', 'Version must look like 1.1.0.', true);
    if (file.size > MAX_BYTES) return say('msg', 'The file is ' + mb(file.size) + '. The limit is 50 MB.', true);
    if (!$('summary_hi').value.trim() && !$('summary_en').value.trim()) return say('msg', 'Write a one-line summary (Hindi or English).', true);
    var path = 'milklog-' + version + '.apk';
    var token = session.access_token;
    setBusy(true); progress(0);

    file.slice(0, 4).arrayBuffer().then(function (head) {
      var h = new Uint8Array(head);
      if (!(h[0] === 0x50 && h[1] === 0x4b)) throw new Error('This does not look like an APK file.');
      say('msg', 'Checking the file…');
      return sb.from('app_releases').select('id').eq('version', version);
    }).then(function (r) {
      if (r.error) throw r.error;
      if (r.data.length) throw new Error('Version ' + version + ' already exists. Use a new version number.');
      return file.arrayBuffer();
    }).then(function (buf) { return crypto.subtle.digest('SHA-256', buf); }).then(function (digest) {
      var sha = hex(digest);
      say('msg', 'Uploading ' + mb(file.size) + '…');
      // A leftover file from a failed earlier attempt has no release row, so it is safe to clear.
      return sb.storage.from('releases').remove([path]).then(function () {
        return upload(path, file, token, progress);
      }).then(function () { return sha; });
    }).then(function (sha) {
      progress(1);
      say('msg', 'Saving the release…');
      return sb.from('app_releases').insert({
        version: version, file_path: path, file_size: file.size, sha256: sha,
        min_android: $('minandroid').value.trim() || '7.0',
        summary_hi: $('summary_hi').value.trim(), summary_en: $('summary_en').value.trim(),
        major_hi: lines('major_hi'), major_en: lines('major_en'),
        minor_hi: lines('minor_hi'), minor_en: lines('minor_en'),
        required: $('required').checked, published: true,
      });
    }).then(function (r) {
      if (r.error) throw r.error;
      say('msg', 'Published v' + version + '. https://milklog.refactrix.com/download/latest now gives this file.');
      ['file', 'version', 'summary_hi', 'summary_en', 'major_hi', 'major_en', 'minor_hi', 'minor_en'].forEach(function (id) { $(id).value = ''; });
      $('required').checked = false;
      progress(null);
      return load();
    }).catch(function (err) {
      progress(null);
      say('msg', explain(err), true);
    }).then(function () { setBusy(false); });
  });

  /* ---------- start ---------- */
  sb.auth.getSession().then(function (r) {
    if (r.error) say('signin-msg', explain(r.error), true);
    session = r.data && r.data.session;
    if (!session) { show(false); return; }
    show(true);
    $('who').textContent = (session.user && session.user.email) || 'Signed in';
    load();
  });
  sb.auth.onAuthStateChange(function (_e, s) { session = s; });
})();
