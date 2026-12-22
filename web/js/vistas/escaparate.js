// Escaparate del perfil: widgets que cada uno elige y ordena (favoritos, cartas,
// la busco, viendo…). En la base de datos (perfiles.escaparate) van solo
// identificadores: { favoritos: [ids], cartas: [ids], w: [widgets], resena, lista }.
// Sin elegir nada, salen tus mejores notas y tus cartas más raras.
import { esc, cartel, rango, fmtNota, aviso, totalDe, unidad, tituloApi, formato, tipoDe, MESES, legible } from "../ui.js";
import { detalle, personajes as datosPj, buscaPersonajes } from "../anilist.js";
import { carrusel3d, activa as activaCarruseles } from "../carrusel.js";
import { entradas, propias, coleccionPropia, coleccionSujeto, esPropio, sujetoActual, yoMismo, ponPerfil } from "../almacen.js";
import { hayFotos, fotosDe } from "../nube.js";
import { carta } from "./gacha.js";
import { limpiaBusca, sePuedeDar } from "../cambios.js";
import { RAREZAS } from "../gacha.js";
import { bannerFiable } from "../cosmeticos.js";
import { LOGROS } from "../stats.js";
import * as E from "../edit.js";
import { esAdmin } from "../social.js";
import * as L from "../listas.js";
import * as Reto from "../reto.js";
import { estilos } from "../estilos.js";

await estilos();

export const MAX = 5;
const R = ["ssr", "sr", "r", "n"];
const porRareza = (a, b) => b.brillante - a.brillante || R.indexOf(a.rareza) - R.indexOf(b.rareza) || a.numero - b.numero;
const porNota = (a, b) => b.nota - a.nota || (b.media?.averageScore || 0) - (a.media?.averageScore || 0);
const ids = (v) => (Array.isArray(v) ? v : []).filter((x) => Number.isInteger(x)).slice(0, MAX);
const VISTO = (e) => e.estado === "visto" || e.estado === "revisto";

// ── Los widgets ──────────────────────────────────────────────────────────
// `elige`: lo que se puede elegir de él al editar
export const WIDGETS = {
  eclipse:   { nombre: "Eclipse", jp: "蝕", desc: "Tu carta Eclipse, aparte, con su edit si el admin te ha puesto uno" },
  favoritos: { nombre: "Favoritos", jp: "殿堂", desc: "Tus 5 títulos: número uno, carrusel, estantería o ranking", elige: "dialogo" },
  cartas:    { nombre: "Vitrina", jp: "札", desc: "Tus 5 cartas, en ocho vitrinas distintas", elige: "dialogo" },
  busco:     { nombre: "La busco", jp: "探", desc: "Las cartas que buscas, para que te las cambien" },
  viendo:    { nombre: "Viendo ahora", jp: "視聴中", desc: "Lo que tienes a medias: todo, solo anime o solo manga", elige: "viendo" },
  ultimos:   { nombre: "Lo último", jp: "最近", desc: "Lo último que has terminado" },
  resena:    { nombre: "Reseña", jp: "評", desc: "Uno de tus comentarios, en grande", elige: "resena" },
  album:     { nombre: "Colección", jp: "図鑑", desc: "Tu álbum en cifras" },
  logros:    { nombre: "Logros", jp: "実績", desc: "Los más difíciles que has conseguido" },
  lista:     { nombre: "Una lista", jp: "名簿", desc: "Una de tus listas", elige: "lista" },
  fotos:     { nombre: "Fotos", jp: "写真", desc: "Hasta 3 fotos de eventos, con su pie", elige: "fotos" },
  personajes: { nombre: "Personajes", jp: "推し", desc: "Tus personajes favoritos: ficha, carrusel, galería o medallas", elige: "personajes" },
  reto:      { nombre: "Reto del año", jp: "目標", desc: "Tu reto del año (y, en enero, si lo cumpliste)", elige: "reto" },
};
// Personajes (0.9.2, B3): en `escaparate.pj` va [archivo, nombre] de cada uno
// (cabe en los 1000 bytes); la imagen se rehace con la dirección de AniList.
// Desde la 0.9.2 también [.., id del personaje, id del título, papel] (los
// elegidos antes no lo tienen: salen sin datos), y se pueden ver de cuatro
// maneras (`escaparate.ps`). La edad, el cumpleaños y los ♥ se piden a
// AniList al pintar (`datosPj`, 7 días en caché).
export const MAX_PJ = 6;
const BASE_PJ = "https://s4.anilist.co/file/anilistcdn/character/large/";
export const ESTILOS_PJ = { ficha: "Ficha", carrusel: "Carrusel", galeria: "Galería", medallas: "Medallas" };
const ROL = { M: "Protagonista", S: "Secundario", B: "De fondo" };
const entero = (v) => Number.isInteger(v) && v > 0 && v < 1e8 ? v : null;
const pjDe = (e) => (Array.isArray(e?.pj) ? e.pj : []).filter((x) => Array.isArray(x) && /^[\w.-]{1,80}$/.test(x[0] || "")).slice(0, MAX_PJ)
  .map(([f, n, id, m, r]) => ({ u: BASE_PJ + f, n: String(n || "").slice(0, 24), id: entero(id), m: entero(m), r: ROL[r] ? r : null }));
