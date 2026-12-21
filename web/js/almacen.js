// El archivo vive en Supabase. Aquí se guarda una copia en memoria con la que
// pintan las vistas al instante; cada cambio se aplica a esa copia y se manda
// a la base de datos por una cola que agrupa los cambios seguidos (pulsar +1
// episodio cinco veces es una sola escritura) y reintenta si falla la red.
//
// También lleva el "sujeto": de quién es el archivo que se está mirando. Por
// defecto el tuyo; al visitar a un amigo, el suyo, en solo lectura.

import { sb, entradasDe, guardaFilas, perfilPorAlias, cambiaPerfil, traduce, puedoVer, aciertosDe, cartasDe, gachaDe, logrosDe } from "./nube.js";
import { saneaMedia, mismaFicha, igual, entero, enRango } from "./sanea.js";
import * as copiaLocal from "./copia.js";
import { apartadosDe } from "./ui.js";

const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = (motivo) => { programaCopia(); oyentes.forEach((fn) => fn(motivo)); };

let yo = null;          // perfil propio { id, alias, nombre, avatar_url }
let mias = [];          // entradas propias
let sujeto = null;      // null = tú; si no, { perfil, entradas, bloqueado } del amigo visitado
let historial = [];     // deshacer: [{ uid: copia previa | null }]
let misAciertos = 0;    // recomendaciones tuyas que otros puntuaron con 9+ (logro Ojo clínico)

// Logros ya conseguidos (no se pierden). null: la base de datos aún no los guarda
let misLogros = null;
const logros = (id) => logrosDe(id).catch(() => null);

// No es grave si falla: el logro espera a la siguiente lectura
const aciertos = (id) => aciertosDe(id).catch(() => 0);

// Colección del Gacha: cartas y estado (tickets gastados, piedad…). Si falla
// (p. ej. la base de datos aún no tiene las tablas), el resto de la web sigue;
// `listo: false` hace que el Gacha avise en vez de dejar tirar.
let miColeccion = { cartas: [], gacha: null, listo: false };
const deCarta = (r) => ({ mediaId: r.media_id, pozo: r.pozo, rareza: r.rareza, media: saneaMedia(r.media), numero: r.numero,
  veces: r.veces, brillante: Boolean(r.brillante), eclipse: Boolean(r.eclipse), despierta: r.despierta ? Date.parse(r.despierta) || 0 : null, creado: Date.parse(r.creado) || Date.now() });
const coleccion = (id) => Promise.all([cartasDe(id), gachaDe(id)])
  .then(([c, g]) => ({ cartas: c.map(deCarta).filter((x) => x.media), gacha: g, listo: true }))
  .catch(() => ({ cartas: [], gacha: null, listo: false }));
const firmaCol = (c) => JSON.stringify([c.listo, c.gacha, c.cartas.map((x) => x.mediaId + ":" + x.veces + (x.brillante ? "b" : "") + (x.eclipse ? "e" : "") + (x.despierta ? "d" : ""))]);

