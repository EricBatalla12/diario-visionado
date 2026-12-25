// Utilidades de interfaz compartidas por todas las vistas: escapado, rangos,
// carteles, avisos y las "tarjetas de título" a pantalla completa.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

// Animaciones: lo que diga el sistema, siempre o nunca (menú ⋮). El CSS lo mira
// en <html data-anima>; se guarda en este navegador, que cada equipo es distinto.
const CLAVE_ANIMA = "kiroku:animaciones";
export const ANIMA = { sistema: "Según el sistema", siempre: "Siempre", nunca: "Nunca" };
export function animaciones() {
  try { const v = localStorage.getItem(CLAVE_ANIMA); return ANIMA[v] ? v : "sistema"; } catch { return "sistema"; }
}
let modoAnima = animaciones();
function aplicaAnima() { if (modoAnima === "sistema") delete document.documentElement.dataset.anima; else document.documentElement.dataset.anima = modoAnima; }
aplicaAnima();
export function ponAnimaciones(v) {
  modoAnima = ANIMA[v] ? v : "sistema";
  try { if (modoAnima === "sistema") localStorage.removeItem(CLAVE_ANIMA); else localStorage.setItem(CLAVE_ANIMA, modoAnima); } catch {}
  aplicaAnima();
}
// Quien tiene las animaciones quitadas en el sistema (Windows, Brave…) no ve
// las de KIROKU sin saber que existen. Se le pregunta una vez (Eric, 3-12).
export function preguntaAnimaciones() {
  const CLAVE = "kiroku:animaciones-preguntado";
  try { if (localStorage.getItem(CLAVE) || modoAnima !== "sistema" || !matchMedia("(prefers-reduced-motion: reduce)").matches) return; localStorage.setItem(CLAVE, "1"); } catch { return; }
  aviso("Tu sistema pide menos animaciones. ¿Las quieres ver? (⋮ → Ajustes)",
    { accion: "Verlas", alPulsar: () => { ponAnimaciones("siempre"); aviso("Animaciones activadas en este navegador."); }, dura: 14000 });
}
// Rayitas de pantalla (0.9.9, Eric 12-12: a su madre le molestan, y
// seguramente a la gente mayor): las líneas de barrido del fondo, de la ficha y
// del resumen, y la rejilla del fondo. Por defecto, puestas; el CSS lo mira en
// <html data-rayas="no">. Se guarda en este navegador, como las animaciones.
const CLAVE_RAYAS = "kiroku:rayas";
export function rayas() { try { return localStorage.getItem(CLAVE_RAYAS) !== "no"; } catch { return true; } }
function aplicaRayas(si) { if (si) delete document.documentElement.dataset.rayas; else document.documentElement.dataset.rayas = "no"; }
aplicaRayas(rayas());
export function ponRayas(si) {
  try { if (si) localStorage.removeItem(CLAVE_RAYAS); else localStorage.setItem(CLAVE_RAYAS, "no"); } catch {}
  aplicaRayas(si);
}
// 22-12: «Texto más grande» (⋮ → Ajustes), en <html data-texto="grande">: toda la
// web un 12 % más grande con `zoom`, sin el zoom del navegador, que en el móvil
// descoloca la barra de abajo. En este navegador, como las rayitas.
const CLAVE_TEXTO = "kiroku:texto";
export function textoGrande() { try { return localStorage.getItem(CLAVE_TEXTO) === "grande"; } catch { return false; } }
function aplicaTexto(si) { if (si) document.documentElement.dataset.texto = "grande"; else delete document.documentElement.dataset.texto; }
aplicaTexto(textoGrande());
export function ponTextoGrande(si) {
  try { if (si) localStorage.setItem(CLAVE_TEXTO, "grande"); else localStorage.removeItem(CLAVE_TEXTO); } catch {}
  aplicaTexto(si);
}
export const reducido = () => modoAnima === "nunca" || (modoAnima === "sistema" && matchMedia("(prefers-reduced-motion: reduce)").matches);

// Resumen del año (0.9.2, Eric): solo en diciembre y la primera semana de
// enero. Devuelve el año que resume, o null fuera de ese tiempo.
export function anioResumen(d = new Date()) {
  if (d.getMonth() === 11) return d.getFullYear();
  if (d.getMonth() === 0 && d.getDate() <= 7) return d.getFullYear() - 1;
  return null;
}

