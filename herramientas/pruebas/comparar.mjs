import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S;
for (const [w, h, movil] of [[1440, 1000, false], [390, 844, true]]) {
  const t = await abre({ w, h, movil }); const { p } = t;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/@kai/comparar"; });
  await p.waitForSelector(".cp-cab"); await espera(500);
  const r = await p.evaluate(() => ({ pct: document.querySelector(".cp-centro b").textContent, filas: document.querySelectorAll(".cp-lista li").length, pest: [...document.querySelectorAll(".pestana .pe-t")].map((x) => x.textContent), ancho: document.documentElement.scrollWidth, tit: document.title }));
  console.log(JSON.stringify(r)); ok(r.filas > 8, "hay filas"); ok(r.ancho <= w, "no desborda");
  // Comprobación aparte de la afinidad y de «discrepáis»
  const c = await p.evaluate(() => { const db = window.__fakeDb(); const yo = db.entradas.filter((e) => e.usuario.startsWith("1111") && e.nota != null && e.media_id), kai = db.entradas.filter((e) => e.usuario.startsWith("2222") && e.nota != null && e.media_id); const m = new Map(yo.map((e) => [e.media_id, e.nota])); const com = kai.filter((e) => m.has(e.media_id)); const d = com.map((e) => Math.abs(e.nota - m.get(e.media_id)));
    // 0.9.4 (D1): correlación de las notas, encogida hacia el 50 % con n / (n + 5)
    const n = com.length, xs = com.map((e) => m.get(e.media_id)), ys = com.map((e) => e.nota), mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
    return { pct: Math.round(50 + 50 * r * n / (n + 5)), n, max: Math.max(...d) }; });
  ok(r.pct === c.pct + "%", "afinidad correcta", JSON.stringify(c));
  await p.screenshot({ path: `${S}/comparar-${w}.png`, fullPage: true });
  await p.evaluate(() => document.querySelector('[data-cp^="m:"]').click()); await espera(300); ok(await p.evaluate(() => document.querySelector("#ficha").open), "abre la ficha propia");
  await p.evaluate(() => { document.querySelector("#ficha").close(); location.hash = "#/comparar"; }); await espera(500);
  ok(await p.evaluate(() => document.querySelector("#vista").dataset.vista) === "hoy", "#/comparar sin nadie lleva a Hoy");
  await espera(4500); ok(t.pet.some((u) => /comparar\.js/.test(u)), "módulo cargado aparte");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
