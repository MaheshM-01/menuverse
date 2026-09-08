/**
 * MenuKit PWA Service Worker (Phase 3 v2)
 * Route-Based Cache Strategies:
 * 1. Static Assets (CSS, JS, Fonts, Images) -> CacheFirst
 * 2. Menu & Tenant APIs -> NetworkFirst with Cache Fallback
 * 3. Mutation APIs (Orders, Payments) -> NetworkOnly
 */

const STATIC_CACHE = "menukit-static-v3";
const API_CACHE = "menukit-api-v3";

const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/favicon.ico",
];

// Install: Pre-cache core shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: Purge old cache versions
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== STATIC_CACHE && key !== API_CACHE) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch: Strategy by route
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // 1. Ignore non-GET requests (handled by client offline sync queue)
  if (event.request.method !== "GET") {
    return;
  }

  // 2. NetworkFirst for Menu & Catalog API endpoints
  if (url.pathname.startsWith("/api/v1/menu") || url.pathname.startsWith("/api/v1/store")) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(API_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 3. CacheFirst for Static Assets (bundles, images, fonts)
  if (
    url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|webp|woff2|woff|ttf)$/) ||
    url.hostname.includes("fonts.gstatic.com") ||
    url.hostname.includes("fonts.googleapis.com")
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) {
          // Revalidate in background
          fetch(event.request)
            .then((res) => {
              if (res.status === 200) {
                caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, res));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(event.request).then((res) => {
          if (res.status === 200) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 4. Default: Network with Cache Fallback
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request) || caches.match("/"))
  );
});
