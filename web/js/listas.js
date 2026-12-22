// Listas propias («para ver con amigos», «top Ghibli»…): los datos. Cada lista
// es una fila en la base de datos con sus títulos dentro, en una forma
// reducida: { id, t: título, c: portada, k: color, y: año, f: formato, p: país, n: apunte }.
import { listasDe, creaLista, cambiaLista, borraLista, hayFase2 } from "./nube.js";
import { yoMismo } from "./almacen.js";
import { imagenFiable } from "./sanea.js";
import { tituloApi } from "./ui.js";

export const MAX_ITEMS = 100;
export const VE = { yo: { nombre: "Solo yo", ic: "⚿" }, operadores: { nombre: "Gente con sesión", ic: "◉" }, enlace: { nombre: "Enlace público", ic: "↗" } };

const texto = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
// Los títulos llegan de otro operador: se limpian antes de pintarlos
export function saneaItems(l) {
  if (!Array.isArray(l)) return [];
  const vistos = new Set();
  return l.filter((x) => x && Number.isInteger(x.id) && x.id > 0 && !vistos.has(x.id) && vistos.add(x.id)).slice(0, MAX_ITEMS).map((x) => ({
    id: x.id, t: texto(x.t, 200) || "Sin título", c: imagenFiable(x.c), k: /^#[0-9a-f]{3,8}$/i.test(x.k || "") ? x.k : null,
    y: Number.isInteger(x.y) ? x.y : null, f: /^[A-Z_]{1,24}$/.test(x.f || "") ? x.f : null, p: /^[A-Z]{2}$/.test(x.p || "") ? x.p : null, m: x.m === 1 ? 1 : 0, n: texto(x.n, 140),
  }));
}
const sanea = (l) => ({ ...l, nombre: texto(l.nombre, 60) || "Lista", descripcion: texto(l.descripcion, 280), items: saneaItems(l.items) });

export const aItem = (m, titulo) => ({ id: m.id, t: titulo || tituloApi(m), c: m.coverImage?.large || null, k: m.coverImage?.color || null, y: m.seasonYear || null, f: m.format || null, p: m.countryOfOrigin || null, m: m.type === "MANGA" ? 1 : 0, n: "" });
// La forma que esperan cartel(), formato() y la ficha previa
export const aMedia = (x) => ({ id: x.id, type: x.m ? "MANGA" : "ANIME", format: x.f, seasonYear: x.y, countryOfOrigin: x.p, title: { romaji: x.t, english: null, native: null }, coverImage: x.c ? { large: x.c, extraLarge: x.c, color: x.k } : null });

let mias = null;       // las propias, leídas una vez y al día con cada cambio
const ajenas = new Map();   // usuario → { t, listas }
export const hay = hayFase2;
export const enMemoria = () => mias;

export async function propias(forzar = false) {
  if (!mias || forzar) mias = (await listasDe(yoMismo().id)).map(sanea);
  return mias;
}
export async function deUsuario(id) {
  if (id === yoMismo().id) return propias();
  const x = ajenas.get(id);
  if (x && Date.now() - x.t < 60000) return x.listas;
  const l = (await listasDe(id)).map(sanea);
  ajenas.set(id, { t: Date.now(), listas: l });
  return l;
}

const pon = (l) => { const i = mias.findIndex((x) => x.id === l.id); if (i < 0) mias.unshift(l); else mias[i] = l; return l; };
export async function crea(datos) { await propias(); return pon(sanea(await creaLista(datos))); }
export async function cambia(id, cambios) { await propias(); return pon(sanea(await cambiaLista(id, cambios))); }
export async function borra(id) { await borraLista(id); mias = mias.filter((x) => x.id !== id); }
export const nueva = (l) => ({ nombre: l.nombre, descripcion: l.descripcion, numerada: l.numerada, ve: l.ve, items: l.items });

// Añadir o quitar un título. `true` si queda dentro
export async function alterna(id, item) {
  const l = (await propias()).find((x) => x.id === id);
  if (!l) throw new Error("Esa lista ya no existe.");
  const dentro = l.items.some((x) => x.id === item.id);
  if (!dentro && l.items.length >= MAX_ITEMS) throw new Error(`Una lista admite hasta ${MAX_ITEMS} títulos.`);
  await cambia(id, { items: dentro ? l.items.filter((x) => x.id !== item.id) : [...l.items, item] });
  return !dentro;
}
