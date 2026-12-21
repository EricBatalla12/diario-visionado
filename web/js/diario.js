// 1.0 (C): el diario con fechas, en el Perfil. Qué día viste cada episodio:
// lo apunta la base de datos al subir el progreso (kiroku_apunta_diario), no
// la web. Aquí, el mapa de calor del último año (un cuadrado por día), las
// rachas por semanas y, en el tuyo, «tu hora». La hora solo llega en el tuyo:
// de los demás, la base de datos manda el día y nada más.
import * as Hitos from "./hitos.js";
import { esc, MESES } from "./ui.js";
import { entradas, pendientes, escuchaCola } from "./almacen.js";
import * as nube from "./nube.js";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_PL = ["los domingos", "los lunes", "los martes", "los miércoles", "los jueves", "los viernes", "los sábados"];
const SEMANAS = 53;
// Lo leído hace menos de 20 s vale (el Perfil se repinta a menudo)
const cache = new Map();
const VALE = 20000;

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const lunesDe = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const mas = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (n) => n.toLocaleString("es-ES");

// Cuánto cuenta una fila: los episodios o capítulos que sumó; terminar algo
// sin sumar ninguno (una peli, volver a ver algo), 1
const peso = (f) => Math.max(f.hasta - f.desde, f.termina ? 1 : 0);
const nivel = (n) => n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 11 ? 3 : 4;

// Las cifras del diario. `hoy` se puede fingir (pruebas).
export function calcula(filas, hoy = new Date()) {
  const porDia = new Map();
  let eps = 0, caps = 0;
  for (const f of filas) {
    const d = porDia.get(f.dia) || { n: 0, eps: 0, caps: 0, filas: [] };
    d.n += peso(f); d.filas.push(f); porDia.set(f.dia, d);
    d[f.manga ? "caps" : "eps"] += f.hasta - f.desde;
    if (f.manga) caps += f.hasta - f.desde; else eps += f.hasta - f.desde;
  }
  // Rachas: semanas seguidas (de lunes a domingo) con algo. La de ahora sigue
  // viva mientras no acabe la semana, aunque esta aún no tenga nada.
  const semanas = new Set([...porDia.keys()].map((k) => iso(lunesDe(deIso(k)))));
  const esta = lunesDe(hoy);
  let racha = 0;
  for (let l = semanas.has(iso(esta)) ? esta : mas(esta, -7); semanas.has(iso(l)); l = mas(l, -7)) racha++;
  let mejor = 0, seguidas = 0, previa = null;
  for (const k of [...semanas].sort()) {
    seguidas = previa && iso(mas(deIso(previa), 7)) === k ? seguidas + 1 : 1;
    mejor = Math.max(mejor, seguidas); previa = k;
  }
  return { porDia, dias: porDia.size, eps, caps, racha, mejor, hora: tuHora(filas) };
}

// «Tu hora»: el día de la semana y el rato en que más ves, con la hora de este
// navegador. Solo con `cuando` (el tuyo) y algo de historia detrás.
const RATOS = [[0, 6, "de madrugada"], [6, 14, "por la mañana"], [14, 21, "por la tarde"], [21, 24, "por la noche"]];
export function tuHora(filas) {
  const con = filas.filter((f) => f.cuando);
  if (con.length < 10 || new Set(con.map((f) => f.dia)).size < 4) return null;
  const cuenta = new Map();
  for (const f of con) {
    const d = new Date(f.cuando), r = RATOS.findIndex(([a, b]) => d.getHours() >= a && d.getHours() < b);
    const k = d.getDay() * 10 + r;
    cuenta.set(k, (cuenta.get(k) || 0) + peso(f));
  }
  const [k] = [...cuenta].sort((a, b) => b[1] - a[1])[0];
  return `${DIAS_PL[Math.floor(k / 10)]} ${RATOS[k % 10][2]}`;
}