// ── Catálogos ────────────────────────────────────────────────────────────
export const ESTADOS = {
  visto:      { nombre: "Visto",      jp: "視聴済", color: "var(--e-visto)" },
  viendo:     { nombre: "Viendo",     jp: "視聴中", color: "var(--e-viendo)" },
  // 1.0 (B): lo que dejaste a medias para seguir más adelante (ni Viendo ni Abandonado)
  pausa:      { nombre: "En pausa",   jp: "休止",   color: "var(--e-pausa)" },
  pendiente:  { nombre: "Pendiente",  jp: "未視聴", color: "var(--e-pendiente)" },
  revisto:    { nombre: "Revisto",    jp: "再視聴", color: "var(--e-revisto)" },
  abandonado: { nombre: "Abandonado", jp: "中断",   color: "var(--e-abandonado)" },
};
// KIROKU es de anime y manga (manhwa y manhua van dentro de manga); "peli"
// son las películas de anime. "serie" es de cuando también se apuntaba imagen
// real: ya no se puede elegir, pero las entradas viejas se pintan con su nombre.
export const TIPOS = {
  anime: { nombre: "Anime",    jp: "アニメ" },
  manga: { nombre: "Manga",    jp: "漫画" },
  peli:  { nombre: "Película", jp: "映画" },
};
const TIPOS_VIEJOS = {
  serie: { nombre: "Serie", jp: "ドラマ" },
};
export const infoTipo = (k) => TIPOS[k] || TIPOS_VIEJOS[k] || TIPOS.anime;
// Tipo de una ficha de AniList
export const tipoDe = (m) => m?.type === "MANGA" ? "manga" : m?.format === "MOVIE" ? "peli" : "anime";
export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio",
  "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const FORMATOS = { TV: "TV", TV_SHORT: "TV corto", MOVIE: "Película", SPECIAL: "Especial",
  OVA: "OVA", ONA: "ONA", MUSIC: "Musical", MANGA: "Manga", NOVEL: "Novela", ONE_SHOT: "One-shot" };
