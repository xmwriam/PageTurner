/**
 * PageTurner Service Worker — offline app shell and font/asset caching.
 * Book content and queued reading progress live in IndexedDB (see src/lib/offline-db.js),
 * so Supabase API and Storage traffic always bypasses this cache.
 */
const CACHE_NAME = "pageturner-shell-v1";
const APP_SHELL = ["/", "/index.html", "/reader.html", "/remote.html", "/logo.svg", "/manifest.webmanifest"];
const FONT_ORIGINS = new Set(["https://fonts.googleapis.com", "https://fonts.gstatic.com"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackUrl = null) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return (
      (await cache.match(request, { ignoreSearch: true })) ??
      (fallbackUrl ? await cache.match(fallbackUrl, { ignoreSearch: true }) : null) ??
      Response.error()
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  return cached ?? (await networkPromise) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Cache Google Fonts so EB Garamond and Inter stay sharp offline.
  if (FONT_ORIGINS.has(url.origin)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Never intercept cross-origin APIs (Supabase Auth, REST, Realtime, Storage).
  if (url.origin !== self.location.origin) return;

  // HTML page navigations: prefer fresh builds online, fall back to cached shell offline.
  if (request.mode === "navigate") {
    const fallback = url.pathname.endsWith("reader.html")
      ? "/reader.html"
      : url.pathname.endsWith("remote.html")
        ? "/remote.html"
        : "/index.html";
    event.respondWith(networkFirst(request, fallback));
    return;
  }

  // Hashed Vite build assets are immutable: serve straight from cache.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Other same-origin static files (icons, manifest, dev modules).
  event.respondWith(staleWhileRevalidate(request));
});
