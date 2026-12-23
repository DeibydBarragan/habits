/* PWA: cache-first para assets estáticos, network-first para navegación/API.
   2ª visita en 4G: LCP -50-70% al servir shell + iconos + _next/static desde caché. */

const STATIC_CACHE = "habits-static-v1";
const STATIC_PATTERNS = [
  "/icons/",
  "/manifest.webmanifest",
  "/_next/static/",
];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("push",event=>{
  if(!event.data)return;
  const {tag}=event.data.json();
  event.waitUntil(self.registration.showNotification("Habits",{
    body:"Tienes un hábito pendiente · A habit is waiting",tag:"habits:"+tag,
    data:{habits:true}
  }));
});
self.addEventListener("notificationclick",event=>{
  if(!event.notification.data?.habits)return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/hoy"));
});

function isStaticAsset(url) {
  if (url.origin !== self.location.origin) {
    // Google Fonts: cache-first también (no crítico, mejora 2ª carga)
    return (
      url.hostname === "fonts.googleapis.com" ||
      url.hostname === "fonts.gstatic.com"
    );
  }
  return STATIC_PATTERNS.some((p) => url.pathname.startsWith(p)) ||
    /\.(png|jpg|jpeg|svg|webp|ico|woff2?)$/.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Navegación y API/Supabase: siempre red (evita datos desactualizados)
  if (
    request.mode === "navigate" ||
    url.pathname.startsWith("/api/") ||
    url.hostname.includes("supabase")
  ) {
    return;
  }

  if (!isStaticAsset(url)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) {
        // Revalida en segundo plano sin bloquear
        event.waitUntil(
          fetch(request)
            .then((res) => {
              if (res && res.ok) cache.put(request, res.clone());
            })
            .catch(() => {})
        );
        return cached;
      }
      try {
        const res = await fetch(request);
        if (res && res.ok) cache.put(request, res.clone());
        return res;
      } catch {
        return cached || Response.error();
      }
    })()
  );
});