// 1.0 (H): la nota por apartados (entradas.apartados), de 0 a 10 en pasos de 0,5
// Los de serie (Eric, 21-12: fuera «Disfrute») y los propios, con «x:» delante del
// nombre («x:Construcción de mundo», 1-30 letras). «disfrute» se sigue leyendo (lo
// puntuado antes) como uno propio más. Como mucho 10 por título (la base de datos lo
// impone: kiroku_apartados_validos).
export const APARTADOS = [["historia", "Historia", "話"], ["animacion", "Animación", "画"], ["musica", "Música", "音"], ["personajes", "Personajes", "人"]];
export const MAX_APARTADOS = 10;
const AP_SERIE = new Map(APARTADOS.map((x) => [x[0], x]));
const AP_VIEJOS = { disfrute: "Disfrute" };
const sinTildes = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const esApartado = (k) => AP_SERIE.has(k) || k in AP_VIEJOS || (typeof k === "string" && /^x:\S(.{0,28}\S)?$/u.test(k) && !/[\p{Cc}]/u.test(k));
export const nombreApartado = (k) => AP_SERIE.get(k)?.[1] || AP_VIEJOS[k] || String(k).slice(2);
// De lo que escribe alguien a la clave: espacios juntados, sin caracteres de control,
// 30 letras; si es uno de serie (sin mirar tildes ni mayúsculas), su clave
export function claveApartado(nombre) {
  const n = [...String(nombre || "").replace(/[\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, 30).join("").trim();
  if (!n) return null;
  const s = APARTADOS.find(([, nom]) => sinTildes(nom) === sinTildes(n));
  if (s) return s[0];
  const v = Object.entries(AP_VIEJOS).find(([, nom]) => sinTildes(nom) === sinTildes(n));
  return v ? v[0] : `x:${n[0].toLocaleUpperCase("es")}${n.slice(1)}`;
}
// [clave, nombre, kanji] de lo que tiene puntuado: los de serie en su orden, luego los suyos
export const listaApartados = (a) => !a ? [] : [...APARTADOS.filter(([k]) => a[k] != null),
  ...Object.keys(a).filter((k) => !AP_SERIE.has(k) && a[k] != null).map((k) => [k, nombreApartado(k), "◇"])];
// Lo que llega (de la base de datos o de otro) queda limpio: claves válidas, números de 0 a 10, 10 como mucho; vacío = null
export function apartadosDe(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = {};
  for (const [k, raw] of Object.entries(x)) {
    if (Object.keys(o).length >= MAX_APARTADOS) break;
    const v = Number(raw);
    if (raw != null && esApartado(k) && Number.isFinite(v) && v >= 0 && v <= 10) o[k] = Math.round(v * 2) / 2;
  }
  return Object.keys(o).length ? o : null;
}
export const mediaApartados = (a) => { const l = Object.values(a || {}); return l.length ? Math.round(l.reduce((x, y) => x + y, 0) / l.length * 10) / 10 : null; };

export const GENEROS_ES = {
  Action: "Acción", Adventure: "Aventura", Comedy: "Comedia", Drama: "Drama", Ecchi: "Ecchi",
  Fantasy: "Fantasía", Horror: "Terror", "Mahou Shoujo": "Mahō shōjo", Mecha: "Mecha", Music: "Música",
  Mystery: "Misterio", Psychological: "Psicológico", Romance: "Romance", "Sci-Fi": "Ciencia ficción",
  "Slice of Life": "Recuentos", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Thriller",
};
export const genero = (g) => GENEROS_ES[g] || g;

// AniList da manga, manhwa y manhua como MANGA: lo que los distingue es el
// país de origen. Las fichas guardadas antes de pedir `countryOfOrigin` lo
// reciben en el siguiente refresco de AniList; hasta entonces dicen "Manga".
const PAIS_MANGA = { KR: "Manhwa", CN: "Manhua", TW: "Manhua" };
export const formato = (m) => {
  if (!m) return null;
  if (m.type === "MANGA" && m.format !== "NOVEL" && PAIS_MANGA[m.countryOfOrigin]) return PAIS_MANGA[m.countryOfOrigin];
  return FORMATOS[m.format] || m.format || null;
};
export const nombreTipo = (tipo, m) => tipo === "manga" && PAIS_MANGA[m?.countryOfOrigin] ? PAIS_MANGA[m.countryOfOrigin] : infoTipo(tipo).nombre;

// Progreso: capítulos en lo que se lee, episodios en lo que se ve
export const seLee = (e) => e.tipo === "manga";
export const totalDe = (e) => (seLee(e) ? e.media?.chapters : e.media?.episodes) || null;
export const unidad = (e) => seLee(e) ? "cap" : "ep";

// ── Rangos por nota ──────────────────────────────────────────────────────
// La letra hace de "rango de carta": el 10 tiene su propia categoría (EX) y
// es la única que se pinta en oro holográfico.
export const RANGOS = [
  { r: "EX", min: 10,  clase: "r-ex" },
  { r: "S+", min: 9.5, clase: "r-sp" },
  { r: "S",  min: 9,   clase: "r-s" },
  { r: "A",  min: 8,   clase: "r-a" },
  { r: "B",  min: 7,   clase: "r-b" },
  { r: "C",  min: 6,   clase: "r-c" },
  { r: "D",  min: 5,   clase: "r-d" },
  { r: "F",  min: -1,  clase: "r-f" },
];
export const rango = (nota) => nota == null ? null : RANGOS.find((x) => nota >= x.min);
// Siempre con coma (22-12). Las casillas de nota la entienden al leerla
export const fmtNota = (n) => n == null ? "—" : (Number.isInteger(+n) ? String(+n) : (+n).toFixed(1).replace(".", ","));
// La nota media de un archivo: con dos decimales en todas partes
export const fmtMedia = (n) => n == null ? "—" : (+n).toFixed(2).replace(".", ",");

// ── Títulos ──────────────────────────────────────────────────────────────
export const tituloApi = (m) => m?.title?.english || m?.title?.romaji || m?.title?.native || "";
export const subtitulo = (e) => {
  const m = e.media;
  if (!m) return infoTipo(e.tipo).nombre;
  const t = m.title.romaji && m.title.romaji !== e.titulo ? m.title.romaji : (m.title.english || "");
  return t;
};

// Una imagen que no carga (borrada, o de un sitio que la CSP no admite): si
// era la portada grande, se prueba con la normal; si tampoco, la portada pasa a
// ser el cartel con su título (25-12: quedaba un hueco negro) y lo demás se
// esconde en vez de dejar el icono de imagen rota
document.addEventListener("error", (ev) => {
  const im = ev.target;
  if (im?.tagName !== "IMG") return;
  if (im.hasAttribute("srcset")) { im.removeAttribute("sizes"); im.removeAttribute("srcset"); return; }
  if (im.dataset.tit != null) im.outerHTML = cartelGen(im.dataset.tit, im.dataset.tipo, "sin portada");
  else im.style.visibility = "hidden";
}, true);

// ── Cartel ───────────────────────────────────────────────────────────────
export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Sin AniList (lo que AniList no tiene) se genera un cartel tipográfico:
// el tono sale del título, así cada uno tiene su color y no cambia entre visitas.
// `sizes`: lo que ocupa en pantalla, por si el navegador no sabe medirlo solo
export function cartel(e, { grande = false, sizes = "72px" } = {}) {
  const c = e.media?.coverImage;
  if (c && (c.large || c.extraLarge)) return portada(c, { grande, sizes, extra: `data-tit="${esc(e.titulo)}" data-tipo="${esc(e.tipo)}"` });
  return cartelGen(e.titulo, e.tipo, "sin AniList");
}
// Fase 5: el número de un chip o una pestaña, solo si hay algo que contar
export const siHay = (n) => n ? `<small>${n}</small>` : "";
// Un filtro puesto, en un chip que se quita (Archivo y Explorar, fase 3)
export const chipQuita = (clave, texto) => `<button type="button" class="chip-quita" data-quita="${esc(clave)}" aria-label="Quitar el filtro ${esc(texto)}">${esc(texto)}<i aria-hidden="true">✕</i></button>`;
// Repintar una vista sin perder el foco: al cambiar un filtro se rehace el HTML y,
// con el teclado, había que empezar otra vez desde arriba (fase 3). `claves`: los
// data-… por los que se reconoce lo pulsado; `alterna`: a dónde ir si ya no está.
export function conservaFoco(raiz, claves, alterna, repinta) {
  const a = document.activeElement, dsp = a?.classList.contains("dsp-btn"), d = (dsp ? a.previousElementSibling : a)?.dataset || {};
  const clave = raiz.contains(a) && claves.find((k) => k in d);
  repinta();
  if (!clave) return;
  const at = clave.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase()), v = (x) => CSS.escape(x);
  const vuelve = () => (raiz.querySelector(`[data-${at}${d[clave] ? `="${v(d[clave])}"` : ""}]${d.v ? `[data-v="${v(d.v)}"]` : ""}${dsp ? " + .dsp-btn" : ""}`) || raiz.querySelector(alterna))?.focus({ preventScroll: true });
  dsp ? setTimeout(vuelve) : vuelve();   // el botón de un desplegable se pone un momento después
}
// AniList da cada portada a 230 px de ancho (`large`) y a 460 (`extraLarge`, el
// máximo). En un móvil de densidad 3 una carta de media pantalla necesita unos
// 520: con la de 230 salía borrosa (25-12). El navegador elige según lo que
// ocupe y la densidad: `auto` lo mide él (Chrome); los demás usan `sizes`.
export const ANCHO_CARTA = "(max-width: 720px) 50vw, 200px";
export function portada(c, { grande = false, sizes = "72px", extra = "" } = {}) {
  const src = grande ? c.extraLarge || c.large : c.large || c.extraLarge;
  const dos = !grande && c.large && c.extraLarge && c.large !== c.extraLarge;
  return `<img src="${esc(src)}"${dos ? ` srcset="${esc(c.large)} 230w, ${esc(c.extraLarge)} 460w" sizes="auto, ${sizes}"` : ""} alt="" loading="lazy" decoding="async"${extra ? " " + extra : ""}>`;
}
function cartelGen(titulo, t, pie) {
  const tipo = infoTipo(t);
  return `<div class="cartel-gen" style="--h:${hash(titulo) % 360}">
    <span class="cg-jp">${tipo.jp}</span>
    <span class="cg-t">${esc(titulo)}</span>
    <span class="cg-tipo">${esc(tipo.nombre)} · ${pie}</span>
  </div>`;
}

export const tinte = (e) => e.media?.coverImage?.color || `hsl(${hash(e.titulo) % 360} 70% 55%)`;

// ── Capa superior ────────────────────────────────────────────────────────
// Un <dialog> modal (ficha, paleta) vive en la "top layer" del navegador y
// tapa cualquier z-index. Avisos y cortes se muestran como popover para
// quedar por encima; volver a abrirlo lo sube sobre lo último abierto.
function alFrente(el) {
  if (!el.showPopover) return;
  if (!el.hasAttribute("popover")) el.setAttribute("popover", "manual");
  try { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); } catch {}
}

