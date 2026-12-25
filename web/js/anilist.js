// Cliente mínimo de la API GraphQL de AniList (https://graphql.anilist.co).
// No necesita clave. El límite es de unas 90 peticiones por minuto (a veces
// lo bajan a 30), así que todas pasan por una cola que las espacia, frena
// antes de agotar el cupo (cabeceras X-RateLimit) y, si llega un 429, espera
// lo que diga Retry-After.
//
// La cola tiene dos carriles. Lo que pides en pantalla (abrir una ficha,
// buscar, el catálogo de la temporada) va por el suyo, de dos en dos y sin
// esperas mientras quede cupo. Lo de fondo (refrescos, sagas, "Continúa") va
// de uno en uno, espaciado, y se para antes: siempre deja cupo para lo que
// pidas tú. Antes había un solo carril y abrir una ficha podía quedarse
// esperando detrás de una petición de fondo o de su pausa.

import * as cache from "./cache.js";
import { cuenta } from "./uso.js";

const URL_API = "https://graphql.anilist.co";
const HUECO_MS = 700;

// Lo que se guarda de cada título dentro del archivo: lo justo para pintar
// cartel, cifras y estadísticas sin volver a preguntar.
export const CAMPOS = `id idMal type format status episodes duration chapters season seasonYear countryOfOrigin
  genres averageScore popularity title { romaji english native }
  coverImage { extraLarge large color } bannerImage siteUrl
  studios(isMain: true) { nodes { id name } } nextAiringEpisode { airingAt episode } endDate { year month day }`;

const colas = { urgente: [], fondo: [] };   // { query, variables, signal, intento, resolve, reject }
const activas = { urgente: 0, fondo: 0 };
const A_LA_VEZ = { urgente: 2, fondo: 1 };
const RESERVA = 8;         // peticiones del minuto que lo de fondo no toca
let ultima = 0;            // cuándo salió la última petición
let quedan = null;         // las que quedan en este minuto, según AniList
let pausaHasta = 0;        // freno para todo: cupo agotado o 429
let pausaFondo = 0;        // freno solo para lo de fondo: queda la reserva
const despiertan = { urgente: 0, fondo: 0 };

// Lo que se pide en pantalla tiene 10 segundos, contando la cola y las pausas
// (25-12: sin límite, con AniList colgado se quedaba «cargando» para siempre):
// pasados, da error y quien lo pidió ofrece «Reintentar». Lo de fondo y las
// importaciones (`plazo: 0`) van a su ritmo, pero a ninguna petición se la espera
// más de 30 segundos: una colgada dejaba parado su carril.
export const PLAZO_MS = 10000;
const CORTE_MS = 30000;
export function gql(query, variables = {}, { signal, fondo = false, plazo = fondo ? 0 : PLAZO_MS } = {}) {
  return new Promise((resolve, reject) => {
    const carril = fondo ? "fondo" : "urgente", cola = colas[carril];
    let reloj = 0;
    const t = { query, variables, signal, intento: 0, corta: null,
      resolve: (d) => { clearTimeout(reloj); resolve(d); }, reject: (err) => { clearTimeout(reloj); reject(err); } };
    if (plazo) reloj = setTimeout(() => {
      const i = cola.indexOf(t);
      if (i >= 0) cola.splice(i, 1);
      t.vencida = true;
      const freno = Math.ceil((pausaHasta - Date.now()) / 1000);
      reject(new Error(freno > 0 ? `AniList no responde o está limitando las peticiones: prueba en ${freno} s` : "AniList no ha respondido en 10 segundos"));
      t.corta?.abort();   // si estaba en camino, deja libre el carril
    }, plazo);
    cola.push(t);
    mueve(carril);
  });
}