const aGuardar = (l) => l.length ? l.map((x) => [x.u.slice(BASE_PJ.length), x.n, ...(x.id ? [x.id, x.m || 0, x.r || ""] : [])]) : undefined;
function deTitulo(m, col, lista) {
  if (!m) return "";
  const c = col.cartas.find((x) => x.mediaId === m);
  return c ? tituloApi(c.media) : lista.find((x) => x.mediaId === m)?.titulo || "";
}
const imgPj = (x, mas = "") => `<img src="${esc(x.u)}" alt="" loading="lazy" ${mas}>`;
function personajes(perfil, col, lista) {
  const l = pjDe(perfil?.escaparate).map((x) => ({ ...x, t: deTitulo(x.m, col, lista) }));
  if (!l.length) return "";
  const estilo = ESTILOS_PJ[perfil.escaparate.ps] ? perfil.escaparate.ps : "ficha";
  const pie = (x) => `<b>${esc(x.n)}</b>${x.t ? `<small>${esc(x.t)}</small>` : ""}`;
  if (estilo === "medallas") return `<div class="wg-pj">${l.map((x) => `<figure title="${esc(x.n)}">${imgPj(x)}<figcaption>${esc(x.n)}</figcaption></figure>`).join("")}</div>`;
  if (estilo === "galeria") return `<div class="pj-galeria">${l.map((x, i) => `<figure class="${i ? "" : "pj-g1"}">${imgPj(x)}<figcaption>${x.r ? `<em>${ROL[x.r]}</em>` : ""}${pie(x)}</figcaption></figure>`).join("")}</div>`;
  if (estilo === "carrusel") return carrusel3d(l.map((x) => `<figure class="pj-c3">${imgPj(x)}<figcaption>${pie(x)}</figcaption></figure>`), { clase: "c3-pj", etiqueta: "Personajes" });
  // Ficha: uno a lo grande con sus datos; los demás, debajo, para cambiarlo
  return `<div class="pj-ficha" data-pj-ficha='${esc(JSON.stringify(l))}'>${fichaPj(l[0])}
    ${l.length > 1 ? `<div class="pj-otros" role="group" aria-label="Elegir personaje">${l.map((x, i) => `<button class="pj-otro" data-pj-i="${i}" aria-pressed="${!i}" title="${esc(x.n)}">${imgPj(x)}</button>`).join("")}</div>` : ""}</div>`;
}
function fichaPj(x, d = null) {
  const datos = d ? [
    d.age ? ["Edad", String(d.age).replace(/-$/, "").slice(0, 24)] : null,   // AniList pone «17-»
    d.dateOfBirth?.day && d.dateOfBirth?.month >= 1 && d.dateOfBirth.month <= 12 ? ["Cumpleaños", `${d.dateOfBirth.day} de ${MESES[d.dateOfBirth.month - 1].toLowerCase()}`] : null,
    d.favourites ? ["En AniList", `♥ ${Number(d.favourites).toLocaleString("es-ES")}`] : null,
  ].filter(Boolean) : [];
  const nativo = d?.name?.native && d.name.native !== x.n ? String(d.name.native).slice(0, 40) : "";
  return `<div class="pj-uno" data-pj-uno="${x.id || ""}">
    <figure class="pj-retrato">${imgPj(x, 'loading="eager"')}</figure>
    <div class="pj-info">
      <em>${x.r ? ROL[x.r] : "Personaje favorito"}</em>
      <b>${esc(x.n)}</b>${nativo ? `<span class="pj-nativo" lang="ja">${esc(nativo)}</span>` : ""}
      ${x.t ? `<span class="pj-de">de <i>${esc(x.t)}</i></span>` : ""}
      ${datos.length ? `<dl class="pj-datos">${datos.map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : !d && x.id ? `<dl class="pj-datos pj-cargando" aria-hidden="true"><div><dt>…</dt><dd>&nbsp;</dd></div></dl>` : ""}
    </div></div>`;
}
// Rellena la ficha con lo de AniList y deja cambiar de personaje
async function conectaPj(caja) {
  let l = [];
  try { l = JSON.parse(caja.dataset.pjFicha); } catch { return; }
  let datos = new Map(), actual = 0;
  const pinta = () => { caja.querySelector(".pj-uno").outerHTML = fichaPj(l[actual], datos.get(l[actual].id) || null); };
  caja.querySelector(".pj-otros")?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-pj-i]");
    if (!b) return;
    actual = +b.dataset.pjI;
    caja.querySelectorAll("[data-pj-i]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    pinta();
  });
  const ids = l.map((x) => x.id).filter(Boolean);
  if (!ids.length) return;
  let r = [];
  try { r = await datosPj(ids); } catch { /* sin datos: se quedan sin ellos */ }
  datos = new Map(ids.map((id) => [id, r.find((d) => d?.id === id) || {}]));
  if (caja.isConnected) pinta();
}
// La Eclipse (13-12) sale la primera también en los escaparates ya
// guardados, hasta que su dueño la quite o la mueva (`ne` = la quitó).
// Hasta la 1.0 (Eric, 13-12: «de momento que no lo pueda usar la gente, solo
// yo»), solo la ve el admin; los demás ven la Eclipse en el pedestal, como antes.
export const conEdit = () => esAdmin();
const DE_SERIE = ["eclipse", "reto", "favoritos", "cartas", "busco", "viendo", "ultimos"];   // el reto (1.0) solo sale si hay
export const puestos = (perfil) => {
  const e = perfil?.escaparate, w = Array.isArray(e?.w) ? [...new Set(e.w)].filter((k) => WIDGETS[k]) : DE_SERIE;
  if (!conEdit()) return w.filter((k) => k !== "eclipse");
  return w.includes("eclipse") || e?.ne ? w : ["eclipse", ...w];
};

// Qué se enseña: lo elegido que siga existiendo o, si no hay nada, lo mejor
export function elegidos(perfil, lista, cartas) {
  const e = perfil?.escaparate || {}, f = ids(e.favoritos), c = ids(e.cartas);
  const fav = f.map((id) => lista.find((x) => x.mediaId === id)).filter(Boolean), car = c.map((id) => cartas.find((x) => x.mediaId === id)).filter(Boolean);
  return {
    favoritos: fav.length ? fav : lista.filter((x) => x.nota != null && x.media && x.estado !== "pendiente").sort(porNota).slice(0, MAX),
    cartas: car.length ? car : [...cartas].sort(porRareza).slice(0, MAX), propios: Boolean(fav.length || car.length),
  };
}

const boton = (e, dentro, clase = "") => `<button class="${clase} ${rango(e.nota)?.clase || ""}" ${e.uid ? `data-uid="${esc(e.uid)}"` : "disabled"} title="${esc(e.titulo)}">${dentro}</button>`;

// Favoritos: el primero a lo grande sobre su banner; los demás, en fila y a
// distinta altura. Desde la 0.9.2 hay más estilos (`escaparate.fs`).
export const ESTILOS_FAV = { podio: "Número uno", carrusel: "Carrusel", estanteria: "Estantería", ranking: "Ranking" };
export function favoritos(l, { estilo = "podio" } = {}) {
  if (!l.length) return "";
  if (estilo === "carrusel") return carrusel3d(l.map((e, i) => { const r = rango(e.nota);
    return boton(e, `<span class="ep-img">${cartel(e, { grande: true })}</span><b class="ep-n">${i + 1}</b>${r ? `<span class="ep-nota">${fmtNota(e.nota)}</span>` : ""}<small>${esc(e.titulo)}</small>`, "ep-fav fc3"); }), { clase: "c3-fav", etiqueta: "Favoritos" });
  if (estilo === "estanteria") return `<div class="fv-balda">${l.map((e, i) => { const r = rango(e.nota);
    return boton(e, `<span class="ep-img">${cartel(e)}</span><span class="fb-placa"><b>${i + 1}</b>${r ? `<i>${fmtNota(e.nota)}</i>` : ""}</span>`, "fb-libro"); }).join("")}<i class="fv-tabla" aria-hidden="true"></i></div>`;
  if (estilo === "ranking") return `<ol class="fv-ranking">${l.map((e, i) => { const r = rango(e.nota), sub = [e.media ? formato(e.media) : null, e.media?.seasonYear, e.media?.studio].filter(Boolean).join(" · ");
    return `<li>${boton(e, `<em>${i + 1}</em><span class="ep-img">${cartel(e)}</span><span class="fr-t"><b>${esc(e.titulo)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${r ? `<span class="fr-nota"><b>${fmtNota(e.nota)}</b><i>${r.r}</i></span>` : ""}`, "fr-fila")}</li>`; }).join("")}</ol>`;
  const [a, ...resto] = l, r = rango(a.nota), b = bannerFiable(a.media?.bannerImage);
  const sub = [a.media ? formato(a.media) : null, a.media?.seasonYear, a.media?.studio].filter(Boolean).join(" · ");
  return `<div class="ep-favs fv ${resto.length ? "" : "fv-solo"}" style="--tinte:${esc(/^#[0-9a-f]{3,8}$/i.test(a.media?.coverImage?.color || "") ? a.media.coverImage.color : "#ff6b1a")}">
    ${b ? `<div class="fv-banner" style="background-image:url('${b}')" aria-hidden="true"></div>` : ""}
    ${boton(a, `<span class="ep-img">${cartel(a, { grande: true })}</span><b class="fv-uno" aria-hidden="true">1</b>
      <span class="fv-d"><em>Número uno</em><strong>${esc(a.titulo)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}${r ? `<span class="fv-nota"><b>${fmtNota(a.nota)}</b><i>${r.r}</i></span>` : ""}</span>`, "ep-fav fv-a")}
    ${resto.length ? `<div class="fv-resto">${resto.map((e, i) => { const q = rango(e.nota); return boton(e, `<span class="ep-img">${cartel(e)}</span><b class="ep-n">${i + 2}</b>${q ? `<span class="ep-nota">${fmtNota(e.nota)}</span>` : ""}<small>${esc(e.titulo)}</small>`, "ep-fav"); }).join("")}</div>` : ""}</div>`;
}

// Vitrina: las cartas en abanico; la de en medio, delante. Al pasar por encima
// de una, sube y se endereza.
// Modelos (0.9.2, Eric): abanico (el de siempre), rejilla, expositor (la
// primera grande y las demás al lado) y carrusel. Con una carta Eclipse, esa va
// sola en su pedestal, encima.
// Desde la 0.9.2 el carrusel gira de verdad (carrusel.js) y hay cuatro más:
// podio (la primera en el centro, en lo más alto), mesa (tumbadas en
// perspectiva), escalera y cascada (apiladas; al pasar, se abren).
export const MODELOS_VT = { abanico: "Abanico", rejilla: "Rejilla", expositor: "Expositor", carrusel: "Carrusel", podio: "Podio", mesa: "Mesa", escalera: "Escalera", cascada: "Cascada" };
const PODIO = [3, 1, 0, 2, 4];   // de izquierda a derecha: 4.º, 2.º, 1.º, 3.º, 5.º
const vtBoton = (x, clase = "", estilo = "") => `<button class="vt-c ${clase} ${x.brillante ? "brilla" : ""}" data-carta-ep="${x.mediaId}" ${estilo} title="${esc(tituloApi(x.media))}">${carta(x, { mini: true })}</button>`;
export function vitrina(l, { modelo = "abanico", eclipse = null } = {}) {
  l = eclipse ? l.filter((x) => x.mediaId !== eclipse.mediaId) : l;
  if (!l.length && !eclipse) return "";
  const pedestal = eclipse ? `<div class="vt-pedestal"><span class="vt-ped-et">蝕 Eclipse</span>${vtBoton(eclipse, "vt-eclipse")}<i class="vt-ped-base" aria-hidden="true"></i></div>` : "";
  if (!l.length) return pedestal;
  if (!MODELOS_VT[modelo]) modelo = "abanico";
  if (modelo === "rejilla") return pedestal + `<div class="ep-cartas vt-rejilla">${l.map((x) => vtBoton(x)).join("")}</div>`;
  if (modelo === "carrusel") return pedestal + carrusel3d(l.map((x) => vtBoton(x)), { clase: "c3-vt", etiqueta: "Vitrina" });
  if (modelo === "podio") return pedestal + `<div class="ep-cartas vt-podio">${PODIO.filter((i) => i < l.length).map((i) => `<div class="vt-pod" style="--p:${i};--pc:${["var(--oro)", "#cfd3e0", "#d6955a", "var(--naranja)", "var(--naranja)"][i]}">${vtBoton(l[i])}<i class="vt-pod-base"><b>${i + 1}</b></i></div>`).join("")}</div>`;
  if (modelo === "mesa") return pedestal + `<div class="ep-cartas vt-mesa"><div class="vt-tapete">${l.map((x, i) => vtBoton(x, "", `style="--g:${[-7, 4, -2, 6, -5][i]}deg;--y:${[6, -4, 8, -6, 2][i]}px"`)).join("")}</div></div>`;
  if (modelo === "escalera") return pedestal + `<div class="ep-cartas vt-escalera" style="--n:${l.length}">${l.map((x, i) => vtBoton(x, "", `style="--i:${i};z-index:${10 - i}"`)).join("")}</div>`;
  if (modelo === "cascada") return pedestal + `<div class="ep-cartas vt-cascada" style="--n:${l.length}">${l.map((x, i) => vtBoton(x, "", `style="--i:${i};z-index:${10 - i}"`)).join("")}</div>`;
  if (modelo === "expositor") { const [a, ...r] = l; return pedestal + `<div class="ep-cartas vt-expositor">${vtBoton(a, "vt-grande")}${r.length ? `<div class="vt-resto">${r.map((x) => vtBoton(x)).join("")}</div>` : ""}</div>`; }
  const n = l.length, c = (n - 1) / 2;
  return pedestal + `<div class="ep-cartas vt" style="--n:${n}">${l.map((x, i) => { const d = i - c; return vtBoton(x, "", `style="--d:${d};--ad:${Math.abs(d)};z-index:${10 - Math.round(Math.abs(d) * 2)}"`); }).join("")}<i class="vt-suelo" aria-hidden="true"></i></div>`;
}

// ── La Eclipse, aparte (13-12, Eric: «que tenga una vitrina apartada y con un
// botón de play se inicie el edit») ─────────────────────────────────────
// La carta en su pedestal y, al lado, el botón del edit (un eclipse pequeño),
// que se lee al pintar (edit.js). Sin edit: al dueño se le dice; a los demás,
// solo la carta.
function eclipse(c, perfil) {
  if (!c) return "";
  const nombre = perfil?.nombre || perfil?.alias || "";
  return `<div class="ecv" data-ecv="${esc(perfil?.id || "")}" data-ecv-carta="${c.mediaId}">
    <div class="vt-pedestal">${vtBoton(c, "vt-eclipse")}<i class="vt-ped-base" aria-hidden="true"></i></div>
    <div class="ecv-lado">
      <p class="ecv-tit">${esPropio() ? "Tu Eclipse" : `La Eclipse de ${esc(nombre)}`}<small>${esc(tituloApi(c.media))}</small></p>
      <div class="ecv-edit" data-ecv-edit></div>
    </div></div>`;
}
async function conectaEclipse(caja) {
  const perfil = sujetoActual(), propio = esPropio(), sitio = caja.querySelector("[data-ecv-edit]");
  let v = null;
  try { v = await E.de(caja.dataset.ecv); } catch { /* sin red: sin botón */ }
  if (!caja.isConnected) return;
  if (!v) { if (propio && E.hay()) sitio.innerHTML = `<p class="ecv-sin">Tu Eclipse aún no tiene edit. Cuando el admin te ponga uno, saldrá aquí con su botón.</p>`; return; }
  const nombre = propio ? (yoMismo()?.nombre || "ti") : (perfil?.nombre || perfil?.alias || "");
  sitio.innerHTML = `<div class="ecv-fila"><button class="ecv-play" aria-label="Ver el edit${propio ? "" : ` de ${esc(nombre)}`}"><i aria-hidden="true"></i><svg viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0 10 6 0 12z" fill="currentColor"/></svg></button>
    <p>Ver el edit<span>De ${E.sitio(v)}, aquí mismo</span></p></div>`;
  const c = (propio ? coleccionPropia() : coleccionSujeto()).cartas.find((x) => x.mediaId === +caja.dataset.ecvCarta);
  sitio.querySelector(".ecv-play").addEventListener("click", () => E.abre({ v, nombre, portada: c?.media?.coverImage?.extraLarge || c?.media?.coverImage?.large, titulo: tituloApi(c?.media) }));
}

// ── El resto ─────────────────────────────────────────────────────────────
// Viendo ahora (0.9.6, Eric): el dueño elige en Editar si salen todos, solo
// anime (con las pelis) o solo manga (`escaparate.vf`; lo de serie no se
// guarda). Salen los 6 últimos que ha tocado y el resto tras «Ver N más».
export const FILTROS_VIENDO = { todo: "Todo", anime: "Solo anime", manga: "Solo manga" };
const VIENDO_VISIBLES = 6;
const esManga = (e) => (e.tipo || tipoDe(e.media)) === "manga";
function viendo(perfil, lista) {
  const f = FILTROS_VIENDO[perfil?.escaparate?.vf] ? perfil.escaparate.vf : "todo";
  const l = lista.filter((e) => e.estado === "viendo" && (f === "todo" || (f === "manga") === esManga(e))).sort((a, b) => b.editado - a.editado);
  if (!l.length) return "";
  const resto = l.length - VIENDO_VISIBLES;
  return `<div class="wg-filas">${l.map((e, i) => { const t = totalDe(e), p = e.progreso || 0;
    return boton(e, `<span class="wg-mini">${cartel(e)}</span><span class="wg-ft"><b>${esc(e.titulo)}</b><span class="vh-barra"><i style="width:${t ? Math.min(100, p / t * 100) : 0}%"></i></span><small>${p}/${t || "?"} ${unidad(e)}</small></span>`, `wg-fila ${i >= VIENDO_VISIBLES ? "wg-oculta" : ""}`); }).join("")}</div>
    ${resto > 0 ? `<button class="wg-mas" data-wg-mas="${resto}" aria-expanded="false">Ver ${resto} más ▾</button>` : ""}`;
}
function ultimos(lista) {
  const l = lista.filter((e) => VISTO(e) && e.media).sort((a, b) => b.editado - a.editado).slice(0, 6);
  return l.length ? `<div class="wg-portadas">${l.map((e) => { const r = rango(e.nota); return boton(e, `<span class="ep-img">${cartel(e)}</span>${r ? `<span class="ep-nota">${fmtNota(e.nota)}</span>` : ""}`, "ep-fav"); }).join("")}</div>` : "";
}
const conTexto = (lista) => lista.filter((e) => e.comentario?.trim().length >= 12 && e.estado !== "pendiente");
const laResena = (perfil, lista) => { const l = conTexto(lista), id = perfil?.escaparate?.resena; return l.find((e) => e.mediaId === id) || l.filter((e) => e.nota != null && e.media).sort(porNota)[0] || l[0]; };
function resena(perfil, lista) {
  const e = laResena(perfil, lista);
  if (!e) return "";
  const r = rango(e.nota), b = bannerFiable(e.media?.bannerImage), t = e.comentario.trim();
  return boton(e, `${b ? `<span class="rz-banner" style="background-image:url('${b}')"></span>` : ""}<span class="wg-mini">${cartel(e)}</span>
    <span class="rz-d"><q>${esc(t.length > 260 ? t.slice(0, 260).replace(/\s+\S*$/, "") + "…" : t)}</q><span class="rz-pie"><b>${esc(e.titulo)}</b>${r ? `<em>${fmtNota(e.nota)} ${r.r}</em>` : ""}</span></span>`, "rz");
}
function album(col, lista) {
  if (!col.cartas.length) return "";
  const vistas = new Set(lista.filter(VISTO).map((e) => e.mediaId)), n = col.cartas.length, por = RAREZAS.map((r) => [r, col.cartas.filter((c) => c.rareza === r.id).length]);
  const cif = [["cartas", n], ["despertadas", col.cartas.filter((c) => vistas.has(c.mediaId)).length], ["brillantes", col.cartas.filter((c) => c.brillante).length], ["sets", col.gacha?.premios?.length || 0]];
  return `<dl class="wg-cifras">${cif.map(([t, v]) => `<div><dt>${t}</dt><dd>${v.toLocaleString("es-ES")}</dd></div>`).join("")}</dl>
    <div class="wg-reparto" role="img" aria-label="${por.map(([r, k]) => `${r.nombre}: ${k}`).join(", ")}">${por.map(([r, k]) => k ? `<span class="r-${r.id}" style="flex:${k}" title="${r.nombre}: ${k}"><b>${r.nombre}</b>${k}</span>` : "").join("")}</div>
    ${esPropio() ? "" : `<a class="enlace" href="#/@${esc(sujetoActual().alias)}/gacha">Ver su álbum ▸</a>`}`;
}
function logros(s) {
  const orden = new Map(LOGROS.map((l, i) => [l.id, i]));
  const l = s.logros.filter((x) => x.hecho).sort((a, b) => b.objetivo - a.objetivo || orden.get(b.id) - orden.get(a.id)).slice(0, 8);
  return l.length ? `<ul class="wl-logros">${l.map((x) => `<li title="${esc(x.desc)}"><i>${x.jp}</i><b>${esc(x.nombre)}</b></li>`).join("")}</ul>` : "";
}
function busco(col) {
  const tengo = new Map(coleccionPropia().cartas.map((c) => [c.mediaId, c])), propio = esPropio();
  const l = limpiaBusca(col.gacha?.busca).filter((x) => !propio || !tengo.has(x.id));
  if (!l.length) return "";
  const puedo = propio ? 0 : l.filter((x) => sePuedeDar(tengo.get(x.id))).length;
  return `<div class="cm-fila">${l.map((x) => { const sobra = !propio && sePuedeDar(tengo.get(x.id));
    return `<div class="cm-item r-${x.r} ${sobra ? "sobra" : ""}" title="${esc(x.t)}">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : `<span>？</span>`}<small>${esc(x.t)}</small>${sobra ? `<b>la tienes ×${tengo.get(x.id).veces}</b>` : ""}</div>`; }).join("")}</div>
    ${propio ? "" : `<a class="enlace" href="#/@${esc(sujetoActual().alias)}/gacha">${puedo ? `Le puedes dar ${puedo}: propónle un cambio ▸` : "Ver sus cartas ▸"}</a>`}`;
}
const hueco = () => `<div data-wg-lista><div class="cargando"><span></span>Leyendo la lista…</div></div>`;

function cuerpo(k, { perfil, lista, col, x, stats }) {
  if (k === "favoritos") return favoritos(x.favoritos, { estilo: perfil?.escaparate?.fs });
  // Con la vitrina de la Eclipse puesta, la Eclipse no sale también en la de cartas
  if (k === "cartas") { const ecl = col.cartas.find((c) => c.eclipse) || null, aparte = ecl && puestos(perfil).includes("eclipse");
    return vitrina(aparte ? x.cartas.filter((c) => !c.eclipse) : x.cartas, { modelo: perfil?.escaparate?.vt, eclipse: aparte ? null : ecl }); }
  if (k === "eclipse") return eclipse(col.cartas.find((c) => c.eclipse), perfil);
  if (k === "busco") return busco(col);
  if (k === "viendo") return viendo(perfil, lista);
  if (k === "ultimos") return ultimos(lista);
  if (k === "resena") return resena(perfil, lista);
  if (k === "album") return album(col, lista);
  if (k === "logros") return stats ? logros(stats) : "";
  if (k === "lista") return L.hay() ? hueco() : "";
  if (k === "fotos") return hayFotos() ? `<div data-wg-fotos><div class="cargando"><span></span>Revelando…</div></div>` : "";
  if (k === "personajes") return personajes(perfil, col, lista);
  if (k === "reto") return Reto.widget(perfil, lista, { mio: esPropio() });
  return "";
}

// En tu perfil, cada recuadro lleva un lápiz a su fila del editor (21-12, Eric)
const lapiz = (k) => esPropio() ? `<a class="wg-lapiz" href="#/perfil/editar-escaparate:${k}" data-wg-lapiz="${k}" aria-label="Editar ${esc(WIDGETS[k].nombre)}" title="Editar">✎</a>` : "";
// Al llegar con el lápiz: su fila, a la vista y marcada; si se elige en un
// diálogo (favoritos, cartas, personajes), se abre
export function enfoca(raiz, k) {
  // Sin el widget en la dirección: un repintado no lo vuelve a abrir
  history.replaceState(null, "", "#/perfil/editar-escaparate");
  // El editor se puede repintar justo después (al llegar las listas): la marca
  // la vuelve a poner él mientras dure
  destaque = { k, hasta: Date.now() + 2400 };
  setTimeout(() => document.querySelectorAll(".ed-destaca").forEach((x) => x.classList.remove("ed-destaca")), 2450);
  requestAnimationFrame(() => {
    const li = raiz.querySelector(`.ed-wgs [data-pone="${CSS.escape(k)}"]`)?.closest("li");
    if (!li) return;
    li.scrollIntoView({ block: "center" });
    li.classList.add("ed-destaca");
    const dialogo = li.querySelector(".ed-pie :is([data-elige], [data-pj])");
    if (dialogo) dialogo.click();
    else (li.querySelector(".ed-pie .dsp-btn") || li.querySelector(".ed-pie .btn") || li.querySelector("[data-pone]"))?.focus({ preventScroll: true });
  });
}

export function html(stats) {
  // Lo tuyo, con lo que acabas de cambiar aunque aún no se haya guardado
  const col = esPropio() ? coleccionPropia() : coleccionSujeto(), lista = entradas();
  const perfil = esPropio() && borrador ? { ...sujetoActual(), escaparate: borrador } : sujetoActual();
  const ctx = { perfil, lista, col, stats, x: elegidos(perfil, lista, col.cartas) };
  const w = puestos(perfil).map((k) => [k, cuerpo(k, ctx)]).filter(([, h]) => h);
  if (!w.length && !esPropio()) return "";
  // 22-12 (más fresco): un brillo tenue del color de tu número uno detrás del escaparate
  const fav = ctx.x.favoritos[0]?.media?.coverImage?.color;
  return `<section class="escaparate ${fav ? "con-fav" : ""}" ${fav ? `style="--fav:${esc(fav)}"` : ""}>
    <h2 class="p-tit"><span>Escaparate</span><i>陳列</i></h2>
    ${w.length ? `<div class="wgs">${w.map(([k, h]) => `<section class="panel wg wg-${k}" data-wg="${k}"><h3><span>${WIDGETS[k].nombre}</span>${lapiz(k)}</h3>${h}</section>`).join("")}</div>`
      : `<p class="panel wg-nada tenue">Tu escaparate está vacío. Elige qué enseñar en <a href="#/perfil/editar-escaparate">Editar</a>.</p>`}</section>`;
}

// ── Sin huecos (0.9.6, Eric: «que nunca se queden estos huecos») ──────────
// Con las filas flexibles de antes, un widget alto (la vitrina) estiraba a los
// de su fila, que se quedaban medio vacíos, y el último podía quedarse solo en
// una fila entera. Ahora es una rejilla de columnas: cada widget mide lo que
// ocupa de verdad y va, en el orden que eligió su dueño, a la columna que
// queda más arriba; los anchos (favoritos) cogen dos. Al final, cada uno se
// alarga hasta lo que tenga encima y debajo (o hasta arriba y el fondo), con lo de dentro
// centrado: no queda ningún hueco entre paneles, solo algo de aire dentro de
// los últimos. En una columna (el móvil), como siempre.
// Se recoloca al cambiar el ancho, al cargar algo dentro (imágenes, la lista,
// las fotos, «Ver más») y al quitarse un widget.
const ANCHO_WG = { eclipse: 430, favoritos: 620, cartas: 430, resena: 420, personajes: 400, lista: 380, busco: 380, ultimos: 380, logros: 380, fotos: 380 };
const COL_MIN = 360, HUECO = 14, FILA = 2;
export function sinHuecos(caja) {
  const coloca = () => {
    const items = [...caja.children], ancho = caja.clientWidth;
    const cols = Math.floor((ancho + HUECO) / (COL_MIN + HUECO));
    if (cols < 2 || items.length < 2) {
      caja.classList.remove("wgs-rejilla");
      items.forEach((x) => { x.style.gridColumn = x.style.gridRow = ""; });
      return;
    }
    const colW = (ancho - HUECO * (cols - 1)) / cols;
    const spans = items.map((x) => Math.min(cols, Math.max(1, Math.ceil((ANCHO_WG[x.dataset.wg] || COL_MIN) / (colW * 1.25)))));
    // Medir: cada uno a su ancho y a su alto natural
    caja.classList.add("wgs-rejilla", "midiendo");
    caja.style.setProperty("--cols", cols);
    items.forEach((x, i) => { x.style.gridColumn = `span ${spans[i]}`; x.style.gridRow = ""; });
    const altos = items.map((x) => x.getBoundingClientRect().height);
    caja.classList.remove("midiendo");
    // Colocar: en filas de 2 px; f = fila de arriba, k = cuántas ocupa
    const fondo = Array(cols).fill(0), sitio = items.map((x, i) => {
      const s = spans[i];
      let c = 0, f = Infinity;
      for (let j = 0; j + s <= cols; j++) { const t = Math.max(...fondo.slice(j, j + s)); if (t < f) { f = t; c = j; } }
      const k = Math.ceil((altos[i] + HUECO) / FILA);
      for (let j = c; j < c + s; j++) fondo[j] = f + k;
      return { c, s, f, k };
    });
    // Si queda hueco encima (una columna a la que no le tocó nada), sube hasta
    // lo que tenga arriba en sus columnas, o hasta arriba del todo
    const pisan = (a, b) => b !== a && b.c < a.c + a.s && a.c < b.c + b.s;
    for (const a of sitio) {
      let desde = 0;
      for (const b of sitio) if (pisan(a, b) && b.f + b.k <= a.f) desde = Math.max(desde, b.f + b.k);
      a.k += a.f - desde; a.f = desde;
    }
    // Alargar cada uno hasta el siguiente de debajo en sus columnas, o el fondo
    const total = Math.max(...fondo);
    for (const a of sitio) {
      let hasta = total;
      for (const b of sitio) if (pisan(a, b) && b.f >= a.f + a.k) hasta = Math.min(hasta, b.f);
      a.k = hasta - a.f;
    }
    items.forEach((x, i) => { const a = sitio[i]; x.style.gridColumn = `${a.c + 1} / span ${a.s}`; x.style.gridRow = `${a.f + 1} / span ${a.k}`; });
  };
  let pedido = 0;
  const pide = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; if (caja.isConnected) coloca(); else { ro.disconnect(); mo.disconnect(); } }); };
  const ro = new ResizeObserver(pide);
  const vigila = () => { ro.disconnect(); ro.observe(caja); for (const w of caja.children) for (const h of w.children) ro.observe(h); };
  const mo = new MutationObserver(() => { vigila(); pide(); });
  mo.observe(caja, { childList: true });
  vigila();
  coloca();
}

let ultimaFicha = null, destaque = null;
export function conecta(raiz, abreFicha) {
  ultimaFicha = abreFicha;
  raiz.querySelectorAll("[data-carta-ep]").forEach((b) => b.addEventListener("click", () => {
    const id = +b.dataset.cartaEp, e = entradas().find((x) => x.mediaId === id);
    if (e) return abreFicha(e.uid);
    const c = (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas.find((x) => x.mediaId === id);
    if (c) abreFicha(null, c.media);
  }));
  const caja = raiz.querySelector("[data-wg-lista]");
  if (caja) pintaLista(caja);
  raiz.querySelectorAll("[data-pj-ficha]").forEach(conectaPj);
  raiz.querySelectorAll("[data-ecv]").forEach(conectaEclipse);
  const ft = raiz.querySelector("[data-wg-fotos]");
  if (ft) pintaFotos(ft);
  raiz.querySelectorAll(".escaparate > .wgs").forEach(sinHuecos);
  raiz.querySelectorAll("[data-wg-mas]").forEach((b) => b.addEventListener("click", () => {
    const abre = b.getAttribute("aria-expanded") !== "true";
    b.closest(".wg").classList.toggle("wg-todo", abre);
    b.setAttribute("aria-expanded", abre);
    b.textContent = abre ? "Ver menos ▴" : `Ver ${b.dataset.wgMas} más ▾`;
  }));
  activaCarruseles(raiz);
}

async function pintaLista(caja) {
  const perfil = sujetoActual();
  let l = [];
  try { l = await L.deUsuario(perfil.id); } catch { /* sin listas, sin widget */ }
  if (!caja.isConnected) return;
  const x = l.find((y) => y.id === perfil.escaparate?.lista) || l.find((y) => y.items.length);
  if (!x) { caja.closest(".wg").remove(); return; }
  const base = esPropio() ? "#/listas" : `#/@${esc(perfil.alias)}/listas`;
  caja.innerHTML = `<a class="wg-l-cab" href="${base}/${esc(x.id)}"><b>${esc(x.nombre)}</b><small>${x.items.length} título${x.items.length === 1 ? "" : "s"} ▸</small></a>
    <div class="cm-fila">${x.items.slice(0, 12).map((it, i) => `<div class="cm-item" title="${esc(it.t)}">${it.c ? `<img src="${esc(it.c)}" alt="" loading="lazy">` : `<span>？</span>`}${x.numerada ? `<b class="ep-n">${i + 1}</b>` : ""}<small>${esc(it.t)}</small></div>`).join("")}</div>`;
}

// ── Fotos (0.9.3, punto 29) ──────────────────────────────────────────────
// Se leen al pintar: si no las hay (o no te deja verlas), el widget se quita.
// Como polaroids, y al tocar una, en grande.
async function pintaFotos(caja) {
  const quien = sujetoActual();
  let l = [];
  try { l = (await fotosDe(quien.id)).filter((f) => f.url); } catch { /* sin fotos, sin widget */ }
  if (!caja.isConnected) return;
  if (!l.length) {
    if (esPropio()) { caja.innerHTML = `<p class="tenue ft-vacio">Aún no tienes fotos. <a href="#/perfil/editar-fotos">Sube hasta 3</a>.</p>`; return; }
    caja.closest(".wg")?.remove(); return;
  }
  caja.innerHTML = `<div class="ft-galeria" style="--n:${l.length}">${l.map((f, i) => `<button class="ft-pola" data-ft="${i}" style="--g:${[-2.5, 1.8, -1.2][i]}deg" title="${esc(f.pie || "Ver la foto")}">
      <span class="ft-marco"><img src="${esc(f.url)}" alt="${esc(f.pie)}" loading="lazy"></span>${f.pie ? `<span class="ft-pie">${esc(f.pie)}</span>` : ""}</button>`).join("")}</div>`;
  caja.onclick = (ev) => { const b = ev.target.closest("[data-ft]"); if (b) amplia(l, +b.dataset.ft); };
}
let dlgF = null;
function amplia(l, i) {
  if (!dlgF) {
    dlgF = document.createElement("dialog");
    dlgF.className = "ft-caja";
    dlgF.setAttribute("aria-label", "Foto");
    document.body.append(dlgF);
    dlgF.addEventListener("click", (ev) => { if (ev.target === dlgF || ev.target.closest("[data-ft-x]")) dlgF.close(); });
  }
  const pinta = () => {
    const f = l[i];
    dlgF.innerHTML = `<figure><img src="${esc(f.url)}" alt="${esc(f.pie)}">${f.pie ? `<figcaption>${esc(f.pie)}</figcaption>` : ""}</figure>
      <button class="imp-x" data-ft-x aria-label="Cerrar">✕</button>
      ${l.length > 1 ? `<button class="ft-paso ant" data-paso="-1" aria-label="Anterior">‹</button><button class="ft-paso sig" data-paso="1" aria-label="Siguiente">›</button>` : ""}`;
    dlgF.querySelectorAll("[data-paso]").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); i = (i + +b.dataset.paso + l.length) % l.length; pinta(); }));
  };
  pinta();
  dlgF.onkeydown = (ev) => { if (l.length > 1 && /Arrow(Left|Right)/.test(ev.key)) { i = (i + (ev.key === "ArrowRight" ? 1 : -1) + l.length) % l.length; pinta(); } };
  if (!dlgF.open) dlgF.showModal();
}

