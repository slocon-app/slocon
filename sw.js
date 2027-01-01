'use strict';
// 画面のファイルを端末に置き、圏外でも開けるようにする。中身が変わると VERSION も変わり、次に開いたときに新しくなる
var VERSION = 'f917cd2370ce', FILES = ["app.js", "catalog.js", "data.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "logic.js", "manifest.webmanifest", "style.css", "web.css", "web.js"];
self.addEventListener('install', function (e) { e.waitUntil(caches.open('app-' + VERSION).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf('app-') === 0 && x !== 'app-' + VERSION; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), root = new URL('./', self.location.href).href; if (e.request.method !== 'GET' || u.href.indexOf(root) !== 0) return;
  if (u.href.indexOf(root + 'photo/') === 0) return e.respondWith(caches.open('photos').then(function (c) { return c.match(u.href); }).then(function (r) { return r || new Response('', { status: 404 }); }));
  var key = e.request.mode === 'navigate' ? root + 'index.html' : root + u.pathname.split('/').pop();
  e.respondWith(caches.open('app-' + VERSION).then(function (c) { return c.match(key); }).then(function (r) { return r || fetch(e.request); }));
});