function mueve(carril) {
  const cola = colas[carril];
  while (cola.length && activas[carril] < A_LA_VEZ[carril]) {
    if (cola[0].signal?.aborted) { cola.shift().reject(new DOMException("cancelada", "AbortError")); continue; }
    const hueco = carril === "fondo" ? HUECO_MS : quedan != null && quedan <= RESERVA ? HUECO_MS : 0;
    const falta = Math.max(ultima + hueco, pausaHasta, carril === "fondo" ? pausaFondo : 0) - Date.now();
    if (falta > 0) {
      clearTimeout(despiertan[carril]);
      despiertan[carril] = setTimeout(() => mueve(carril), falta + 5);
      return;
    }
    const t = cola.shift();
    activas[carril]++;
    ultima = Date.now();
    pide(t).then(
      (d) => { if (d === REINTENTA) { t.intento++; cola.unshift(t); } else t.resolve(d); },
      (err) => t.reject(err),
    ).finally(() => { activas[carril]--; mueve(carril); });
  }
}

const REINTENTA = Symbol("reintenta");
async function pide(t) {
  const corta = t.corta = new AbortController(), cancela = () => corta.abort();
  const reloj = setTimeout(cancela, CORTE_MS);
  t.signal?.addEventListener("abort", cancela);
  try { return await manda(t, corta.signal); }
  finally { clearTimeout(reloj); t.signal?.removeEventListener("abort", cancela); }
}
async function manda(t, corte) {
  const { query, variables, signal, intento } = t;
  let r;
  cuenta("a");
  try {
    r = await fetch(URL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: corte,
    });
  } catch (err) {
    // AniList devuelve el 429 sin cabeceras CORS: el navegador solo ve un
    // fallo de red. Se trata igual que un 429: esperar y reintentar.
    // Cancelada, o pasados sus 10 segundos (el error ya se ha dado): ni se
    // repite ni frena a las demás, que «Reintentar» tiene que poder salir ya
    if (signal?.aborted || t.vencida) throw new DOMException("cancelada", "AbortError");
    cuenta("f");
    // Sin conexión no hay nada que esperar (antes tardaba 40 s en decirlo)
    if (navigator.onLine === false) throw new Error("no hay conexión a internet");
    if (intento >= 2) throw new Error("no responde (puede ser el límite de peticiones)");
    // Colgada (los 30 segundos), que no es el límite: solo espera lo de fondo
    if (corte.aborted) { pausaFondo = Math.max(pausaFondo, Date.now() + 20000); return REINTENTA; }
    pausaHasta = Date.now() + 20000;
    return REINTENTA;
  }
  if (r.status === 429) {
    cuenta("f");
    if (intento >= 2) throw new Error("AniList no responde (límite de peticiones)");
    pausaHasta = Date.now() + Math.min(+(r.headers.get("Retry-After") || 30), 60) * 1000;
    return REINTENTA;
  }
  // Quedan pocas en este minuto: lo de fondo se para hasta que se renueve el
  // cupo; lo que pides tú, solo cuando ya no queda casi nada
  const n = r.headers.get("X-RateLimit-Remaining"), renueva = r.headers.get("X-RateLimit-Reset");
  if (n != null) {
    quedan = +n;
    const hasta = renueva ? +renueva * 1000 + 500 : Date.now() + 30000;
    if (quedan <= 2) pausaHasta = hasta;
    if (quedan <= RESERVA) pausaFondo = hasta;
  }
  // Cuando AniList está caído contesta con una página, no con JSON
  const json = await r.json().catch(() => null);
  // 5xx, o 403 con la API apagada a propósito (ya les ha pasado): está caído, y no por ti
  if (!json || r.status >= 500 || (r.status === 403 && /disabled|stability/i.test(json.errors?.[0]?.message || ""))) throw new Error("AniList está caído ahora mismo: prueba en un rato");
  // Con error, AniList puede mandar `data` con todo a null ({ Page: null }):
  // se dice el error en vez de fallar luego al leerlo
  if (json.errors?.length && (!json.data || Object.values(json.data).every((x) => x == null))) throw new Error(json.errors[0].message);
  return json.data;
}

// Aplana lo que devuelve la API al formato que guarda el archivo
export function ficha(m) {
  if (!m) return null;
  const { studios, ...resto } = m;
  return { ...resto, studio: studios?.nodes?.[0]?.name || resto.studio || null };
}

