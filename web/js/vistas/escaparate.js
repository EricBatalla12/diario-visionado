// Escaparate del perfil: widgets que cada uno elige y ordena (favoritos, cartas,
// la busco, viendo…). En la base de datos (perfiles.escaparate) van solo
// identificadores: { favoritos: [ids], cartas: [ids], w: [widgets], resena, lista }.
// Sin elegir nada, salen tus mejores notas y tus cartas más raras.
import { esc, cartel, rango, fmtNota, aviso, totalDe, unidad, tituloApi, formato } from "../ui.js";
import { entradas, propias, coleccionPropia, coleccionSujeto, esPropio, sujetoActual, yoMismo, ponPerfil } from "../almacen.js";
import { hayFase2 } from "../nube.js";
import { carta } from "./gacha.js";
import { limpiaBusca } from "../cambios.js";
import { RAREZAS } from "../gacha.js";
import { bannerFiable } from "../cosmeticos.js";
import { LOGROS } from "../stats.js";
import * as L from "../listas.js";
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
  favoritos: { nombre: "Favoritos", jp: "殿堂", desc: "Tus 5 títulos, con el primero a lo grande", elige: "dialogo" },
  cartas:    { nombre: "Vitrina", jp: "札", desc: "Tus 5 cartas, en abanico", elige: "dialogo" },
  busco:     { nombre: "La busco", jp: "探", desc: "Las cartas que buscas, para que te las cambien" },
  viendo:    { nombre: "Viendo ahora", jp: "視聴中", desc: "Lo que tienes a medias" },
  ultimos:   { nombre: "Lo último", jp: "最近", desc: "Lo último que has terminado" },
  resena:    { nombre: "Reseña", jp: "評", desc: "Uno de tus comentarios, en grande", elige: "resena" },
  album:     { nombre: "Colección", jp: "図鑑", desc: "Tu álbum en cifras" },
  logros:    { nombre: "Logros", jp: "実績", desc: "Los más difíciles que has conseguido" },
  lista:     { nombre: "Una lista", jp: "名簿", desc: "Una de tus listas", elige: "lista" },
};
const DE_SERIE = ["favoritos", "cartas", "busco", "viendo", "ultimos"];
export const puestos = (perfil) => { const w = perfil?.escaparate?.w; return Array.isArray(w) ? [...new Set(w)].filter((k) => WIDGETS[k]) : DE_SERIE; };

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
// distinta altura
export function favoritos(l) {
  if (!l.length) return "";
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
export function vitrina(l) {
  if (!l.length) return "";
  const n = l.length, c = (n - 1) / 2;
  return `<div class="ep-cartas vt" style="--n:${n}">${l.map((x, i) => { const d = i - c; return `<button class="vt-c ${x.brillante ? "brilla" : ""}" data-carta-ep="${x.mediaId}" style="--d:${d};--ad:${Math.abs(d)};z-index:${10 - Math.round(Math.abs(d) * 2)}" title="${esc(tituloApi(x.media))}">${carta(x, { mini: true })}</button>`; }).join("")}<i class="vt-suelo" aria-hidden="true"></i></div>`;
}

// ── El resto ─────────────────────────────────────────────────────────────
function viendo(lista) {
  const l = lista.filter((e) => e.estado === "viendo").sort((a, b) => b.editado - a.editado).slice(0, 4);
  return l.length ? `<div class="wg-filas">${l.map((e) => { const t = totalDe(e), p = e.progreso || 0;
    return boton(e, `<span class="wg-mini">${cartel(e)}</span><span class="wg-ft"><b>${esc(e.titulo)}</b><span class="vh-barra"><i style="width:${t ? Math.min(100, p / t * 100) : 0}%"></i></span><small>${p}/${t || "?"} ${unidad(e)}</small></span>`, "wg-fila"); }).join("")}</div>` : "";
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
  const puedo = propio ? 0 : l.filter((x) => tengo.get(x.id)?.veces > 1).length;
  return `<div class="cm-fila">${l.map((x) => { const sobra = !propio && tengo.get(x.id)?.veces > 1;
    return `<div class="cm-item r-${x.r} ${sobra ? "sobra" : ""}" title="${esc(x.t)}">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : `<span>？</span>`}<small>${esc(x.t)}</small>${sobra ? `<b>la tienes ×${tengo.get(x.id).veces}</b>` : ""}</div>`; }).join("")}</div>
    ${propio ? "" : `<a class="enlace" href="#/@${esc(sujetoActual().alias)}/gacha">${puedo ? `Le puedes dar ${puedo}: propónle un cambio ▸` : "Ver sus cartas ▸"}</a>`}`;
}
const hueco = () => `<div data-wg-lista><div class="cargando"><span></span>Leyendo la lista…</div></div>`;

