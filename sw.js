// Hra aj bez internetu (hra sám). Sieť má vždy prednosť, takže hráč nikdy neostane pri starej verzii; pamäť sa použije len pri výpadku.
// shortcut: do pamäte ide len to, čo sa už raz načítalo (hraná mapa, počuté hlasy), a video nie (prehliadač ho pýta po kúskoch). Úplné stiahnutie vopred = zoznam súborov pri inštalácii.
const C = 'svagor-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || r.headers.has('range')) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.status === 200) {
      const copy = res.clone();
      caches.open(C).then(async (k) => { for (const old of await k.keys(r, { ignoreSearch: true })) if (old.url !== r.url) k.delete(old); k.put(r, copy); }); // staré verzie (?v=) toho istého súboru preč
    }
    return res;
  }, () => caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then((m) => m || Response.error())));
});