// Búsqueda (0.9.3, B8): la misma búsqueda se repite mucho mientras se escribe y
// se borra; se guarda un día en el navegador (máx. 30) y en memoria
const busquedas = new Map();
async function buscada(grupo, texto, pide) {
  const clave = `bus:${grupo}:${texto.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ")}`;
  if (busquedas.has(clave)) return busquedas.get(clave);
  const l = cache.lee(clave, { dura: 864e5 });
  if (l) { busquedas.set(clave, l); return l; }
  const nueva = await pide();
  busquedas.set(clave, nueva);
  cache.guarda(clave, nueva, { max: 30 });
  return nueva;
}
export const buscar = (texto, tipo = "ANIME", { signal, plazo } = {}) => buscada(tipo, texto, async () => {
  const d = await gql(`query($q: String, $t: MediaType) {
    Page(perPage: 14) { media(search: $q, type: $t, isAdult: false, sort: SEARCH_MATCH) { ${CAMPOS} } } }`,
    { q: texto, t: tipo }, { signal, plazo });
  return d.Page.media.map(ficha);
});
// El buscador (fase 3, 25-12): anime y manga a la vez, en una sola petición
export const buscarTodo = (texto, { signal } = {}) => buscada("TODO", texto, async () => {
  const uno = (alias, tipo) => `${alias}: Page(perPage: 10) { media(search: $q, type: ${tipo}, isAdult: false, sort: SEARCH_MATCH) { ${CAMPOS} } }`;
  const d = await gql(`query($q: String) { ${uno("anime", "ANIME")} ${uno("manga", "MANGA")} }`, { q: texto }, { signal });
  return [...(d.anime?.media || []), ...(d.manga?.media || [])].map(ficha);
});

// Búsqueda de la zona +18 (0.9.8): con lo marcado como adulto (`isAdult`) y lo
// demás, porque hay títulos subidos de tono que AniList no marca. A propósito
// no se guarda en el navegador: lo vería quien use el mismo ordenador.
export async function buscarZona(texto, tipo = "ANIME", { signal } = {}) {
  const d = await gql(`query($q: String, $t: MediaType) {
    Page(perPage: 14) { media(search: $q, type: $t, sort: SEARCH_MATCH) { isAdult ${CAMPOS} } } }`,
    { q: texto, t: tipo }, { signal });
  return d.Page.media.map(ficha);
}

// La ficha completa (sinopsis, etiquetas, relacionados, personajes) cambia
// poco: se guarda en el navegador 3 días, salvo que ya haya salido un
// episodio que anunciaba ella o alguno de sus relacionados
const DURA_DETALLE = 3 * 864e5;
const detalles = new Map();
export async function detalle(id) {
  if (detalles.has(id)) return detalles.get(id);
  const guardada = cache.lee(`det:${id}`, { dura: DURA_DETALLE,
    // Las guardadas antes del 29-11 no traen dónde verlo: con red, se vuelven a pedir
    vale: (m) => ("externalLinks" in m || navigator.onLine === false) && cache.sinEmitidos(m, (m.relations?.edges || []).map((r) => r.node)) });
  if (guardada) { const p = Promise.resolve(guardada); detalles.set(id, p); return p; }
  const p = gql(`query($id: Int) { Media(id: $id) { ${CAMPOS}
      description(asHtml: true)
      synonyms
      tags { name rank isMediaSpoiler }
      rankings { rank type allTime context season year }
      relations { edges { relationType node { ${CAMPOS} } } }
      characters(sort: [ROLE, RELEVANCE], perPage: 10) {
        edges { role node { id name { full } image { medium large } } } }
      trailer { id site }
      externalLinks { site url type color notes isDisabled }
    } }`, { id }).then((d) => { if (d?.Media) cache.guarda(`det:${id}`, d.Media, { max: 40 }); return d?.Media || null; });
  detalles.set(id, p);
  p.catch(() => detalles.delete(id));
  return p;
}

