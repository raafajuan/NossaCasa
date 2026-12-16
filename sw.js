// Guarda só os arquivos do app, para abrir mais rápido. Dados financeiros nunca entram aqui.
const NOME = 'nossacasa-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('nossacasa-') && n !== NOME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(NOME).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
