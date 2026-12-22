// 票 — el anime de la temporada (1.0, AB). En las dos últimas semanas de cada
// temporada de AniList se vota en Gente UN título de esa temporada que tengas en
// Visto, Revisto o Viendo (se puede cambiar mientras está abierta; el primer voto
// da un ticket). Al cerrarse, con 3 votos o más, hay ganador y podio, y se queda en
// «Las de antes». Las reglas las pone la base de datos (kiroku_vota); sin la
// migración, no sale nada.
import { esc, aviso, cartel, queFallo } from "./ui.js";
import { propias, coleccionPropia, aplicaGacha } from "./almacen.js";
import * as nube from "./nube.js";
import { imagenFiable } from "./sanea.js";

const NOMBRE = { WINTER: "invierno", SPRING: "primavera", SUMMER: "verano", FALL: "otoño" };
const ORDEN = ["WINTER", "SPRING", "SUMMER", "FALL"];
export const nombreDe = (t) => { const [s, y] = String(t).split("-"); return `${NOMBRE[s] || s} ${y}`; };
export const anterior = (t) => { const [s, y] = t.split("-"), i = ORDEN.indexOf(s); return i > 0 ? `${ORDEN[i - 1]}-${y}` : `FALL-${+y - 1}`; };
const fecha = (d) => new Date(d + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" });
// La ficha la guardó quien votó: texto y portada, saneados
const tituloDe = (f) => String(f?.title?.romaji || f?.title?.english || f?.title?.native || "Sin título").slice(0, 200);
const mediaDe = (f) => { const u = imagenFiable(f?.coverImage?.large) || imagenFiable(f?.coverImage?.extraLarge); return u ? { coverImage: { large: u } } : null; };

// Lo tuyo de esa temporada que se puede votar (como en kiroku_vota)
export function candidatos(t, lista = propias()) {
  const [s, y] = t.split("-");
  return lista.filter((e) => e.mediaId && e.tipo !== "manga" && ["visto", "revisto", "viendo"].includes(e.estado)
    && e.media?.season === s && String(e.media?.seasonYear) === y)
    .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || a.titulo.localeCompare(b.titulo));
}

const podio = (p, total) => `<ol class="vo-podio">${p.map((x) => `<li class="vo-p${x.puesto}">
    <span class="vo-puesto">${x.puesto}</span>
    ${cartel({ titulo: tituloDe(x.ficha), media: mediaDe(x.ficha) })}
    <div><b>${esc(tituloDe(x.ficha))}</b><small>${+x.votos} ${x.votos === 1 ? "voto" : "votos"} de ${total}</small></div></li>`).join("")}</ol>`;

export async function panel(caja, { alCambiar } = {}) {
  if (!caja) return;
  let v;
  try { v = await nube.votacion(); } catch { v = null; }
  if (!caja.isConnected || !v) { caja.hidden = true; return; }
  const [ant, antes] = await Promise.all([v.estado === "abierta" ? null : nube.votacion(anterior(v.temporada)).catch(() => null), nube.votaciones().catch(() => [])]);
  if (!caja.isConnected) return;
  let ocupado = false;
  const pinta = () => {
    let cuerpo;
    if (v.estado === "abierta") {
      // 21-12 (Eric: «más compacto»): el texto en dos líneas y los candidatos en una
      // fila que se desliza, con tu voto el primero
      const l = candidatos(v.temporada).sort((a, b) => (b.mediaId === v.mio) - (a.mediaId === v.mio));
      cuerpo = `<p class="vo-nota">Tu favorito del <b>${esc(nombreDe(v.temporada))}</b>, hasta el <b>${esc(fecha(v.cierra))}</b>. Es secreto${v.mio ? " y lo puedes cambiar" : " y votar da 1 ticket"}.</p>
        ${!v.puedes ? `<p class="vo-aviso">Tu cuenta es de después de abrirse esta votación: votarás en la siguiente.</p>`
          : l.length ? `<div class="vo-lista" role="group" aria-label="Elige tu voto">${l.map((e) => `<button class="vo-cand ${e.mediaId === v.mio ? "on" : ""}" data-vo-vota="${e.mediaId}" aria-pressed="${e.mediaId === v.mio}">
              ${cartel(e)}<span>${esc(e.titulo)}</span>${e.mediaId === v.mio ? `<em>✓ Tu voto</em>` : ""}</button>`).join("")}</div>`
          : `<p class="vo-aviso">No tienes nada del ${esc(nombreDe(v.temporada))} en Visto o Viendo. Apunta lo que hayas visto y vuelve. <a class="enlace" href="#/temporada">Explorar → Esta temporada</a></p>`}
        <p class="vo-cuenta">${v.total} ${v.total === 1 ? "voto" : "votos"} hasta ahora · el resultado, el ${esc(fecha(new Date(Date.parse(v.cierra + "T12:00:00") + 864e5).toISOString().slice(0, 10)))}</p>`;
    } else {
      const res = ant?.podio?.length ? `<p class="vo-nota">El anime del <b>${esc(nombreDe(ant.temporada))}</b>, con ${ant.total} votos:</p>${podio(ant.podio, ant.total)}`
        : ant?.total ? `<p class="vo-nota">En el ${esc(nombreDe(ant.temporada))} no hubo ganador: ${ant.total} ${ant.total === 1 ? "voto" : "votos"} (hacen falta ${ant.minimo}).</p>` : "";
      cuerpo = `${res}<p class="vo-cuenta">La votación del ${esc(nombreDe(v.temporada))} abre el <b>${esc(fecha(v.abre))}</b>.</p>`;
    }
    const viejas = antes.filter((x) => x.temporada !== ant?.temporada);
    caja.innerHTML = `<h2 class="p-tit"><span>Anime de la temporada</span><i>今期</i>${v.estado === "abierta" ? `<small class="vo-abierta">● Abierta</small>` : ""}</h2>
      ${cuerpo}
      ${viejas.length ? `<details class="vo-antes"><summary>Las de antes (${viejas.length})</summary><ul>${viejas.map((x) => `<li><span>${esc(nombreDe(x.temporada))}</span><b>${esc(tituloDe(x.ficha))}</b><small>${+x.votos} de ${+x.total}</small></li>`).join("")}</ul></details>` : ""}`;
    caja.hidden = false;
  };
  pinta();
  caja.onclick = async (ev) => {
    const b = ev.target.closest("[data-vo-vota]");
    if (!b || ocupado) return;
    const id = +b.dataset.voVota;
    if (id === v.mio) return;
    ocupado = true; b.classList.add("cargando-btn");
    try {
      const r = await nube.vota(v.temporada, id);
      v = { ...v, mio: id, total: v.total + (r.ticket ? 1 : 0) };
      if (r.ticket) { const g = coleccionPropia()?.gacha || {}; aplicaGacha({ gacha: { ...g, extra_tickets: (g.extra_tickets || 0) + 1 } }); }
      aviso(r.ticket ? "Votado. +1 ticket para el Gacha." : "Voto cambiado.");
      alCambiar?.();
    } catch (err) { aviso(queFallo(err)); }
    ocupado = false; pinta();
  };
}

