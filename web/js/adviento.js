// Evento de Navidad (0.9.10): del 20-12-2026 al 6-1-2027, en hora de Madrid.
// Decidido por Eric el 17-12 y el 18-12; diseño en docs/ideas/evento-navidad.md.
//
// · Calendario de adviento: una casilla por día. Las normales dan 2 tickets y
//   solo se abren su día (como un calendario de adviento de verdad). La del 25
//   y la del 6 dan una carta brillante de una que no tengas brillante, y se
//   pueden abrir desde su día hasta el final: en Navidad y Reyes mucha gente
//   no entra. Lo impone kiroku_adviento en la base de datos.
// · Insignia «Navidad 2026» con 10 casillas abiertas (insignia, no logro: solo
//   se puede conseguir este año, y todos los logros se tienen que poder tener).
// · Ambiente: nieve en la cabecera y gorro en el logo, solo durante el evento.
// El 7-1 todo se apaga solo, sin publicar nada. Lo conseguido se queda.
//
// Aquí, las fechas, la tira de casillas y abrir las normales. La del 25 y la
// del 6 se abren en el Gacha (vistas/gacha.js), con la animación de la brillante.
import { esc, aviso, queFallo } from "./ui.js";
import { coleccionPropia, aplicaGacha, guardado } from "./almacen.js";
import { adviento as abreNube, abreCasilla, hayNavidad, desfaseReloj } from "./nube.js";

export const INICIO = "2026-12-20", FIN = "2027-01-06";
export const ESPECIALES = ["2026-12-25", "2027-01-06"];
export const TICKETS = 2, INSIGNIA = 10;
export const SET = "invierno";   // el set del Gacha del evento (SETS en gacha.js)

// El día de hoy en Madrid, con la hora corregida si el reloj del dispositivo va desfasado
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
export const hoy = () => FMT.format(new Date(Date.now() - desfaseReloj() * 1000));
export const activo = (h = hoy()) => h >= INICIO && h <= FIN;
export const especial = (d) => ESPECIALES.includes(d);

// Los 18 días, como "AAAA-MM-DD"
export const DIAS = (() => {
  const out = [], d = new Date(INICIO + "T12:00:00Z"), fin = Date.parse(FIN + "T12:00:00Z");
  for (; d.getTime() <= fin; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
})();
const NOMBRE_MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const corto = (d) => `${+d.slice(8)} ${NOMBRE_MES[+d.slice(5, 7) - 1]}`;
const largo = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "UTC" });

// Cómo está cada casilla para la fila `g` del Gacha
export function estado(g, h = hoy()) {
  const abiertas = new Set(g?.adviento || []);
  const dias = DIAS.map((dia, i) => {
    const esp = especial(dia), abierta = abiertas.has(dia);
    const puede = !abierta && activo(h) && (esp ? h >= dia : h === dia);
    return { dia, n: i + 1, esp, abierta, puede, hoy: dia === h, futura: dia > h, perdida: !abierta && !esp && dia < h };
  });
  return { dias, abiertas: abiertas.size, puede: dias.filter((d) => d.puede) };
}
// ¿Hay algo que abrir ahora? (la exclamación de la pestaña Hoy y del Gacha)
export const pendiente = (g = coleccionPropia().gacha) => hayNavidad() && activo() && "adviento" in (g || {}) && estado(g).puede.length > 0;
export const insignia = (g) => (g?.adviento?.length || 0) >= INSIGNIA;
// Sin la migración, la fila del Gacha no trae `adviento`: no se enseña nada
export const disponible = (g = coleccionPropia().gacha) => hayNavidad() && activo() && Boolean(g) && "adviento" in g;

