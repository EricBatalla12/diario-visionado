// Escaparate del perfil: 5 favoritos y 5 cartas arriba. En la base de datos
// van solo los identificadores (perfiles.escaparate); si no has elegido, salen
// tus mejores notas y tus cartas más raras.
import { esc, cartel, rango, fmtNota, aviso } from "../ui.js";
import { entradas, propias, coleccionPropia, coleccionSujeto, esPropio, sujetoActual, yoMismo, ponPerfil } from "../almacen.js";
import { hayFase2 } from "../nube.js";
import { carta } from "./gacha.js";
import { estilos } from "../estilos.js";

await estilos();

const MAX = 5;
const R = ["ssr", "sr", "r", "n"];
const porRareza = (a, b) => b.brillante - a.brillante || R.indexOf(a.rareza) - R.indexOf(b.rareza) || a.numero - b.numero;
const porNota = (a, b) => b.nota - a.nota || (b.media?.averageScore || 0) - (a.media?.averageScore || 0);
const ids = (v) => (Array.isArray(v) ? v : []).filter((x) => Number.isInteger(x)).slice(0, MAX);

// Qué se enseña: lo elegido que siga existiendo o, si no hay nada, lo mejor
export function elegidos(perfil, lista, cartas) {
  const e = perfil?.escaparate || {}, f = ids(e.favoritos), c = ids(e.cartas);
  const fav = f.map((id) => lista.find((x) => x.mediaId === id)).filter(Boolean), car = c.map((id) => cartas.find((x) => x.mediaId === id)).filter(Boolean);
  return {
    favoritos: fav.length ? fav : lista.filter((x) => x.nota != null && x.media && x.estado !== "pendiente").sort(porNota).slice(0, MAX),
    cartas: car.length ? car : [...cartas].sort(porRareza).slice(0, MAX), propios: Boolean(fav.length || car.length),
  };
}

export const tarjetaFav = (e, i) => { const r = rango(e.nota);
  return `<button class="ep-fav ${r ? r.clase : ""}" ${e.uid ? `data-uid="${esc(e.uid)}"` : "disabled"} title="${esc(e.titulo)}"><span class="ep-img">${cartel(e)}</span><b class="ep-n">${i + 1}</b>${r ? `<span class="ep-nota">${fmtNota(e.nota)}</span>` : ""}<small>${esc(e.titulo)}</small></button>`; };

export function html() {
  const cartas = (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas, x = elegidos(sujetoActual(), entradas(), cartas);
  if (!x.favoritos.length && !x.cartas.length) return "";
  return `<section class="panel esquinas escaparate">
    <h2 class="p-tit"><span>Escaparate</span><i>陳列</i>${esPropio() && hayFase2() ? `<button class="btn ep-edita" data-ep-edita>Editar</button>` : ""}</h2>
    <div class="ep-cuerpo">
      ${x.favoritos.length ? `<div class="ep-grupo"><h3>Favoritos</h3><div class="ep-favs">${x.favoritos.map(tarjetaFav).join("")}</div></div>` : ""}
      ${x.cartas.length ? `<div class="ep-grupo"><h3>Cartas</h3><div class="ep-cartas">${x.cartas.map((c) => `<div>${carta(c, { mini: true })}</div>`).join("")}</div></div>` : ""}
    </div></section>`;
}
export function conecta(raiz) { raiz.querySelector("[data-ep-edita]")?.addEventListener("click", edita); }

// ── Elegir ───────────────────────────────────────────────────────────────
let dlg = null;
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function edita() {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    dlg.setAttribute("aria-label", "Editar el escaparate");
    document.body.append(dlg);
  }
  const x = elegidos(yoMismo(), propias(), coleccionPropia().cartas), e = yoMismo().escaparate || {};
  const sel = { favoritos: ids(e.favoritos).length ? x.favoritos.map((f) => f.mediaId) : [], cartas: ids(e.cartas).length ? x.cartas.map((c) => c.mediaId) : [] };
  const todos = { favoritos: propias().filter((f) => f.mediaId && f.estado !== "pendiente").sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)), cartas: [...coleccionPropia().cartas].sort(porRareza) };
  let pest = "favoritos", q = "";
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Escaparate</span><i>陳列</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <div class="chips" role="tablist"><button class="chip" role="tab" data-pest="favoritos"></button><button class="chip" role="tab" data-pest="cartas"></button></div>
    <label class="campo-busca"><span>⌕</span><input type="search" placeholder="Buscar…" autocomplete="off" aria-label="Buscar"></label>
    <div class="ep-elige" role="group"></div>
    <div class="fi-acc"><button class="btn primario" data-guarda>Guardar</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  const $ = (s) => dlg.querySelector(s);
  const titulo = (o) => o.titulo || o.media?.title?.english || o.media?.title?.romaji || "";
  const pinta = () => {
    for (const b of dlg.querySelectorAll("[data-pest]")) { const k = b.dataset.pest; b.classList.toggle("on", k === pest); b.setAttribute("aria-selected", k === pest); b.innerHTML = `${k === "favoritos" ? "Favoritos" : "Cartas"} <small>${sel[k].length}/${MAX}</small>`; }
    const l = todos[pest].filter((o) => !q || norm(titulo(o) + " " + (o.media?.title?.romaji || "")).includes(norm(q)));
    // Lo elegido, delante y en su orden
    const orden = (o) => { const i = sel[pest].indexOf(o.mediaId); return i < 0 ? MAX : i; };
    const ver = [...l].sort((a, b) => orden(a) - orden(b)).slice(0, 80);
    $(".ep-elige").innerHTML = ver.map((o) => { const i = sel[pest].indexOf(o.mediaId);
      return `<button class="ep-op ${i >= 0 ? "on" : ""}" data-id="${o.mediaId}" aria-pressed="${i >= 0}" title="${esc(titulo(o))}"><span class="ep-img">${cartel({ ...o, titulo: titulo(o), tipo: o.tipo || "anime" })}</span>${i >= 0 ? `<b class="ep-n">${i + 1}</b>` : ""}<small>${esc(titulo(o))}</small></button>`; }).join("")
      || `<p class="tenue">${pest === "cartas" ? "Aún no tienes cartas: se consiguen en el Gacha." : "Nada con ese nombre."}</p>`;
  };
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.querySelectorAll("[data-pest]").forEach((b) => b.addEventListener("click", () => { pest = b.dataset.pest; q = ""; $("input").value = ""; pinta(); }));
  $("input").addEventListener("input", (ev) => { q = ev.target.value; pinta(); });
  $(".ep-elige").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-id]");
    if (!b) return;
    const id = +b.dataset.id, l = sel[pest], i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1);
    else if (l.length >= MAX) return aviso(`Como mucho ${MAX}. Quita alguno antes.`);
    else l.push(id);
    const y = $(".ep-elige").scrollTop; pinta(); $(".ep-elige").scrollTop = y;
  });
  $("[data-guarda]").addEventListener("click", async (ev) => {
    ev.target.disabled = true;
    try { await ponPerfil({ escaparate: sel }); dlg.close(); aviso("Escaparate guardado."); }
    catch (err) { aviso("No se pudo guardar: " + err.message); ev.target.disabled = false; }
  });
  pinta();
  dlg.showModal();
}