// Datos de unos personajes (0.9.2, para el widget del escaparate): edad,
// cumpleaños y cuánta gente los tiene de favoritos. Cambian poco: 7 días.
export async function personajes(ids) {
  ids = [...new Set(ids)].filter(Number.isInteger).sort((a, b) => a - b).slice(0, 25);
  if (!ids.length) return [];
  const clave = `pj:${ids.join(",")}`, guardada = cache.lee(clave, { dura: 7 * 864e5 });
  if (guardada) return guardada;
  const d = await gql(`query($ids: [Int]) { Page(perPage: 25) { characters(id_in: $ids) {
      id name { full native } age gender dateOfBirth { month day } favourites } } }`, { ids });
  const l = d?.Page?.characters || [];
  cache.guarda(clave, l, { max: 20 });
  return l;
}

// Buscar personajes por nombre (0.9.5, para el widget del escaparate): cada
// uno con los títulos en los que sale y su papel en cada uno. Un día de caché.
export async function buscaPersonajes(texto, { signal } = {}) {
  const q = texto.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
  const clave = `bpj:${q}`, guardada = cache.lee(clave, { dura: 864e5 });
  if (guardada) return guardada;
  const d = await gql(`query($q: String) { Page(perPage: 25) { characters(search: $q, sort: [SEARCH_MATCH]) {
      id name { full } image { large } media(perPage: 40) { edges { characterRole node { id } } } } } }`, { q: texto.trim() }, { signal });
  const l = (d?.Page?.characters || []).map((c) => ({ id: c.id, n: c.name?.full || "", u: c.image?.large || "",
    en: (c.media?.edges || []).filter((e) => e?.node?.id).map((e) => [e.node.id, e.characterRole]) }));
  cache.guarda(clave, l, { max: 30 });
  return l;
}

// Refresca las fichas guardadas (episodios emitidos, próximo episodio, portada)
export async function refrescar(ids, { fondo = false } = {}) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const d = await gql(`query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { ${CAMPOS} } } }`,
      { ids: ids.slice(i, i + 50) }, { fondo });
    out.push(...d.Page.media.map(ficha));
  }
  return out;
}

// Los enlaces de muchos títulos («Solo en mis plataformas» de ¿Qué veo hoy?), de 50
// en 50; `alLlegar(ids, medias)` tras cada tanda
const ENLACES = "externalLinks { site url type color notes isDisabled }";
export async function enlaces(ids, alLlegar) {
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50), d = await gql(`query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id ${ENLACES} } } }`, { ids: lote }, { plazo: 0 });
    alLlegar(lote, d.Page.media);
  }
}

// El catálogo de una temporada: 7 días si ya pasó, 3 horas si es la actual o
// una futura (entran títulos y cambia la popularidad). En los dos casos deja
// de valer en cuanto sale un episodio de los que se anunciaban.
export async function temporada(season, year, page = 1) {
  const clave = `tmp:${season}-${year}:${page}`;
  const act = temporadaActual(), i = TEMPORADAS.findIndex((t) => t.id === season);
  const pasada = year * 4 + i < act.anio * 4 + act.i;
  const guardada = cache.lee(clave, { dura: pasada ? 7 * 864e5 : 3 * 36e5, vale: (r) => cache.sinEmitidos(r.media) });
  if (guardada) return guardada;
  const d = await gql(`query($s: MediaSeason, $y: Int, $p: Int) {
    Page(page: $p, perPage: 30) { pageInfo { hasNextPage }
      media(season: $s, seasonYear: $y, type: ANIME, isAdult: false, sort: POPULARITY_DESC, format_not_in: [MUSIC]) { ${CAMPOS} } } }`,
    { s: season, y: year, p: page });
  const r = { media: d.Page.media.map(ficha), hayMas: d.Page.pageInfo.hasNextPage };
  cache.guarda(clave, r, { max: 16 });
  return r;
}