function mapa(c, hoy) {
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const ini = mas(lunesDe(fin), -7 * (SEMANAS - 1));
  let celdas = "", meses = "", mesPrevio = -1;
  for (let s = 0; s < SEMANAS; s++) {
    const lunes = mas(ini, s * 7);
    // El mes se rotula en la primera semana que empieza en él
    if (lunes.getMonth() !== mesPrevio) {
      if (s < SEMANAS - 2) meses += `<span style="grid-column:${s + 1}">${MESES[lunes.getMonth()].slice(0, 3)}</span>`;
      mesPrevio = lunes.getMonth();
    }
    for (let d = 0; d < 7; d++) {
      const dia = mas(lunes, d), k = iso(dia), x = c.porDia.get(k), pos = `grid-column:${s + 1};grid-row:${d + 1}`;
      if (dia > fin) continue;
      const titulo = `${DIAS[dia.getDay()]} ${dia.getDate()} de ${MESES[dia.getMonth()].toLowerCase()}`;
      const cuanto = x && ([x.eps && `${x.eps} ${x.eps === 1 ? "episodio" : "episodios"}`, x.caps && `${x.caps} ${x.caps === 1 ? "capítulo" : "capítulos"}`].filter(Boolean).join(" y ") || "terminaste algo");
      celdas += x
        ? `<button type="button" class="dr-c n${nivel(x.n)}${k === iso(fin) ? " dr-hoy" : ""}" style="${pos}" data-dia="${k}" aria-label="${titulo}: ${cuanto}" title="${titulo}: ${cuanto}"></button>`
        : `<span class="dr-c${k === iso(fin) ? " dr-hoy" : ""}" style="${pos}" title="${titulo}"></span>`;
    }
  }
  return `<div class="dr-scroll"><div class="dr-meses">${meses}</div>
    <div class="dr-rejilla"><span class="dr-sem" style="grid-row:1">L</span><span class="dr-sem" style="grid-row:3">X</span><span class="dr-sem" style="grid-row:5">V</span>
    <div class="dr-celdas">${celdas}</div></div></div>`;
}

function html(c, { propio, hoy }) {
  const vacio = !c.dias;
  const cifras = [[c.dias, c.dias === 1 ? "día" : "días"], [c.eps, "episodios"], ...(c.caps ? [[c.caps, "capítulos"]] : []),
    [c.racha, c.racha === 1 ? "semana seguida" : "semanas seguidas"], ...(c.mejor > c.racha ? [[c.mejor, propio ? "tu mejor racha" : "su mejor racha"]] : [])];
  return `<h2 class="p-tit"><span>${propio ? "Tu diario" : "Su diario"}</span><i>日誌</i><small>último año</small></h2>
    ${vacio ? `<p class="tenue dr-vacio">${propio
      ? "Desde la 1.0, KIROKU apunta qué día ves cada episodio: al sumar uno o terminar algo, se pinta aquí. Lo de antes no tiene fecha."
      : "Aún no hay nada en su diario."}</p>`
      : `<dl class="dr-cifras">${cifras.map(([n, t]) => `<div><dt>${t}</dt><dd>${fmt(n)}</dd></div>`).join("")}</dl>`}
    ${mapa(c, hoy)}
    <div class="dr-pie"><span class="dr-ley">Menos <i class="dr-c"></i><i class="dr-c n1"></i><i class="dr-c n2"></i><i class="dr-c n3"></i><i class="dr-c n4"></i> Más</span>
      ${propio && c.hora ? `<span class="dr-hora">Ves más <b>${esc(c.hora)}</b>.</span>` : ""}</div>
    <div class="dr-dia" aria-live="polite" hidden></div>`;
}

