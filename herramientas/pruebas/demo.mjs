// Modo demo de la página de pruebas (0.9.2): cargar los datos y que cada botón
// provoque lo que dice. El panel solo sale en las pruebas si se pide
// (localStorage "demo:pruebas").
import { abre, dbBase, espera, ok, fin, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const media = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, studios: { nodes: [] }, averageScore: 70 + i % 25 }));
const anilist = async (q) => {
  if (/characters\(id_in/.test(q.query)) return { Page: { characters: [] } };
  const out = {}; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media }; for (const m of q.query.matchAll(/(s\d+): Page/g)) out[m[1]] = { media: media.slice(0, 20) };
  return out;
};
const pulsa = async (p, texto) => {
  await p.evaluate(() => document.querySelector(".demo-btn").click()); await espera(150);
  const hay = await p.evaluate((t) => { const b = [...document.querySelectorAll(".demo-acc")].find((x) => x.querySelector("b").textContent.includes(t)); b?.click(); return !!b; }, texto);
  if (!hay) throw new Error("no está el botón " + texto);
};
const recargada = async (p, sel, ms = 15000) => { await espera(400); await p.waitForSelector(sel, { timeout: ms }); await espera(800); };
const D = (p) => p.evaluate(() => window.__fakeDb());

// Sin pedirlo, en las pruebas no sale
{ const t = await abre({ db: dbBase(20), w: 1300, h: 900 }); await t.p.waitForSelector(".hoy"); await espera(300); ok(!(await t.p.$(".demo-btn")), "en las pruebas, oculto si no se pide"); await t.cierra(); }

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: dbBase(20), w, h, movil, anilist, ls: { "demo:pruebas": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await p.waitForSelector(".demo-btn");
  await p.evaluate(() => document.querySelector(".demo-btn").click()); await espera(200);
  await p.screenshot({ path: `${S}/demo-panel-${w}.png` });
  ok(await p.evaluate(() => document.querySelectorAll(".demo-acc").length >= 12 && document.querySelectorAll(".demo-est button").length === 16), `${w}: panel con acciones y estilos`);
  // Cargar
  await pulsa(p, "Cargar datos"); await recargada(p, ".hoy");
  let d = await D(p);
  ok(d.entradas.length > 150 && d.perfiles[0].escaparate.pj?.length === 5 && d.gacha.find((g) => g.usuario.startsWith("1111")).calendario === 6, `${w}: datos de demo cargados`, d.entradas.length);
  // Calendario día 7
  await pulsa(p, "Calendario"); await recargada(p, "[data-calendario]");
  ok(await p.evaluate(() => /Día 7 de 7/.test(document.querySelector(".calendario").textContent)), `${w}: calendario en el día 7`);
  // Eclipse
  await pulsa(p, "Eclipse"); await recargada(p, '[data-invoca="1"]');
  await p.evaluate(() => document.querySelector('[data-invoca="1"]').click());
  await p.waitForSelector(".eclipse-capa", { timeout: 20000 }); ok(true, `${w}: sale la Eclipse`);
  await espera(5000); await p.evaluate(() => document.querySelector(".eclipse-capa")?.click()); await espera(800);
  ok(await p.evaluate(() => !sessionStorage.getItem("demo:eclipse")), `${w}: y solo una vez`);
  // Brillante
  await pulsa(p, "Brillante"); await recargada(p, '[data-invoca="1"]');
  await p.evaluate(() => document.querySelector('[data-invoca="1"]').click());
  await p.waitForSelector(".evento-brillo", { timeout: 20000 }); ok(true, `${w}: sale brillante`);
  await espera(1500); ok(await p.evaluate(() => !sessionStorage.getItem("demo:brilla")), `${w}: y vuelve el azar`);
  // Intercambio y regalo
  await pulsa(p, "Intercambio"); await recargada(p, "#buzon-lista, [data-pestana]");
  d = await D(p); ok(d.intercambios.some((x) => !x.hecho && x.para.startsWith("1111")), `${w}: intercambio en el buzón`);
  await pulsa(p, "Regalo"); await recargada(p, "[data-pestana]");
  d = await D(p); ok(d.recomendaciones.some((x) => x.regalo && x.para.startsWith("1111")), `${w}: regalo en el buzón`);
  await p.screenshot({ path: `${S}/demo-buzon-${w}.png` });
  // Despertar
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(800);
  await pulsa(p, "Despertar");
  await p.waitForSelector(".despertar, .ds-capa, [class*='despert']", { timeout: 20000 }).then(() => ok(true, `${w}: la carta despierta`), () => ok(false, `${w}: la carta despierta`));
  await espera(1200);
  // Estilos del escaparate
  for (const [c, v, sel] of [["vt", "podio", ".vt-podio"], ["fs", "ranking", ".fv-ranking"], ["ps", "galeria", ".pj-galeria"]]) {
    await p.evaluate(() => document.querySelector(".demo-btn").click()); await espera(150);
    await p.evaluate((c, v) => document.querySelector(`.demo-est [data-e="${c}"][data-v="${v}"]`).click(), c, v);
    await recargada(p, sel); ok(true, `${w}: estilo ${c} = ${v}`);
  }
  await p.screenshot({ path: `${S}/demo-perfil-${w}.png` });
  // Resumen del año
  await pulsa(p, "Resumen"); await p.waitForSelector(".wrapped[open]", { timeout: 8000 }); ok(true, `${w}: abre el resumen del año`);
  await p.keyboard.press("Escape"); await espera(300);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