// 22-12: un error, en palabras de quien usa KIROKU. Lo que escribe la web va en
// español y sale tal cual; lo demás («Cannot read properties of…», lo de
// Postgres sin traducir, un «error 500») va a la consola.
//   legible(err)   detrás de «No se pudo invocar: …»
//   queFallo(err)  solo, como frase entera
const NUESTRO = /[áéíóúñ¿¡«]|\b(la|el|los|las|de|que|ya|se|una?|tu|tus|has|esa?|esta|lo|ha|hay|mucho)\b/i;
const DE_RED = /failed to fetch|networkerror|load failed|network request|fetch failed|sin respuesta/i;
function claro(err) {
  const m = String(err?.message ?? err ?? "").trim();
  if (DE_RED.test(m)) return navigator.onLine === false ? "no hay conexión a internet" : "el servidor no responde";
  const delCodigo = err instanceof TypeError || err instanceof ReferenceError || err instanceof SyntaxError || err instanceof RangeError;
  if (!delCodigo && NUESTRO.test(m)) return m;
  console.warn("KIROKU:", err);
  return null;
}
export const legible = (err) => claro(err) ?? "prueba otra vez";
export const queFallo = (err) => { const m = claro(err); return m ? m[0].toUpperCase() + m.slice(1) : "Algo ha fallado. Prueba otra vez."; };

