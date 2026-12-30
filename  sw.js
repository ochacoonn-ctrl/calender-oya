const CACHE_NAME = "creamlife-oya-cache-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 1ファイル失敗しても他をキャッシュできるように個別登録
      await Promise.allSettled(
        APP_SHELL.map((asset) => cache.add(asset).catch(() => null))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached =
        (await cache.match(req)) ||
        (await cache.match(req, { ignoreSearch: true })) ||
        (req.mode === "navigate"
          ? await cache.match("./index.html", { ignoreSearch: true })
          : null);

      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            cache.put(req, res.clone()).catch(() => {});
            if (req.mode === "navigate") {
              cache.put("./index.html", res.clone()).catch(() => {});
            }
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        // 通信制限中はキャッシュを即返し、裏更新は握りつぶす
        event.waitUntil(networkFetch);
        return cached;
      }

      const netRes = await networkFetch;
      return (
        netRes || (await cache.match("./index.html", { ignoreSearch: true }))
      );
    })
  );
});