// ── Filas de la base de datos ↔ entradas de la web ───────────────────────
const deFila = (r) => { const editado = Date.parse(r.editado) || 0; return {
  uid: r.id, usuario: r.usuario, mediaId: r.media_id, media: saneaMedia(r.media), titulo: r.titulo, tipo: r.tipo,
  estado: r.estado, nota: r.nota == null ? null : +r.nota, comentario: r.comentario || "", progreso: r.progreso || 0,
  anio: r.anio, mes: r.mes, generos: r.generos || [], recomendadoPor: r.recomendado_por || null,
  // 0.9.4: comentario ocultado por el admin (solo llega en los tuyos)
  oculto: Boolean(r.oculto),
  // 1.0 (D): «Solo yo», un título que nadie más ve
  soloYo: Boolean(r.solo_yo),
  // 1.0 (H): nota por apartados (undefined si la base de datos no la tiene: así no se manda y no se borra)
  ...("apartados" in r ? { apartados: apartadosDe(r.apartados) } : {}),
  creado: Date.parse(r.creado) || 0, editado,
  // Cuándo la tocó alguien por última vez según la base de datos: dice si otro
  // dispositivo la ha cambiado desde que la leímos (null = aún no está allí)
  base: editado,
}; };
// Todo dentro de los límites de esquema.sql: lo que se pase se recorta aquí
const aFila = (e) => ({
  id: e.uid, usuario: yo.id, media_id: enRango(e.mediaId, 1, 2147483647), media: e.media || null,
  titulo: String(e.titulo || "").trim().slice(0, 120) || "Sin título",
  tipo: TIPOS.has(e.tipo) ? e.tipo : "anime", estado: ESTADOS.has(e.estado) ? e.estado : "pendiente",
  nota: e.nota == null || !Number.isFinite(+e.nota) ? null : Math.min(10, Math.max(0, Math.round(e.nota * 10) / 10)),
  comentario: String(e.comentario || "").slice(0, 600), progreso: entero(e.progreso, 0, 100000) ?? 0,
  anio: enRango(e.anio, 1900, 2200), mes: enRango(e.mes, 1, 12),
  generos: (Array.isArray(e.generos) ? e.generos : []).slice(0, 20),
  recomendado_por: e.recomendadoPor || null, creado: new Date(e.creado || Date.now()).toISOString(),
  // Siempre (true o false): sin la clave, la base de datos lo deja como estaba
  solo_yo: Boolean(e.soloYo),
  // Solo si se conocen: una copia de antes sin ellos no los borra
  ...(e.apartados !== undefined ? { apartados: apartadosDe(e.apartados) } : {}),
});

// ── Carga ────────────────────────────────────────────────────────────────
// Lo que se lee al arrancar. `lee(id)` se puede lanzar antes de tener el perfil
// (basta el id de la sesión) para no esperar a una lectura y luego a la otra.
export const lee = (id) => {
  // (lo pendiente de enviar de otra vez se lee a la par: está en este navegador)
  const p = Promise.all([entradasDe(id), aciertos(id), coleccion(id), copiaLocal.leeCola(id), logros(id)]);
  p.catch(() => {});   // si falla, lo dice `carga`
  return p;
};
export async function carga(perfil, lectura = lee(perfil.id)) {
  const [filas, n, col, pend, lg] = await lectura;
  yo = perfil;
  mias = filas.map(deFila);
  misAciertos = n;
  miColeccion = col;
  misLogros = lg;
  historial = [];
  desconectado = false;
  copiaLocal.ponUltimo(yo.id);
  const r = concilia(pend);
  apuntaCola();
  avisa("todo");
  return r;
}

// ── Sin conexión ─────────────────────────────────────────────────────────
let desconectado = false;   // se abrió desde la copia local y aún no se ha hablado con la base de datos
export const sinRed = () => desconectado;

// El archivo tal como estaba la última vez. Se puede cambiar: los cambios
// esperan aquí hasta que `reconecta` los compare con lo que haya allí.
export async function cargaCopia(id) {
  const c = await copiaLocal.leeArchivo(id);
  if (!c?.perfil || c.perfil.id !== id) return null;
  yo = c.perfil;
  mias = c.entradas;
  misAciertos = c.aciertos || 0;
  miColeccion = c.coleccion || miColeccion;
  misLogros = c.logros ? new Set(c.logros) : null;
  historial = [];
  desconectado = true;
  for (const p of await copiaLocal.leeCola(id)) {
    const i = mias.findIndex((e) => e.uid === p.uid);
    if (p.op === "borra") { if (i >= 0) mias.splice(i, 1); borrados.set(p.uid, p.base); }
    else if (i >= 0) mias[i] = p.e; else mias.push(p.e);
    cola.set(p.uid, p.op);
  }
  avisa("todo");
  return c.guardado || 0;
}

