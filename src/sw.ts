// Network-first app shell cache so the app opens offline.
// The build id below is stamped in at build time, so every deploy makes a new worker (which triggers the update).
declare const self: ServiceWorkerGlobalScope;

const CACHE = "waypoint-__BUILD__";

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

async function networkFirst(req: Request): Promise<Response> {
  try {
    const res = await fetch(req);
    const copy = res.clone();
    void caches.open(CACHE).then((c) => c.put(req, copy));
    return res;
  } catch {
    return (await caches.match(req)) ?? (await caches.match("/")) ?? Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(networkFirst(e.request));
});

export {};
