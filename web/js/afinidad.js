// Cuánto coinciden dos archivos. Lo usan Operadores y Comparar.

// Con al menos 3 títulos puntuados por los dos, 100 % menos 10 puntos por
// cada punto de diferencia media.
export function afinidad(mias, suyas) {
  const mis = new Map(mias.filter((e) => e.mediaId && e.nota != null).map((e) => [e.mediaId, e.nota]));
  const comunes = suyas.filter((e) => e.mediaId && e.nota != null && mis.has(e.mediaId));
  const tengo = new Set(mias.map((e) => e.mediaId).filter(Boolean));
  const enComun = new Set(suyas.filter((e) => e.mediaId && tengo.has(e.mediaId)).map((e) => e.mediaId)).size;
  if (comunes.length < 3) return { pct: null, n: comunes.length, enComun };
  const dif = comunes.reduce((a, e) => a + Math.abs(e.nota - mis.get(e.mediaId)), 0) / comunes.length;
  return { pct: Math.max(0, Math.round(100 - dif * 10)), n: comunes.length, enComun };
}