// Lo pendiente de otra vez, sobre lo recién leído. Si otro dispositivo ha
// tocado lo mismo desde entonces, vale lo suyo y el cambio de aquí se descarta
// (se dice cuántos).
const MISMO = ["titulo", "tipo", "estado", "nota", "comentario", "progreso", "anio", "mes", "apartados"];
// (los apartados son un objeto: se comparan limpios; sin ellos en lo de aquí, no se sabían y no cuentan)
const igualK = (k, a, b) => k !== "apartados" ? (a ?? null) === (b ?? null)
  : b === undefined || JSON.stringify(apartadosDe(a)) === JSON.stringify(apartadosDe(b));
function concilia(pendientes) {
  let aplicados = 0, descartados = 0;
  for (const p of pendientes) {
    const i = mias.findIndex((e) => e.uid === p.uid), srv = mias[i], base = p.base || 0;
    if (p.op === "borra") {
      if (!srv) continue;
      if (srv.base !== base) { descartados++; continue; }
      mias.splice(i, 1); encola(p.uid, "borra"); borrados.set(p.uid, base); aplicados++;
      continue;
    }
    if (!srv) {
      // Estaba allí y ya no: se borró en otro dispositivo
      if (base) { descartados++; continue; }
      mias.push({ ...p.e, media: saneaMedia(p.e.media) });
    } else if (MISMO.every((k) => igualK(k, srv[k], p.e[k]))) continue;   // ya había llegado
    // Que la base haya cambiado no es de otro si lo que hay allí es justo lo
    // último que se mandó desde aquí (la pestaña se cerró sin ver la respuesta)
    else if (base && srv.base !== base && !(p.env && MISMO.every((k) => igualK(k, srv[k], p.env[k])))) { descartados++; continue; }
    else mias[i] = { ...p.e, media: saneaMedia(p.e.media), base: srv.base };
    encola(p.uid, "guarda");
    aplicados++;
  }
  return { aplicados, descartados };
}

// Al volver la conexión tras abrir desde la copia
export async function reconecta(perfil, lectura) {
  const [filas, n, col, , lg] = await lectura;
  const pend = pendientesDe();
  cola.clear(); borrados.clear(); clearTimeout(temporizador);
  yo = perfil;
  mias = filas.map(deFila);
  misAciertos = n;
  if (col.listo) miColeccion = col;
  if (lg) misLogros = lg;
  historial = [];
  desconectado = false;
  const r = concilia(pend);
  apuntaCola();
  avisa("todo");
  vacia();
  return r;
}

// La copia se rehace cuando el navegador está libre; los cambios sin enviar,
// enseguida (son pocos)
const borrados = new Map();   // uid → base, de lo borrado y aún sin enviar
const enviados = new Map();   // uid → lo último que se mandó de esa entrada
let enCamino = null;          // lo que se está mandando ahora
const pendientesDe = () => [...new Map([...(enCamino || []), ...cola])].map(([uid, op]) => {
  const e = mias.find((x) => x.uid === uid);
  return op === "borra" ? { uid, op, base: borrados.get(uid) || 0 } : e ? { uid, op, e, base: e.base || 0, env: enviados.get(uid) || null } : null;
}).filter(Boolean);
let tCopia = null, tCola = null;
const libre = (fn) => (window.requestIdleCallback || ((f) => setTimeout(f, 1)))(fn, { timeout: 5000 });
function programaCopia() {
  if (!yo || desconectado) return;   // desde la copia no se rehace la copia: solo se apuntan los cambios
  clearTimeout(tCopia);
  tCopia = setTimeout(() => libre(() => yo && !desconectado && copiaLocal.guardaArchivo(yo.id, { perfil: yo, entradas: mias, aciertos: misAciertos, coleccion: miColeccion, logros: misLogros && [...misLogros], guardado: Date.now() })), 4000);
}
function apuntaCola() {
  clearTimeout(tCola);
  tCola = setTimeout(() => { if (yo) copiaLocal.guardaCola(yo.id, pendientesDe()); }, 150);
}
export const olvida = () => { clearTimeout(tCopia); clearTimeout(tCola); return yo ? copiaLocal.borra(yo.id) : Promise.resolve(); };

