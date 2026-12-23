const STATIC_CACHE = "habits-static-v3";
const shell = ["/offline.html", "/agenda.js"];
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await cache.addAll(shell.map((path) => new Request(path, { cache: "reload" })));
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => /^habits-static-v\d+$/.test(k) && k !== STATIC_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  const { tag } = event.data.json();
  event.waitUntil(
    self.registration.showNotification("Habits", {
      body: "Tienes un hábito pendiente · A habit is waiting",
      tag: "habits:" + tag,
      data: { habits: true },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  if (!event.notification.data?.habits) return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/hoy"));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.search ||
    request.headers.has("rsc") ||
    request.headers.has("authorization")
  )
    return;
  if (
    request.mode === "navigate" &&
    ["/", "/hoy", "/habitos", "/informes", "/ajustes"].includes(url.pathname)
  ) {
    event.respondWith(
      fetch(request).catch(async () => (await caches.open(STATIC_CACHE)).match("/offline.html")),
    );
    return;
  }
  if (
    !shell.includes(url.pathname) &&
    !url.pathname.startsWith("/_next/static/") &&
    !url.pathname.startsWith("/icons/")
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (
        response.ok &&
        !response.redirected &&
        !/private|no-store/i.test(response.headers.get("cache-control") || "")
      ) {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })(),
  );
});
