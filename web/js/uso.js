// Uso de AniList (0.9.5): cuántas peticiones salen de este navegador cada
// día, cuántas fallan (429 o red) y cuántas se ahorran con la caché. Solo
// números: ni qué se busca ni qué títulos. Lo ve el admin (#/admin) para saber
// si hace falta la caché compartida (ver «AniList con muchos usuarios» en
// CLAUDE.md).
//
// Se cuenta siempre (también antes de entrar), se guarda en localStorage por
// si se cierra la pestaña y se manda cada 5 minutos, al ocultar la pestaña y
// una vez al día aunque no haya nada (así se sabe quién ha entrado ese día).
// Lo enviado se resta: si el envío falla, se manda la próxima vez.
import { mandaUso } from "./nube.js";

const CLAVE = "kiroku:uso";
const CADA = 5 * 60e3;
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// { dias: { "2026-12-09": { a, f, c } }, ping: "2026-12-09" }
let estado = { dias: {}, ping: null };
try { const x = JSON.parse(localStorage.getItem(CLAVE)); if (x && typeof x.dias === "object") estado = { dias: x.dias, ping: x.ping || null }; } catch {}
const guarda = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch {} };

// `que`: "a" (petición a AniList), "f" (fallo: 429 o red), "c" (de la caché)
let sucio = false;
export function cuenta(que) {
  const d = estado.dias[hoyLocal()] ||= { a: 0, f: 0, c: 0 };
  d[que] = (d[que] || 0) + 1;
  sucio = true;
}
// Lo de memoria a localStorage cada pocos segundos (no en cada petición)
setInterval(() => { if (sucio) { sucio = false; guarda(); } }, 5000);

let version = "", arrancado = false, enviando = false;
export function arranca(v) {
  if (arrancado) return;
  arrancado = true; version = String(v || "").slice(0, 20);
  setTimeout(manda, 20000);
  setInterval(manda, CADA);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") manda(); });
}

export async function manda() {
  if (!arrancado || enviando || navigator.onLine === false) return;
  enviando = true;
  if (sucio) { sucio = false; guarda(); }
  const hoy = hoyLocal();
  try {
    // Los días viejos que se quedaron sin mandar: la base de datos solo admite
    // ayer y hoy (con margen por el huso); lo de antes se tira
    for (const dia of Object.keys(estado.dias).sort()) {
      const x = estado.dias[dia];
      if (dia < hoy && Date.parse(hoy) - Date.parse(dia) > 864e5) { delete estado.dias[dia]; continue; }
      const vacio = !x.a && !x.f && !x.c;
      if (vacio && (dia !== hoy || estado.ping === hoy)) { if (dia !== hoy) delete estado.dias[dia]; continue; }
      const envio = { a: x.a || 0, f: x.f || 0, c: x.c || 0 };
      if (!(await mandaUso(dia, envio.a, envio.f, envio.c, version))) return;   // sin la migración: nada
      // Lo que se haya contado mientras tanto se queda para la próxima
      const ahora = estado.dias[dia] || { a: 0, f: 0, c: 0 };
      estado.dias[dia] = { a: Math.max(0, ahora.a - envio.a), f: Math.max(0, ahora.f - envio.f), c: Math.max(0, ahora.c - envio.c) };
      if (dia < hoy) delete estado.dias[dia];
      if (dia === hoy) estado.ping = hoy;
    }
    // Hoy aún sin nada contado: el aviso de que se ha entrado
    if (estado.ping !== hoy && await mandaUso(hoy, 0, 0, 0, version)) estado.ping = hoy;
    guarda();
  } catch { /* se reintenta en el siguiente */ } finally { enviando = false; }
}
