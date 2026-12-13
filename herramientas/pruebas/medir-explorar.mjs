// Medir Explorar (0.9.9, B8: «va lento cuando bajas mucho»). Móvil con la CPU
// 4 veces más lenta: lo que tarda cada «Cargar más» en pintarse y, al bajar
// hasta el fondo con 240 títulos, los fotogramas que pasan de 50 ms.
// Medido el 13-12: «Cargar más» de 78-420 ms (repintaba todo) a 30-150 ms; al
// bajar, ningún fotograma de más de 50 ms ni antes ni después (portadas de 1 px:
// en un móvil de verdad, sin medir). content-visibility se probó y lo empeoraba.
//   node herramientas/pruebas/medir-explorar.mjs
import { abre, dbBase, espera, semilla } from "./lib.mjs";
const base = semilla.find((e) => e.media?.type === "ANIME").media;
const M = (id) => ({ ...base, id, title: { english: `Título ${id}`, romaji: `Titulo ${id}` }, averageScore: 70, studios: { nodes: [] }, nextAiringEpisode: null });
const anilist = async (q) => /sort: \$o/.test(q.query) ? { Page: { pageInfo: { hasNextPage: q.variables.p < 10 }, media: Array.from({ length: 24 }, (_, i) => M(q.variables.p * 100 + i)) } } : null;
const t = await abre({ db: dbBase(60), w: 390, h: 844, movil: true, anilist, ls: { "kiroku:temporada-modo": "explorar" } }), { p } = t;
await p.waitForSelector(".hoy");
await p.evaluate(() => { location.hash = "#/temporada"; }); await espera(1500);
if (await p.$('[data-modo="explorar"]')) { await p.evaluate(() => document.querySelector('[data-modo="explorar"]').click()); await espera(800); }
const cdp = await p.target().createCDPSession(); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const tiempos = [];
for (let i = 0; i < 9; i++) {
  const ms = await p.evaluate(async () => {
    const b = document.querySelector("[data-mas]"); if (!b) return null;
    const n = document.querySelectorAll("#catalogo .t-carta").length, t0 = performance.now();
    b.click();
    while (document.querySelectorAll("#catalogo .t-carta").length === n) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Math.round(performance.now() - t0);
  });
  if (ms == null) break; tiempos.push(ms);
}
const cartas = await p.evaluate(() => document.querySelectorAll("#catalogo .t-carta").length);
const scroll = await p.evaluate(async () => {
  scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300));
  const frames = []; let ultimo = performance.now(), sigue = true;
  const mide = (t) => { frames.push(t - ultimo); ultimo = t; if (sigue) requestAnimationFrame(mide); };
  requestAnimationFrame(mide);
  const fin = document.documentElement.scrollHeight;
  for (let y = 0; y < fin; y += 300) { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(r)); }
  sigue = false;
  const largos = frames.filter((f) => f > 50);
  return { frames: frames.length, largos: largos.length, peor: Math.round(Math.max(...frames)), media: Math.round(frames.reduce((a, b) => a + b, 0) / frames.length) };
});
console.log(JSON.stringify({ cartas, cargarMas_ms: tiempos, scroll }));
await t.cierra();
