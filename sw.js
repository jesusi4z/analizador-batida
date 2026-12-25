// Uso sin conexión. La app se pide siempre a la red y, si no hay, sale de la copia guardada.
// El detector, las fuentes y los iconos pesan y no cambian: se guardan la primera vez.
// Al cambiar de detector, sube el número de FIJO.
const APP = 'batida-app-v1', FIJO = 'batida-fijo-v1';
const BASE = ['./', 'analisis.js', 'figura.js', 'exportar.js', 'historial.js', 'librerias/mp4-muxer.js', 'manifest.webmanifest', 'iconos/icono-192.png'];
const enCurso = new Map();

const LETRA = ['barlow-latin-400', 'barlow-latin-500', 'barlow-latin-600', 'barlow-latin-700', 'barlow-condensed-latin-600', 'barlow-condensed-latin-700'].map(f => `fuentes/${f}-normal.woff2`);

self.addEventListener('install', e => e.waitUntil(Promise.all([caches.open(APP).then(c => c.addAll(BASE)), caches.open(FIJO).then(c => c.addAll(LETRA))]).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // solo se borran las copias de esta app: otras páginas del mismo dominio tienen las suyas
  for (const k of await caches.keys()) if (k.startsWith('batida-') && k !== APP && k !== FIJO) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const fijo = /\/(detector|fuentes|iconos)\//.test(u.pathname);
  e.respondWith(fijo ? guardado(e) : red(e));
});

async function guardado(e) {
  const c = await caches.open(FIJO), k = e.request.url;
  let r = await c.match(k); if (r) return r;
  if (enCurso.has(k)) { await enCurso.get(k); r = await c.match(k); if (r) return r; } // no se descarga dos veces
  r = await fetch(e.request);
  if (r.ok && r.status === 200) {
    const p = c.put(k, r.clone()).catch(() => { }).finally(() => enCurso.delete(k));
    enCurso.set(k, p); e.waitUntil(p);
  }
  return r;
}
async function red(e) {
  const c = await caches.open(APP), k = e.request.mode === 'navigate' ? self.registration.scope : e.request.url;
  try { const r = await fetch(k, { cache: 'no-cache' }); if (r.ok) e.waitUntil(c.put(k, r.clone())); return r; }
  catch (x) { const r = await c.match(k); if (r) return r; throw x; }
}