// Al entrar, una vez por temporada, si está abierta y no has votado
// Al entrar, mientras está abierta y no has votado: una ventana en el centro (no un
// aviso que se va solo; Eric, 21-12: «que salga más tiempo, o que tengas que entrar
// sí o sí»). Con «Hoy no», vuelve al día siguiente, hasta que votes o cierre.
const hoyMadrid = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
export async function avisaSiToca() {
  let v;
  try { v = await nube.votacion(); } catch { return; }
  const cands = v && v.estado === "abierta" && !v.mio && v.puedes ? candidatos(v.temporada) : [];
  if (!cands.length || document.querySelector("dialog[open]")) return;
  const k = `kiroku:voto-aviso:${v.temporada}:${hoyMadrid()}`;
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch {}
  await new Promise((fin) => {
    const d = document.createElement("dialog");
    d.className = "aviso-modal vo-dlg";
    d.setAttribute("aria-label", `Anime del ${nombreDe(v.temporada)}`);
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">票</i><h2>¿El anime del ${esc(nombreDe(v.temporada))}?</h2></div>
      <p class="vo-dlg-sub">Ya se vota, <b>hasta el ${esc(fecha(v.cierra))}</b>. Elige el mejor de lo que has visto esta temporada; el ganador sale en Gente al cerrar.</p>
      <div class="vo-dlg-cartas" aria-hidden="true">${cands.slice(0, 4).map((e) => cartel(e)).join("")}</div>
      <p class="vo-dlg-nota">${cands.length === 1 ? "Puedes votar 1 de lo tuyo" : `Puedes votar entre ${cands.length} de lo tuyo`}. Votar da <b>1 ticket</b> para el Gacha.</p>
      <div class="fi-acc"><button class="btn primario" data-vo-ya>票 Votar ahora</button><button class="btn" data-vo-luego>Hoy no</button></div>`;
    document.body.append(d);
    const cierra = () => { d.close(); d.remove(); fin(); };
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); cierra(); });
    d.querySelector("[data-vo-luego]").addEventListener("click", cierra);
    d.querySelector("[data-vo-ya]").addEventListener("click", () => {
      cierra();
      location.hash = "#/operadores";
      // Cuando se pinte, baja hasta la votación
      const t0 = Date.now(), baja = () => { const c = document.querySelector(".ops-voto:not([hidden])"); if (c) { document.querySelector("[data-ir-voto]")?.click(); c.scrollIntoView({ block: "start" }); } else if (Date.now() - t0 < 8000) setTimeout(baja, 200); };
      setTimeout(baja, 200);
    });
    d.showModal();
  });
  return true;   // 22-12: ha salido (app.js enseña uno por entrada)
}