// Al volver a la pestaña tras un rato, se recarga por si cambiaste algo en otro dispositivo
export async function recarga() {
  if (!yo || desconectado || pendientes()) return;
  const antes = cambiosLocales;
  const [filas, n, col] = await Promise.all([entradasDe(yo.id), aciertos(yo.id), coleccion(yo.id)]);
  // Si has cambiado algo mientras llegaba la lectura, esa lectura ya es vieja:
  // aplicarla borraría tu cambio. Se deja para la próxima.
  if (cambiosLocales !== antes || pendientes()) return;
  const nuevas = filas.map(deFila);
  const firma = (l) => l.map((e) => e.uid + ":" + e.editado).sort().join("|");
  const cambian = n !== misAciertos || (col.listo && firmaCol(col) !== firmaCol(miColeccion));
  misAciertos = n;
  if (col.listo || !miColeccion.listo) miColeccion = col;
  if (firma(nuevas) !== firma(mias)) { mias = nuevas; avisa("fuera"); }
  else if (cambian) avisa("fuera");
}

// ── Sujeto (tu archivo o el de un amigo) ─────────────────────────────────
export const yoMismo = () => yo;
export const esPropio = () => !sujeto;
export const sujetoActual = () => sujeto ? sujeto.perfil : yo;
export const entradas = () => sujeto ? sujeto.entradas : mias;
export const propias = () => mias;
export const aciertosPropios = () => misAciertos;
export const aciertosSujeto = () => sujeto ? sujeto.aciertos : misAciertos;
export const operador = () => sujetoActual()?.nombre || "Operador";
export const coleccionPropia = () => miColeccion;
export const logrosPropios = () => misLogros;
export const logrosSujeto = () => sujeto ? sujeto.logros : misLogros;
export const ponLogros = (ids) => { misLogros = new Set([...(misLogros || []), ...ids]); programaCopia(); };
export const coleccionSujeto = () => sujeto ? sujeto.coleccion : miColeccion;

// Lo que devuelve la base de datos tras invocar, canjear o cobrar un premio:
// se aplica a la copia en memoria y se repinta
// `sale`: la carta que ya no está en tu álbum (la diste en un intercambio, 0.9.2)
export function aplicaGacha({ gacha, cartas = [], sale = null }) {
  if (gacha) miColeccion.gacha = gacha;
  if (sale != null) miColeccion.cartas = miColeccion.cartas.filter((x) => x.mediaId !== sale);
  for (const r of cartas) {
    const c = deCarta(r), i = miColeccion.cartas.findIndex((x) => x.mediaId === c.mediaId);
    if (i < 0) miColeccion.cartas.push(c); else miColeccion.cartas[i] = { ...c, creado: miColeccion.cartas[i].creado };
  }
  avisa("gacha");
}

// `vigente()` dice si aún se quiere ver ese archivo cuando llega: si entretanto
// has ido a otro sitio, no se cambia de sujeto
export async function visita(alias, vigente = () => true) {
  if (!alias || alias === yo.alias) { sujeto = null; return true; }
  if (sujeto?.perfil.alias === alias) return true;
  const perfil = await perfilPorAlias(alias);
  if (!perfil) return false;
  // Perfil privado sin permiso: la base de datos devolvería 0 entradas; se marca
  // como bloqueado para enseñar "perfil privado" en vez de un archivo vacío
  const bloqueado = !(await puedoVer(perfil, yo.id));
  const vacia = { cartas: [], gacha: null, listo: false };
  const [filas, n, col, lg] = bloqueado ? [[], 0, vacia, null] : await Promise.all([entradasDe(perfil.id), aciertos(perfil.id), coleccion(perfil.id), logros(perfil.id)]);
  if (!vigente()) return true;
  sujeto = { perfil, bloqueado, entradas: filas.map(deFila), aciertos: n, coleccion: col, logros: lg };
  return true;
}
export const sujetoBloqueado = () => Boolean(sujeto?.bloqueado);
export const vuelve = () => { sujeto = null; };