// La tira de casillas. `donde`: "hoy" (panel propio, arriba de Hoy) o "gacha" (en el lado del Gacha)
// Lo que se puede abrir ahora mismo (para la tira de arriba del Gacha)
export const siguiente = (g) => { if (!disponible(g)) return null; const p = estado(g).puede; return p.find((d) => !d.esp) || p[0] || null; };
export function html(g, { donde = "hoy" } = {}) {
  if (!disponible(g)) return "";
  const e = estado(g), sig = e.puede.find((d) => !d.esp) || e.puede[0];
  const boton = !sig ? `<p class="adv-hecho">${e.dias.some((d) => d.futura) ? `Vuelve mañana: otra casilla.` : "Has llegado al final del adviento."}</p>`
    : donde === "gacha" ? ""   // en el Gacha se abre desde la tira de arriba
    : sig.esp ? `<a class="btn primario adv-abre adv-abre-esp" href="#/gacha" data-adviento-ir="${sig.dia}">✦ Abrir el regalo del ${largo(sig.dia)} en el Gacha</a>`
    : `<button class="btn primario adv-abre" data-adviento="${sig.dia}">Abrir la casilla de hoy: +${TICKETS} tickets</button>`;
  // Otro regalo que también se puede abrir (el del 25, si aún no lo has abierto el 6)
  const otraEsp = sig && e.puede.find((d) => d.esp && d !== sig);
  return `<div class="adviento adv-${donde}">
    <div class="adv-cab"><b>Adviento <i>冬</i></b><small>${e.abiertas} de ${DIAS.length} abiertas · insignia con ${INSIGNIA}${insignia(g) ? " ✓" : ""}</small></div>
    <ol class="adv-dias" aria-label="Casillas del adviento">${e.dias.map((d) => `<li class="${d.abierta ? "a-abierta" : ""} ${d.hoy ? "a-hoy" : ""} ${d.esp ? "a-esp" : ""} ${d.puede ? "a-puede" : ""} ${d.perdida ? "a-perdida" : ""} ${d.futura ? "a-futura" : ""}"
        title="${esc(largo(d.dia))}: ${d.esp ? "carta brillante" : `${TICKETS} tickets`}${d.abierta ? " · abierta" : d.perdida ? " · se pasó" : d.puede ? " · se puede abrir" : ""}">
        <small>${corto(d.dia)}</small><b>${d.abierta ? "✓" : d.esp ? "✦" : d.perdida ? "·" : TICKETS}</b></li>`).join("")}</ol>
    ${boton}
    ${otraEsp ? `<p class="adv-nota">${donde === "gacha" ? `Y el regalo del ${largo(otraEsp.dia)} también te espera aquí: ábrelo cuando quieras hasta el ${largo(FIN)}.` : `Y el regalo del ${largo(otraEsp.dia)} te espera en el Gacha.`}</p>` : ""}
    ${donde === "hoy" ? `<p class="adv-nota">El 25 y el 6, una carta brillante. En el Gacha, el set <b>Invierno</b> 雪: complétalo y te llevas el marco <b>Nieve</b>.</p>` : ""}
  </div>`;
}

// En la tira que se desliza (móvil), la casilla de hoy a la vista
export function centra(raiz) {
  const tira = raiz?.querySelector(".adv-hoy .adv-dias"), h = tira?.querySelector(".a-hoy");
  if (tira && h && tira.scrollWidth > tira.clientWidth) tira.scrollLeft = h.offsetLeft - tira.offsetLeft - (tira.clientWidth - h.offsetWidth) / 2;
}

// Abrir una casilla normal (la de hoy)
export async function abre(dia, boton) {
  if (boton) boton.disabled = true;
  try {
    await guardado();
    const r = await abreCasilla(dia) || await abreNube(dia);
    aplicaGacha({ gacha: r.gacha });
    const n = r.gacha?.adviento?.length || 0;
    aviso(`冬 Adviento: +${r.tickets} tickets.${n === INSIGNIA ? " ¡Insignia «Navidad 2026» conseguida!" : ""}`, { tipo: "logro" });
  } catch (err) { aviso(queFallo(err)); if (boton) boton.disabled = false; }
}

// La del 25 o la del 6 pedida desde Hoy: la abre el Gacha al pintarse
let pedido = null;
export const pide = (dia) => { pedido = dia; };
export const tomaPedido = () => { const d = pedido; pedido = null; return d; };

// Nieve en la cabecera y gorro en el logo (CSS con <html data-navidad>). Se
// mira al arrancar y cada hora: el 7-1 se apaga solo.
export function ambiente() {
  const pon = () => {
    const si = activo();
    document.documentElement.toggleAttribute("data-navidad", si);
    const cab = document.querySelector(".cab");
    if (si && cab && !cab.querySelector(".nieve")) cab.insertAdjacentHTML("afterbegin", `<div class="nieve" aria-hidden="true"></div>`);
    if (!si) document.querySelectorAll(".cab .nieve").forEach((x) => x.remove());
  };
  pon();
  setInterval(pon, 3600e3);
}
