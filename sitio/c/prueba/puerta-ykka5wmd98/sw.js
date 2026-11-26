// Puerta · funciona sin internet después de abrirla una vez
const CACHE = "puerta-pruebarsjy-v1";
const ARCHIVOS = ["./", "config.js", "../../../app/estilo.css", "../../../app/candado.js", "../../../app/nucleo.js", "../../../app/firma.js", "../../../app/comun.js", "../../../app/qrcode.js", "../../../app/datos-servidor.js", "../../../app/puerta.js", "../../../app/jsQR.js", "../../../app/icono.svg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("puerta-pruebarsjy") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("script.google.com") || url.hostname.endsWith("googleusercontent.com")) return;
  e.respondWith(fetch(req).then((r) => {
    if (r.ok || r.type === "opaque") { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
