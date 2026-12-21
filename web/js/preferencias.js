// Preferencias (1.0, H): lo que solo cambia cómo ves KIROKU tú, guardado en tu
// cuenta (tabla `preferencias`, que solo lees y escribes tú) para que valga en
// todos tus dispositivos. Hoy, los géneros que no quieres ver: salen de Explorar,
// «Esta temporada» y la mezcla; no del Gacha (los pozos son fijos y es un juego)
// ni de tu archivo.
// Mientras llega de la base de datos se usa la copia de este navegador; sin la
// migración (2026-12-26-preferencias.sql), solo esa copia.
import { sb } from "./nube.js";
import { GENEROS_ES } from "./ui.js";

let yo = null, fuera = [], hayTabla = true;
const oyentes = new Set();
const clave = () => `kiroku:generos-fuera:${yo || "anon"}`;
const limpia = (l) => [...new Set((Array.isArray(l) ? l : []).filter((g) => typeof g === "string" && GENEROS_ES[g]))].sort().slice(0, 30);
const sinTabla = (e) => ["PGRST205", "42P01"].includes(e?.code) || /Could not find the table|does not exist/.test(e?.message || "");
const avisa = () => oyentes.forEach((f) => { try { f(fuera); } catch {} });

export const generosFuera = () => fuera;
export const hayPreferencias = () => hayTabla;
export function alCambiar(f) { oyentes.add(f); return () => oyentes.delete(f); }
// ¿Lo esconden tus géneros? (para filtrar en la web lo que AniList no filtra)
export const escondido = (m) => fuera.length > 0 && (m?.genres || []).some((g) => fuera.includes(g));

export async function carga(id) {
  yo = id;
  try { fuera = limpia(JSON.parse(localStorage.getItem(clave()) || "[]")); } catch { fuera = []; }
  avisa();
  const { data, error } = await sb.from("preferencias").select("generos_fuera").eq("usuario", id).maybeSingle();
  if (error) { if (sinTabla(error)) hayTabla = false; return fuera; }
  // Sin fila aún: si este navegador tenía algo (de antes de la migración), se sube
  if (!data) { if (fuera.length) await guarda().catch(() => {}); return fuera; }
  const nube = limpia(data.generos_fuera);
  if (nube.join() !== fuera.join()) {
    fuera = nube;
    try { localStorage.setItem(clave(), JSON.stringify(fuera)); } catch {}
    avisa();
  }
  return fuera;
}

async function guarda() {
  if (!hayTabla || !yo) return;
  const { error } = await sb.from("preferencias").upsert({ usuario: yo, generos_fuera: fuera, actualizado: new Date().toISOString() }, { onConflict: "usuario" });
  if (error) { if (sinTabla(error)) { hayTabla = false; return; } throw new Error(error.message); }
}

export async function ponGenerosFuera(lista) {
  fuera = limpia(lista);
  try { localStorage.setItem(clave(), JSON.stringify(fuera)); } catch {}
  avisa();
  await guarda();
}