function cuerpo(k, { perfil, lista, col, x, stats }) {
  if (k === "favoritos") return favoritos(x.favoritos);
  if (k === "cartas") return vitrina(x.cartas);
  if (k === "busco") return busco(col);
  if (k === "viendo") return viendo(lista);
  if (k === "ultimos") return ultimos(lista);
  if (k === "resena") return resena(perfil, lista);
  if (k === "album") return album(col, lista);
  if (k === "logros") return stats ? logros(stats) : "";
  if (k === "lista") return L.hay() ? hueco() : "";
  return "";
}

export function html(stats, { edita: conBoton = true } = {}) {
  const col = esPropio() ? coleccionPropia() : coleccionSujeto(), perfil = sujetoActual(), lista = entradas();
  const ctx = { perfil, lista, col, stats, x: elegidos(perfil, lista, col.cartas) };
  const w = puestos(perfil).map((k) => [k, cuerpo(k, ctx)]).filter(([, h]) => h);
  if (!w.length && !esPropio()) return "";
  return `<section class="escaparate">
    <h2 class="p-tit"><span>Escaparate</span><i>陳列</i>${conBoton && esPropio() && hayFase2() ? `<a class="btn ep-edita" data-ep-edita href="#/perfil/editar-escaparate">✎ Editar</a>` : ""}</h2>
    ${w.length ? `<div class="wgs">${w.map(([k, h]) => `<section class="panel wg wg-${k}"><h3><span>${WIDGETS[k].nombre}</span><i>${WIDGETS[k].jp}</i></h3>${h}</section>`).join("")}</div>`
      : `<p class="panel wg-nada tenue">Tu escaparate está vacío. Elige qué enseñar en <a href="#/perfil/editar-escaparate">Editar</a>.</p>`}</section>`;
}

