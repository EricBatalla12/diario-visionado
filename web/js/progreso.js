// Las reglas del progreso (episodios y capítulos), en un solo sitio: las usan
// la ficha, la pestaña Hoy y el gesto de deslizar una carta.
import { aviso, totalDe, seLee, unidad, tarjetaTitulo } from "./ui.js";
import { entrada, actualiza, deshaz, operacion } from "./almacen.js";

const hoy = () => { const h = new Date(); return { mes: h.getMonth() + 1, anio: h.getFullYear() }; };

// Qué cambia al poner el progreso de `e` en `v`:
// - un pendiente con algo visto pasa a Viendo,
// - y al llegar al total pasa a Visto con la fecha de hoy.
export function cambiosProgreso(e, v) {
  const total = totalDe(e);
  v = Math.max(0, Math.min(total || 100000, Math.trunc(v) || 0));
  const cambios = { progreso: v };
  if (e.estado === "pendiente" && v > 0) cambios.estado = "viendo";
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
    actualiza(uid, { estado: "visto", ...(e.media?.episodes ? { progreso: e.media.episodes } : {}), ...hoy() });
    celebra(e);
    avisa(e, `«${e.titulo}» vista.`);
    return e;
  }
  const { cambios, termina } = cambiosProgreso(e, (e.progreso || 0) + n);
  if (cambios.progreso === (e.progreso || 0)) return null;
  actualiza(uid, cambios, { agrupa: true });
  if (termina) celebra(e);
  const total = totalDe(e);
  avisa(e, `«${e.titulo}»: ${unidad(e)} ${cambios.progreso}${total ? ` de ${total}` : ""}${termina ? (seLee(e) ? " · leído" : " · terminada") : ""}`);
  return e;
}

function avisa(e, texto) {
  const op = operacion();
  if (ultimo?.uid === e.uid) ultimo.el?.remove();
  ultimo = { uid: e.uid, el: aviso(texto, { accion: "Deshacer", alPulsar: () => { ultimo = null; if (deshaz(op)) aviso("Deshecho."); } }) };
}
