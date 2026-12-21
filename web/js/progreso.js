// Las reglas del progreso (episodios y capítulos), en un solo sitio: las usan
// la ficha, la pestaña Hoy y el gesto de deslizar una carta.
import { aviso, totalDe, seLee, unidad, tarjetaTitulo } from "./ui.js";
import { entrada, actualiza, deshaz, operacion } from "./almacen.js";

const hoy = () => { const h = new Date(); return { mes: h.getMonth() + 1, anio: h.getFullYear() }; };

const terminado = (k) => k === "visto" || k === "revisto";
// Lo que aún se emite (o no ha empezado) no se puede dar por visto. Lo que se
// lee sí: un manga en curso se puede llevar al día.
export const seEmite = (e) => !seLee(e) && ["RELEASING", "NOT_YET_RELEASED"].includes(e.media?.status);

// Visto = todos los episodios (decisión de Eric, 3-12). Se aplica a los
// cambios de estado que se piden desde cualquier sitio (ficha, arrastrar,
// añadir): Visto o Revisto llenan el progreso, y lo que aún se emite se queda
// en Viendo, al día. Devuelve los cambios corregidos y, si hubo que corregir
// algo que se pidió, el aviso para explicarlo.
export function reglaEstado(e, cambios) {
  if (!terminado(cambios.estado)) return { cambios, aviso: null };
  const x = { ...e, ...cambios };
  if (seEmite(x)) {
    const em = emitidos(x), c = { ...cambios, estado: "viendo" };
    delete c.mes; delete c.anio;
    if (em != null && em > (x.progreso || 0)) c.progreso = em;
    if (e.estado === "viendo" && c.progreso == null) return { cambios: {}, aviso: `«${e.titulo}» aún se emite: sigue en Viendo.` };
    return { cambios: c, aviso: `«${e.titulo}» aún se emite: queda en Viendo${em != null ? ", al día" : ""}.` };
  }
  const total = totalDe(x);
  if (total && (x.progreso || 0) < total) return { cambios: { ...cambios, progreso: total }, aviso: null };
  return { cambios, aviso: null };
}

// Qué cambia al poner el progreso de `e` en `v`:
// - un pendiente con algo visto pasa a Viendo,
// - al llegar al total pasa a Visto con la fecha de hoy,
// - y algo terminado al que se le quita un episodio vuelve a Viendo.
export function cambiosProgreso(e, v) {
  const total = totalDe(e);
  v = Math.max(0, Math.min(total || 100000, Math.trunc(v) || 0));
  const cambios = { progreso: v };
  if (e.estado === "pendiente" && v > 0) cambios.estado = "viendo";
  // 1.0 (B): sumar episodios a algo en pausa es retomarlo
  if (e.estado === "pausa" && v > (e.progreso || 0)) cambios.estado = "viendo";
  if (terminado(e.estado) && total && v < total) cambios.estado = "viendo";
  // También si estaba en pendientes y se marca entero de golpe
  const termina = Boolean(total && v >= total && (e.estado === "viendo" || cambios.estado === "viendo"));
  if (termina) Object.assign(cambios, { estado: "visto", ...hoy() });
  return { cambios, termina };
}

// Lo que no se cuenta por episodios (una película) se marca visto de una vez
export const porEpisodios = (e) => e.tipo !== "peli";
// ¿Se le puede sumar uno ahora?
export const sumable = (e) => Boolean(e) && (e.estado === "viendo" || e.estado === "pendiente");

// Episodios que ya han salido (null si no se sabe: lo que se lee, o sin datos)
export function emitidos(e, ahora = Date.now() / 1000) {
  const m = e.media;
  if (!m || seLee(e)) return null;
  const n = m.nextAiringEpisode;
  if (n) return n.airingAt <= ahora ? n.episode : n.episode - 1;
  return m.status === "FINISHED" ? m.episodes || null : null;
}

export const celebra = (e) => tarjetaTitulo({ jp: "完", linea1: seLee(e) ? "LEÍDO" : "TERMINADA", linea2: e.titulo });

// +1 desde fuera de la ficha (Hoy, deslizar): aplica las reglas y deja un
// aviso con Deshacer. Pulsar varias veces seguidas cuenta como un solo cambio
// y reutiliza el mismo aviso, para que no se amontonen.
let ultimo = null;   // { uid, el }
export function suma(uid, n = 1) {
  const e = entrada(uid);
  if (!sumable(e)) return null;
  if (!porEpisodios(e)) {
    const { cambios, aviso: corrige } = reglaEstado(e, { estado: "visto", ...hoy() });
    if (corrige) { if (Object.keys(cambios).length) actualiza(uid, cambios); aviso(corrige); return null; }
    actualiza(uid, cambios);
    celebra(e);
    avisa(e, `«${e.titulo}» vista.`);
    return e;
  }
  const antes = e.progreso || 0;
  const { cambios, termina } = cambiosProgreso(e, antes + n);
  if (cambios.progreso === antes) return null;
  actualiza(uid, cambios, { agrupa: true });
  // 1.0 (A): si llegas a un episodio con notas de otros, te lo dice
  import("./notas.js").then((m) => m.alLlegar(e, antes, cambios.progreso)).catch(() => {});
  if (termina) celebra(e);
  const total = totalDe(e);
  avisa(e, `«${e.titulo}»: ${unidad(e)} ${cambios.progreso}${total ? ` de ${total}` : ""}${termina ? (seLee(e) ? " · leído" : " · terminada") : ""}`);
  return e;
}

// Ponerse al día: el progreso, hasta el último episodio que ya ha salido
export function alDia(uid) {
  const e = entrada(uid), em = e && emitidos(e);
  if (!sumable(e) || em == null || em <= (e.progreso || 0)) return null;
  return suma(uid, em - (e.progreso || 0));
}

function avisa(e, texto) {
  const op = operacion();
  if (ultimo?.uid === e.uid) ultimo.el?.remove();
  ultimo = { uid: e.uid, el: aviso(texto, { accion: "Deshacer", alPulsar: () => { ultimo = null; if (deshaz(op)) aviso("Deshecho."); } }) };
}
