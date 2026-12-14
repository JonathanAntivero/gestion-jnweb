const CACHE = "gestion-v3";
const BASE = ["./", "index.html", "css/styles.css", "config.js", "datos.js", "app.js", "cobros.js", "lib/jspdf.umd.min.js", "manifest.json", "fotos/logo2.jpg"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));
// Primero la red; la caché solo si no hay conexión. Los datos de Supabase no se cachean.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); } return r; })
    .catch(() => caches.match(e.request)));
});