// Un límite para lo que puede no contestar nunca (25-12). Lo pedido sigue su
// camino: quien llama decide qué hacer si al final llega.
export const conPlazo = (p, ms = 10000, que = "el servidor no ha respondido a tiempo") => {
  let reloj;
  return Promise.race([p, new Promise((_, ko) => { reloj = setTimeout(() => ko(Object.assign(new Error(que), { plazo: true })), ms); })]).finally(() => clearTimeout(reloj));
};

// ── Avisos ───────────────────────────────────────────────────────────────
// `img` y `cabecera`: aviso grande con portada (el de episodio nuevo)
// Sin `dura`, lo que se tarda en leerlo (0.9.7): 4,6 s como mínimo y 12 como
// mucho; antes era 4,6 s para todo, y los largos se iban a medio leer
export const duraAviso = (texto) => Math.round(Math.min(12000, Math.max(4600, 1800 + String(texto).length * 50)));
export function aviso(texto, { accion, alPulsar, tipo = "", dura = null, img = null, cabecera = null } = {}) {
  dura ??= duraAviso((cabecera || "") + texto);
  const caja = $("#avisos");
  const a = document.createElement("div");
  a.className = "aviso " + tipo + (img || cabecera ? " grande" : "");
  a.innerHTML = (img ? `<img class="aviso-img" src="${esc(img)}" alt="">` : `<span class="aviso-ico">▶</span>`) +
    (cabecera ? `<span class="aviso-t"><small>${esc(cabecera)}</small><b>${esc(texto)}</b></span>` : `<span>${esc(texto)}</span>`) +
    (accion ? `<button type="button">${esc(accion)}</button>` : "");
  if (accion) a.querySelector("button").addEventListener("click", () => { alPulsar(); a.remove(); });
  caja.append(a);
  alFrente(caja);
  setTimeout(() => a.classList.add("fuera"), dura);
  setTimeout(() => a.remove(), dura + 400);
  return a;
}

// ── Tarjeta de título a pantalla completa ────────────────────────────────
// Negro, serif enorme y kanji: el "corte" de episodio que marca los momentos
// importantes (un 10, subir de nivel, un logro).
export function tarjetaTitulo({ jp, linea1, linea2, clase = "" }) {
  if (reducido()) { aviso(`${linea1} — ${linea2 || ""}`); return; }
  const t = document.createElement("div");
  t.className = "tarjeta-titulo " + clase;
  t.innerHTML = `<div class="tt-jp">${esc(jp)}</div>
    <div class="tt-l1">${esc(linea1)}</div>
    ${linea2 ? `<div class="tt-l2">${esc(linea2)}</div>` : ""}`;
  t.setAttribute("popover", "manual");
  document.body.append(t);
  alFrente(t);
  t.addEventListener("click", () => t.remove());
  setTimeout(() => t.classList.add("fuera"), 1700);
  setTimeout(() => t.remove(), 2200);
}

