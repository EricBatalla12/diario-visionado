// «Para ti» (fase 3, 25-12, Eric): recomendaciones a partir de tus notas, encima
// de lo popular en Explorar. Cómo se calcula:
//  1. Semillas: tus 10 series mejor puntuadas, una por saga y por encima de tu media.
//  2. Lo que la gente de AniList recomienda para cada una (una sola petición).
//  3. Cada recomendación suma sus votos (medidos contra los de la primera de su
//     semilla, para que una muy popular no tape a las demás) por lo que esa serie
//     supera tu media. Si sale por varias, suma más.
//  4. Sube o baja un poco según cómo puntúas sus géneros.
//  5. Fuera lo que ya tienes, otras temporadas de tus sagas y los géneros que
//     escondes (lo +18 ya lo quita `recomendaciones`).
// Se guarda un día en el navegador y se rehace si cambian tus notas de arriba.
import { propias, porMedia } from "./almacen.js";
import { recomendaciones, sagas } from "./anilist.js";
import { claveSerie } from "./ficha.js";
import { escondido } from "./preferencias.js";
import { generosDe } from "./stats.js";
import * as cache from "./cache.js";

export const MIN_SERIES = 5;
const SEMILLAS = 10, POR_SEMILLA = 12, CANDIDATOS = 40, SALEN = 18, DIA = 864e5;
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const tope = (x, m) => Math.max(-m, Math.min(m, x));

// Tus series puntuadas (una saga es una, con la media de sus temporadas)
export function semillas(lista = propias()) {
  const grupos = new Map();
  for (const e of lista) {
    if (e.nota == null || !e.mediaId || !e.media) continue;
    // Recién importado, las sagas aún no están: mientras, por el nombre
    const k = e.media.saga?.id || claveSerie(e.media) || e.mediaId;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(e);
  }
  const series = [...grupos.values()].map((l) => ({ id: l[0].media.saga?.id || l[0].mediaId, saga: Boolean(l[0].media.saga), nota: media(l.map((e) => e.nota)), titulo: l[0].media.saga?.t || l[0].titulo, cuando: Math.max(...l.map((e) => e.creado || 0)) }));
  if (series.length < MIN_SERIES) return null;
  const mia = media(series.map((s) => s.nota));
  const mejores = series.filter((s) => s.nota > mia).sort((a, b) => b.nota - a.nota || b.cuando - a.cuando).slice(0, SEMILLAS);
  return { mia, mejores, cuantas: series.length };
}

// Cuánto te gusta cada género respecto a tu media. Con pocos títulos se queda
// cerca de cero (como si hubiera cinco más con tu nota media).
export function gustos(lista, mia) {
  const g = new Map();
  for (const e of lista) if (e.nota != null) for (const x of generosDe(e)) { const y = g.get(x) || [0, 0]; g.set(x, [y[0] + e.nota - mia, y[1] + 1]); }
  return new Map([...g].map(([k, [suma, n]]) => [k, suma / (n + 5)]));
}

// recs: Map id → [{ votos, media }]. Devuelve [{ media, por: [títulos, el que más pesa primero], puntos }]
export function puntua({ mia, mejores }, recs, gusto) {
  const acc = new Map();
  for (const s of mejores) {
    const l = recs.get(s.id) || [], max = Math.max(1, ...l.map((x) => x.votos));
    for (const { votos, media: m } of l) {
      const x = acc.get(m.id) || { media: m, por: [], puntos: 0 };
      const p = (s.nota - mia) * votos / max;
      x.por.push([p, s.titulo]); x.puntos += p;
      acc.set(m.id, x);
    }
  }
  for (const x of acc.values()) {
    x.por = x.por.sort((a, b) => b[0] - a[0]).map(([, tit]) => tit);
    const gs = x.media.genres || [];
    if (gs.length) x.puntos *= 1 + tope(media(gs.map((g) => gusto.get(g) || 0)), .4);
  }
  return [...acc.values()].sort((a, b) => b.puntos - a.puntos);
}

// Lo que se enseña: sin lo tuyo ni otra temporada de lo tuyo, y una por serie
function limpia(l, deSaga) {
  const series = new Set(propias().filter((e) => e.media).map((e) => claveSerie(e.media)));
  return l.filter(({ media: m }) => {
    if (porMedia(m.id) || deSaga.has(m.id) || escondido(m)) return false;
    const k = claveSerie(m);
    if (k && series.has(k)) return false;
    if (k) series.add(k);
    return true;
  }).slice(0, SALEN);
}

const firmaDe = (s) => s.mejores.map((x) => `${x.id}:${x.nota.toFixed(1)}`).join();
const guardado = (usuario, firma) => cache.lee(`pti:${usuario}`, { dura: DIA, vale: (x) => x.firma === firma });

// Lo de hoy, si ya está calculado (sin esperas: la vista se pinta con su alto
// bueno y al volver no se mueve). undefined: hay que pedirlo con `paraTi`.
export function paraTiYa(usuario) {
  const s = semillas();
  const g = s?.mejores.length ? guardado(usuario, firmaDe(s)) : null;
  return g ? limpia(g.l, new Set(g.saga)) : undefined;
}

// null: aún no hay notas para esto. Si AniList falla, lanza el error.
export async function paraTi(usuario) {
  const s = semillas();
  if (!s?.mejores.length) return null;
  const firma = firmaDe(s);
  let g = guardado(usuario, firma);
  if (!g) {
    // La vista se repinta varias veces al entrar: la misma petición vale para todas
    if (enCurso?.firma !== firma) { enCurso = { firma, p: calcula(s, firma) }; enCurso.p.catch(() => { enCurso = null; }); }
    g = await enCurso.p;
    cache.guarda(`pti:${usuario}`, g, { max: 1 });
  }
  return limpia(g.l, new Set(g.saga));
}
let enCurso = null;
async function calcula(s, firma) {
  // Las temporadas de tus sagas, de la caché del Archivo. Si aún no se han calculado,
  // basta con el nombre de la serie; y nunca se las espera más de 4 s.
  const conSaga = s.mejores.filter((x) => x.saga).map((x) => x.id);
  const sg = !conSaga.length ? null : Promise.race([sagas(conSaga, { fondo: true }), new Promise((ok) => setTimeout(() => ok(null), 4000))]).catch(() => null);
  const recs = await recomendaciones(s.mejores.map((x) => x.id), { por: POR_SEMILLA, guarda: false });
  const l = puntua(s, recs, gustos(propias(), s.mia)).slice(0, CANDIDATOS);
  return { firma, l, saga: [...((await sg)?.values() || [])].flatMap((x) => x.cadena.map((n) => n.id)) };
}
