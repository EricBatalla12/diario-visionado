// NOTICIAS 報 (#/noticias, 1.0, J): las noticias de anime de Ramen Para Dos y
// AnmoSugoi (y, si quieres, de MyAnimeList y Anime News Network), con el filtro
// «De lo que sigues». Cada una lleva a la web que la publicó: aquí solo el
// titular, la foto y un par de líneas.
import { esc } from "../ui.js";
import * as N from "../noticias.js";

let filtro = "todas";

export function tarjeta(n, { mini = false } = {}) {
  return `<article class="nw-item ${mini ? "nw-mini" : n.foto ? "con-foto" : ""}">
    ${n.foto && !mini ? `<img class="nw-foto" src="${esc(n.foto)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ""}
    <div class="nw-t">
      <h3><a href="${esc(n.enlace)}" target="_blank" rel="noopener noreferrer">${esc(n.titulo)}</a></h3>
      ${!mini && n.resumen ? `<p>${esc(n.resumen)}</p>` : ""}
      <small><b>${esc(n.nombreFuente)}</b>${n.fecha ? ` · ${esc(N.hace(n.fecha))}` : ""}${n.idioma === "en" ? ` · <span class="nw-en">EN</span>` : ""}${n.sigues.length ? ` · <span class="nw-sigues" title="Tienes esto en tu archivo">◆ ${esc(n.sigues.join(", "))}</span>` : ""}</small>
    </div>
  </article>`;
}

export async function pinta(raiz) {
  raiz.innerHTML = `
  <header class="vista-cab"><h1 class="vista-tit"><span>Noticias</span><i>報道</i></h1>
    <p class="vista-sub">De Ramen Para Dos y AnmoSugoi${N.conIngles() ? ", MyAnimeList y Anime News Network" : ""}. Cada una se abre en su web.</p></header>
  <div class="nw-filtros" data-nw-filtros></div>
  <div class="nw-lista" data-nw-lista><div class="cargando"><span></span>Leyendo las noticias…</div></div>`;
  const d = await N.carga();
  if (!raiz.isConnected) return;
  const caja = raiz.querySelector("[data-nw-lista]"), fil = raiz.querySelector("[data-nw-filtros]");
  if (!d) { caja.innerHTML = `<p class="tenue nw-vacio">Ahora no se pueden leer las noticias. Prueba dentro de un rato.</p>`; return; }
  const dibuja = () => {
    const todas = N.lista(d), sigo = todas.filter((n) => n.sigues.length);
    if (filtro === "sigues" && !sigo.length) filtro = "todas";
    const ver = filtro === "sigues" ? sigo : todas;
    fil.innerHTML = `<div class="chips" role="group" aria-label="Qué noticias">
        <button class="chip ${filtro === "todas" ? "on" : ""}" data-nw-f="todas" aria-pressed="${filtro === "todas"}">Todas <small>${todas.length}</small></button>
        <button class="chip ${filtro === "sigues" ? "on" : ""}" data-nw-f="sigues" aria-pressed="${filtro === "sigues"}" ${sigo.length ? "" : "disabled"}>◆ De lo que sigues <small>${sigo.length}</small></button>
      </div>
      <label class="nw-idioma"><input type="checkbox" data-nw-en ${N.conIngles() ? "checked" : ""}> También en inglés</label>`;
    caja.innerHTML = ver.length ? ver.map((n) => tarjeta(n)).join("") : `<p class="tenue nw-vacio">No hay noticias en español ahora mismo.</p>`;
    raiz.querySelector(".vista-sub").textContent = `De Ramen Para Dos y AnmoSugoi${N.conIngles() ? ", MyAnimeList y Anime News Network" : ""}. Cada una se abre en su web.`;
  };
  dibuja();
  fil.addEventListener("click", (ev) => { const b = ev.target.closest("[data-nw-f]"); if (b && !b.disabled) { filtro = b.dataset.nwF; dibuja(); } });
  fil.addEventListener("change", (ev) => { if (ev.target.matches("[data-nw-en]")) { N.ponIngles(ev.target.checked); dibuja(); } });
}
