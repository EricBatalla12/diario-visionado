// 壱 — la presentación de la 1.0 (V) con el regalo de la beta (M) y «Fundador» (Z).
// Una sola vez por cuenta: sale cuando kiroku_obsequios cobra por primera vez el
// regalo «beta» (10 tickets a las cuentas creadas hasta el 21-12-2026). Como el
// cobro lo apunta la base de datos, en otro navegador ya no vuelve a salir. Son
// unas pantallas como las del resumen del año (el visor `historias` de resumen.js)
// con lo nuevo y, al final, el regalo. Sin la migración (null) no sale nada y
// queda el aviso de novedades de siempre. Otros regalos (los que apunte el admin)
// salen en un aviso corto.
import { esc, aviso } from "./ui.js";
import { yoMismo, esPropio, coleccionPropia, aplicaGacha } from "./almacen.js";
import * as nube from "./nube.js";
import { insigniaFundador } from "./cosmeticos.js";
import * as parches from "./novedad.js";

// En las pruebas (y si algo raro pasa) se puede dar por vista en este navegador
const clave = (id) => `kiroku:presentacion-1.0:${id}`;
const vista = (id) => { try { return Boolean(localStorage.getItem(clave(id))); } catch { return false; } };

const jp = (t) => `<span class="wr-jp" aria-hidden="true">${t}</span>`;
const lista = (cosas) => `<ul class="p10-lista">${cosas.map(([ic, t, d], i) => `<li class="wr-in" style="--d:${(.35 + i * .18).toFixed(2)}s"><i aria-hidden="true">${ic}</i><span><b>${t}</b>${d ? ` <small>${d}</small>` : ""}</span></li>`).join("")}</ul>`;

export function pantallas(alias, tickets) {
  const P = [];
  P.push({ id: "portada", dura: 6000, color: "var(--naranja)", html: `${jp("壱")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">KIROKU sale de la beta</p>
      <b class="wr-anio p10-uno wr-in" style="--d:.15s">1.0</b>
      <p class="wr-txt wr-in" style="--d:.5s">Gracias por estar desde el principio, <b>@${esc(alias)}</b>. Esto es lo que trae.</p>
      <p class="wr-txt p10-ojo wr-in" style="--d:.9s">Es mucho a la vez: si algo falla, cuéntalo por Discord.</p>
      <p class="wr-pista wr-in" style="--d:1.3s">Toca para seguir ▸</p>
    </div>` });
  P.push({ id: "archivo", dura: 7000, color: "#ff6b1a", html: `${jp("記録")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Tu archivo</p>
      ${lista([["休", "En pausa", "para lo que dejas a medias"], ["日", "Tu diario", "qué viste cada día, en el Perfil"], ["誓", "Reto del año", "en Hoy, con su logro"], ["楽", "Nota por apartados", "historia, animación, música…"], ["🔒", "Solo yo", "títulos que solo ves tú"]])}
    </div>` });
  P.push({ id: "fichas", dura: 7000, color: "#7cc8ff", html: `${jp("頁")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Las fichas</p>
      ${lista([["話", "Notas por episodio", "sin spoilers: solo hasta donde vas"], ["▶", "Tráiler", "dentro de la ficha"], ["訳", "Sinopsis en español", "si tu navegador traduce"], ["好", "Si te gustó esto", "al final de cada ficha"], ["系", "Sagas claras", "qué es canon y qué es especial"]])}
    </div>` });
  P.push({ id: "gente", dura: 7000, color: "#c79bff", html: `${jp("仲間")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Gente</p>
      ${lista([["便", "Mensajes", "entre amigos, en el Buzón"], ["🔥", "Reacciones", "a lo que terminan tus amigos"], ["票", "Anime de la temporada", "se vota las dos últimas semanas"], ["⛔", "Bloquear", "desde su perfil"]])}
    </div>` });
  P.push({ id: "mas", dura: 7000, color: "#5fd39a", html: `${jp("探")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Explorar y Hoy</p>
      ${lista([["混", "Haz una mezcla", "de 2 o 3 que te gustaron"], ["🚫", "Géneros fuera", "lo que no quieres ver"], ["報", "Noticias de anime", "en Hoy y en el ⋮"], ["暦", "Calendario en el móvil", "Editar perfil → Privacidad y cuenta"]])}
    </div>` });
  P.push({ id: "regalo", dura: null, color: "#e8b04a", html: `${jp("贈")}
    <div class="wr-centro p10-regalo">
      <p class="wr-pre wr-in">Por estar en la beta</p>
      <div class="p10-tickets wr-in" style="--d:.2s"><b class="wr-cifra" aria-hidden="true" data-cuenta="${tickets}" data-dec="0">${tickets}</b><span class="solo-lector">${tickets}</span><span>tickets para el Gacha</span></div>
      <p class="wr-txt wr-in" style="--d:.9s">Y para siempre, junto a tu nombre, la insignia de <b>Fundador</b>: ${insigniaFundador(true)}</p>
      <div class="wr-acc p10-acc wr-in" style="--d:1.3s"><button class="btn primario" data-p10-gacha>Ir al Gacha</button><button class="btn" data-p10-novedades>Todas las novedades</button><button class="btn" data-p10-cierra>Cerrar</button></div>
    </div>` });
  return P;
}

let hecho = null;
// Devuelve true si ha enseñado la presentación (para no sacar además el aviso
// de novedades). Una sola llamada por carga de página.
export function siToca() {
  return hecho ||= (async () => {
    const yo = yoMismo();
    if (!yo || !esPropio()) return false;
    let r;
    try { r = await nube.obsequios(); } catch { return false; }
    if (!r || !r.tickets) return false;
    const g = coleccionPropia()?.gacha || {};
    aplicaGacha({ gacha: { ...g, extra_tickets: (g.extra_tickets || 0) + r.tickets } });
    const beta = (r.nuevos || []).find((o) => o.motivo === "beta");
    const otros = r.tickets - (beta?.tickets || 0);
    if (!beta || vista(yo.id)) {
      aviso(`Tienes un regalo: ${r.tickets} ${r.tickets === 1 ? "ticket" : "tickets"} para el Gacha.`, { accion: "Ir al Gacha", alPulsar: () => { location.hash = "#/gacha"; } });
      return false;
    }
    try { localStorage.setItem(clave(yo.id), "1"); } catch {}
    parches.marcaVisto();
    const { historias } = await import("./resumen.js");
    await historias(pantallas(yo.alias, beta.tickets), {
      etiqueta: "KIROKU 1.0", logo: "KIROKU · 1.0",
      alClic: (ev, ve, cierra) => {
        if (ev.target.closest("[data-p10-gacha]")) { cierra(); location.hash = "#/gacha"; }
        else if (ev.target.closest("[data-p10-novedades]")) { cierra(); location.hash = "#/novedades"; }
        else if (ev.target.closest("[data-p10-cierra]")) cierra();
      },
    });
    if (otros > 0) aviso(`Y otro regalo: ${otros} ${otros === 1 ? "ticket" : "tickets"} más.`);
    return true;
  })();
}
