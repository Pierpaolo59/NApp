/* Service worker.
   File dell'app (pagina, script, testi, stile): prima chiede alla rete la versione nuova
   e usa la copia salvata solo se non c'è connessione (o se la rete non risponde entro 4 secondi).
   Icone: copia salvata, perché cambiano di rado. */
const CACHE = "camminare-insieme-v12";
const FILES = ["./", "./index.html", "./styles.css", "./app.js", "./content.js", "./manifest.webmanifest",
  "./icons/logo.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png"];
const TIMEOUT_MS = 4000;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== "camminare-insieme-meta").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function saveCopy(req, res) {
  if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
}
function fromCache(req) {
  return caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined))
    .then((hit) => hit || Response.error());
}
function networkFirst(req) {
  return new Promise((resolve) => {
    let done = false;
    const fallback = () => { if (!done) { done = true; resolve(fromCache(req)); } };
    const timer = setTimeout(fallback, TIMEOUT_MS);
    fetch(req, { cache: "no-cache" }).then((res) => {
      clearTimeout(timer);
      saveCopy(req, res);
      if (!done) { done = true; resolve(res); }
    }).catch(() => { clearTimeout(timer); fallback(); });
  });
}
function cacheFirst(req) {
  return caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || fetch(req).then((res) => saveCopy(req, res)))
    .catch(() => fromCache(req));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isIcon = url.pathname.includes("/icons/");
  e.respondWith(isIcon ? cacheFirst(req) : networkFirst(req));
});

// ---------- Promemoria quotidiano ----------
// Il telefono sveglia il service worker circa una volta al giorno (sincronizzazione periodica):
// mostriamo una notifica gentile, al massimo una al giorno e mai di notte. Tutto resta sul telefono.
const REM_TAG = "riflessione-del-giorno";
const REM_TEXTS = [
  "È pronta la riflessione di oggi. Ti va di leggerla?",
  "Un minuto per te: la riflessione di oggi ti aspetta.",
  "Solo per oggi: c'è una riflessione nuova per te.",
  "Come stai oggi? C'è una riflessione che ti aspetta.",
  "Un giorno alla volta. Ecco la riflessione di oggi.",
  "Ti lascio un pensiero per la giornata: apri e leggi.",
  "Buona giornata! La riflessione di oggi è pronta.",
];
async function remindOncePerDay() {
  const now = new Date();
  const h = now.getHours();
  if (h < 8 || h >= 22) return;                       // mai di notte
  const day = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
  const meta = await caches.open("camminare-insieme-meta");
  const last = await meta.match("/__ultimo-promemoria");
  if (last && (await last.text()) === day) return;    // già mandato oggi
  await meta.put("/__ultimo-promemoria", new Response(day));
  const start = new Date(now.getFullYear(), 0, 0);
  const n = Math.floor((now - start) / 864e5);
  await self.registration.showNotification("Camminare insieme 🌼", {
    body: REM_TEXTS[n % REM_TEXTS.length],
    icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "riflessione", renotify: false,
  });
}
self.addEventListener("periodicsync", (e) => {
  if (e.tag === REM_TAG) e.waitUntil(remindOncePerDay());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
