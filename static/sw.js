// Service worker: deixa o RC instalável e abrindo a tela mesmo sem internet.
// A API (/api/...) nunca é guardada: os comandos sempre vão ao servidor.
const CACHE = "rc-v4";
const ARQUIVOS = [
  "/", "/index.html", "/style.css", "/app.js",
  "/estoque", "/estoque.html", "/estoque.js",
  "/fiado", "/fiado.html", "/fiado.js",
  "/preco", "/preco.html", "/preco.js",
  "/manifest.webmanifest", "/icon-192.png", "/icon-512.png",
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Primeiro tenta a internet (sempre a versão nova); se falhar, usa o que está guardado.
self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) {
    return;
  }
  ev.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match("/index.html")))
  );
});