// Busca primero en lo tuyo (para "ya lo tienes") y luego en lo que se mira
export const entrada = (uid) => mias.find((e) => e.uid === uid) || sujeto?.entradas.find((e) => e.uid === uid);
export const porMedia = (id) => id ? mias.find((e) => e.mediaId === id) : undefined;
export const esMia = (uid) => mias.some((e) => e.uid === uid);

// ── Cola de guardado ─────────────────────────────────────────────────────
const cola = new Map();   // uid → "guarda" | "borra"
let cambiosLocales = 0;   // sube con cada cambio: dice si una lectura se ha quedado vieja
let temporizador = null, enVuelo = false, fallos = 0;
const estadoCola = new Set();
export const escuchaCola = (fn) => (estadoCola.add(fn), () => estadoCola.delete(fn));
const avisaCola = (estado, detalle) => estadoCola.forEach((fn) => fn(estado, detalle));

function encola(uid, op) {
  cambiosLocales++;
  cola.set(uid, op);
  apuntaCola();
  if (desconectado) { avisaCola("sinred"); return; }
  avisaCola("pendiente");
  clearTimeout(temporizador);
  temporizador = setTimeout(vacia, 450);
}

// Errores de los datos (clases 22 y 23 de Postgres, o los topes de los
// triggers): reintentar lo mismo nunca funcionaría. Se guardan una a una y
// solo se queda fuera la que falla, en vez de parar todo lo demás.
const ponBase = (filas) => { for (const f of filas || []) { const e = mias.find((x) => x.uid === f.id); if (e) e.base = Date.parse(f.editado) || 0; } };
const esDeDatos = (error) => /^(22|23|P0)/.test(error?.code || "");
async function unaAUna(filas) {
  for (const f of filas) {
    const { data, error } = await guardaFilas([f]);
    ponBase(data);
    if (error && !esDeDatos(error)) throw error;
    if (error) avisaCola("rechazada", `«${f.titulo}»: ${traduce(error).message}`);
  }
}

export async function vacia() {
  if (enVuelo || !cola.size || desconectado) return;
  enVuelo = true;
  const lote = new Map(cola);
  cola.clear();
  enCamino = lote;
  avisaCola("guardando");
  try {
    const guardar = [...lote].filter(([, op]) => op === "guarda").map(([uid]) => mias.find((e) => e.uid === uid)).filter(Boolean);
    const borrar = [...lote].filter(([, op]) => op === "borra").map(([uid]) => uid);
    for (let i = 0; i < guardar.length; i += 200) {
      const filas = guardar.slice(i, i + 200).map(aFila);
      for (const f of filas) enviados.set(f.id, Object.fromEntries(MISMO.map((k) => [k, f[k]])));
      const { data, error } = await guardaFilas(filas);
      if (error && esDeDatos(error)) await unaAUna(filas);
      else if (error) throw error;
      else ponBase(data);
    }
    for (let i = 0; i < borrar.length; i += 200) {
      const { error } = await sb.from("entradas").delete().in("id", borrar.slice(i, i + 200));
      if (error) throw error;
    }
    fallos = 0;
    enCamino = null;
    borrar.forEach((uid) => borrados.delete(uid));
    guardar.forEach((e) => { if (!cola.has(e.uid)) enviados.delete(e.uid); });
    apuntaCola();
    programaCopia();
    avisaCola(cola.size ? "pendiente" : "guardado");
  } catch (err) {
    // Lo que falló vuelve a la cola, sin pisar cambios hechos mientras tanto
    for (const [uid, op] of lote) if (!cola.has(uid)) cola.set(uid, op);
    enCamino = null;
    fallos++;
    avisaCola("error", traduce(err).message);
    setTimeout(vacia, Math.min(30000, 2000 * 2 ** Math.min(fallos, 4)));
  } finally {
    enVuelo = false;
    if (cola.size && !fallos) { clearTimeout(temporizador); temporizador = setTimeout(vacia, 300); }
  }
}
export const pendientes = () => cola.size + (enVuelo ? 1 : 0);
// Espera (como mucho `ms`) a que lo cambiado esté guardado de verdad
export async function guardado(ms = 5000) {
  const t = Date.now();
  while (pendientes() && Date.now() - t < ms) { vacia(); await new Promise((r) => setTimeout(r, 60)); }
}

