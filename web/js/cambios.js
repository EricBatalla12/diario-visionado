// Intercambio de cartas entre operadores: una repetida tuya por una repetida
// suya, de la misma rareza. Se propone desde el álbum del otro y se contesta en
// el buzón. Aquí va también «La busco» (hasta 12 cartas que quieres, a la vista
// de los demás). Las reglas las pone la base de datos; aquí solo se pinta.
import { esc, aviso, tituloApi } from "./ui.js";
import { yoMismo, coleccionPropia, coleccionSujeto, aplicaGacha, recarga, esPropio } from "./almacen.js";
import { intercambiosDe, propone, intercambia, retiraCambio, ponBusca, hayRecuerdos } from "./nube.js";
import { saneaMedia, imagenFiable } from "./sanea.js";
import { RAREZA, POZOS, rarezaDe } from "./gacha.js";
import { buscar } from "./anilist.js";

export const MAX_BUSCA = 12;
// Se puede dar en un intercambio (0.9.2): cualquiera menos la Eclipse única
export const sePuedeDar = (c) => Boolean(c) && !(c.eclipse && c.veces < 2);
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
// 0.9.2 (Eric, 3-12): cualquiera de tus cartas de esa rareza, no solo las
// repetidas. Si das la única, se va de tu álbum (y si es brillante, va
// brillante); la Eclipse única no se cambia. Delante, las que busca y las que
// no tiene.
export function proponer(quien, c) {
  const suyas = new Set(coleccionSujeto().cartas.map((x) => x.mediaId)), busca = new Set(limpiaBusca(coleccionSujeto().gacha?.busca).map((x) => x.id));
  const peso = (x) => (busca.has(x.mediaId) ? 0 : 2) + (suyas.has(x.mediaId) ? 1 : 0);
  const mias = coleccionPropia().cartas.filter((x) => x.rareza === c.rareza && x.mediaId !== c.mediaId && !(x.eclipse && x.veces < 2))
    .sort((a, b) => peso(a) - peso(b) || b.veces - a.veces);
  elige({ titulo: "Intercambio", jp: "交換", pie: `¿Qué ${RAREZA[c.rareza].nombre} le das a ${quien.nombre} por «${tituloApi(c.media)}»? Si das la única que tienes, sale de tu álbum.${c.veces < 2 && c.brillante ? " La suya es brillante y te llega brillante." : ""}`,
    lista: mias, vacio: `No tienes ninguna ${RAREZA[c.rareza].nombre} para dar a cambio.`,
    nota: (x) => [busca.has(x.mediaId) ? `<i class="ep-et busca">La busca</i>` : !suyas.has(x.mediaId) ? `<i class="ep-et falta">No la tiene</i>` : "",
      x.veces < 2 ? `<i class="ep-et unica">${x.brillante ? "✦ Única: va brillante" : "Única"}</i>` : ""].join(""),
    confirma: (x) => `Proponer «${tituloApi(x.media)}»`,
    async alElegir(x) { await propone(quien.id, x.mediaId, c.mediaId); aviso(`Propuesta enviada a ${quien.nombre}.`); lee(); } });
}

// ── Elegir una carta (diálogo) ───────────────────────────────────────────
let dlg = null;
export function elige({ titulo, jp, pie, lista, vacio, confirma, alElegir, nota = () => "" }) {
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
    caja.innerHTML = l.map((c) => `<button class="ep-op r-${c.rareza} ${sel === c ? "on" : ""}" data-id="${c.mediaId}" aria-pressed="${sel === c}" title="${esc(tituloApi(c.media))}"><span class="ep-img">${imagenFiable(c.media.coverImage?.large) ? `<img src="${esc(c.media.coverImage.large)}" alt="" loading="lazy">` : ""}</span><b class="ep-n">${RAREZA[c.rareza].nombre}${c.veces > 1 ? ` ×${c.veces}` : ""}${c.brillante ? " ✦" : ""}</b><small>${esc(tituloApi(c.media))}</small>${nota(c)}</button>`).join("") || `<p class="tenue">${esc(lista.length ? "Nada con ese nombre." : vacio)}</p>`;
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
  // En tu álbum se enseña aunque esté vacío: con el buscador (0.9.2)
  if (!l.length && !propio) return "";
  if (!l.length) return `<section class="panel esquinas cm-busca"><h2 class="p-tit"><span>La busco</span><i>探</i><small>0 de ${MAX_BUSCA}</small></h2>
    <p class="tenue">Apunta las cartas que quieres: los demás lo verán al visitarte y te las podrán cambiar.</p><button class="btn" data-busca-carta>＋ Buscar una carta</button></section>`;
  return `<section class="panel esquinas cm-busca"><h2 class="p-tit"><span>${propio ? "La busco" : "Busca"}</span><i>探</i><small>${propio ? `${l.length} de ${MAX_BUSCA} · pulsa para quitarla` : "lo que tú le podrías dar, marcado"}</small></h2>
    <div class="cm-fila">${l.map((x) => { const sobra = !propio && sePuedeDar(tengo.get(x.id));
      return `<${propio ? `button data-nobusca="${x.id}"` : "div"} class="cm-item r-${x.r} ${sobra ? "sobra" : ""}" title="${esc(x.t)}">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : `<span>？</span>`}<small>${esc(x.t)}</small>${sobra ? `<b>la tienes${tengo.get(x.id).veces > 1 ? ` ×${tengo.get(x.id).veces}` : ""}</b>` : ""}</${propio ? "button" : "div"}>`; }).join("")}</div>
    ${propio && l.length < MAX_BUSCA ? `<button class="btn cm-buscar" data-busca-carta>＋ Buscar una carta</button>` : ""}</section>`;
}
export function conectaBusca(raiz, repinta) {
  if (!esPropio()) return;
  raiz.querySelector("[data-busca-carta]")?.addEventListener("click", buscaCarta);
  raiz.querySelectorAll("[data-nobusca]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try { await quitaBusca(+b.dataset.nobusca); } catch (err) { aviso(err.message); repinta(); }
  }));
}

