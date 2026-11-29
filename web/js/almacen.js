// El archivo vive en Supabase. Aquí se guarda una copia en memoria con la que
// pintan las vistas al instante; cada cambio se aplica a esa copia y se manda
// a la base de datos por una cola que agrupa los cambios seguidos (pulsar +1
// episodio cinco veces es una sola escritura) y reintenta si falla la red.
//
// También lleva el "sujeto": de quién es el archivo que se está mirando. Por
// defecto el tuyo; al visitar a un amigo, el suyo, en solo lectura.

import { sb, entradasDe, perfilPorAlias, cambiaPerfil, traduce, puedoVer, aciertosDe, cartasDe, gachaDe } from "./nube.js";
import { saneaMedia, mismaFicha, igual, entero, enRango } from "./sanea.js";

const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = (motivo) => oyentes.forEach((fn) => fn(motivo));

let yo = null;          // perfil propio { id, alias, nombre, avatar_url }
let mias = [];          // entradas propias
let sujeto = null;      // null = tú; si no, { perfil, entradas, bloqueado } del amigo visitado
let historial = [];     // deshacer: [{ uid: copia previa | null }]
let misAciertos = 0;    // recomendaciones tuyas que otros puntuaron con 9+ (logro Ojo clínico)

// No es grave si falla: el logro espera a la siguiente lectura
const aciertos = (id) => aciertosDe(id).catch(() => 0);

// Colección del Gacha: cartas y estado (tickets gastados, piedad…). Si falla
// (p. ej. la base de datos aún no tiene las tablas), el resto de la web sigue;
// `listo: false` hace que el Gacha avise en vez de dejar tirar.
let miColeccion = { cartas: [], gacha: null, listo: false };
const deCarta = (r) => ({ mediaId: r.media_id, pozo: r.pozo, rareza: r.rareza, media: saneaMedia(r.media), numero: r.numero,
  veces: r.veces, brillante: Boolean(r.brillante), creado: Date.parse(r.creado) || Date.now() });
const coleccion = (id) => Promise.all([cartasDe(id), gachaDe(id)])
  .then(([c, g]) => ({ cartas: c.map(deCarta).filter((x) => x.media), gacha: g, listo: true }))
  .catch(() => ({ cartas: [], gacha: null, listo: false }));
const firmaCol = (c) => JSON.stringify([c.listo, c.gacha, c.cartas.map((x) => x.mediaId + ":" + x.veces)]);

// ── Filas de la base de datos ↔ entradas de la web ───────────────────────
const deFila = (r) => ({
  uid: r.id, usuario: r.usuario, mediaId: r.media_id, media: saneaMedia(r.media), titulo: r.titulo, tipo: r.tipo,
  estado: r.estado, nota: r.nota == null ? null : +r.nota, comentario: r.comentario || "", progreso: r.progreso || 0,
  anio: r.anio, mes: r.mes, generos: r.generos || [], recomendadoPor: r.recomendado_por || null,
  creado: Date.parse(r.creado) || 0, editado: Date.parse(r.editado) || 0,
});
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
});

// ── Carga ────────────────────────────────────────────────────────────────
// Lo que se lee al arrancar. `lee(id)` se puede lanzar antes de tener el perfil
// (basta el id de la sesión) para no esperar a una lectura y luego a la otra.
export const lee = (id) => {
  const p = Promise.all([entradasDe(id), aciertos(id), coleccion(id)]);
  p.catch(() => {});   // si falla, lo dice `carga`
  return p;
};
export async function carga(perfil, lectura = lee(perfil.id)) {
  yo = perfil;
  const [filas, n, col] = await lectura;
  mias = filas.map(deFila);
  misAciertos = n;
  miColeccion = col;
  historial = [];
  avisa("todo");
}

// Al volver a la pestaña tras un rato, se recarga por si cambiaste algo en otro dispositivo
export async function recarga() {
  if (!yo || pendientes()) return;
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
export const coleccionSujeto = () => sujeto ? sujeto.coleccion : miColeccion;

// Lo que devuelve la base de datos tras invocar, canjear o cobrar un premio:
// se aplica a la copia en memoria y se repinta
export function aplicaGacha({ gacha, cartas = [] }) {
  if (gacha) miColeccion.gacha = gacha;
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
  const [filas, n, col] = bloqueado ? [[], 0, vacia] : await Promise.all([entradasDe(perfil.id), aciertos(perfil.id), coleccion(perfil.id)]);
  if (!vigente()) return true;
  sujeto = { perfil, bloqueado, entradas: filas.map(deFila), aciertos: n, coleccion: col };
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
  avisaCola("pendiente");
  clearTimeout(temporizador);
  temporizador = setTimeout(vacia, 450);
}

// Errores de los datos (clases 22 y 23 de Postgres, o los topes de los
// triggers): reintentar lo mismo nunca funcionaría. Se guardan una a una y
// solo se queda fuera la que falla, en vez de parar todo lo demás.
const esDeDatos = (error) => /^(22|23|P0)/.test(error?.code || "");
async function unaAUna(filas) {
  for (const f of filas) {
    const { error } = await sb.from("entradas").upsert([f], { onConflict: "id" });
    if (error && !esDeDatos(error)) throw error;
    if (error) avisaCola("rechazada", `«${f.titulo}»: ${traduce(error).message}`);
  }
}

export async function vacia() {
  if (enVuelo || !cola.size) return;
  enVuelo = true;
  const lote = new Map(cola);
  cola.clear();
  avisaCola("guardando");
  try {
    const guardar = [...lote].filter(([, op]) => op === "guarda").map(([uid]) => mias.find((e) => e.uid === uid)).filter(Boolean);
    const borrar = [...lote].filter(([, op]) => op === "borra").map(([uid]) => uid);
    for (let i = 0; i < guardar.length; i += 200) {
      const filas = guardar.slice(i, i + 200).map(aFila);
      const { error } = await sb.from("entradas").upsert(filas, { onConflict: "id" });
      if (error && esDeDatos(error)) await unaAUna(filas);
      else if (error) throw error;
    }
    for (let i = 0; i < borrar.length; i += 200) {
      const { error } = await sb.from("entradas").delete().in("id", borrar.slice(i, i + 200));
      if (error) throw error;
    }
    fallos = 0;
    avisaCola(cola.size ? "pendiente" : "guardado");
  } catch (err) {
    // Lo que falló vuelve a la cola, sin pisar cambios hechos mientras tanto
    for (const [uid, op] of lote) if (!cola.has(uid)) cola.set(uid, op);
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
    if (antes === null) { mias = mias.filter((x) => x.uid !== uid); encola(uid, "borra"); }
    else {
      const j = mias.findIndex((x) => x.uid === uid);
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
export const sinSaga = () => mias.filter((e) => e.mediaId && e.media && !("saga" in e.media)).map((e) => e.mediaId);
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
    entradas: mias.map(({ usuario, ...e }) => e),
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
const ESTADOS = new Set(["visto", "viendo", "pendiente", "revisto", "abandonado"]);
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
