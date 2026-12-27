const STATIC_CACHE = 'lumina-static-v1';
const AI_MODEL_CACHE = 'lumina-ai-models-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(['/', '/manifest.webmanifest', '/icon.svg']))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== AI_MODEL_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Cache-first cho các file model AI tách nền & ONNX WASM để dùng offline sau lần tải đầu
  const isAiAsset =
    url.pathname.endsWith('.onnx') ||
    url.pathname.endsWith('.wasm') ||
    url.hostname.includes('imgly') ||
    url.hostname.includes('jsdelivr') ||
    url.pathname.includes('/models/');

  if (isAiAsset) {
    event.respondWith(
      caches.open(AI_MODEL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      })
    );
    return;
  }

  // Network-first cho tài nguyên cùng nguồn (HTML/JS/CSS) để luôn cập nhật bản mới khi có mạng
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