// ── Editar (pestaña de «Editar perfil») ──────────────────────────────────
// Se guarda solo, medio segundo después del último cambio
let borrador = null, tGuarda = null;
async function guarda() {
  clearTimeout(tGuarda); tGuarda = null;
  if (!borrador) return;
  const b = borrador;
  try { await ponPerfil({ escaparate: b }); if (borrador === b) borrador = null; }
  catch (err) { borrador = null; aviso("No se pudo guardar: " + legible(err)); }
}
const cambia = (c) => { borrador = { ...(borrador || yoMismo().escaparate || {}), ...c }; clearTimeout(tGuarda); tGuarda = setTimeout(guarda, 500); repintaPrevia(); };
// En Editar perfil el escaparate va arriba (21-12): se repinta al momento
let tPrevia = null, previaStats = null;
function repintaPrevia() {
  clearTimeout(tPrevia);
  tPrevia = setTimeout(() => {
    const vieja = document.querySelector("#vista .ed-guia + .escaparate");
    if (!vieja) return;
    const t = document.createElement("template");
    t.innerHTML = html(previaStats);
    const nueva = t.content.firstElementChild;
    if (!nueva) return;
    vieja.replaceWith(nueva);
    conecta(nueva, ultimaFicha || (() => {}));
  }, 150);
}
export const alSalir = () => { if (tGuarda) guarda(); };

