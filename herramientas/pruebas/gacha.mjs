// Invocar en móvil: se tiene que ver el altar durante toda la animación
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const db = dbBase(184); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }];
const media = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, studios: { nodes: [] }, averageScore: 70 + i % 25 }));
const anilist = async (q) => { await espera(300); const out = {}; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media }; for (const m of q.query.matchAll(/(s\d+): Page/g)) out[m[1]] = { media: media.slice(0, 20) }; return out; };
for (const [w, h] of [[411, 780], [360, 640]]) {
  const t = await abre({ db, w, h, movil: true, anilist, ls: { "fake-sinnavidad": "1" } }); const { p } = t; await p.waitForSelector("#vista > *"); await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(700);
  const baja = (s) => p.evaluate((s) => { const b = document.querySelector(s); b.scrollIntoView({ block: "center", behavior: "instant" }); return Math.round(scrollY); }, s);
  // (90 %: por encima de eso, alAltar() no mueve la página)
  // Dónde está el altar: su borde de arriba y cuánto se ve, quitando la cabecera y la barra de abajo
  const ver = () => p.evaluate(() => { const r = document.querySelector("#altar").getBoundingClientRect(), a = document.querySelector(".cab").getBoundingClientRect().bottom, b = document.querySelector(".nav").getBoundingClientRect().top; return { arriba: Math.round(r.top - a), visto: Math.round((Math.min(r.bottom, b) - Math.max(r.top, a)) / Math.min(r.height, b - a) * 100), y: Math.round(scrollY), clase: document.querySelector("#altar").className.slice(0, 40) }; });
  for (const [sel, n] of [['[data-invoca="1"]', "×1"], ['[data-invoca="10"]', "×10"], ["[data-recoge]", "recoger"]]) {
    const y0 = await baja(sel); await espera(200); await p.tap(sel); const l = [];
    for (let i = 0; i < 9; i++) { await espera(450); l.push(await ver()); }
    const pres = l.filter((x) => /invocando/.test(x.clase));
    ok(pres.length && pres.slice(1).every((x) => x.visto >= 90), `${w}px ${n}: el portal se ve durante la animación`, `desde y=${y0}: ` + pres.map((x) => x.visto + "%").join(" "));
    ok(l.at(-1).arriba >= -2 && l.at(-1).visto >= 90, `${w}px ${n}: al salir la carta se ve desde arriba`, JSON.stringify(l.at(-1)));
    if (n === "×10") { await p.screenshot({ path: `${S}/gacha-${w}.png` }); await p.evaluate(() => [...document.querySelectorAll("[data-enfoca]")].at(-1).click()); await espera(800); const x = await ver(); ok(x.arriba >= -2 && x.visto >= 90, `${w}px: enfocar una carta la enseña desde arriba`, JSON.stringify(x)); await p.evaluate(() => document.querySelector("[data-rejilla]").click()); await espera(500); const z = await ver(); ok(z.arriba >= -2, `${w}px: y volver a las diez`, JSON.stringify(z)); }
    await espera(400);
  }
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
// En escritorio el altar ya se ve entero: no se mueve nada
const t = await abre({ db, w: 1400, h: 1000, anilist }); await t.p.waitForSelector("#vista > *"); await t.p.evaluate(() => { location.hash = "#/gacha"; }); await t.p.waitForSelector("[data-invoca]"); await espera(600); const y = await t.p.evaluate(() => scrollY); await t.p.evaluate(() => document.querySelector('[data-invoca="1"]').click()); await espera(3000); ok(await t.p.evaluate(() => scrollY) === y, "en escritorio no se mueve la página"); await t.cierra(); fin();
