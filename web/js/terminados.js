// Pendientes que esperaban a que terminase su emisión: cuando AniList los da
// por terminados, KIROKU avisa para verlos de tirón. No se guarda nada en la
// base de datos: sale de la ficha de cada entrada (estado de emisión y fecha
// de fin), así que se ve igual en todos los dispositivos y caduca solo a los
// 30 días o en cuanto lo empiezas.
import { aviso } from "./ui.js";
import { imagenFiable } from "./sanea.js";

const DIAS = 30;
const DIA_MS = 864e5;

export function finDe(m) {
  const d = m?.endDate;
  if (!d?.year) return null;
  return new Date(d.year, (d.month || 1) - 1, d.day || 1).getTime();
}

// Pendiente, terminado hace menos de 30 días y apuntado antes de que acabara
// (si lo añadiste ya terminado, no hay nada que avisar)
export function esReciente(e, ahora = Date.now()) {
  if (e.estado !== "pendiente" || e.media?.status !== "FINISHED") return false;
  const fin = finDe(e.media);
  return fin != null && fin <= ahora && ahora - fin < DIAS * DIA_MS && (e.creado || 0) < fin + DIA_MS;
}

export const recientes = (lista) => lista.filter((e) => esReciente(e)).sort((a, b) => finDe(b.media) - finDe(a.media));

// Los que quitaste de «Ya terminados» (Eric, 21-12), en este navegador: por
// usuario y título. Caducan solos con los 30 días del aviso.
const CLAVE_FUERA = (u) => `kiroku:terminados-fuera:${u}`;
export function quitados(usuario) { try { return new Set(JSON.parse(localStorage.getItem(CLAVE_FUERA(usuario)) || "[]")); } catch { return new Set(); } }
export function quita(usuario, ids, fuera = true) {
  const s = quitados(usuario);
  for (const id of ids) fuera ? s.add(id) : s.delete(id);
  try { localStorage.setItem(CLAVE_FUERA(usuario), JSON.stringify([...s].slice(-300))); } catch {}
}

export function haceDias(e) {
  const d = Math.floor((Date.now() - finDe(e.media)) / DIA_MS);
  return d <= 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`;
}

// Aviso al entrar, una vez por título en este navegador
export function avisaNuevos(lista, usuario, abre) {
  const clave = `kiroku:terminados-avisados:${usuario}`;
  let ya = [];
  try { ya = JSON.parse(localStorage.getItem(clave) || "[]"); } catch {}
  const nuevos = recientes(lista).filter((e) => !ya.includes(e.mediaId));
  if (!nuevos.length) return;
  // Con portada, dorado y más rato en pantalla (Eric, 24-12: más vistoso)
  const pone = (e, titulo, cabecera, accion, alPulsar) => aviso(titulo, { tipo: "fin-emision", cabecera, accion, alPulsar, img: imagenFiable(e.media?.coverImage?.large), dura: 12000 });
  if (nuevos.length <= 2) for (const e of nuevos) pone(e, e.titulo, `¡Ya ha terminado!${e.media.episodes ? ` ${e.media.episodes} episodios` : ""}`, "Ver", () => abre?.(e.uid));
  else pone(nuevos[0], `${nuevos[0].titulo} y ${nuevos.length - 1} más`, "¡Ya han terminado!", "Ver", () => { location.hash = "#/hoy"; });
  // Solo se recuerdan los de los últimos 30 días: la lista no crece sin fin
  const vigentes = new Set(recientes(lista).map((e) => e.mediaId));
  try { localStorage.setItem(clave, JSON.stringify([...ya.filter((id) => vigentes.has(id)), ...nuevos.map((e) => e.mediaId)])); } catch {}
}
