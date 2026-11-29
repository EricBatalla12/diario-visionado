// Intercambio de cartas entre operadores: una repetida tuya por una repetida
// suya, de la misma rareza. Se propone desde el álbum del otro y se contesta en
// el buzón. Aquí va también «La busco» (hasta 12 cartas que quieres, a la vista
// de los demás). Las reglas las pone la base de datos; aquí solo se pinta.
import { esc, aviso, tituloApi } from "./ui.js";
import { yoMismo, coleccionPropia, aplicaGacha, recarga, esPropio } from "./almacen.js";
import { intercambiosDe, propone, intercambia, retiraCambio, ponBusca, hayRecuerdos } from "./nube.js";
import { saneaMedia, imagenFiable } from "./sanea.js";
import { RAREZA } from "./gacha.js";

export const MAX_BUSCA = 12;
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ── Propuestas ───────────────────────────────────────────────────────────
let datos = { recibidos: [], enviados: [] }, leido = false;
const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());
export const recibidos = () => datos.recibidos;
export const enviados = () => datos.enviados;
export const cuenta = () => datos.recibidos.length;

// La ficha la escribió el navegador de otro: se limpia antes de pintarla
const limpia = (t) => ({ ...t, rareza: RAREZA[t.rareza] ? t.rareza : "n", da_media: saneaMedia(t.da_media) || { title: {} }, pide_media: saneaMedia(t.pide_media) || { title: {} } });
let enCurso = null;
export function lee() {
  if (!hayRecuerdos()) return Promise.resolve();
  if (enCurso) return enCurso;
  enCurso = intercambiosDe(yoMismo().id).then((d) => {
    const antes = new Set(datos.recibidos.map((x) => x.id));
    datos = { recibidos: d.recibidos.map(limpia), enviados: d.enviados.map(limpia) };
    const nuevas = leido ? datos.recibidos.filter((x) => !antes.has(x.id)) : [];
    if (nuevas.length) aviso(nuevas.length === 1 ? `${nuevas[0].otro?.nombre || "Alguien"} te propone un intercambio.` : `${nuevas.length} propuestas de intercambio.`, { tipo: "logro" });
    leido = true;
    avisa();
  }).catch(() => {}).finally(() => { enCurso = null; });
  return enCurso;
}

export async function acepta(t) {
  aplicaGacha(await intercambia(t.id));
  datos.recibidos = datos.recibidos.filter((x) => x.id !== t.id);
  avisa();
}
export async function retira(t) {
  await retiraCambio(t.id);
  datos.recibidos = datos.recibidos.filter((x) => x.id !== t.id);
  datos.enviados = datos.enviados.filter((x) => x.id !== t.id);
  avisa();
}

// Elegir cuál de las tuyas das por `c`, la suya
export function proponer(quien, c) {
  const mias = coleccionPropia().cartas.filter((x) => x.veces > 1 && x.rareza === c.rareza && x.mediaId !== c.mediaId).sort((a, b) => b.veces - a.veces);
  elige({ titulo: "Intercambio", jp: "交換", pie: `¿Cuál de tus repetidas ${RAREZA[c.rareza].nombre} le das a ${quien.nombre} por «${tituloApi(c.media)}»? Te quedas al menos una, y nadie pierde un brillo.`,
    lista: mias, vacio: `No tienes ninguna ${RAREZA[c.rareza].nombre} repetida para dar a cambio.`,
    confirma: (x) => `Proponer «${tituloApi(x.media)}»`,
    async alElegir(x) { await propone(quien.id, x.mediaId, c.mediaId); aviso(`Propuesta enviada a ${quien.nombre}.`); lee(); } });
}