// Último intento al cerrar o esconder la pestaña
addEventListener("pagehide", () => { vacia(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") vacia(); });
addEventListener("online", () => vacia());

// ── Mutaciones (solo sobre lo propio) ────────────────────────────────────
const copia = (e) => e ? JSON.parse(JSON.stringify(e)) : null;
function recuerda(previos) {
  historial.push(previos);
  if (historial.length > 40) historial.shift();
}
// La última operación: los avisos con «Deshacer» la guardan para deshacer
// esa y no la última que haya cuando se pulsen
export const operacion = () => historial.at(-1) || null;

export function anade(datos) {
  const hoy = new Date();
  const e = {
    uid: crypto.randomUUID(), usuario: yo.id, mediaId: null, media: null, titulo: "", tipo: "anime", estado: "pendiente",
    nota: null, comentario: "", progreso: 0, anio: hoy.getFullYear(), mes: hoy.getMonth() + 1,
    generos: [], recomendadoPor: null, creado: Date.now(), editado: Date.now(),
    ...datos,
  };
  mias.push(e);
  recuerda({ [e.uid]: null });
  encola(e.uid, "guarda");
  avisa("anade");
  return e;
}

// Varias altas (y cambios en lo que ya tienes) de una vez, como añadir una
// saga entera: cuentan como una sola operación para Deshacer.
// `cambios` es { uid: { campo: valor } } sobre entradas propias.
export function anadeLote(lista, cambios = {}) {
  const hoy = new Date(), previos = {};
  const nuevas = lista.map((datos, i) => ({
    uid: crypto.randomUUID(), usuario: yo.id, mediaId: null, media: null, titulo: "", tipo: "anime", estado: "pendiente",
    nota: null, comentario: "", progreso: 0, anio: hoy.getFullYear(), mes: hoy.getMonth() + 1,
    generos: [], recomendadoPor: null, creado: Date.now() + i, editado: Date.now(),
    ...datos,
  }));
  for (const [uid, c] of Object.entries(cambios)) {
    const e = mias.find((x) => x.uid === uid);
    if (!e) continue;
    previos[uid] = copia(e);
    Object.assign(e, c, { editado: Date.now() });
    encola(uid, "guarda");
  }
  for (const e of nuevas) { mias.push(e); previos[e.uid] = null; encola(e.uid, "guarda"); }
  if (!Object.keys(previos).length) return nuevas;
  recuerda(previos);
  ultimoAgrupado = null;
  avisa("anade");
  return nuevas;
}

// Cambios en varias entradas propias como una sola operación (arrastrar una
// saga entera a otro estado): { uid: { campo: valor } }
export const actualizaVarios = (cambios) => anadeLote([], cambios);

// Con `agrupa`, varios cambios seguidos de la misma entrada (teclear el
// comentario, pulsar +1) cuentan como uno solo para Deshacer.
let ultimoAgrupado = null;
export function actualiza(uid, cambios, { agrupa = false } = {}) {
  const e = mias.find((x) => x.uid === uid);
  if (!e) return null;
  if (!agrupa || ultimoAgrupado !== uid) recuerda({ [uid]: copia(e) });
  ultimoAgrupado = agrupa ? uid : null;
  Object.assign(e, cambios, { editado: Date.now() });
  encola(uid, "guarda");
  avisa("cambio");
  return e;
}

export function borra(uid) {
  const e = mias.find((x) => x.uid === uid);
  if (!e) return;
  recuerda({ [uid]: copia(e) });
  mias = mias.filter((x) => x.uid !== uid);
  borrados.set(uid, e.base || 0);
  encola(uid, "borra");
  avisa("borra");
}

export const puedeDeshacer = () => historial.length > 0;
// Sin `op`, la última; con ella, esa (si aún está en el historial)
export function deshaz(op = null) {
  const i = op ? historial.indexOf(op) : historial.length - 1;
  if (i < 0) return false;
  const [previos] = historial.splice(i, 1);
  ultimoAgrupado = null;
  for (const [uid, antes] of Object.entries(previos)) {
    if (antes === null) {
      borrados.set(uid, mias.find((x) => x.uid === uid)?.base || 0);
      mias = mias.filter((x) => x.uid !== uid);
      encola(uid, "borra");
    } else {
      const j = mias.findIndex((x) => x.uid === uid);
      // La base es la de ahora: si se guardó entre medias, la de la copia ya no vale
      antes.base = j >= 0 ? mias[j].base : antes.base;
      if (j >= 0) mias[j] = antes; else mias.push(antes);
      encola(uid, "guarda");
    }
  }
  avisa("todo");
  return true;
}

export async function ponOperador(nombre) {
  const n = String(nombre).trim().slice(0, 24);
  if (!n) return;
  yo = await cambiaPerfil(yo.id, { nombre: n });
  avisa("operador");
}

export async function ponPrivado(privado) {
  yo = await cambiaPerfil(yo.id, { privado: Boolean(privado) });
  avisa("operador");
  return yo;
}

// Quién puede recomendarte ('nadie' | 'lista' | 'todos') y cuántas pendientes por remitente
export async function ponRecos(cambios) {
  yo = await cambiaPerfil(yo.id, cambios);
  avisa("operador");
  return yo;
}

// Escaparate, enlace público… `cambios` va a la base de datos; `ponLocal` es
// para lo que ya ha guardado una función suya (los cosméticos)
export async function ponPerfil(cambios) {
  yo = await cambiaPerfil(yo.id, cambios);
  avisa("operador");
  return yo;
}
export function ponLocal(cambios) { yo = { ...yo, ...cambios }; avisa("operador"); }

export async function ponAlias(alias) {
  yo = await cambiaPerfil(yo.id, { alias });
  avisa("operador");
  return yo;
}

// ── Fichas de AniList ────────────────────────────────────────────────────
const CLAVE_SINC = () => `kiroku:sinc:${yo?.id}`;
export function sincronizado() { try { return +localStorage.getItem(CLAVE_SINC()) || 0; } catch { return 0; } }

// Solo se reescriben las entradas cuya ficha ha cambiado de verdad
// `marca: false` en los refrescos parciales (solo lo que está en emisión), para
// que no retrasen el refresco completo de 12 h
export function aplicaFichas(fichas, { marca = true } = {}) {
  const porId = new Map(fichas.map((m) => [m.id, m]));
  let n = 0;
  for (const e of mias) {
    let m = porId.get(e.mediaId);
    // La saga no viene en la ficha de AniList: se calcula aparte y se conserva
    if (m && e.media && "saga" in e.media && !("saga" in m)) m = { ...m, saga: e.media.saga };
    if (m) m = saneaMedia(m);   // misma forma que la guardada, para compararlas
    if (m && !mismaFicha(m, e.media)) { e.media = m; encola(e.uid, "guarda"); n++; }
  }
  if (marca) try { localStorage.setItem(CLAVE_SINC(), String(Date.now())); } catch {}
  avisa("fichas");
  return n;
}

// Sagas: `marcas` es Map(mediaId → marca | null). null = calculada y sin
// saga (un título suelto), para no volver a calcularla en cada arranque.
// Sin saga calculada, o calculada antes de la 1.0 (sin `p`: canon, especial o alternativa)
export const sinSaga = () => mias.filter((e) => e.mediaId && e.media && (!("saga" in e.media) || (e.media.saga && !e.media.saga.p))).map((e) => e.mediaId);
export function ponSagas(marcas) {
  let n = 0;
  for (const e of mias) {
    if (!e.mediaId || !e.media || !marcas.has(e.mediaId)) continue;
    const nueva = marcas.get(e.mediaId);
    if ("saga" in e.media && igual(e.media.saga, nueva)) continue;
    e.media = { ...e.media, saga: nueva };
    encola(e.uid, "guarda");
    n++;
  }
  if (n) avisa("fichas");
  return n;
}

// ── Exportar / importar ──────────────────────────────────────────────────
export function exporta() {
  const datos = {
    formato: "kiroku", version: 2, exportado: new Date().toISOString(), operador: yo.nombre, alias: yo.alias,
    entradas: mias.map(({ usuario, base, ...e }) => e),
  };
  const blob = new Blob([JSON.stringify(datos, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `kiroku-${yo.alias}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return mias.length;
}

const EST_ANTIGUO = { "Visto": "visto", "Revisto": "revisto", "Viendo": "viendo", "Por ver": "pendiente", "Dropeado": "abandonado" };
const TIPO_ANTIGUO = { "Anime": "anime", "Serie": "serie", "Película": "peli", "Manga": "manga" };
const MES_ANTIGUO = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const ESTADOS = new Set(["visto", "viendo", "pausa", "pendiente", "revisto", "abandonado"]);
const TIPOS = new Set(["anime", "manga", "peli", "serie"]);
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

// Acepta: un export de KIROKU (con o sin envoltorio, como datos/semilla.json)
// o la lista del diario antiguo. Siempre AÑADE a lo que hay, saltándose lo que
// ya tienes (mismo título de AniList y mismo nombre). Se deshace de una vez.
export async function importa(fichero) {
  let datos;
  try { datos = JSON.parse(await fichero.text()); } catch { throw new Error("El archivo no es un JSON válido"); }
  const lista = Array.isArray(datos) ? datos : (datos?.formato === "kiroku" && Array.isArray(datos.entradas) ? datos.entradas : null);
  if (!lista || !lista.every((x) => x && typeof x.titulo === "string")) throw new Error("No reconozco el formato del archivo");

  const kiroku = lista.every((x) => ESTADOS.has(x.estado));
  const ya = new Set(mias.map((e) => `${e.mediaId || ""}|${norm(e.titulo)}`));
  const nuevas = [];
  lista.forEach((x, i) => {
    const e = kiroku ? {
      mediaId: enRango(x.mediaId, 1, 2147483647), media: saneaMedia(x.media), titulo: x.titulo, tipo: TIPOS.has(x.tipo) ? x.tipo : "anime",
      estado: x.estado, nota: typeof x.nota === "number" ? Math.min(10, Math.max(0, x.nota)) : null, comentario: String(x.comentario || ""),
      progreso: entero(x.progreso, 0, 100000) ?? 0, anio: enRango(x.anio, 1900, 2200), mes: enRango(x.mes, 1, 12),
      generos: Array.isArray(x.generos) ? x.generos.filter((g) => typeof g === "string") : [],
      ...(x.apartados ? { apartados: apartadosDe(x.apartados) } : {}),
    } : {
      mediaId: null, media: null, titulo: x.titulo, tipo: TIPO_ANTIGUO[x.tipo] || "anime",
      estado: EST_ANTIGUO[x.estado] || "visto", nota: typeof x.nota === "number" ? Math.min(10, Math.max(0, x.nota)) : null, comentario: String(x.comentario || ""),
      progreso: 0, anio: enRango(x.anio, 1900, 2200), mes: MES_ANTIGUO.indexOf(x.mes) + 1 || null,
      generos: Array.isArray(x.generos) ? x.generos.filter((g) => typeof g === "string") : [],
    };
    const clave = `${e.mediaId || ""}|${norm(e.titulo)}`;
    if (!e.titulo.trim() || ya.has(clave)) return;
    ya.add(clave);
    nuevas.push({ ...e, uid: crypto.randomUUID(), usuario: yo.id, creado: Date.now() + i, editado: Date.now() });
  });
  if (mias.length + nuevas.length > 5000) throw new Error("Superarías el límite de 5000 entradas");
  mias.push(...nuevas);
  recuerda(Object.fromEntries(nuevas.map((e) => [e.uid, null])));
  nuevas.forEach((e) => encola(e.uid, "guarda"));
  avisa("todo");
  return { n: nuevas.length, saltadas: lista.length - nuevas.length };
}
