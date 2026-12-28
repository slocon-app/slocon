'use strict';
/* ホーム画面に追加して使う版（iPhone など）で、Android の Bridge と同じ窓口を用意する。
   記録は localStorage、写真は Cache Storage。どちらもこの端末の中だけで、通信はしない。 */
(function () {
  var PHOTOS = 'photos', got = [], failed = 0, want = false, lock = null;
  var ios = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  var ID = /^[a-z0-9]{8,40}$/, FILE = /^photos\/([a-z0-9]{8,40})(\.t)?\.jpg$/;
  function url(name) { return new URL('photo/' + name, location.href).href; }
  function box() { return caches.open(PHOTOS); }

  /* ---------- 写真 ---------- */
  function decode(file) {
    return new Promise(function (ok, ng) { var im = new Image(), u = URL.createObjectURL(file); im.onload = function () { ok(im); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }; im.onerror = function () { URL.revokeObjectURL(u); ng(new Error('image')); }; im.src = u; });
  }
  function shrink(src, w, h, s, q) {
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.floor(w * s)); c.height = Math.max(1, Math.floor(h * s));
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    return new Promise(function (ok, ng) { c.toBlob(function (b) { c.width = c.height = 0; if (b) ok(b); else ng(new Error('jpeg')); }, 'image/jpeg', q); });
  }
  function put(c, name, blob) { return c.put(url(name), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); }
  // 縮小して取り込む。撮影場所などの情報は残らない。大きさの決め方は Android 版と同じ
  async function addPhoto(file) {
    var id = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    var im = await decode(file), w = im.naturalWidth, h = im.naturalHeight, m = Math.min(w, h), c = await box();
    try {
      await put(c, id + '.jpg', await shrink(im, w, h, Math.min(1, Math.sqrt((m <= 1440 ? 16e6 : 5e6) / (w * h))), 0.88));
      await put(c, id + '.t.jpg', await shrink(im, w, h, Math.min(1, 260 / m, 1400 / Math.max(w, h)), 0.8));
    } catch (e) { await drop([id]); throw e; }
    return id;
  }
  async function drop(ids) { var c = await box(); for (var i = 0; i < ids.length; i++) if (ID.test(ids[i])) { await c.delete(url(ids[i] + '.jpg')); await c.delete(url(ids[i] + '.t.jpg')); } }
  function choose(opt, done) {
    var i = document.createElement('input'); i.type = 'file'; i.style.display = 'none'; Object.keys(opt).forEach(function (k) { if (opt[k] === true) i.setAttribute(k, ''); else if (opt[k]) i.setAttribute(k, opt[k]); });
    var end = function (l) { if (!i) return; i.remove(); i = null; done(l); };
    i.addEventListener('change', function () { end(Array.from(i.files)); }); i.addEventListener('cancel', function () { end([]); });
    document.body.appendChild(i); i.click();
  }
  async function take(files) {
    for (var i = 0; i < files.length; i++) try { got.push(await addPhoto(files[i])); } catch (e) { failed++; }
    if (window.onPhotos) window.onPhotos();
  }

  /* ---------- zip（Android 版のバックアップと相互に読める） ---------- */
  var T = []; for (var n = 0; n < 256; n++) { var v = n; for (var k = 0; k < 8; k++) v = v & 1 ? 0xEDB88320 ^ (v >>> 1) : v >>> 1; T[n] = v >>> 0; }
  function crc(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // [{name, data:Uint8Array}] 圧縮なし
    var parts = [], dir = [], pos = 0, d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), size = 0;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), sum = crc(f.data), a = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      a.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
      [[a, 4], [c, 6]].forEach(function (x) { var v = x[0], o = x[1]; v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, f.data.length, true); v.setUint32(o + 18, f.data.length, true); v.setUint16(o + 22, name.length, true); });
      c.setUint32(42, pos, true); parts.push(a.buffer, name, f.data); dir.push(c.buffer, name); pos += 30 + name.length + f.data.length; size += 46 + name.length;
    });
    var e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, pos, true);
    return new Blob(parts.concat(dir, e.buffer), { type: 'application/zip' });
  }
  async function unzip(buf, each) {
    var v = new DataView(buf), e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
    var num = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
    for (var i = 0; i < num; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
      var how = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), len = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (full > 40 * 1024 * 1024) throw new Error('too large'); if (name !== 'data.json' && !FILE.test(name)) continue;
      var d = new Uint8Array(buf, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), len);
      if (how === 8) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); else if (how) throw new Error('method');
      if (d.length !== full || crc(d) !== sum) throw new Error('broken'); await each(name, d);
    }
  }

  /* ---------- ファイルの受け渡し ---------- */
  function deliver(blob, name) {
    var f = new File([blob], name, { type: blob.type }), can = ios && navigator.canShare && navigator.canShare({ files: [f] });
    if (!can) { var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); return window.onFileSaved(true); }
    // 準備に時間がかかると共有画面を開けないことがあるので、そのときはもう一度押してもらう
    var go = function () { return navigator.share({ files: [f] }).then(function () { window.onFileSaved(true); }); };
    go().catch(function (e) { if (e.name === 'AbortError') return; ask('バックアップの準備ができました', '保存先に「“ファイル”に保存」を選んでください。', '保存先を選ぶ', function () { go().catch(function (e) { if (e.name !== 'AbortError') window.onFileSaved(false); }); }); });
  }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; }
  function ask(title, text, label, on) {
    var o = el('div', 'webask'), c = el('div', 'card'), y = el('button', 'btn main wide', label), z = el('button', 'btn wide gap', 'やめる'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title);
    y.onclick = function () { o.remove(); on(); }; z.onclick = function () { o.remove(); }; c.append(el('h2', '', title), el('p', '', text), y, z); o.appendChild(c); document.body.appendChild(o); y.focus();
  }
  async function backup(name, json, ids) {
    var files = [{ name: 'data.json', data: new TextEncoder().encode(json) }], c = await box();
    for (var i = 0; i < ids.length; i++) for (var s of ['.jpg', '.t.jpg']) { var r = ID.test(ids[i]) && await c.match(url(ids[i] + s)); if (r) files.push({ name: 'photos/' + ids[i] + s, data: new Uint8Array(await r.arrayBuffer()) }); }
    deliver(zip(files), name);
  }
  async function restore(file) {
    var text = '', added = [];
    try {
      var buf = await file.arrayBuffer(), head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
      if (head[0] === 0x50 && head[1] === 0x4B) { var c = await box(); await unzip(buf, async function (name, d) {
        if (name === 'data.json') { text = new TextDecoder().decode(d); return; }
        var m = FILE.exec(name), u = url(m[1] + (m[2] || '') + '.jpg'); if (await c.match(u)) return; if (added.indexOf(m[1]) < 0) added.push(m[1]); await put(c, m[1] + (m[2] || '') + '.jpg', d);
      }); } else text = new TextDecoder().decode(buf);
    } catch (e) { text = ''; }
    window.onFileText(text, added);
  }

  /* ---------- 画面を消さない ---------- */
  async function awake() {
    if (!navigator.wakeLock) return;
    if (want && !lock && document.visibilityState === 'visible') { try { var l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; }); if (!want) l.release(); } catch (e) { /* 省電力モードなど。次の操作で試す */ } }
    else if (!want && lock) lock.release();
  }

  window.Native = {
    web: true, canVibrate: !!navigator.vibrate && !ios,
    load: function (k) { return localStorage.getItem('jn.' + k) || ''; },
    save: function (k, s) { try { localStorage.setItem('jn.' + k, s); return true; } catch (e) { return false; } },
    vibrate: function (ms) { if (navigator.vibrate) navigator.vibrate(ms); },
    keepOn: function (on) { want = on; awake(); },
    turned: function () { var o = screen.orientation; return o && o.type ? o.type.indexOf('landscape') === 0 : Math.abs(window.orientation || 0) === 90; },
    pickPhotos: function (max) { choose({ accept: 'image/*', multiple: max > 1 }, function (l) { failed += Math.max(0, l.length - max); take(l.slice(0, max)); }); },
    takePhoto: function () { choose({ accept: 'image/*', capture: 'environment' }, take); },
    pullPhotos: function () { var r = JSON.stringify({ ids: got, failed: failed }); got = []; failed = 0; return r; },
    deletePhotos: function (ids) { drop(JSON.parse(ids)).catch(function () {}); },
    saveFile: function (name, mime, text) { deliver(new Blob([text], { type: mime }), name); },
    saveBackup: function (name, json, ids) { backup(name, json, JSON.parse(ids)).catch(function () { window.onFileSaved(false); }); },
    openFile: function () { choose({ accept: '.zip,.json,application/zip,application/json' }, function (l) { if (l[0]) restore(l[0]); }); }
  };

  /* ---------- iPhone の画面まわり ---------- */
  document.addEventListener('touchstart', function () {}, { passive: true }); // 押した見た目（:active）を出す
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }); // 連打中に画面全体が拡大されるのを防ぐ
  var vv = window.visualViewport; if (vv && ios) { var kb = function () { document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px'); }; vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); document.addEventListener('focusout', function () { setTimeout(function () { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) window.scrollTo(0, 0); }, 80); }); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  /* ---------- 追加の案内 ---------- */
  // Safari で開いた画面とホーム画面のアプリは保存場所が別なので、使い始める前に追加してもらう
  if (ios && !installed && !sessionStorage.getItem('jn.try')) document.addEventListener('DOMContentLoaded', function () {
    var o = el('div', 'install'), l = el('ol'), t = el('button', 'btn wide', '追加せずに試す');
    ['Safariの共有ボタン（□に↑の印）を押す。見当たらないときは「…」を押して「共有」を選ぶ', '「ホーム画面に追加」を選び、「追加」を押す', 'ホーム画面にできた「スロコン」から開く'].forEach(function (x) { l.appendChild(el('li', '', x)); });
    var im = el('img'); im.src = 'icon-180.png'; im.alt = ''; im.width = im.height = 84;
    t.onclick = function () { sessionStorage.setItem('jn.try', '1'); o.remove(); };
    o.append(im, el('h1', '', 'ホーム画面に追加してください'), l, el('p', 'sub', 'LINEなどの中で開いているときは、先にSafariで開き直してください。ここで試した記録は、ホーム画面のアプリには引き継がれません。'), t); document.body.appendChild(o);
  });
})();
