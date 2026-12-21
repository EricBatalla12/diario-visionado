// Las fichas (`media`) que llegan de la base de datos las escribió el
// navegador de alguien: con la clave pública y su sesión, un operador puede
// guardar en su archivo lo que quiera, no solo lo que da AniList. Antes de
// pintar una ficha ajena (o importada de un JSON) se queda en su forma
// esperada: enlaces e imágenes solo de AniList, textos que sean textos y
// números que sean números. Así no se cuelan enlaces `javascript:`, imágenes
// que rastreen a quien mira ni fichas rotas que tumben la vista.
//
// Aquí también van las comparaciones de fichas (ver `mismaFicha`).

const texto = (v, max = 300) => typeof v === "string" && v ? v.slice(0, max) : null;
const numero = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
const palabra = (v) => typeof v === "string" && /^[A-Z_]{1,24}$/.test(v) ? v : null;
const imagen = (v) => typeof v === "string" && /^https:\/\/s\d+\.anilist\.co\/[^\s"'()<>\\]+$/.test(v) ? v : null;
const enlace = (v) => typeof v === "string" && /^https:\/\/anilist\.co\/[^\s"'<>\\]*$/.test(v) ? v : null;
const color = (v) => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null;
const fecha = (v) => v && typeof v === "object" ? { year: numero(v.year), month: numero(v.month), day: numero(v.day) } : null;

// Cómo se limpia cada campo. Un campo que no esté aquí se descarta; uno que
// no venga no se inventa (hay código que distingue «no está» de null).
const CAMPOS = {
  id: numero, idMal: numero, type: palabra, format: palabra, status: palabra, season: palabra,
  episodes: numero, duration: numero, chapters: numero, seasonYear: numero, averageScore: numero, popularity: numero,
  countryOfOrigin: (v) => typeof v === "string" && /^[A-Z]{2}$/.test(v) ? v : null,
  genres: (v) => Array.isArray(v) ? v.filter((g) => typeof g === "string").slice(0, 20).map((g) => g.slice(0, 40)) : [],
  bannerImage: imagen, siteUrl: enlace,
  studio: (v) => texto(v, 80),
  endDate: fecha,
  nextAiringEpisode: (v) => v && numero(v.airingAt) && numero(v.episode) != null ? { airingAt: v.airingAt, episode: v.episode } : null,
  coverImage: (v) => {
    if (!v || typeof v !== "object") return null;
    const r = { extraLarge: imagen(v.extraLarge), large: imagen(v.large), color: color(v.color) };
    return r.extraLarge || r.large ? r : null;
  },
  // La saga la calcula KIROKU: { id, n, de, t }, o null si es un título suelto
  // Desde la 1.0, también `p` (canon «c», especial «e» o alternativa «a») y `a` (la suya, si es alternativa)
  saga: (v) => {
    if (!(v && numero(v.id) && numero(v.de))) return null;
    const o = { id: v.id, n: numero(v.n) || 1, de: v.de, t: texto(v.t, 200) || "" };
    if (["c", "e", "a"].includes(v.p)) o.p = v.p;
    if (o.p === "a" && numero(v.a)) o.a = v.a;
    return o;
  },
};

export function saneaMedia(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const t = m.title && typeof m.title === "object" ? m.title : {};
  const out = { title: { romaji: texto(t.romaji), english: texto(t.english), native: texto(t.native) } };
  for (const k of Object.keys(CAMPOS)) if (k in m) out[k] = CAMPOS[k](m[k]);
  return out;
}

export const imagenFiable = imagen;

// ── Comparar fichas ──────────────────────────────────────────────────────
// Postgres guarda jsonb con las claves en su propio orden, así que comparar
// los textos JSON daba «distinta» siempre: cada refresco reescribía el archivo
// entero. Se compara el contenido, sin importar el orden.
export function igual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return (a ?? null) === (b ?? null);
  if (typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  const claves = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of claves) if (!igual(a[k], b[k])) return false;
  return true;
}

// ¿La ficha nueva dice algo distinto de la guardada? La popularidad baila
// todos los días en todos los títulos: un cambio menor del 5 % no cuenta.
export function mismaFicha(nueva, vieja) {
  if (!nueva || !vieja) return nueva === vieja;
  const a = nueva.popularity, b = vieja.popularity;
  const pop = a === b || (a && b && Math.abs(a - b) / b < 0.05);
  // Que aparezca un campo que la guardada no tenía (aunque sea null) sí cuenta:
  // si no, lo que se añade a la ficha no llegaría a guardarse nunca
  if (Object.keys(nueva).some((k) => !(k in vieja))) return false;
  return pop && igual({ ...nueva, popularity: 0 }, { ...vieja, popularity: 0 });
}

// ── Filas antes de guardar ───────────────────────────────────────────────
// Los límites de esquema.sql. Una sola fila fuera de ellos hacía fallar el
// lote entero, y la cola la reintentaba sin fin: nada más se guardaba.
export const entero = (v, min, max) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
export const enRango = (v, min, max) => { const n = Math.trunc(Number(v)); return v != null && Number.isFinite(n) && n >= min && n <= max ? n : null; };