// Explorar (0.9.3, B14): todo AniList con filtros, de 24 en 24. `f` = { tipo,
// genero, anio, formato, estado, pais, orden }; lo que falte no filtra. Cada
// página se guarda 7 días (máx. 30).
export const ORDENES = { POPULARITY_DESC: "Popularidad", SCORE_DESC: "Nota", TRENDING_DESC: "Tendencia", START_DATE_DESC: "Más nuevos", FAVOURITES_DESC: "Favoritos" };
export async function explorar(f, page = 1) {
  const v = {
    t: f.tipo === "MANGA" ? "MANGA" : "ANIME", p: page,
    g: f.genero ? [f.genero] : null, fo: f.formato ? [f.formato] : null, s: f.estado || null, c: f.pais || null,
    d1: f.anio ? +f.anio * 10000 : null, d2: f.anio ? (+f.anio + 1) * 10000 : null,
    o: [ORDENES[f.orden] ? f.orden : "POPULARITY_DESC", "ID"],
    gn: Array.isArray(f.fuera) && f.fuera.length ? [...f.fuera].sort() : null,   // 1.0 (H): géneros que no quieres ver
    l: Array.isArray(f.sitios) && f.sitios.length ? f.sitios : null,   // 1.0.3: «Solo en mis plataformas» (ids de sitio)
  };
  // 1.0 (AG): los títulos de un estudio. AniList no filtra la búsqueda por
  // estudio, pero sí da los de uno, por páginas (los demás filtros no valen ahí)
  const estudio = parseInt(f.estudio, 10);
  if (estudio > 0) {
    const ve = { e: estudio, p: page, o: v.o }, claveE = `exe:${JSON.stringify(ve)}`, ya = cache.lee(claveE, { dura: 7 * 864e5 });
    if (ya) return ya;
    const d = await gql(`query($e: Int, $p: Int, $o: [MediaSort]) { Studio(id: $e) { media(sort: $o, page: $p, perPage: 24, isMain: true) {
      pageInfo { hasNextPage } nodes { isAdult ${CAMPOS} } } } }`, ve);
    const c = d.Studio?.media;
    const r = { media: (c?.nodes || []).filter((m) => m && !m.isAdult && m.format !== "MUSIC").map(({ isAdult, ...m }) => ficha(m)), hayMas: Boolean(c?.pageInfo?.hasNextPage) };
    cache.guarda(claveE, r, { max: 30 });
    return r;
  }
  const clave = `exp:${JSON.stringify(v)}`, guardada = cache.lee(clave, { dura: 7 * 864e5 });
  if (guardada) return guardada;
  // Solo los filtros que tienen valor: desde el 9-12 AniList ya no ignora un
  // filtro a null (format_in da 500, las fechas 400, status y país, nada)
  const FILTROS = { g: ["[String]", "genre_in"], fo: ["[MediaFormat]", "format_in"], s: ["MediaStatus", "status"], c: ["CountryCode", "countryOfOrigin"],
    d1: ["FuzzyDateInt", "startDate_greater"], d2: ["FuzzyDateInt", "startDate_lesser"], gn: ["[String]", "genre_not_in"], l: ["[Int]", "licensedById_in"] };
  const usa = Object.keys(FILTROS).filter((k) => v[k] != null);
  const vars = { t: v.t, p: v.p, o: v.o };
  for (const k of usa) vars[k] = v[k];
  const d = await gql(`query($t: MediaType, $p: Int, $o: [MediaSort]${usa.map((k) => `, $${k}: ${FILTROS[k][0]}`).join("")}) {
    Page(page: $p, perPage: 24) { pageInfo { hasNextPage }
      media(type: $t, isAdult: false, sort: $o, format_not_in: [MUSIC]${usa.map((k) => `, ${FILTROS[k][1]}: $${k}`).join("")}) { ${CAMPOS} ${v.l ? ENLACES : ""} } } }`, vars);
  const r = { media: d.Page.media.map(ficha), hayMas: d.Page.pageInfo.hasNextPage };
  cache.guarda(clave, r, { max: 30 });
  return r;
}

