// 1.0 (Z): lo que cuentan los logros de lo nuevo y que no sale del archivo: tu
// primera nota por episodio, tu primera reacción y tu mejor racha de semanas en
// el diario. Se apunta en este navegador al hacerlo (o al leer tu diario); en
// cuanto el logro se guarda en la base de datos (tabla `logros`), vale en todos.
const clave = (u) => `kiroku:hitos:${u}`;
let yo = null;

export const empieza = (u) => { yo = u; };
export function de(u = yo) {
  if (!u) return {};
  try { return JSON.parse(localStorage.getItem(clave(u)) || "{}") || {}; } catch { return {}; }
}
// Sube un contador (nunca lo baja) y avisa para recalcular los logros
export function marca(k, v = 1, u = yo) {
  if (!u) return;
  const h = de(u);
  if ((h[k] || 0) >= v) return;
  h[k] = v;
  try { localStorage.setItem(clave(u), JSON.stringify(h)); } catch {}
  dispatchEvent(new Event("kiroku:hitos"));
}