export function conecta(raiz, abreFicha) {
  raiz.querySelectorAll("[data-carta-ep]").forEach((b) => b.addEventListener("click", () => {
    const id = +b.dataset.cartaEp, e = entradas().find((x) => x.mediaId === id);
    if (e) return abreFicha(e.uid);
    const c = (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas.find((x) => x.mediaId === id);
    if (c) abreFicha(null, c.media);
  }));
  const caja = raiz.querySelector("[data-wg-lista]");
  if (caja) pintaLista(caja);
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

// ── Editar (pestaña de «Editar perfil») ──────────────────────────────────
// Se guarda solo, medio segundo después del último cambio
let borrador = null, tGuarda = null;
async function guarda() {
  clearTimeout(tGuarda); tGuarda = null;
  if (!borrador) return;
  const b = borrador;
  try { await ponPerfil({ escaparate: b }); if (borrador === b) borrador = null; }
  catch (err) { borrador = null; aviso("No se pudo guardar: " + err.message); }
}
const cambia = (c) => { borrador = { ...(borrador || yoMismo().escaparate || {}), ...c }; clearTimeout(tGuarda); tGuarda = setTimeout(guarda, 500); };
export const alSalir = () => { if (tGuarda) guarda(); };

export async function editor(caja, stats) {
  const act = () => borrador || yoMismo().escaparate || {};
  const pinta = () => {
    const e = act(), on = puestos({ escaparate: e }), orden = [...on, ...Object.keys(WIDGETS).filter((k) => !on.includes(k))];
    const col = coleccionPropia(), x = elegidos({ escaparate: e }, propias(), col.cartas);
    const pie = (k) => {
      const w = WIDGETS[k];
      if (w.elige === "dialogo") { const n = ids(e[k]).length; return `<button class="btn" data-elige="${k}">${n ? `${n} de ${MAX}` : "Elegir"}</button>`; }
      if (w.elige === "resena") { const l = conTexto(propias()).filter((y) => y.mediaId).sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)).slice(0, 200); return l.length ? `<select data-resena aria-label="Qué reseña">${[`<option value="">La mejor nota</option>`, ...l.map((y) => `<option value="${y.mediaId}" ${y.mediaId === e.resena ? "selected" : ""}>${esc(y.titulo)}</option>`)].join("")}</select>` : `<small>No tienes comentarios</small>`; }
      if (w.elige === "lista") { const l = L.enMemoria(); return l?.length ? `<select data-lista-ep aria-label="Qué lista">${[`<option value="">La última</option>`, ...l.map((y) => `<option value="${esc(y.id)}" ${y.id === e.lista ? "selected" : ""}>${esc(y.nombre)}</option>`)].join("")}</select>` : `<small>${l ? "No tienes listas" : "Leyendo…"}</small>`; }
      return "";
    };
    const vacio = (k) => !["lista"].includes(k) && !cuerpo(k, { perfil: { escaparate: e }, lista: propias(), col, stats, x });
    caja.innerHTML = `<h2 class="p-tit"><span>Widgets</span><i>陳列</i><small>${on.length} puestos</small></h2>
      <p class="priv-nota cs-nota">Elige qué se ve en tu perfil y en qué orden. Se guarda solo.</p>
      <ol class="ed-wgs">${orden.map((k, i) => { const w = WIDGETS[k], si = on.includes(k), p = on.indexOf(k);
        return `<li class="${si ? "on" : ""}"><button class="ed-wg" data-pone="${k}" aria-pressed="${si}"><i>${w.jp}</i><span><b>${w.nombre}</b><small>${si && vacio(k) ? "Ahora mismo no hay nada que enseñar" : w.desc}</small></span><em>${si ? "✓" : "＋"}</em></button>
          <div class="ed-acc">${si ? pie(k) : ""}${si ? `<button class="btn" data-mueve="${k}" data-a="-1" ${p ? "" : "disabled"} aria-label="Subir ${w.nombre}">▲</button><button class="btn" data-mueve="${k}" data-a="1" ${p < on.length - 1 ? "" : "disabled"} aria-label="Bajar ${w.nombre}">▼</button>` : ""}</div></li>`; }).join("")}</ol>`;
  };
  pinta();
  caja.onclick = (ev) => {
    const on = puestos({ escaparate: act() }), p = ev.target.closest("[data-pone]"), m = ev.target.closest("[data-mueve]"), d = ev.target.closest("[data-elige]");
    if (p) { const k = p.dataset.pone; cambia({ w: on.includes(k) ? on.filter((y) => y !== k) : [...on, k] }); pinta(); caja.querySelector(`[data-pone="${k}"]`)?.focus({ preventScroll: true }); }
    if (m) { const k = m.dataset.mueve, i = on.indexOf(k), j = i + +m.dataset.a; [on[i], on[j]] = [on[j], on[i]]; cambia({ w: on }); pinta(); }
    if (d) edita(d.dataset.elige, act(), (l) => { cambia({ [d.dataset.elige]: l }); pinta(); });
  };
  caja.onchange = (ev) => {
    if (ev.target.matches("[data-resena]")) cambia({ resena: +ev.target.value || null });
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