// 1.0 (G, «Haz una mezcla»): las recomendaciones de la gente de AniList para cada
// título (`Media.recommendations`, por votos). Las que falten, todas en una
// lista: con un alias por título, AniList descontaba una petición del cupo por cada
// uno (medido el 25-12: 10 títulos, 10 peticiones; en lista, 1, y contesta lo mismo).
// Cada una queda 7 días en la caché.
// Devuelve Map id → [{ votos, media }] (sin +18 ni música).
const REC_POR = 20;
// `guarda: false`, para quien ya se queda con el resultado (para-ti.js): solo caben 12 aquí.
export async function recomendaciones(ids, { fondo = false, por = REC_POR, guarda = true } = {}) {
  const out = new Map(), faltan = [];
  for (const id of ids) { const ya = cache.lee(`rec:${id}`, { dura: 7 * 864e5 }); ya ? out.set(id, ya) : faltan.push(id); }
  if (faltan.length) {
    const d = await gql(`query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id recommendations(sort: [RATING_DESC, ID], perPage: ${por}) {
      nodes { rating mediaRecommendation { isAdult ${CAMPOS} } } } } } }`, { ids: faltan.map(Number) }, { fondo });
    const de = new Map((d.Page?.media || []).map((m) => [m.id, m]));
    for (const id of faltan) {
      const l = (de.get(+id)?.recommendations?.nodes || [])
        .filter((n) => n?.mediaRecommendation && !n.mediaRecommendation.isAdult && n.mediaRecommendation.format !== "MUSIC" && n.rating > 0)
        .map((n) => { const { isAdult, ...m } = n.mediaRecommendation; return { votos: n.rating, media: ficha(m) }; });
      if (guarda) cache.guarda(`rec:${id}`, l, { max: 12 });   // ~30 KB cada una
      out.set(id, l);
    }
  }
  return out;
}

export const TEMPORADAS = [
  { id: "WINTER", nombre: "Invierno",  jp: "冬" },
  { id: "SPRING", nombre: "Primavera", jp: "春" },
  { id: "SUMMER", nombre: "Verano",    jp: "夏" },
  { id: "FALL",   nombre: "Otoño",     jp: "秋" },
];

export function temporadaActual(fecha = new Date()) {
  return { i: Math.floor(fecha.getMonth() / 3), anio: fecha.getFullYear() };
}

// ── Sagas: las temporadas de un mismo anime ──────────────────────────────
// AniList trata cada temporada como un título distinto, unido a los demás
// por las relaciones PREQUEL/SEQUEL. Una saga es esa cadena entera: se
// recorre en anchura pidiendo en lotes de 50 solo lo que aún no se conoce, y
// se ordena por fecha de estreno. La raíz (la primera temporada) da el id.
const CAMPOS_SAGA = `id type format status season seasonYear episodes chapters nextAiringEpisode { airingAt episode }
  startDate { year month day } title { romaji english native } coverImage { large color }
  relations { edges { relationType node { id type format } } }`;
// id → { t: cuándo se pidió, n: nodo reducido (null si AniList no lo da) }.
// Se guarda en localStorage para que abrir KIROKU otro día no vuelva a pedir
// las sagas enteras. Un nodo vale 3 días; si está en emisión o por estrenar,
// 12 horas o hasta que salga el episodio que anunciaba. Así una temporada
// nueva anunciada aparece como mucho a los 3 días.
// v3 (1.0): los nodos guardan también sus versiones alternativas (`alt`)
const CLAVE_NODOS = "kiroku:nodos-saga:v3";
const DURA_NODO = 3 * 864e5, DURA_NODO_VIVO = 12 * 36e5, MAX_GUARDADOS = 2000;
const VIVO = new Set(["RELEASING", "NOT_YET_RELEASED", "HIATUS"]);
const nodos = new Map();
try {
  for (const [k, v] of JSON.parse(localStorage.getItem(CLAVE_NODOS) || "[]")) if (v && Date.now() - v.t < DURA_NODO) nodos.set(k, v);
  sessionStorage.removeItem("kiroku:nodos-saga:v1");   // la caché de antes, solo de la pestaña
  localStorage.removeItem("kiroku:nodos-saga:v2");
} catch {}
const nodo = (id) => nodos.get(id)?.n || null;
const fresco = (id) => {
  const v = nodos.get(id);
  if (!v) return false;
  const edad = Date.now() - v.t;
  if (!v.n) return edad < DURA_NODO;
  if (VIVO.has(v.n.status) && edad > DURA_NODO_VIVO) return false;
  return edad < DURA_NODO && cache.sinEmitidos(v.n);
};
function guardaNodos() {
  // Si hay demasiados, fuera los más viejos
  const lista = [...nodos].sort((a, b) => b[1].t - a[1].t).slice(0, MAX_GUARDADOS);
  try { localStorage.setItem(CLAVE_NODOS, JSON.stringify(lista)); } catch {}
}
const MAX_RONDAS = 8, MAX_NODOS = 60;

