// ¿Qué veo hoy? Elige entre tus pendientes según el tiempo que tengas y las
// ganas. Es lo que hacía el Gacha viejo (sus banners temáticos), pero
// preguntando en vez de a ciegas.
import { totalDe, genero, fmtNota } from "./ui.js";
import { generosDe } from "./stats.js";

const DUR = { anime: 24, peli: 110, serie: 45 };
const minEp = (e) => e.media?.duration || DUR[e.tipo] || 24;
// Minutos de verlo entero (null si no se sabe cuántos episodios tiene)
export const minutosTotales = (e) => e.tipo === "manga" ? null : e.tipo === "peli" ? minEp(e) : totalDe(e) ? totalDe(e) * minEp(e) : null;
const esPeli = (e) => e.tipo === "peli" || e.media?.format === "MOVIE";

export const TIEMPOS = [
  { id: "da",      nombre: "Da igual",      f: () => true },
  { id: "rato",    nombre: "Un rato",       desc: "un episodio de media hora o menos", f: (e) => e.tipo !== "manga" && !esPeli(e) && minEp(e) <= 30 },
  { id: "peli",    nombre: "Una peli",      desc: "de 40 min a 3 h, entera", f: (e) => e.tipo !== "manga" && minutosTotales(e) >= 40 && minutosTotales(e) <= 180 },
  { id: "tarde",   nombre: "Una tarde",     desc: "entero en 6 h o menos", f: (e) => minutosTotales(e) != null && minutosTotales(e) <= 360 },
  { id: "maraton", nombre: "Un maratón",    desc: "más de 6 h", f: (e) => minutosTotales(e) > 360 },
  { id: "leer",    nombre: "Leer",          desc: "manga, manhwa o manhua", f: (e) => e.tipo === "manga" },
];
const con = (...gs) => (e) => generosDe(e).some((g) => gs.includes(g));
export const GANAS = [
  { id: "todo",   jp: "全", nombre: "Lo que sea", f: () => true },
  { id: "reir",   jp: "笑", nombre: "Reírme",     f: con("Comedy") },
  { id: "llorar", jp: "涙", nombre: "Llorar",     f: con("Drama", "Romance") },
  { id: "accion", jp: "闘", nombre: "Adrenalina", f: con("Action", "Sports") },
  { id: "pensar", jp: "謎", nombre: "Darle vueltas", f: con("Mystery", "Psychological", "Thriller") },
  { id: "miedo",  jp: "怖", nombre: "Pasar miedo", f: con("Horror") },
  { id: "calma",  jp: "和", nombre: "Calma",      f: con("Slice of Life") },
  { id: "viaje",  jp: "幻", nombre: "Otro mundo", f: con("Fantasy", "Sci-Fi", "Adventure", "Supernatural") },
  { id: "top",    jp: "名", nombre: "Ir a lo seguro", f: (e) => (e.media?.averageScore || 0) >= 80 },
  { id: "olvido", jp: "埋", nombre: "Joya olvidada", f: (e) => e.creado && Date.now() - e.creado > 182 * 864e5 },
];

// Lo que se puede empezar hoy: pendiente y estrenado
export const candidatos = (lista, tiempo, ganas) => {
  const t = TIEMPOS.find((x) => x.id === tiempo) || TIEMPOS[0], g = GANAS.find((x) => x.id === ganas) || GANAS[0];
  return lista.filter((e) => e.estado === "pendiente" && e.media?.status !== "NOT_YET_RELEASED" && t.f(e) && g.f(e));
};

// Tu nota media por género (con 3 notas o más), para inclinar la balanza
export function gustos(lista) {
  const m = new Map();
  for (const e of lista) if (e.nota != null) for (const g of generosDe(e)) { const x = m.get(g) || { n: 0, s: 0 }; x.n++; x.s += e.nota; m.set(g, x); }
  return new Map([...m].filter(([, x]) => x.n >= 3).map(([g, x]) => [g, x.s / x.n]));
}

// Un sorteo con pesos: cuenta lo que gusta en AniList y, más, lo que sueles
// puntuar alto. `evita`: los que acaban de salir, para que «Otro» no repita.
export function elige(lista, pool, evita = []) {
  if (!pool.length) return null;
  const gs = gustos(lista), media = [...gs.values()].reduce((a, b) => a + b, 0) / (gs.size || 1);
  const frescos = pool.filter((e) => !evita.includes(e.uid)), l = frescos.length ? frescos : pool;
  const pesos = l.map((e) => {
    const mios = generosDe(e).map((g) => gs.get(g)).filter((x) => x != null);
    const afin = mios.length ? mios.reduce((a, b) => a + b, 0) / mios.length - media : 0;
    return Math.exp(((e.media?.averageScore || 70) - 70) / 18 + afin * 0.9);
  });
  let t = Math.random() * pesos.reduce((a, b) => a + b, 0);
  return l[pesos.findIndex((p) => (t -= p) < 0)] || l.at(-1);
}

// Por qué ese: una o dos razones cortas y ciertas
export function razones(lista, e) {
  const out = [], gs = gustos(lista);
  const mejor = generosDe(e).map((g) => [g, gs.get(g)]).filter(([, n]) => n != null).sort((a, b) => b[1] - a[1])[0];
  if (mejor && mejor[1] >= 7.5) out.push(`A lo de ${genero(mejor[0]).toLowerCase()} le pones un ${fmtNota(+mejor[1].toFixed(1)).replace(".", ",")} de media`);
  const min = minutosTotales(e);
  if (min) out.push(min < 90 ? `Entero en ${min} min` : `Entero en ${(min / 60).toFixed(min < 600 ? 1 : 0).replace(".", ",").replace(",0", "")} h`);
  const dias = e.creado ? Math.floor((Date.now() - e.creado) / 864e5) : 0;
  if (dias >= 90) out.push(`Lleva ${dias >= 365 ? `${Math.floor(dias / 365)} año${dias >= 730 ? "s" : ""}` : `${Math.floor(dias / 30)} meses`} esperando`);
  else if ((e.media?.averageScore || 0) >= 80) out.push(`Un ${(e.media.averageScore / 10).toFixed(1).replace(".", ",")} en AniList`);
  return out.slice(0, 2);
}
