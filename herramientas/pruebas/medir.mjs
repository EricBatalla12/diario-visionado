import { abre, dbBase, espera, WEB } from "./lib.mjs";
const dir = process.argv[2] || WEB, N = +(process.argv[3] || 184), REP = +(process.argv[4] || 5), CPU = +(process.argv[5] || 4);
const med = (l) => { const b = [...l].sort((x, y) => x - y); return b[b.length >> 1]; };
const filas = {};
const pon = (k, v) => (filas[k] ||= []).push(v);
for (let i = 0; i < REP; i++) {
  const t = await abre({ dir, db: dbBase(N), w: 390, h: 844, movil: true });
  const cdp = await t.p.createCDPSession(); await cdp.send("Performance.enable"); await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await t.p.evaluate((h) => { location.hash = h; }, process.env.HASH || "#/archivo");
  await t.p.reload({ waitUntil: "load" });
  await t.p.waitForSelector("#coleccion .carta, .vh", { timeout: 30000 });
  pon("arranque (ms hasta la 1.ª carta)", await t.p.evaluate(() => performance.now()));
  await espera(2500);
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  pon("script al arrancar (ms)", m.ScriptDuration * 1000); pon("maquetado+estilo (ms)", (m.LayoutDuration + m.RecalcStyleDuration) * 1000); pon("nodos", m.Nodes); pon("heap MB", m.JSHeapUsedSize / 1e6);
  pon("peticiones propias", new Set(t.pet.filter((u) => u.startsWith(t.srv.url))).size);
  for (const v of ["perfil", "tier", "temporada", "gacha", "operadores", "archivo"]) {
    pon("ir a " + v + " (ms)", await t.p.evaluate(async (v) => { const t0 = performance.now(); location.hash = "#/" + v; await new Promise((r) => addEventListener("hashchange", () => r(), { once: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return performance.now() - t0; }, v));
    await espera(500);
  }
  // Abrir una ficha y sumar un episodio
  pon("abrir ficha (ms)", await t.p.evaluate(async () => { const c = document.querySelector("#coleccion [data-uid]"); const t0 = performance.now(); c.click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return performance.now() - t0; }));
  // En reposo: CPU en 3 s
  await t.p.evaluate(() => document.querySelector("#ficha").close()); await espera(1500);
  const a = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value])).TaskDuration; await espera(3000);
  const z = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value])).TaskDuration;
  pon("reposo (% de un núcleo)", (z - a) / 3 * 100);
  if (t.errores.length) console.log(t.errores);
  await t.cierra();
}
for (const [k, v] of Object.entries(filas)) console.log(k.padEnd(36), med(v).toFixed(1).padStart(9), "  [" + Math.min(...v).toFixed(0) + "–" + Math.max(...v).toFixed(0) + "]");