// Las novelas ligeras van por su lado: una secuela en novela no es otra
// temporada del manga
const enlazable = (a, b) => a.type === b.type && (a.format === "NOVEL") === (b.format === "NOVEL") && b.format !== "MUSIC";

function reduce(m) {
  const pre = [], suc = [], alt = [];
  for (const ed of m.relations?.edges || []) {
    if (!ed.node || !enlazable(m, ed.node)) continue;
    if (ed.relationType === "PREQUEL") pre.push(ed.node.id);
    if (ed.relationType === "SEQUEL") suc.push(ed.node.id);
    if (ed.relationType === "ALTERNATIVE") alt.push(ed.node.id);
  }
  const d = m.startDate || {};
  return {
    id: m.id, type: m.type, format: m.format, status: m.status, season: m.season, seasonYear: m.seasonYear,
    nextAiringEpisode: m.nextAiringEpisode,
    episodes: m.episodes, chapters: m.chapters, title: m.title, coverImage: m.coverImage,
    inicio: (d.year || m.seasonYear || 9999) * 10000 + (d.month || 0) * 100 + (d.day || 0),
    pre, suc, alt,
  };
}

// Cada título llega con sus vecinos ya completos: cada viaje avanza dos
// temporadas en cada sentido en vez de una. (AniList no anida más: un nivel
// más adentro las relaciones vienen vacías.)
const ANIDADO = CAMPOS_SAGA.replace("node { id type format }", `node { ${CAMPOS_SAGA} }`);
const enCadena = (m, ed) => ed.node && (ed.relationType === "PREQUEL" || ed.relationType === "SEQUEL") && enlazable(m, ed.node);
function apunta(m, t) {
  nodos.set(m.id, { t, n: reduce(m) });
  // Un vecino sin ninguna relación es que venía cortado: al menos tiene la de vuelta
  for (const ed of m.relations?.edges || []) if (enCadena(m, ed) && ed.node.relations?.edges?.length && !fresco(ed.node.id)) nodos.set(ed.node.id, { t, n: reduce(ed.node) });
}

async function pideNodos(ids, fondo) {
  const faltan = [...new Set(ids)].filter((id) => !fresco(id));
  // Al abrir una ficha son uno o dos: se piden con sus vecinos. En bloque
  // (todo el archivo) no hace falta y la respuesta sería enorme.
  if (faltan.length && faltan.length <= 3) {
    const t = Date.now();
    const d = await gql(`query($ids: [Int]) { Page(perPage: 3) { media(id_in: $ids) { ${ANIDADO} } } }`, { ids: faltan }, { fondo });
    for (const m of d.Page.media) apunta(m, t);
    const llegan = new Set(d.Page.media.map((m) => m.id));
    for (const id of faltan) if (!llegan.has(id)) nodos.set(id, { t, n: null });
    guardaNodos();
    return;
  }
  for (let i = 0; i < faltan.length; i += 50) {
    const lote = faltan.slice(i, i + 50), t = Date.now();
    const d = await gql(`query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { ${CAMPOS_SAGA} } } }`,
      { ids: lote }, { fondo });
    const llegan = new Set();
    for (const m of d.Page.media) { nodos.set(m.id, { t, n: reduce(m) }); llegan.add(m.id); }
    // Los que AniList no devuelve (borrados, adultos) no se vuelven a pedir en 3 días
    for (const id of lote) if (!llegan.has(id)) nodos.set(id, { t, n: null });
  }
  if (faltan.length) guardaNodos();
}

