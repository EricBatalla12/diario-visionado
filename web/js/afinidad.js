// Cuánto coinciden dos archivos. Lo usan Operadores y Comparar.
//
// 0.9.4 (D1): antes era «100 % menos 10 puntos por cada punto de diferencia
// media». Como casi todos puntuamos entre 7 y 9, salía casi siempre entre el
// 86 y el 98 %: medido con la semilla, dos personas que puntúan al azar daban
// un 90 % y dos que puntúan al revés, un 87 %.
//
// Ahora es la correlación de las notas de los títulos que habéis puntuado los
// dos: mide si os gustan MÁS las mismas cosas, aunque uno puntúe todo más alto
// o más bajo. 100 % = mismo orden de preferencias; 50 % = ni fu ni fa (o no
// hay forma de saberlo: alguien que pone a todo la misma nota); 0 % = al revés.
// Con pocas notas en común se queda cerca del 50 %: con 3 cuenta un 38 %, con
// 20 un 80 %, con 50 un 91 %. Hacen falta al menos 3.
const PESO = 5;
export function afinidad(mias, suyas) {
  const mis = new Map(mias.filter((e) => e.mediaId && e.nota != null).map((e) => [e.mediaId, +e.nota]));
  const sus = new Map(suyas.filter((e) => e.mediaId && e.nota != null && mis.has(e.mediaId)).map((e) => [e.mediaId, +e.nota]));
  const tengo = new Set(mias.map((e) => e.mediaId).filter(Boolean));
  const enComun = new Set(suyas.filter((e) => e.mediaId && tengo.has(e.mediaId)).map((e) => e.mediaId)).size;
  const n = sus.size;
  if (n < 3) return { pct: null, n, enComun };
  const xs = [...sus.keys()].map((k) => mis.get(k)), ys = [...sus.values()];
  const mx = xs.reduce((a, v) => a + v, 0) / n, my = ys.reduce((a, v) => a + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  return { pct: Math.max(0, Math.min(100, Math.round(50 + 50 * r * n / (n + PESO)))), n, enComun };
}
