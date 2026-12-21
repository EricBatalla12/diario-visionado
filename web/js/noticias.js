// 報 — noticias de anime (1.0, J). Las junta el Worker (/api/noticias) de cuatro
// webs; aquí se leen con una sola petición, se guardan 10 min en este navegador
// y se marcan las que hablan de algo de tu archivo («De lo que sigues»: se
// compara por título, así que puede fallar alguna). Primero las de español; las
// de inglés, si las pides.
import { propias } from "./almacen.js";

const CLAVE = "kiroku:noticias", CLAVE_IDIOMA = "kiroku:noticias-idioma", CLAVE_FUENTES = "kiroku:noticias-fuentes", DURA = 10 * 60000;
let memoria = null, enCamino = null;

export const conIngles = () => localStorage.getItem(CLAVE_IDIOMA) === "todas";
export const ponIngles = (si) => { try { localStorage.setItem(CLAVE_IDIOMA, si ? "todas" : "es"); } catch {} };
// 21-12 (Eric: «que puedas seguir a ciertos periódicos»): qué fuentes sigues, en
// este navegador. Sin elegir, las de español (y las de inglés si antes marcaste
// «También en inglés»).
export function fuentesElegidas(d) {
  try { const l = JSON.parse(localStorage.getItem(CLAVE_FUENTES) || "null"); if (Array.isArray(l)) return new Set(l); } catch {}
  return new Set((d?.fuentes || []).filter((f) => f.idioma === "es" || conIngles()).map((f) => f.id));
}
export const ponFuentes = (ids) => { try { localStorage.setItem(CLAVE_FUENTES, JSON.stringify([...ids])); } catch {} };

// null = no hay noticias (sin el Worker, en local, o si fallan todas las fuentes)
export async function carga({ fuerza = false } = {}) {
  const fresca = (d) => d && Date.now() - d.leido < DURA;
  if (!fuerza && fresca(memoria)) return memoria;
  if (!fuerza && !memoria) { try { const d = JSON.parse(localStorage.getItem(CLAVE) || "null"); if (fresca(d)) return (memoria = d); } catch {} }
  enCamino ||= (async () => {
    try {
      const r = await fetch("/api/noticias", { headers: { accept: "application/json" } });
      if (!r.ok || !/json/.test(r.headers.get("content-type") || "")) return memoria;
      const d = await r.json();
      if (!Array.isArray(d?.noticias)) return memoria;
      memoria = { ...d, leido: Date.now() };
      try { localStorage.setItem(CLAVE, JSON.stringify(memoria)); } catch {}
      return memoria;
    } catch { return memoria; }
    finally { enCamino = null; }
  })();
  return enCamino;
}

// ── «De lo que sigues» ──
// Los nombres de lo que tienes (tu título y los de AniList, sin «Season 2»,
// «2nd Season», «Part 2»…; y lo de antes de los dos puntos), en minúsculas y sin
// tildes. Fuera los de menos de 5 letras, que darían falsos («Ao», «K»).
const norm = (t) => ` ${String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9぀-ヿ一-鿿]+/g, " ").trim()} `;
const sinTemporada = (t) => t.replace(/\b(season|temporada|part|parte|cour)\s*\d+\b|\b\d+(st|nd|rd|th)\s+season\b|\bs\d+\b|\b(final season|the final season)\b/g, " ").replace(/\s+/g, " ");
export function nombresDe(lista = propias()) {
  const m = new Map();   // nombre normalizado → tu entrada (título y portada)
  for (const e of lista) {
    const t = e.media?.title || {};
    for (const n of [e.titulo, t.romaji, t.english, t.native]) {
      if (!n) continue;
      for (const v of [n, n.split(/[:：]/)[0]]) {
        const k = norm(sinTemporada(norm(v)));
        if (k.trim().length >= 5 && !m.has(k)) m.set(k, e);
      }
    }
  }
  return m;
}
// De qué títulos tuyos habla (como mucho 2): tus entradas
export function deLoQueSigues(n, nombres) {
  const texto = norm(n.titulo + " " + n.resumen), out = [];
  for (const [k, e] of nombres) if (texto.includes(k) && !out.includes(e)) { out.push(e); if (out.length === 2) break; }
  return out;
}

// Para pintar: las del idioma que toca, con lo que sigues marcado
export function lista(d, { fuentes = fuentesElegidas(d), nombres = nombresDe() } = {}) {
  if (!d) return [];
  const de = Object.fromEntries((d.fuentes || []).map((f) => [f.id, f.nombre]));
  return d.noticias.filter((n) => fuentes.has(n.fuente)).map((n) => ({ ...n, nombreFuente: de[n.fuente] || n.fuente, sigues: deLoQueSigues(n, nombres) }));
}
export function hace(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s)) return "";
  if (s < 3600) return `hace ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  if (s < 7 * 86400) { const d = Math.round(s / 86400); return d === 1 ? "ayer" : `hace ${d} días`; }
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}