const opciones = (clave, todas, v) => `<select data-estilo="${clave}" aria-label="${clave === "vf" ? "Qué se ve" : "Cómo se ven"}">${Object.entries(todas).map(([k, t]) => `<option value="${k}" ${v === k ? "selected" : ""}>${t}</option>`).join("")}</select>`;
// Lo de serie no se guarda (los 1000 bytes)
const DE_SERIE_ESTILO = { vt: ["abanico", MODELOS_VT], fs: ["podio", ESTILOS_FAV], ps: ["ficha", ESTILOS_PJ], vf: ["todo", FILTROS_VIENDO] };
export async function editor(caja, stats) {
  previaStats = stats;
  const act = () => borrador || yoMismo().escaparate || {};
  // La Eclipse solo sale en la lista a quien la tiene
  const sale = (k) => k !== "eclipse" || (conEdit() && coleccionPropia().cartas.some((c) => c.eclipse));
  const enUso = () => puestos({ escaparate: act() }).filter(sale);
  const pinta = () => {
    const e = act(), on = enUso(), orden = [...on, ...Object.keys(WIDGETS).filter((k) => !on.includes(k) && sale(k))];
    const col = coleccionPropia(), x = elegidos({ escaparate: e }, propias(), col.cartas);
    const pie = (k) => {
      const w = WIDGETS[k];
      if (w.elige === "dialogo") { const n = ids(e[k]).length;
        return `<button class="btn" data-elige="${k}">${n ? `${n} de ${MAX}` : "Elegir"}</button>${k === "cartas" ? opciones("vt", MODELOS_VT, e.vt || "abanico") : opciones("fs", ESTILOS_FAV, e.fs || "podio")}`; }
      if (w.elige === "resena") { const l = conTexto(propias()).filter((y) => y.mediaId).sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)).slice(0, 200); return l.length ? `<select data-resena aria-label="Qué reseña">${[`<option value="">La mejor nota</option>`, ...l.map((y) => `<option value="${y.mediaId}" ${y.mediaId === e.resena ? "selected" : ""}>${esc(y.titulo)}</option>`)].join("")}</select>` : `<small>No tienes comentarios</small>`; }
      if (w.elige === "viendo") return opciones("vf", FILTROS_VIENDO, e.vf || "todo");
      if (w.elige === "fotos") return `<a class="btn" href="#/perfil/editar-fotos">Subir o quitar</a>`;
      if (w.elige === "reto") return `<button class="btn" data-rt-hoy>${Reto.retosDe(yoMismo()).length ? "Cambiarlo en Hoy" : "Ponérmelo en Hoy"}</button>`;
      if (w.elige === "personajes") { const n = pjDe(e).length; return `<button class="btn" data-pj>${n ? `${n} de ${MAX_PJ}` : "Elegir"}</button>${opciones("ps", ESTILOS_PJ, e.ps || "ficha")}`; }
      if (w.elige === "lista") { const l = L.enMemoria(); return l?.length ? `<select data-lista-ep aria-label="Qué lista">${[`<option value="">La última</option>`, ...l.map((y) => `<option value="${esc(y.id)}" ${y.id === e.lista ? "selected" : ""}>${esc(y.nombre)}</option>`)].join("")}</select>` : `<small>${l ? "No tienes listas" : "Leyendo…"}</small>`; }
      return "";
    };
    const vacio = (k) => !["lista", "fotos"].includes(k) && !cuerpo(k, { perfil: { escaparate: e }, lista: propias(), col, stats, x });
    caja.innerHTML = `<h2 class="p-tit"><span>Widgets</span><i>陳列</i><small>${on.length} puestos</small></h2>
      <ol class="ed-wgs">${orden.map((k, i) => { const w = WIDGETS[k], si = on.includes(k), p = on.indexOf(k);
        const marca = destaque?.k === k && Date.now() < destaque.hasta ? " ed-destaca" : "";
        return `<li class="${si ? "on" : ""}${marca}"><button class="ed-wg" data-pone="${k}" aria-pressed="${si}"><i>${w.jp}</i><span><b>${w.nombre}</b><small>${si && vacio(k) ? "Ahora mismo no hay nada que enseñar" : w.desc}</small></span><em>${si ? "✓" : "＋"}</em></button>
          <div class="ed-acc">${si ? `<span class="ed-pie">${pie(k)}</span>` : ""}${si ? `<span class="ed-mueve"><button class="btn" data-mueve="${k}" data-a="-1" ${p ? "" : "disabled"} aria-label="Subir ${w.nombre}">▲</button><button class="btn" data-mueve="${k}" data-a="1" ${p < on.length - 1 ? "" : "disabled"} aria-label="Bajar ${w.nombre}">▼</button></span>` : ""}</div></li>`; }).join("")}</ol>`;
  };
  pinta();
  caja.onclick = (ev) => {
    const on = enUso(), p = ev.target.closest("[data-pone]"), m = ev.target.closest("[data-mueve]"), d = ev.target.closest("[data-elige]");
    if (p) { const k = p.dataset.pone, fuera = on.includes(k);
      cambia({ w: fuera ? on.filter((y) => y !== k) : [...on, k], ...(k === "eclipse" ? { ne: fuera ? 1 : undefined } : {}) }); pinta(); caja.querySelector(`[data-pone="${k}"]`)?.focus({ preventScroll: true }); }
    if (m) { const k = m.dataset.mueve, i = on.indexOf(k), j = i + +m.dataset.a; [on[i], on[j]] = [on[j], on[i]]; cambia({ w: on }); pinta(); }
    if (d) edita(d.dataset.elige, act(), (l) => { cambia({ [d.dataset.elige]: l }); pinta(); });
    if (ev.target.closest("[data-rt-hoy]")) { Reto.vuelveAOfrecer(); location.hash = "#/hoy"; return; }
    if (ev.target.closest("[data-pj]")) eligePersonajes(pjDe(act()), (l) => { cambia({ pj: aGuardar(l) }); pinta(); });
  };
  caja.onchange = (ev) => {
    if (ev.target.matches("[data-resena]")) cambia({ resena: +ev.target.value || null });
    if (ev.target.matches("[data-estilo]")) { const c = ev.target.dataset.estilo, [base, todas] = DE_SERIE_ESTILO[c], v = ev.target.value; cambia({ [c]: todas[v] && v !== base ? v : undefined }); pinta(); }
    if (ev.target.matches("[data-lista-ep]")) cambia({ lista: ev.target.value || null });
  };
  if (L.hay() && !L.enMemoria()) L.propias().then(() => { if (caja.isConnected) pinta(); }).catch(() => {});
}

