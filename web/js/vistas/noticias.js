// NOTICIAS 報 (#/noticias, 1.0, J): las noticias de anime de Ramen Para Dos y
// AnmoSugoi (y, si quieres, de MyAnimeList y Anime News Network), con el filtro
// «De lo que sigues». Cada una lleva a la web que la publicó: aquí solo el
// titular, la foto y un par de líneas.
import { esc, cartel } from "../ui.js";
import * as N from "../noticias.js";

// Se abre en lo que habla de lo tuyo o, si no hay nada, en todas (Eric, 25-12); lo
// que elijas se queda mientras dure la sesión
let filtro = null;

// Lo tuyo de lo que habla (21-12, Eric: «que sea más visual»): su portada y su
// título, que abren tu ficha
const tuyo = (n) => n.sigues.length ? `<div class="nw-tuyo">${n.sigues.map((e) => `<button type="button" class="nw-tuyo-b" data-nw-ficha="${esc(e.uid)}" title="Abrir tu ficha">${cartel(e)}<span><small>◆ Lo tienes</small>${esc(e.titulo)}</span></button>`).join("")}</div>` : "";
export function tarjeta(n, { mini = false } = {}) {
  return `<article class="nw-item ${mini ? "nw-mini" : n.foto ? "con-foto" : ""} ${n.sigues.length ? "nw-sigo" : ""}">
    ${n.foto && !mini ? `<img class="nw-foto" src="${esc(n.foto)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ""}
    <div class="nw-t">
      ${tuyo(n)}
      <h3><a href="${esc(n.enlace)}" target="_blank" rel="noopener noreferrer">${esc(n.titulo)}</a></h3>
      ${!mini && n.resumen ? `<p>${esc(n.resumen)}</p>` : ""}
      <small><b>${esc(n.nombreFuente)}</b>${n.fecha ? ` · ${esc(N.hace(n.fecha))}` : ""}${n.idioma === "en" ? ` · <span class="nw-en">EN</span>` : ""}</small>
    </div>
  </article>`;
}

// Tocar la portada de lo tuyo abre tu ficha (en Hoy y aquí)
export function conectaTuyo(caja) {
  caja.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-nw-ficha]");
    if (b) import("../ficha.js").then((f) => f.abre(b.dataset.nwFicha));
  });
}

export async function pinta(raiz) {
  raiz.innerHTML = `
  <header class="vista-cab"><h1 class="vista-tit"><span>Noticias</span><i>報道</i></h1>
    </header>
  <div class="nw-filtros" data-nw-filtros></div>
  <div class="nw-lista" data-nw-lista><div class="cargando"><span></span>Leyendo las noticias…</div></div>`;
  const d = await N.carga();
  if (!raiz.isConnected) return;
  const caja = raiz.querySelector("[data-nw-lista]"), fil = raiz.querySelector("[data-nw-filtros]");
  if (!d) { 
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudieron leer las noticias.</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => pinta(raiz));
    return;
  }
  conectaTuyo(caja);
  const dibuja = () => {
    const elegidas = N.fuentesElegidas(d);
    const todas = N.lista(d, { fuentes: elegidas }), sigo = todas.filter((n) => n.sigues.length);
    filtro ||= sigo.length ? "sigues" : "todas";
    const f = sigo.length ? filtro : "todas", ver = f === "sigues" ? sigo : todas;
    fil.innerHTML = `<div class="chips" role="group" aria-label="Qué noticias">
        <button class="chip ${f === "sigues" ? "on" : ""}" data-nw-f="sigues" aria-pressed="${f === "sigues"}" ${sigo.length ? "" : "disabled"}>De lo que tienes <small>${sigo.length}</small></button>
        <button class="chip ${f === "todas" ? "on" : ""}" data-nw-f="todas" aria-pressed="${f === "todas"}">Todas <small>${todas.length}</small></button>
      </div>
      <div class="nw-fuentes" role="group" aria-label="Webs que sigues"><span>Sigues</span>${(d.fuentes || []).map((f) => `<button type="button" class="nw-fuente ${elegidas.has(f.id) ? "on" : ""}" data-nw-fuente="${esc(f.id)}" aria-pressed="${elegidas.has(f.id)}">${elegidas.has(f.id) ? "✓ " : "＋ "}${esc(f.nombre)}${f.idioma === "en" ? ` <span class="nw-en">EN</span>` : ""}</button>`).join("")}</div>`;
    caja.innerHTML = ver.length ? ver.map((n) => tarjeta(n)).join("") : `<p class="tenue nw-vacio">${elegidas.size ? "No hay noticias de esas webs ahora mismo." : "No sigues ninguna web: elige alguna arriba."}</p>`;
  };
  dibuja();
  fil.addEventListener("click", (ev) => { const b = ev.target.closest("[data-nw-f]"); if (b && !b.disabled) { filtro = b.dataset.nwF; dibuja(); } });
  fil.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-nw-fuente]");
    if (!b) return;
    const l = N.fuentesElegidas(d), id = b.dataset.nwFuente;
    if (l.has(id)) l.delete(id); else l.add(id);
    N.ponFuentes(l); dibuja();
  });
}
