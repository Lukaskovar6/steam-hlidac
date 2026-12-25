const V = 'hlidac-6', SHELL = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'config.json', 'icons/192.png', 'fonts/bg-latin.woff2', 'fonts/bg-ext.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
// Nejdriv sit, bez spojeni posledni ulozena verze
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(V), key = u.pathname.endsWith('/') ? './' : u.origin + u.pathname;
    try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(key, r.clone())); return r; }
    catch (x) { const r = await c.match(key); if (!r) throw x; const hd = new Headers(r.headers); hd.set('x-offline', '1'); return new Response(r.body, { status: 200, headers: hd }); }
  })());
});
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* prazdna zprava */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Steam hlídač', { body: m.body || '', tag: m.tag, image: m.image, icon: 'icons/192.png', badge: 'icons/badge.png', data: { hash: m.hash || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data?.hash || ''), self.registration.scope).href;
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: 'window' }))[0];
    if (w) { await w.navigate(url).catch(() => {}); return w.focus(); }
    return self.clients.openWindow(url);
  })());
});