// Lo de un día, título a título (los +1 del mismo título, juntos)
function detalle(k, c, abreFicha) {
  const x = c.porDia.get(k);
  if (!x) return "";
  const porTitulo = new Map();
  for (const f of x.filas) {
    const t = porTitulo.get(f.media_id) || { media_id: f.media_id, manga: f.manga, desde: Infinity, hasta: 0, termina: false };
    t.desde = Math.min(t.desde, f.desde); t.hasta = Math.max(t.hasta, f.hasta); t.termina ||= f.termina;
    porTitulo.set(f.media_id, t);
  }
  const lista = entradas();
  const dia = deIso(k);
  return `<h3>${DIAS[dia.getDay()]} ${dia.getDate()} de ${MESES[dia.getMonth()].toLowerCase()}</h3><ul>${[...porTitulo.values()].map((t) => {
    const e = lista.find((y) => y.mediaId === t.media_id);
    if (!e) return "";
    const u = t.manga ? "cap." : "ep.", tramo = t.hasta > t.desde ? (t.hasta - t.desde === 1 ? `${u} ${t.hasta}` : `${u} ${t.desde + 1}–${t.hasta}`) : "";
    const que = [e.tipo === "peli" ? "" : tramo, t.termina ? (e.tipo === "peli" ? "vista" : "terminado") : ""].filter(Boolean).join(" · ");
    const img = e.media?.coverImage?.medium || e.media?.coverImage?.large || "";
    return `<li><button type="button" class="dr-t" data-uid="${esc(e.uid)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="dr-sin"></span>`}<span>${esc(e.titulo)}</span><small>${que}</small></button></li>`;
  }).join("")}</ul>`;
}

// Monta el diario de `usuario` en `nodo` (una <section> vacía y oculta). Sin
// la migración, se queda oculta.
export async function monta(nodo, { usuario, propio, abreFicha, hoy = new Date() }) {
  if (!nodo || !usuario) return;
  nodo.dataset.de = usuario;
  const desde = iso(mas(lunesDe(hoy), -7 * (SEMANAS - 1)));
  let filas;
  const guardado = cache.get(usuario);
  oye();
  if (propio) mio = usuario;
  if (guardado && Date.now() - guardado.t < VALE) filas = guardado.filas;
  else {
    try { filas = await nube.diario(usuario, desde); } catch { filas = guardado?.filas ?? null; }
    // Lo de antes del primer lunes del mapa no cuenta en las cifras
    if (filas) { filas = filas.filter((f) => f.dia >= desde); cache.set(usuario, { t: Date.now(), filas }); }
  }
  if (!filas || !nodo.isConnected) return;
  const c = calcula(filas, hoy);
  if (propio) Hitos.marca("racha", Math.max(c.racha, c.mejor), usuario);
  nodo.innerHTML = html(c, { propio, hoy });
  nodo.hidden = false;
  // Lo más reciente, a la vista (en el móvil el mapa se desplaza de lado)
  const sc = nodo.querySelector(".dr-scroll");
  sc.scrollLeft = sc.scrollWidth;
  const caja = nodo.querySelector(".dr-dia");
  nodo.querySelector(".dr-celdas").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-dia]");
    if (!b) return;
    const ya = b.classList.contains("dr-sel");
    nodo.querySelectorAll(".dr-c.dr-sel").forEach((n) => n.classList.remove("dr-sel"));
    if (ya) { caja.hidden = true; return; }
    b.classList.add("dr-sel");
    caja.innerHTML = detalle(b.dataset.dia, c, abreFicha);
    caja.hidden = false;
  });
  caja.addEventListener("click", (ev) => { const t = ev.target.closest("[data-uid]"); if (t) abreFicha(t.dataset.uid); });
  // Lo tuyo que aún se está guardando: se vuelve a leer al terminar
  if (propio && pendientes() > 0) espera = { usuario, abreFicha, hoy };
}
// Al guardarse algo tuyo, lo leído de tu diario ya no vale y, si está en
// pantalla, se vuelve a leer («guardado» = la cola ya está vacía)
let espera = null, oyendo = false, mio = null;
function oye() {
  if (oyendo) return;
  oyendo = true;
  escuchaCola((estado) => {
    if (estado !== "guardado") return;
    if (mio) cache.delete(mio);
    const e = espera; espera = null;
    const nodo = document.querySelector("[data-diario]");
    if (e && nodo?.dataset.de === e.usuario) monta(nodo, { ...e, propio: true });
  });
}

// Para el logro «Constancia» (1.0, Z): al entrar, una vez al día, mira tu mejor
// racha aunque no abras el Perfil
export async function revisaRacha(usuario, hoy = new Date()) {
  const k = `kiroku:hitos-diario:${usuario}`, dia = iso(hoy);
  try { if (localStorage.getItem(k) === dia) return; } catch {}
  const desde = iso(mas(lunesDe(hoy), -7 * (SEMANAS - 1)));
  let filas;
  try { filas = await nube.diario(usuario, desde); } catch { return; }
  if (!filas) return;
  filas = filas.filter((f) => f.dia >= desde);
  cache.set(usuario, { t: Date.now(), filas });
  const c = calcula(filas, hoy);
  Hitos.marca("racha", Math.max(c.racha, c.mejor), usuario);
  try { localStorage.setItem(k, dia); } catch {}
}