// Cuenta hacia arriba un número dentro de un elemento (las cifras del HUD)
export function cuenta(el, fin, { dec = 0, ms = 900 } = {}) {
  if (reducido() || !isFinite(fin)) { el.textContent = fin.toLocaleString("es-ES", { maximumFractionDigits: dec, minimumFractionDigits: dec }); return; }
  const t0 = performance.now();
  const paso = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const v = fin * (1 - Math.pow(1 - k, 3));
    el.textContent = v.toLocaleString("es-ES", { maximumFractionDigits: dec, minimumFractionDigits: dec });
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

export function cuentaAtras(segundos) {
  if (segundos <= 0) return "ya";
  const d = Math.floor(segundos / 86400), h = Math.floor(segundos % 86400 / 3600), m = Math.floor(segundos % 3600 / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

// Inclinación + reflejo holográfico de las cartas: se delega en el documento
// para no colgar un listener por carta.
export function activaHolo() {
  if (reducido()) return;
  document.addEventListener("pointermove", (ev) => {
    const c = ev.target.closest?.(".holo");
    if (!c) return;
    const r = c.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    c.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    c.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    c.style.setProperty("--rx", ((0.5 - y) * 14).toFixed(2) + "deg");
    c.style.setProperty("--ry", ((x - 0.5) * 16).toFixed(2) + "deg");
  }, { passive: true });
  document.addEventListener("pointerout", (ev) => {
    const c = ev.target.closest?.(".holo");
    if (c && !c.contains(ev.relatedTarget)) {
      c.style.removeProperty("--rx"); c.style.removeProperty("--ry");
    }
  });
}

// La sinopsis de AniList trae HTML: se reconstruye dejando solo texto,
// saltos de línea y cursivas/negritas, sin atributos.
export function htmlSeguro(html) {
  const plantilla = document.createElement("template");
  plantilla.innerHTML = String(html || "");
  const salida = document.createDocumentFragment();
  const PERMITIDAS = new Set(["BR", "I", "B", "EM", "STRONG"]);
  const copia = (nodo, destino) => {
    for (const n of nodo.childNodes) {
      if (n.nodeType === 3) destino.append(n.textContent);
      else if (n.nodeType === 1) {
        if (PERMITIDAS.has(n.tagName)) { const e = document.createElement(n.tagName); copia(n, e); destino.append(e); }
        else copia(n, destino);
      }
    }
  };
  copia(plantilla.content, salida);
  const div = document.createElement("div");
  div.append(salida);
  return div.innerHTML;
}

// ── Pistas que se van (22-12, Eric: «quitar texto») ──────────────────────
// Las explicaciones de cómo se usa algo salen los primeros días que lo ves
// (cinco, contados una vez al día) y luego ya no. En ese navegador.
export function pista(clave, html, dias = 5) {
  const k = "kiroku:pista:" + clave, hoy = new Date().toISOString().slice(0, 10);
  let v = null;
  try { v = JSON.parse(localStorage.getItem(k) || "null"); } catch { /* sin guardar: se enseña */ }
  if (!v || typeof v.n !== "number") v = { n: 0, d: "" };
  if (v.d !== hoy) { v = { n: v.n + 1, d: hoy }; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* lleno */ } }
  return v.n <= dias ? html : "";
}

// 22-12 (Eric: «confirmaciones con la ventana de KIROKU»): en lugar del
// confirm() del navegador. Devuelve true solo si se pulsa el botón de sí;
// Esc, «Cancelar» o tocar fuera, false. `texto` puede llevar saltos de línea.
export function pregunta(titulo, { texto = "", si = "Sí", no = "Cancelar", peligro = false } = {}) {
  return new Promise((fin) => {
    const d = document.createElement("dialog");
    d.className = "aviso-modal pregunta";
    d.innerHTML = `<div class="am-cab"><h2>${esc(titulo)}</h2></div>
      ${texto ? String(texto).split(/\n+/).map((t) => `<p>${esc(t)}</p>`).join("") : ""}
      <div class="fi-acc"><button class="btn" data-no>${esc(no)}</button><button class="btn ${peligro ? "peligro" : "primario"}" data-si>${esc(si)}</button></div>`;
    document.body.append(d);
    let dicho = false;
    const cierra = (v) => { if (dicho) return; dicho = true; d.close(); d.remove(); fin(v); };
    d.querySelector("[data-si]").addEventListener("click", () => cierra(true));
    d.querySelector("[data-no]").addEventListener("click", () => cierra(false));
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); cierra(false); });
    d.addEventListener("click", (ev) => { if (ev.target === d) cierra(false); });
    d.showModal();
    d.querySelector("[data-no]").focus();
  });
}
