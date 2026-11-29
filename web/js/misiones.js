// Misiones semanales: tres por semana, las mismas para todos, a cambio de
// tickets del Gacha. Al entrar por primera vez en la semana se guardan en la
// base de datos las cifras de partida; cada misión cuenta lo que hayan subido
// desde ahí (por eso se puede deshacer, editar o cambiar de dispositivo). Se
// cobran solas al cumplirlas.
import { propias, coleccionPropia, aplicaGacha, sinRed } from "./almacen.js";
import { misionesDe, cobraMision } from "./nube.js";
import { episodios, capitulos, generosDe } from "./stats.js";
import { semana } from "./gacha.js";
import { aviso } from "./ui.js";

export const TICKETS_MISION = 2;
const terminado = (e) => e.estado === "visto" || e.estado === "revisto";
const con = (...gs) => (e) => terminado(e) && generosDe(e).some((g) => gs.includes(g));
const lunesDe = (s) => new Date(2024, 0, 1 + s * 7).getTime();

// `cuenta(lista, semana)` → cifra de la que se mide cuánto sube. Al añadir una
// hay que añadirla también en kiroku_mision_cobra (esquema.sql).
const cuantos = (fn) => (l, s) => l.reduce((a, e) => a + (fn(e, s) ? 1 : 0), 0);
export const MISIONES = {
  episodios:   { jp: "走", nombre: "Ve 12 episodios",            meta: 12, cuenta: (l) => l.reduce((a, e) => a + episodios(e), 0) },
  capitulos:   { jp: "読", nombre: "Lee 20 capítulos",           meta: 20, cuenta: (l) => l.reduce((a, e) => a + capitulos(e), 0) },
  terminados:  { jp: "完", nombre: "Termina 2 títulos",          meta: 2, cuenta: cuantos(terminado) },
  corto:       { jp: "短", nombre: "Termina algo de 13 episodios o menos", meta: 1, cuenta: cuantos((e) => terminado(e) && e.tipo === "anime" && e.media?.episodes <= 13) },
  peli:        { jp: "映", nombre: "Termina una película",       meta: 1, cuenta: cuantos((e) => terminado(e) && e.tipo === "peli") },
  antiguo:     { jp: "古", nombre: "Termina algo de antes de 2000", meta: 1, cuenta: cuantos((e) => terminado(e) && e.media?.seasonYear && e.media.seasonYear < 2000) },
  reciente:    { jp: "新", nombre: "Termina algo de este año",   meta: 1, cuenta: cuantos((e, s) => terminado(e) && e.media?.seasonYear === new Date(lunesDe(s)).getFullYear()) },
  olvidado:    { jp: "埋", nombre: "Termina algo que apuntaste hace más de medio año", meta: 1, cuenta: cuantos((e, s) => terminado(e) && e.creado && e.creado < lunesDe(s) - 182 * 864e5) },
  accion:      { jp: "闘", nombre: "Termina algo de acción",     meta: 1, cuenta: cuantos(con("Action")) },
  comedia:     { jp: "笑", nombre: "Termina una comedia",        meta: 1, cuenta: cuantos(con("Comedy")) },
  drama:       { jp: "涙", nombre: "Termina un drama",           meta: 1, cuenta: cuantos(con("Drama")) },
  fantasia:    { jp: "幻", nombre: "Termina algo de fantasía",   meta: 1, cuenta: cuantos(con("Fantasy")) },
  misterio:    { jp: "謎", nombre: "Termina un misterio o un thriller", meta: 1, cuenta: cuantos(con("Mystery", "Thriller", "Psychological")) },
  notas:       { jp: "点", nombre: "Pon 5 notas",                meta: 5, cuenta: cuantos((e) => e.nota != null && e.estado !== "pendiente") },
  comentarios: { jp: "筆", nombre: "Escribe 3 comentarios",      meta: 3, cuenta: cuantos((e) => e.estado !== "pendiente" && e.comentario?.trim()) },
  cartas:      { jp: "札", nombre: "Invoca 10 cartas",           meta: 10, cuenta: () => coleccionPropia().cartas.reduce((a, c) => a + c.veces, 0) },
};
// Una de cada grupo, rotando (4 y 9 no comparten divisores: salen todas)
const GRUPOS = [["episodios", "terminados", "corto", "capitulos"], ["peli", "drama", "antiguo", "comedia", "olvidado", "accion", "reciente", "fantasia", "misterio"], ["notas", "cartas", "comentarios"]];
export function deLaSemana(s = semana(), lista = propias()) {
  const l = [GRUPOS[0][s % 4], GRUPOS[1][(s * 4) % 9], GRUPOS[2][s % 3]];
  // Quien no lee manga no puede cumplir la de capítulos
  return l.map((id) => id === "capitulos" && !lista.some((e) => e.tipo === "manga") ? "episodios" : id);
}

let estado = null;        // { semana, base, cobradas }, o null si no hay
const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());

// Solo las de esta semana (y las dos que se cambian según leas manga o no)
const cifras = (s) => { const l = propias(); return Object.fromEntries([...new Set([...deLaSemana(s, l), "episodios", "capitulos"])].map((k) => [k, MISIONES[k].cuenta(l, s)])); };

// Al arrancar (antes de que cambies nada) y al cambiar de semana
let pidiendo = false;
export async function arranca() {
  const s = semana();
  if (pidiendo || sinRed() || !coleccionPropia().listo || estado?.semana === s) return;
  pidiendo = true;
  try {
    const r = await misionesDe(s, cifras(s));
    estado = { semana: s, base: r.base || {}, cobradas: r.cobradas || [] };
    avisa();
    revisa();
  } catch { estado = null; /* sin la migración o sin red: no hay misiones */ }
  finally { pidiendo = false; }
}

// [{ id, jp, nombre, meta, hecho, cobrada }], o null
export function lista() {
  if (!estado) return null;
  const l = propias();
  return deLaSemana(estado.semana, l).map((id) => {
    const m = MISIONES[id], cobrada = estado.cobradas.includes(id);
    return { id, jp: m.jp, nombre: m.nombre, meta: m.meta, cobrada, hecho: cobrada ? m.meta : Math.max(0, Math.min(m.meta, m.cuenta(l, estado.semana) - (estado.base[id] ?? 0))) };
  });
}

// Tras cada cambio: si se ha cumplido alguna, se cobra (con una pausa, para
// que un cambio deshecho al momento no cuente)
let t = null, cobrando = false;
export function revisa() {
  if (!estado) return;
  clearTimeout(t);
  t = setTimeout(cobra, 4000);
}
async function cobra() {
  if (estado && estado.semana !== semana()) { estado = null; return arranca(); }
  if (cobrando || sinRed()) return;
  cobrando = true;
  try {
    for (const m of lista() || []) {
      if (m.cobrada || m.hecho < m.meta) continue;
      const r = await cobraMision(estado.semana, m.id);
      estado.cobradas = r.misiones.cobradas;
      aviso(`Misión cumplida: ${m.jp} ${m.nombre}. +${TICKETS_MISION} tickets`, { tipo: "logro", accion: "Gacha", alPulsar: () => { location.hash = "#/gacha"; } });
      aplicaGacha({ gacha: r.gacha });
      avisa();
    }
  } catch (err) {
    // Cobrada desde otro dispositivo: se vuelve a leer en la próxima entrada
    if (/kiroku_mision_cobrada/.test(err.message) && estado) { const s = estado.semana; estado = null; await misionesDe(s, {}).then((r) => { estado = { semana: s, base: r.base || {}, cobradas: r.cobradas || [] }; avisa(); }).catch(() => {}); }
  } finally { cobrando = false; }
}
