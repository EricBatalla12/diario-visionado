// Abrir KIROKU sin conexión, y más deprisa con ella.
//
// Se guarda una copia completa de la web (la lista y las huellas salen de
// version.json). Al abrir con conexión se pregunta solo por version.json: si es
// la misma versión, todo sale de la copia (antes, una pregunta por archivo: unas
// 80 por visita). Si hay una nueva, o no contesta en 3 s, todo se pide a la red
// como siempre, así que un despliegue se ve al momento. Si la red falla, la copia.
//
// En local (localhost) no se usa con conexión: al editar un archivo sin rehacer
// version.json saldría el viejo.
//
// La copia es de una sola versión: se baja entera a una caché nueva, se
// comprueba la huella de cada archivo y solo entonces sustituye a la anterior.
// Si algo no cuadra (un despliegue a medias, version.json sin rehacer) se
// queda la que había. Y quien abre desde la copia recibe todo de la copia:
// nunca se mezclan módulos de dos versiones.
const META = "kiroku-meta", PRE = "kiroku-copia-", FUENTES = "kiroku-fuentes";
const LOCAL = /^(localhost|127\.)/.test(location.hostname);
const deCopia = new Map();   // pestañas que se abrieron desde la copia → su caché

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (ev) => ev.waitUntil((async () => {
  // La petición de la página sale a la vez que despierta el service worker
  await self.registration.navigationPreload?.enable().catch(() => {});
  await self.clients.claim();
})()));

const meta = async () => { try { return await (await (await caches.open(META)).match("/vigente"))?.json() || null; } catch { return null; } };
const huella = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);

let enCurso = null;
function actualiza() { return enCurso ||= copia().catch(() => {}).finally(() => (enCurso = null)); }
async function copia() {
  const r = await fetch("/version.json", { cache: "no-store" });
  if (!r.ok) return;
  const nueva = await r.json(), vieja = await meta();
  if (vieja?.id === nueva.id && await caches.has(PRE + nueva.id)) return;
  const destino = await caches.open(PRE + nueva.id), antes = vieja ? await caches.open(PRE + vieja.id) : null;
  const cola = Object.entries(nueva.archivos);
  let bien = true;
  const uno = async () => {
    for (let x; bien && (x = cola.shift());) {
      const [ruta, sha] = x;
      // Lo que no ha cambiado se copia de la anterior
      let res = vieja?.archivos[ruta] === sha ? await antes.match(ruta) : null;
      if (!res) {
        res = await fetch(ruta, { cache: "no-cache" }).catch(() => null);
        if (!res?.ok || res.redirected || await huella(await res.clone().arrayBuffer()) !== sha) { bien = false; return; }
      }
      await destino.put(ruta, res);
    }
  };
  await Promise.all(Array.from({ length: 6 }, uno));
  if (!bien) { await caches.delete(PRE + nueva.id); return; }
  await (await caches.open(META)).put("/vigente", new Response(JSON.stringify(nueva)));
  for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== PRE + nueva.id) await caches.delete(k);
}
self.addEventListener("message", (ev) => { if (ev.data === "actualiza") ev.waitUntil(actualiza()); });

async function guardado(ruta) {
  const v = await meta();
  return v ? (await caches.open(PRE + v.id)).match(ruta) : undefined;
}

// ¿La copia es de la versión publicada ahora mismo? Su nombre, o null
async function alDia() {
  if (LOCAL) return null;
  const v = await meta();
  if (!v) return null;
  try {
    const r = await fetch("/version.json", { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return r.ok && (await r.json()).id === v.id && await caches.has(PRE + v.id) ? PRE + v.id : null;
  } catch { return null; }
}
async function navega(ev) {
  const nombre = await alDia();
  if (nombre) {
    const c = await caches.open(nombre), r = await c.match("/");
    // La portada también de la copia: nunca se mezclan dos versiones
    if (r) { ev.waitUntil(Promise.resolve(ev.preloadResponse).catch(() => {})); deCopia.set(ev.resultingClientId, c); return r; }
  }
  try { return (await ev.preloadResponse) || await fetch(ev.request); }
  catch (err) {
    const v = await meta(), c = v && await caches.open(PRE + v.id), r = await c?.match("/");
    if (!r) throw err;
    deCopia.set(ev.resultingClientId, c);
    return r;
  }
}
// La hoja de las fuentes de Google: la guardada al momento (su dirección
// cambia si cambian los caracteres). Los archivos de fuente y las portadas ya
// los guarda el navegador por su cuenta.
async function fuente(ev) {
  const c = await caches.open(FUENTES), ya = await c.match(ev.request.url);
  const red = fetch(ev.request.url, { mode: "cors", credentials: "omit" }).then(async (r) => {
    if (r.ok) { await c.put(ev.request.url, r.clone()); const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 8))) await c.delete(k); }
    return r;
  });
  if (!ya) return red;
  ev.waitUntil(red.catch(() => {}));
  return ya;
}

self.addEventListener("fetch", (ev) => {
  const q = ev.request, u = new URL(q.url);
  if (q.method !== "GET") return;
  if (u.origin === "https://fonts.googleapis.com") return ev.respondWith(fuente(ev));
  // La visita (/visita/, 1.0 AA) tampoco: va siempre de la red
  if (u.origin !== location.origin || u.pathname.startsWith("/_prueba/") || u.pathname.startsWith("/visita/")) return;
  if (q.mode === "navigate") return ev.respondWith(u.pathname === "/" || u.pathname === "/index.html" ? navega(ev) : fetch(q));
  // Lo que la web pide sin caché (version.json, recargar a mano) y /api/, a la red
  if (navigator.onLine && (q.cache === "no-store" || q.cache === "reload" || u.pathname.startsWith("/api/"))) return;
  const c = deCopia.get(ev.clientId);
  if (c) ev.respondWith(c.match(u.pathname).then((r) => r || fetch(q)));
  else if (!navigator.onLine) ev.respondWith(guardado(u.pathname).then((r) => r || fetch(q)));
});
