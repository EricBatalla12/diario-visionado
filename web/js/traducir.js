// Sinopsis en español (1.0, W). AniList la da en inglés. Eric (18-12): «que por
// defecto esté todo en español y haya una opción de idioma en los tres puntitos»:
// en español sale sola donde se puede (`idioma()`, menú ⋮ → Sinopsis).
// · Donde el navegador traduce en el propio dispositivo (la API Translator de
//   Chrome, sin mandar nada fuera), se traduce ahí y se guarda 30 días.
// · Donde no, un enlace al traductor de Google con el texto (la sinopsis es
//   pública: no lleva nada tuyo).
// Se traduce por párrafos y se pinta como texto (sin el HTML de AniList).
import { esc } from "./ui.js";
import * as cache from "./cache.js";

const DURA = 30 * 864e5;
// El idioma de las sinopsis, en este navegador: "es" (por defecto) u "orig"
const CLAVE = "kiroku:sinopsis";
export const IDIOMAS = { es: "En español", orig: "Original" };
export const idioma = () => { try { return localStorage.getItem(CLAVE) === "orig" ? "orig" : "es"; } catch { return "es"; } };
export const ponIdioma = (v) => { try { if (v === "orig") localStorage.setItem(CLAVE, "orig"); else localStorage.removeItem(CLAVE); } catch {} };
// ¿Traduce sin pedir nada? Solo con el modelo ya en el dispositivo: si hay que
// bajarlo, el navegador exige un toque (el botón)
async function listo() {
  if (!("Translator" in self)) return false;
  try { return await self.Translator.availability({ sourceLanguage: "en", targetLanguage: "es" }) === "available"; } catch { return false; }
}
let traductor = null;   // la promesa del traductor de Chrome (se crea una vez)
async function nativo() {
  if (!("Translator" in self)) return null;
  try {
    const a = await self.Translator.availability({ sourceLanguage: "en", targetLanguage: "es" });
    if (a === "unavailable") return null;
    traductor ??= self.Translator.create({ sourceLanguage: "en", targetLanguage: "es" }).catch(() => { traductor = null; return null; });
    return await traductor;
  } catch { return null; }
}
export const puedeAqui = () => "Translator" in self;

// El texto llano de una sinopsis en HTML, con sus párrafos
export function llano(html) {
  const d = document.createElement("div");
  d.innerHTML = String(html || "").replace(/<br\s*\/?>/gi, "\n");
  return d.textContent.split(/\n+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}
export const enlaceGoogle = (texto) => `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(texto.slice(0, 4500))}`;

// Traduce (o lee de la caché). null si este navegador no sabe.
export async function traduce(id, texto) {
  const clave = `tr:${id}`, ya = cache.lee(clave, { dura: DURA });
  if (ya?.de === texto.length) return ya.es;
  const t = await nativo();
  if (!t) return null;
  const partes = [];
  for (const p of texto.split("\n")) partes.push(await t.translate(p));
  const es = partes.join("\n");
  cache.guarda(clave, { de: texto.length, es }, { max: 40 });
  return es;
}

// El botón junto a una sinopsis: `caja` es donde está el texto; `id`, el del título
export function boton(id, texto) {
  if (!texto) return "";
  return puedeAqui()
    ? `<button class="tr-boton" data-traduce="${id}" title="Traducir al español en tu dispositivo">文A Traducir</button>`
    : `<a class="tr-boton" href="${esc(enlaceGoogle(texto))}" target="_blank" rel="noopener noreferrer" title="Abrir en el traductor de Google">文A Traducir ↗</a>`;
}
// Conecta el botón: traduce y cambia el texto de `caja`; pulsar otra vez vuelve al
// inglés. Con el idioma en español, se traduce sola si ya estaba traducida en este
// navegador o si el traductor no tiene que bajar nada.
export function conecta(raiz, caja, id, texto) {
  const b = raiz.querySelector(`[data-traduce="${id}"]`);
  if (!b || !caja) return;
  const original = caja.innerHTML;
  const pinta = (es) => {
    caja.innerHTML = es.split("\n").map((x) => `<p>${esc(x)}</p>`).join("") + `<p class="tr-nota">Traducción automática.</p>`;
    b.dataset.en = "es"; b.textContent = "Ver en inglés";
  };
  const hazlo = async () => {
    b.disabled = true; b.textContent = "Traduciendo…";
    let es = null;
    try { es = await traduce(id, texto); } catch {}
    b.disabled = false;
    if (!caja.isConnected) return;
    if (es == null) {   // el navegador dice que sí pero no lo tiene: el enlace
      b.outerHTML = `<a class="tr-boton" href="${esc(enlaceGoogle(texto))}" target="_blank" rel="noopener noreferrer">文A Traducir ↗</a>`;
      return;
    }
    pinta(es);
  };
  b.addEventListener("click", () => {
    if (b.dataset.en === "es") { caja.innerHTML = original; b.dataset.en = ""; b.textContent = "文A Traducir"; return; }
    hazlo();
  });
  if (idioma() !== "es") return;
  const ya = cache.lee(`tr:${id}`, { dura: DURA });
  if (ya?.de === texto.length) { pinta(ya.es); return; }
  listo().then((si) => { if (si && caja.isConnected && b.isConnected && b.dataset.en !== "es") hazlo(); });
}
