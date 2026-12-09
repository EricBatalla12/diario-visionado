// Episodios de lo que sigues: cuándo salen (para el calendario de Hoy) y el
// aviso de que ha salido uno. Todo dentro de la web: sin notificaciones push,
// que pedirían un servidor.
import { gql } from "./anilist.js";
import * as cache from "./cache.js";
import { aviso, hash } from "./ui.js";
import { imagenFiable } from "./sanea.js";
import { emitidos } from "./progreso.js";

const DIA = 86400;

// ── Calendario ───────────────────────────────────────────────────────────
// Lunes a las 00:00 (hora local) de la semana de `d`, en milisegundos
export function lunes(d = new Date()) {
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  l.setDate(l.getDate() - (l.getDay() + 6) % 7);
  return l.getTime();
}

// Lo que se sigue: en emisión o por estrenar, viendo o en pendientes
export const sigo = (lista) => lista.filter((e) => e.mediaId && (e.estado === "viendo" || e.estado === "pendiente")
  && (e.media?.status === "RELEASING" || e.media?.nextAiringEpisode));

// Los episodios de esta semana y la siguiente, de una vez: [{ id, ep, t }].
// Se guarda 6 horas, y por títulos: si sigues algo más se vuelve a pedir.
const DURA = 6 * 36e5, MAX_PAGINAS = 4;
export async function horario(lista, desde = lunes()) {
  const ids = sigo(lista).map((e) => e.mediaId).sort((a, b) => a - b);
  if (!ids.length) return [];
  const clave = `cal:${desde}:${hash(ids.join("."))}`;
  const guardado = cache.lee(clave, { dura: DURA });
  if (guardado) return guardado;
  const t0 = Math.floor(desde / 1000) - 1, t1 = t0 + 14 * DIA + 1;
  const out = [];
  for (let p = 1; p <= MAX_PAGINAS; p++) {
    const d = await gql(`query($ids: [Int], $a: Int, $b: Int, $p: Int) { Page(page: $p, perPage: 50) { pageInfo { hasNextPage }
      airingSchedules(mediaId_in: $ids, airingAt_greater: $a, airingAt_lesser: $b, sort: TIME) { mediaId episode airingAt } } }`,
      { ids, a: t0, b: t1, p }, { fondo: true });
    out.push(...d.Page.airingSchedules.map((x) => ({ id: x.mediaId, ep: x.episode, t: x.airingAt })));
    if (!d.Page.pageInfo?.hasNextPage) break;
  }
  cache.guarda(clave, out, { max: 3 });
  return out;
}

// Mientras llega el horario (o sin conexión): lo que dice cada ficha
export const deFichas = (lista, desde, hasta) => sigo(lista).map((e) => ({ e, n: e.media.nextAiringEpisode })).filter(({ n }) => n && n.airingAt * 1000 >= desde && n.airingAt * 1000 < hasta)
  .map(({ e, n }) => ({ id: e.mediaId, ep: n.episode, t: n.airingAt }));

// ── Aviso de episodio ────────────────────────────────────────────────────
// Se recuerda, por título, el último episodio emitido que ya se sabía. La
// primera vez que se ve un título se apunta sin avisar; desde ahí, cada vez
// que sale uno más (y no lo has marcado ya) salta el aviso.
export function avisaEpisodios(lista, usuario, abre) {
  const clave = `kiroku:episodios:${usuario}`;
  let sabia = {};
  try { sabia = JSON.parse(localStorage.getItem(clave) || "{}") || {}; } catch {}
  const ahora = {}, nuevos = [];
  for (const e of lista) {
    if (e.estado !== "viendo" || !e.mediaId) continue;
    const n = emitidos(e);
    if (n == null) continue;
    ahora[e.mediaId] = n;
    if (sabia[e.mediaId] != null && n > sabia[e.mediaId] && (e.progreso || 0) < n) nuevos.push({ e, n });
  }
  if (JSON.stringify(ahora) !== JSON.stringify(sabia)) try { localStorage.setItem(clave, JSON.stringify(ahora)); } catch {}
  if (nuevos.length > 2) aviso(`Han salido episodios de ${nuevos.length} series que sigues.`, { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/hoy"; } });
  // Uno a uno, con su portada y más rato en pantalla (Eric, 3-12: pasaba desapercibido)
  else for (const { e, n } of nuevos) aviso(e.titulo, { tipo: "episodio", cabecera: `新着 · Ya ha salido el episodio ${n}`, img: imagenFiable(e.media?.coverImage?.large), accion: "Ficha", alPulsar: () => abre(e.uid), dura: 9000 });
  return nuevos.length;
}
