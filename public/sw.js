// Веб-версия без сети: всё, что игра загрузила, лежит в кэше браузера. Файлы из assets/ с хешем в имени не меняются —
// их берём из кэша сразу; страницу и картинки — из сети, а нет сети — из кэша. В приложениях не нужен: там файлы внутри.
const CACHE = 'hay-wagon-1';
const own = (url) => new URL(url).origin === location.origin;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Игра прислала список своих файлов: чего нет — докачать, старые сборки — убрать.
self.addEventListener('message', (e) => {
  const files = e.data?.files;
  if (!Array.isArray(files)) return;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const have = new Set((await cache.keys()).map((r) => r.url));
      const want = new Set(files.filter(own));
      for (const url of want) if (!have.has(url)) await cache.add(url).catch(() => undefined);
      for (const url of have) if (url.includes('/assets/') && !want.has(url)) await cache.delete(url);
      e.source?.postMessage({ cached: want.size });
    })(),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !own(request.url)) return;
  const page = request.mode === 'navigate';
  // Страница одна на все ?lang= и ?level=.
  const key = page ? self.registration.scope : request.url;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (request.url.includes('/assets/')) {
        const hit = await cache.match(key, { ignoreVary: true });
        if (hit) return hit;
      }
      try {
        const res = await fetch(request);
        if (res.status === 200 && (!page || request.url.split('?')[0] === key)) e.waitUntil(cache.put(key, res.clone()));
        return res;
      } catch (err) {
        const hit = await cache.match(key, { ignoreVary: true });
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});