// ── Buscar una carta para «La busco» (0.9.2, B21) ─────────────────────────
// Busca en AniList y deja apuntar lo que puede salir en el Gacha (lo que pasa
// del corte de popularidad de su pozo), con la rareza que tendría.
let dlgB = null;
function buscaCarta() {
  if (!dlgB) {
    dlgB = document.createElement("dialog");
    dlgB.className = "importar";
    dlgB.setAttribute("aria-label", "Buscar una carta");
    document.body.append(dlgB);
    dlgB.addEventListener("click", (ev) => { if (ev.target === dlgB) dlgB.close(); });
  }
  dlgB.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>La busco</span><i>探</i><small>${busco().length} de ${MAX_BUSCA}</small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <div class="chips-mini" role="group" aria-label="Pozo">${Object.values(POZOS).map((p, i) => `<button class="${i ? "" : "on"}" data-cb-pozo="${p.id}" aria-pressed="${!i}">${p.nombre}</button>`).join("")}</div>
    <label class="campo-busca"><span>⌕</span><input type="search" placeholder="Título de la carta…" autocomplete="off" aria-label="Título"></label>
    <div class="ep-elige cb-res" role="group"><p class="tenue">Escribe al menos dos letras.</p></div></div>`;
  let pozo = POZOS.anime, t = null, ctrl = null;
  const res = dlgB.querySelector(".cb-res"), inp = dlgB.querySelector("input"), fichas = new Map();
  const pinta = (l) => {
    for (const m of l) fichas.set(m.id, m);
    const mias = new Set(coleccionPropia().cartas.map((c) => c.mediaId));
    res.innerHTML = l.length ? l.map((m) => { const r = rarezaDe(m.averageScore), sale = (m.popularity || 0) > pozo.pop, ya = laBusco(m.id), mia = mias.has(m.id);
      return `<button class="ep-op r-${r?.id || "n"} ${ya ? "on" : ""}" data-cb="${m.id}" ${sale && !mia ? "" : "disabled"} aria-pressed="${ya}" title="${esc(tituloApi(m))}">
        <span class="ep-img">${imagenFiable(m.coverImage?.large) ? `<img src="${esc(m.coverImage.large)}" alt="" loading="lazy">` : ""}</span>
        <b class="ep-n">${r ? r.nombre : "N"}</b><small>${esc(tituloApi(m))}</small>${mia ? `<i class="ep-et unica">Ya la tienes</i>` : !sale ? `<i class="ep-et unica">No sale en el Gacha</i>` : ya ? `<i class="ep-et busca">La buscas</i>` : ""}</button>`; }).join("")
      : `<p class="tenue">Nada con ese nombre.</p>`;
  };
  const lanza = () => {
    clearTimeout(t); ctrl?.abort();
    const q = inp.value.trim();
    if (q.length < 2) { res.innerHTML = `<p class="tenue">Escribe al menos dos letras.</p>`; return; }
    t = setTimeout(async () => {
      ctrl = new AbortController();
      res.innerHTML = `<div class="cargando"><span></span>Buscando…</div>`;
      try { pinta((await buscar(q, pozo.tipo, { signal: ctrl.signal })).filter((m) => m?.id)); }
      catch (err) { if (err.name !== "AbortError") res.innerHTML = `<p class="tenue">AniList no responde: ${esc(err.message)}</p>`; }
    }, 450);
  };
  inp.addEventListener("input", lanza);
  dlgB.querySelectorAll("[data-cb-pozo]").forEach((b) => b.addEventListener("click", () => {
    pozo = POZOS[b.dataset.cbPozo];
    dlgB.querySelectorAll("[data-cb-pozo]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    lanza();
  }));
  res.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-cb]"), m = b && fichas.get(+b.dataset.cb);
    if (!m || b.disabled) return;
    b.disabled = true;
    try {
      await alternaBusca({ mediaId: m.id, media: m, rareza: rarezaDe(m.averageScore)?.id || "n" });
      aviso(laBusco(m.id) ? `«${tituloApi(m)}» a «La busco».` : `«${tituloApi(m)}» fuera de «La busco».`);
      pinta([...fichas.values()].filter((x) => res.querySelector(`[data-cb="${x.id}"]`)));
    } catch (err) { aviso(err.message); b.disabled = false; }
  });
  dlgB.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlgB.close()));
  dlgB.showModal();
  inp.focus();
}