// ids → Map(id → { raiz, n, cadena: [nodos en orden] }) para los ids pedidos
// `alAvanzar(ids conocidos)`: tras cada viaje en el que aún falta cadena
export async function sagas(ids, { fondo = false, alAvanzar } = {}) {
  let frontera = [...new Set(ids)];
  const vistos = new Set(frontera);
  // Solo cuentan las rondas que piden algo: con los saltos ya conocidos
  // contando, a una saga de 9 o más podía faltarle la última
  for (let r = 0; r < MAX_RONDAS && frontera.length;) {
    if (frontera.some((id) => !fresco(id))) r++;
    await pideNodos(frontera, fondo);
    const sig = [];
    for (const id of frontera) {
      const n = nodo(id);
      if (!n) continue;
      for (const x of [...n.pre, ...n.suc]) if (!vistos.has(x) && vistos.size < ids.length + MAX_NODOS * 4) { vistos.add(x); sig.push(x); }
    }
    frontera = sig;
    if (frontera.some((x) => !fresco(x))) alAvanzar?.([...vistos]);
  }
  // Componentes conexas por las relaciones, entre los nodos conocidos
  const out = new Map();
  for (const id of new Set(ids)) {
    if (out.has(id) || !nodo(id)) continue;
    const comp = [], pila = [id], dentro = new Set([id]);
    while (pila.length && comp.length < MAX_NODOS) {
      const n = nodo(pila.pop());
      if (!n) continue;
      comp.push(n);
      for (const x of [...n.pre, ...n.suc]) if (!dentro.has(x) && nodo(x)) { dentro.add(x); pila.push(x); }
    }
    comp.sort((a, b) => a.inicio - b.inicio || a.id - b.id);
    const raiz = comp[0];
    comp.forEach((n, i) => { if (ids.includes(n.id) || n.id === id) out.set(n.id, { raiz: raiz.id, n: i + 1, cadena: comp }); });
  }
  return out;
}

// Lo que se guarda en la ficha de cada entrada (va con `media` a la base de
// datos): la raíz, la posición, cuántos hay en la cadena y el título de la
// serie, para pintar la carta de la saga sin volver a preguntar
export function marcaSaga(s) {
  if (!s || s.cadena.length < 2) return null;
  const r = s.cadena[0], pp = papeles(s.cadena), mio = pp.get(s.cadena[s.n - 1]?.id) || { p: "c" };
  // `de`: las que cuentan (sin especiales ni versiones alternativas)
  const o = { id: s.raiz, n: s.n, de: Math.max(1, [...pp.values()].filter((x) => x.p === "c").length), t: r.title?.english || r.title?.romaji || r.title?.native || "", p: mio.p };
  if (mio.a) o.a = mio.a;
  return o;
}

// Los mismos que FORMATO_ESPECIAL de stats.js (aquí aparte: anilist.js no importa nada más,
// y cola-anilist.mjs lo prueba suelto en Node)
const FORMATO_ESPECIAL = new Set(["OVA", "SPECIAL", "ONE_SHOT"]);
// Qué es cada una en su saga (ver stats.js, papelDe): id → { p, a }. Va en orden
// de estreno: de dos versiones alternativas, la primera es la que cuenta.
export function papeles(cadena) {
  const out = new Map(), porId = new Map(cadena.map((n) => [n.id, n]));
  for (const n of cadena) {
    if (FORMATO_ESPECIAL.has(n.format)) { out.set(n.id, { p: "e" }); continue; }
    const suya = (n.alt || []).map((x) => porId.get(x)).find((c) => c && out.get(c.id)?.p === "c");
    out.set(n.id, suya ? { p: "a", a: suya.id } : { p: "c" });
  }
  return out;
}