// Elegir los 5 (favoritos o cartas), por orden de pulsación
let dlg = null;
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function edita(cual, e, alGuardar) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    document.body.append(dlg);
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  }
  dlg.setAttribute("aria-label", `Elegir: ${WIDGETS[cual].nombre}`);
  const x = elegidos({ escaparate: e }, propias(), coleccionPropia().cartas);
  const sel = ids(e[cual]).length ? x[cual].map((f) => f.mediaId) : [];
  const todos = cual === "favoritos" ? propias().filter((f) => f.mediaId && f.estado !== "pendiente").sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)) : [...coleccionPropia().cartas].sort(porRareza);
  let q = "";
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>${WIDGETS[cual].nombre}</span><i>${WIDGETS[cual].jp}</i><small data-cuenta></small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="cm-pie">Hasta ${MAX}, por el orden en que las pulses. Sin ninguna, salen ${cual === "favoritos" ? "tus mejores notas" : "las más raras"}.</p>
    <label class="campo-busca"><span>⌕</span><input type="search" placeholder="Buscar…" autocomplete="off" aria-label="Buscar"></label>
    <div class="ep-elige" role="group"></div>
    <div class="fi-acc"><button class="btn primario" data-guarda>Listo</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  const $ = (s) => dlg.querySelector(s);
  const titulo = (o) => o.titulo || o.media?.title?.english || o.media?.title?.romaji || "";
  const pinta = () => {
    $("[data-cuenta]").textContent = `${sel.length}/${MAX}`;
    const l = todos.filter((o) => !q || norm(titulo(o) + " " + (o.media?.title?.romaji || "")).includes(norm(q)));
    const orden = (o) => { const i = sel.indexOf(o.mediaId); return i < 0 ? MAX : i; };   // lo elegido, delante
    $(".ep-elige").innerHTML = [...l].sort((a, b) => orden(a) - orden(b)).slice(0, 80).map((o) => { const i = sel.indexOf(o.mediaId);
      return `<button class="ep-op ${i >= 0 ? "on" : ""}" data-id="${o.mediaId}" aria-pressed="${i >= 0}" title="${esc(titulo(o))}"><span class="ep-img">${cartel({ ...o, titulo: titulo(o), tipo: o.tipo || "anime" })}</span>${i >= 0 ? `<b class="ep-n">${i + 1}</b>` : ""}<small>${esc(titulo(o))}</small></button>`; }).join("")
      || `<p class="tenue">${cual === "cartas" && !todos.length ? "Aún no tienes cartas: se consiguen en el Gacha." : "Nada con ese nombre."}</p>`;
  };
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  $("input").addEventListener("input", (ev) => { q = ev.target.value; pinta(); });
  $(".ep-elige").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-id]");
    if (!b) return;
    const id = +b.dataset.id, i = sel.indexOf(id);
    if (i >= 0) sel.splice(i, 1);
    else if (sel.length >= MAX) return aviso(`Como mucho ${MAX}. Quita alguno antes.`);
    else sel.push(id);
    const y = $(".ep-elige").scrollTop; pinta(); $(".ep-elige").scrollTop = y;
  });
  $("[data-guarda]").addEventListener("click", () => { alGuardar([...sel]); dlg.close(); });
  pinta();
  dlg.showModal();
}

