// ZONA +18 艶 (0.9.8) — los datos. La vista está en vistas/zona.js.
//
// Es un archivo aparte, en sus propias tablas (adulto_entradas,
// adulto_permisos, adulto_ajustes), para que nada de aquí se cuele en el
// perfil, Gente, la actividad, el ranking, el enlace público, las estadísticas
// normales ni el Gacha: todo eso lee `entradas` y no sabe que esto existe.
//
// Solo la tiene quien el admin habilite (tabla `funciones`, kiroku_funcion), y
// lo impone la base de datos: sin la función no se lee ni se escribe nada de la
// zona. Por defecto la ve solo su dueño; él elige a quién dejar pasar, uno a
// uno, y el elegido también tiene que tener la zona (kiroku_zona_lee).
//
// Sin la migración 2026-12-14-zona-adulta.sql las tablas no existen: `hay()`
// da false y la web la esconde.
//
// Nada de la zona se guarda en el navegador (ni búsquedas ni fichas): podría
// verlo quien use el mismo ordenador.
import { sb, traduce } from "./nube.js";
import { saneaMedia } from "./sanea.js";

let con = true;          // la base de datos tiene la zona (la migración)
let mia = null;          // null = sin leer; true/false = tengo la función
const oyentes = new Set();
const sinTabla = (e) => ["PGRST205", "PGRST202", "42P01"].includes(e?.code) || /Could not find the (table|function)/.test(e?.message || "");
const falla = (error) => { if (sinTabla(error)) { con = false; return true; } return false; };
const PERFIL = "id, alias, nombre, avatar_url";

export const hay = () => con;
export const tengo = () => con && mia === true;
export const alCambiar = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };

// ¿Me ha dado el admin la zona? Se lee al arrancar y al volver a la pestaña
export async function lee(yo) {
  if (!con || !yo) return false;
  const { data, error } = await sb.from("funciones").select("funcion").eq("usuario", yo);
  if (error) { if (!falla(error)) console.warn("zona:", error.message); mia = false; }
  else mia = data.some((f) => f.funcion === "adulto");
  oyentes.forEach((f) => f(mia));
  return mia;
}

// ── El archivo de la zona ────────────────────────────────────────────────
const COLS = "id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, creado, editado";
const deFila = (f) => ({ ...f, nota: f.nota == null ? null : +f.nota, media: saneaMedia(f.media) });

export async function entradasDe(usuario) {
  const out = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from("adulto_entradas").select(COLS).eq("usuario", usuario).order("creado").range(desde, desde + 999);
    if (error) { falla(error); throw traduce(error); }
    out.push(...data.map(deFila));
    if (data.length < 1000) return out;
  }
}

// Guarda una fila tuya (nueva o cambiada) y la devuelve como quedó
export async function guarda(fila) {
  const { usuario, creado, editado, ...resto } = fila;
  if (!resto.id) resto.id = crypto.randomUUID();
  const { data, error } = await sb.from("adulto_entradas").upsert(resto, { onConflict: "id" }).select(COLS);
  if (error) throw traduce(error);
  return deFila(data[0]);
}
export async function borra(id) {
  const { error } = await sb.from("adulto_entradas").delete().eq("id", id);
  if (error) throw traduce(error);
}

// ¿Te deja pasar `dueno` a su zona? (kiroku_zona_lee: solo responde por ti)
export async function puedeVer(dueno) {
  const { data, error } = await sb.rpc("kiroku_zona_lee", { dueno });
  if (error) { falla(error); throw traduce(error); }
  return data === true;
}

// ── Ajustes: edad confirmada (una vez por cuenta) y velo de las portadas ──
export async function ajustes(yo) {
  const { data, error } = await sb.from("adulto_ajustes").select("usuario, edad, velo").eq("usuario", yo).maybeSingle();
  if (error) { falla(error); throw traduce(error); }
  return data || { usuario: yo, edad: null, velo: true };
}
export async function ponAjustes(yo, cambios) {
  const { data, error } = await sb.from("adulto_ajustes").upsert({ usuario: yo, ...cambios }, { onConflict: "usuario" }).select("usuario, edad, velo");
  if (error) throw traduce(error);
  return data[0];
}

// ── Quién la ve ───────────────────────────────────────────────────────────
async function perfiles(ids) {
  if (!ids.length) return new Map();
  const { data, error } = await sb.from("perfiles").select(PERFIL).in("id", ids);
  if (error) throw traduce(error);
  return new Map(data.map((p) => [p.id, p]));
}
// A quién dejas pasar tú ({ perfil, creado }) y quién te deja pasar a ti
export async function permisos(yo) {
  const pide = (col) => sb.from("adulto_permisos").select("dueno, invitado, creado").eq(col, yo).order("creado");
  const [x, y] = await Promise.all([pide("dueno"), pide("invitado")]);
  const error = x.error || y.error;
  if (error) { falla(error); throw traduce(error); }
  const data = [...x.data, ...y.data];
  const mapa = await perfiles([...new Set(data.map((x) => (x.dueno === yo ? x.invitado : x.dueno)))]);
  const de = (id) => mapa.get(id) || { id, alias: "?", nombre: "Alguien", avatar_url: null };
  return {
    doy: data.filter((x) => x.dueno === yo).map((x) => ({ perfil: de(x.invitado), creado: x.creado })),
    tengo: data.filter((x) => x.invitado === yo).map((x) => ({ perfil: de(x.dueno), creado: x.creado })),
  };
}
export async function dejaPasar(invitado) {
  const { error } = await sb.from("adulto_permisos").insert({ invitado });
  if (error) {
    if (error.code === "23505" || /duplicate key/.test(error.message)) return;
    if (/kiroku_zona_tope/.test(error.message)) throw new Error("Como mucho 50 personas.");
    throw traduce(error);
  }
}
// Quitar a alguien de los tuyos, o irte tú de la zona de otro
export async function quitaPase(dueno, invitado) {
  const { error } = await sb.from("adulto_permisos").delete().eq("dueno", dueno).eq("invitado", invitado);
  if (error) throw traduce(error);
}

// ── Admin ────────────────────────────────────────────────────────────────
// Quién tiene cada función (el admin ve las de todos): Map usuario → Set
export async function funcionesDeTodos() {
  if (!con) return null;
  const { data, error } = await sb.from("funciones").select("usuario, funcion");
  if (error) { if (falla(error)) return null; throw traduce(error); }
  const m = new Map();
  for (const f of data) { if (!m.has(f.usuario)) m.set(f.usuario, new Set()); m.get(f.usuario).add(f.funcion); }
  return m;
}
export async function ponFuncion(usuario, activa, funcion = "adulto") {
  const { error } = await sb.rpc("kiroku_funcion", { p_usuario: usuario, p_funcion: funcion, p_activa: activa });
  if (error) throw traduce(error);
}
