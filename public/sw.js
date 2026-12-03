importScripts("/pwa-assets.js");

const CACHE_PREFIX = "thinkspace-offline-";
const PRECACHE = self.__THINKSPACE_PRECACHE;
const CACHE_NAME = `${CACHE_PREFIX}v2-${PRECACHE.version}`;
const OFFLINE_URL = "/offline.html";
const ASSETS = new Set(PRECACHE.assets);
const APP_PAGES = new Set(["/", "/documents"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(
        PRECACHE.assets.map((url) => new Request(url, { cache: "reload" }))
      ))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Only public app files are cached. Vault content stays encrypted in IndexedDB.
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    event.request.headers.get("RSC") === "1" ||
    url.searchParams.has("_rsc")
  ) {
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(async (error) => {
      const cache = await caches.open(CACHE_NAME);
      const offlinePage = await cache.match(
        APP_PAGES.has(url.pathname) ? url.pathname : OFFLINE_URL
      );
      if (offlinePage) return offlinePage;
      throw error;
    }));
    return;
  }

  if (ASSETS.has(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(url.pathname);
      return cached ?? fetch(event.request);
    }));
  }
});