// ── Elegir personajes (0.9.2) ────────────────────────────────────────────
// De los títulos de tus cartas despertadas: eliges el título y vas marcando
// personajes, hasta 6, por orden de pulsación
let dlgP = null;
function eligePersonajes(actuales, alGuardar) {
  if (!dlgP) {
    dlgP = document.createElement("dialog");
    dlgP.className = "importar";
    dlgP.setAttribute("aria-label", "Elegir personajes");
    document.body.append(dlgP);
    dlgP.addEventListener("click", (ev) => { if (ev.target === dlgP) dlgP.close(); });
  }
  const l = coleccionPropia().cartas.filter((c) => c.despierta != null).sort((a, b) => tituloApi(a.media).localeCompare(tituloApi(b.media), "es"));
  let elegidos = [...actuales], turno = 0;
  dlgP.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Personajes</span><i>推し</i><small data-pj-n></small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    ${l.length ? `<label class="campo-busca"><span>⌕</span><input type="search" data-pj-busca placeholder="Título o nombre del personaje…" autocomplete="off" aria-label="Buscar un título o un personaje"></label>
    <label class="sel"><span>De tus cartas despertadas</span><select>${l.map((c) => `<option value="${c.mediaId}">${esc(tituloApi(c.media))}</option>`).join("")}</select></label>
    <div class="cs-caras" role="group" aria-label="Personajes"></div>` : `<p class="tenue">Aún no tienes cartas despertadas: termina algo de lo que tengas carta.</p>`}
    <div class="wg-pj wg-pj-sel" data-pj-sel></div>
    <div class="fi-acc"><button class="btn primario" data-pj-ok>Guardar</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  const caras = dlgP.querySelector(".cs-caras"), sel = dlgP.querySelector("select");
  const pintaSel = () => {
    dlgP.querySelector("[data-pj-n]").textContent = `${elegidos.length} de ${MAX_PJ}`;
    dlgP.querySelector("[data-pj-sel]").innerHTML = elegidos.map((x, i) => `<figure title="Quitar a ${esc(x.n)}" data-quita="${i}"><img src="${esc(x.u)}" alt=""><figcaption>${esc(x.n)}</figcaption></figure>`).join("");
    caras?.querySelectorAll("[data-u]").forEach((b) => { const on = elegidos.some((x) => x.u === b.dataset.u); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  };
  const carga = async () => {
    const id = +sel.value, mio = ++turno;
    caras.innerHTML = `<div class="cargando"><span></span>Buscando personajes…</div>`;
    let x;
    try { x = await detalle(id); } catch (err) { if (mio === turno) caras.innerHTML = `<p class="tenue">AniList no responde (${esc(legible(err))}).</p>`; return; }
    if (mio !== turno) return;
    const p = (x?.characters?.edges || []).map((e) => ({ n: e.node.name.full, u: e.node.image?.large, id: entero(e.node.id), r: { MAIN: "M", SUPPORTING: "S", BACKGROUND: "B" }[e.role] || "" })).filter((c) => typeof c.u === "string" && c.u.startsWith(BASE_PJ) && /^[\w.-]{1,80}$/.test(c.u.slice(BASE_PJ.length)));
    caras.innerHTML = p.length ? p.map((c) => `<button class="cs-cara" data-u="${esc(c.u)}" data-n="${esc(c.n)}" data-id="${c.id || ""}" data-r="${c.r}" title="${esc(c.n)}"><img src="${esc(c.u)}" alt="" loading="lazy"><small>${esc(c.n)}</small></button>`).join("") : `<p class="tenue">AniList no tiene personajes de este título.</p>`;
    pintaSel();
  };
  sel?.addEventListener("change", carga);
  // Buscador (0.9.5): filtra el desplegable por título y, con 3 letras o más,
  // busca personajes por nombre en AniList y deja solo los que salen en tus
  // cartas despertadas (detalle() trae los 10 principales de cada título: así
  // se llega también a los secundarios)
  const inp = dlgP.querySelector("[data-pj-busca]"), mios = new Map(l.map((c) => [c.mediaId, c]));
  const opciones = sel ? [...sel.options].map((o) => [o, norm(o.textContent)]) : [];
  let tBusca = null, ctrl = null;
  inp?.addEventListener("input", () => {
    const q = norm(inp.value.trim());
    // El desplegable: solo los títulos que coinciden (si alguno coincide)
    const coinciden = opciones.filter(([, t]) => !q || t.includes(q));
    for (const [o, t] of opciones) o.hidden = Boolean(q) && coinciden.length > 0 && !t.includes(q);
    const cambia = q && coinciden.length && !coinciden.some(([o]) => o.value === sel.value);
    if (cambia) { sel.value = coinciden[0][0].value; sel.dispatchEvent(new Event("change")); }
    clearTimeout(tBusca); ctrl?.abort();
    // Si es un título tuyo, con sus personajes basta; si no, a buscar nombres
    if (q.length < 3 || coinciden.length) { if (caras.dataset.modo === "busca" && !cambia) { caras.dataset.modo = ""; carga(); } else caras.dataset.modo = ""; return; }
    tBusca = setTimeout(async () => {
      const mio = ++turno; ctrl = new AbortController();
      caras.dataset.modo = "busca";
      caras.innerHTML = `<div class="cargando"><span></span>Buscando «${esc(inp.value.trim())}»…</div>`;
      let r;
      try { r = await buscaPersonajes(inp.value, { signal: ctrl.signal }); }
      catch (err) { if (err.name !== "AbortError" && mio === turno) caras.innerHTML = `<p class="tenue">AniList no responde (${esc(legible(err))}).</p>`; return; }
      if (mio !== turno) return;
      const p = r.map((c) => { const en = c.en.find(([m]) => mios.has(m)); return en && { n: c.n, u: c.u, id: entero(c.id), m: en[0], r: { MAIN: "M", SUPPORTING: "S", BACKGROUND: "B" }[en[1]] || "" }; })
        .filter((c) => c && typeof c.u === "string" && c.u.startsWith(BASE_PJ) && /^[\w.-]{1,80}$/.test(c.u.slice(BASE_PJ.length)));
      caras.innerHTML = p.length ? p.map((c) => `<button class="cs-cara" data-u="${esc(c.u)}" data-n="${esc(c.n)}" data-id="${c.id || ""}" data-m="${c.m}" data-r="${c.r}" title="${esc(`${c.n} (${tituloApi(mios.get(c.m).media)})`)}"><img src="${esc(c.u)}" alt="" loading="lazy"><small>${esc(c.n)}</small><em>${esc(tituloApi(mios.get(c.m).media))}</em></button>`).join("")
        : `<p class="tenue">Ningún título ni personaje con ese nombre en tus cartas despertadas.</p>`;
      pintaSel();
    }, 500);
  });
  caras?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-u]");
    if (!b) return;
    const i = elegidos.findIndex((x) => x.u === b.dataset.u);
    if (i >= 0) elegidos.splice(i, 1);
    else if (elegidos.length < MAX_PJ) elegidos.push({ u: b.dataset.u, n: b.dataset.n.slice(0, 24), id: entero(+b.dataset.id), m: entero(+(b.dataset.m || sel.value)), r: b.dataset.r || null });
    else return aviso(`Como mucho ${MAX_PJ}: quita alguno de abajo.`);
    pintaSel();
  });
  dlgP.querySelector("[data-pj-sel]").addEventListener("click", (ev) => { const f = ev.target.closest("[data-quita]"); if (f) { elegidos.splice(+f.dataset.quita, 1); pintaSel(); } });
  dlgP.querySelector("[data-pj-ok]").addEventListener("click", () => { alGuardar(elegidos); dlgP.close(); });
  dlgP.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlgP.close()));
  pintaSel();
  if (sel) carga();
  dlgP.showModal();
}