// ── Elegir una carta (diálogo) ───────────────────────────────────────────
let dlg = null;
export function elige({ titulo, jp, pie, lista, vacio, confirma, alElegir }) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    document.body.append(dlg);
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  }
  dlg.setAttribute("aria-label", titulo);
  let q = "", sel = null, ocupado = false;
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>${esc(titulo)}</span><i>${jp}</i><small>${lista.length}</small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="cm-pie">${esc(pie)}</p>
    ${lista.length > 12 ? `<label class="campo-busca"><span>⌕</span><input type="search" placeholder="Buscar…" autocomplete="off" aria-label="Buscar"></label>` : ""}
    <div class="ep-elige" role="group"></div>
    <div class="fi-acc"><button class="btn primario" data-si disabled>Elige una</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  const caja = dlg.querySelector(".ep-elige"), si = dlg.querySelector("[data-si]");
  const pinta = () => {
    const l = lista.filter((c) => !q || norm(`${tituloApi(c.media)} ${c.media.title?.romaji || ""}`).includes(norm(q))).slice(0, 120);
    caja.innerHTML = l.map((c) => `<button class="ep-op r-${c.rareza} ${sel === c ? "on" : ""}" data-id="${c.mediaId}" aria-pressed="${sel === c}" title="${esc(tituloApi(c.media))}"><span class="ep-img">${imagenFiable(c.media.coverImage?.large) ? `<img src="${esc(c.media.coverImage.large)}" alt="" loading="lazy">` : ""}</span><b class="ep-n">${RAREZA[c.rareza].nombre}${c.veces > 1 ? ` ×${c.veces}` : ""}</b><small>${esc(tituloApi(c.media))}</small></button>`).join("") || `<p class="tenue">${esc(lista.length ? "Nada con ese nombre." : vacio)}</p>`;
    si.disabled = !sel || ocupado;
    si.textContent = sel ? confirma(sel) : "Elige una";
  };
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.querySelector("input")?.addEventListener("input", (ev) => { q = ev.target.value; pinta(); });
  caja.addEventListener("click", (ev) => { const b = ev.target.closest("[data-id]"); if (b) { sel = lista.find((c) => c.mediaId === +b.dataset.id); pinta(); } });
  si.addEventListener("click", async () => {
    if (!sel || ocupado) return;
    ocupado = true; si.disabled = true; si.textContent = "Un momento…";
    try { await alElegir(sel); dlg.close(); }
    catch (err) { aviso(err.message); ocupado = false; pinta(); recarga().catch(() => {}); }
  });
  pinta();
  dlg.showModal();
}

// ── La busco ─────────────────────────────────────────────────────────────
export const limpiaBusca = (l) => (Array.isArray(l) ? l : []).filter((x) => x && Number.isInteger(x.id)).slice(0, MAX_BUSCA)
  .map((x) => ({ id: x.id, t: String(x.t || "").slice(0, 120), c: imagenFiable(x.c), r: RAREZA[x.r] ? x.r : "n" }));
export const busco = () => limpiaBusca(coleccionPropia().gacha?.busca);
export const laBusco = (id) => busco().some((x) => x.id === id);
export async function alternaBusca(c) {
  const l = busco(), ya = l.some((x) => x.id === c.mediaId);
  if (!ya && l.length >= MAX_BUSCA) throw new Error(`Puedes buscar ${MAX_BUSCA} cartas a la vez: quita alguna desde tu álbum.`);
  const n = ya ? l.filter((x) => x.id !== c.mediaId) : [...l, { id: c.mediaId, t: tituloApi(c.media).slice(0, 120), c: imagenFiable(c.media.coverImage?.large), r: c.rareza }];
  aplicaGacha({ gacha: await ponBusca(n) });
}
async function quitaBusca(id) { aplicaGacha({ gacha: await ponBusca(busco().filter((x) => x.id !== id)) }); }

// En tu álbum, lo que buscas (se quita pulsando); en el de otro, lo que busca
// él, con lo que tú le podrías dar
export function panelBusca(lista, propio) {
  const tengo = new Map(coleccionPropia().cartas.map((c) => [c.mediaId, c]));
  // Lo que ya has conseguido deja de buscarse solo
  const l = limpiaBusca(lista).filter((x) => !propio || !tengo.has(x.id));
  if (!l.length) return "";
  return `<section class="panel esquinas cm-busca"><h2 class="p-tit"><span>${propio ? "La busco" : "Busca"}</span><i>探</i><small>${propio ? `${l.length} de ${MAX_BUSCA} · pulsa para quitarla` : "lo que tú le podrías dar, marcado"}</small></h2>
    <div class="cm-fila">${l.map((x) => { const sobra = !propio && tengo.get(x.id)?.veces > 1;
      return `<${propio ? `button data-nobusca="${x.id}"` : "div"} class="cm-item r-${x.r} ${sobra ? "sobra" : ""}" title="${esc(x.t)}">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : `<span>？</span>`}<small>${esc(x.t)}</small>${sobra ? `<b>la tienes ×${tengo.get(x.id).veces}</b>` : ""}</${propio ? "button" : "div"}>`; }).join("")}</div></section>`;
}
export function conectaBusca(raiz, repinta) {
  if (!esPropio()) return;
  raiz.querySelectorAll("[data-nobusca]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try { await quitaBusca(+b.dataset.nobusca); } catch (err) { aviso(err.message); repinta(); }
  }));
}
