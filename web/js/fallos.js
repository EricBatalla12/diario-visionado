// Errores de la web (1.0.3): cuando algo se rompe en el navegador de alguien, se
// apunta en la base de datos para que lo vea el admin (Admin → Errores) sin que
// se lo tengan que contar. Va sin decir de quién: el mensaje, el archivo y la
// línea, la pantalla, la versión y el tipo de navegador. Nada de títulos, alias ni
// direcciones enteras.
//
// Lo que no es un fallo de KIROKU no se manda: la red, una extensión del navegador,
// una transición saltada… Como mucho 5 distintos por visita.
import { mandaFallo } from "./nube.js";

const RUIDO = /ResizeObserver|^Script error|AbortError|aborted|Failed to fetch|NetworkError|Load failed|network connection|dynamically imported module|Importing a module script|Transition was (skipped|aborted)|QuotaExceeded|Lock broken|play\(\) request/i;
const vistos = new Set(), cola = [];
let version = null;

// Fuera correos, identificadores, direcciones, @alias y números largos (un id de AniList)
export const limpia = (t) => String(t ?? "").split("\n")[0]
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(correo)").replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, "(id)")
  .replace(/(?:https?|blob|data):[^\s"')]+/g, "(dirección)").replace(/@[a-z0-9_]{3,20}/gi, "@…").replace(/#\/[^\s"')]+/g, "#/…").replace(/\d{4,}/g, "N").trim().slice(0, 300);

// La primera línea nuestra de la pila: «archivo.js:361». Sin ninguna, no es de KIROKU
export function sitio(pila, archivo, linea) {
  for (const l of [...String(pila || "").split("\n"), archivo ? `${archivo}:${linea || 0}:0` : ""]) {
    const m = /(https?:\/\/[^\s()]+?)(?:\?[^\s():]*)?:(\d+):\d+/.exec(l);
    if (m && m[1].startsWith(location.origin + "/")) return `${m[1].slice(location.origin.length + 1).replace(/^js\//, "") || "index.html"}:${m[2]}`.slice(0, 120);
  }
  return null;
}
const navegador = () => {
  const u = navigator.userAgent;
  const n = /Firefox|FxiOS/.test(u) ? "Firefox" : /Edg/.test(u) ? "Edge" : /OPR/.test(u) ? "Opera" : /SamsungBrowser/.test(u) ? "Samsung" : /Chrome|CriOS/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "Otro";
  return `${n} · ${/iPhone|iPad/.test(u) ? "iOS" : /Android/.test(u) ? "Android" : "ordenador"}`;
};
// Solo la pantalla: «#/@kai/perfil» → «perfil»
const vista = () => (location.hash.replace(/^#\/(@[^/]+\/?)?/, "").split("/")[0] || "hoy").replace(/[^a-z]/gi, "").slice(0, 40);

function apunta(err, archivo, linea) {
  const mensaje = limpia(err?.message ? `${err.name && err.name !== "Error" ? err.name + ": " : ""}${err.message}` : err);
  if (!mensaje || RUIDO.test(mensaje) || err?.name === "AbortError" || navigator.onLine === false) return;
  const donde = sitio(err?.stack, archivo, linea);
  if (!donde) return;
  const k = mensaje + "|" + donde;
  if (vistos.has(k) || vistos.size >= 5) return;
  vistos.add(k);
  cola.push({ mensaje, donde, vista: vista(), navegador: navegador() });
  if (version != null) manda();
}
// En local, solo en la página de pruebas: lo que se rompe programando no cuenta
if (!/^(localhost|127\.|\[::1\])/.test(location.hostname) || location.pathname.startsWith("/_prueba/")) {
  addEventListener("error", (ev) => { if (ev.error || ev.message) apunta(ev.error || ev.message, ev.filename, ev.lineno); });
  addEventListener("unhandledrejection", (ev) => apunta(ev.reason));
}

async function manda() {
  while (cola.length) { const f = cola.shift(); try { await mandaFallo({ ...f, version }); } catch { return; } }
}
// Al entrar (hace falta cuenta): lo que haya fallado hasta entonces
export function arranca(v) { version = String(v || ""); manda(); }
