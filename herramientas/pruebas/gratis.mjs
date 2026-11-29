// Tiradas gratis del Gacha: la de la semana y la exclamación de la pestaña
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const clave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, hoy = clave(new Date());
const h = new Date(); h.setHours(0, 0, 0, 0); const semana = Math.floor(Math.round((h - new Date(2024, 0, 1)) / 864e5) / 7);
const base = (g = {}) => { const db = dbBase(60); db.gacha = [{ usuario: ERIC, gastados: 9999, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 29, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, semanal: null, ...g }]; return db; };
const media = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, studios: { nodes: [] }, averageScore: 70 + i % 25 }));
const anilist = async (q) => { const out = {}; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media }; for (const m of q.query.matchAll(/(s\d+): Page/g)) out[m[1]] = { media: media.slice(0, 20) }; return out; };
const ex = (p) => p.evaluate(() => document.querySelector("#nav .exclama")?.title || "");
for (const [w, alto, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w); let t = await abre({ db: base(), w, h: alto, movil, anilist }), { p } = t; await p.waitForSelector(".hoy"); await espera(300);
  ok(/día y de la semana/.test(await ex(p)), "las dos por hacer: exclamación desde Hoy", await ex(p));
  const r = await p.evaluate(() => { const a = document.querySelector("#nav .exclama").getBoundingClientRect(), b = document.querySelector("#nav .exclama").closest(".pestana"), c = b.getBoundingClientRect(), e = b.querySelector(".pe-t").getBoundingClientRect(); return { g: /gacha/.test(b.href), dentro: a.left >= c.left && a.right <= c.right && a.top >= c.top - 3, pisa: !(a.left >= e.right || a.bottom <= e.top || a.top >= e.bottom), n: document.querySelectorAll("#nav .exclama").length, ancho: document.documentElement.scrollWidth }; });
  ok(r.g && r.dentro && r.n === 1 && r.ancho <= w, "en la pestaña del Gacha, sin salirse", JSON.stringify(r)); await p.screenshot({ path: `${S}/gratis-nav-${w}.png`, clip: movil ? { x: 0, y: alto - 80, width: w, height: 80 } : { x: 0, y: 80, width: w, height: 70 } });
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-semanal]"); await espera(700);
  ok(await p.evaluate(() => document.querySelectorAll(".btn.diaria .exclama").length === 2 && !!document.querySelector(".gch-modo .exclama")), "y en sus dos botones y en Invocar");
  ok(await p.evaluate(() => [...document.querySelectorAll("[data-invoca]")].every((b) => b.disabled) && !document.querySelector("[data-semanal]").disabled), "se puede sin tickets");
  await p.evaluate(() => { document.querySelector("[data-semanal]").scrollIntoView({ block: "center", behavior: "instant" }); document.querySelector("#avisos").replaceChildren(); }); await espera(200); await p.screenshot({ path: `${S}/gratis-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-semanal]").click()); await espera(4200);
  let g = await p.evaluate(() => window.__fakeDb().gacha[0]); ok(g.semanal === semana && g.gastados === 9999 && g.piedad_anime === 29 && g.diaria === null, "hecha: ni gasta ni toca la piedad ni la del día", JSON.stringify([g.semanal, g.gastados, g.piedad_anime]));
  ok(await p.evaluate(() => /Carta de la semana/.test(document.querySelector("#revelada").textContent) && document.querySelector("[data-semanal]").disabled && /Vuelve/.test(document.querySelector("[data-semanal]").textContent)), "una carta, y el botón dice cuándo vuelve", await p.evaluate(() => document.querySelector("[data-semanal] small").textContent));
  ok(/^Tirada gratis del día/.test(await ex(p)), "queda la del día: sigue la exclamación");
  await p.evaluate(() => document.querySelector("[data-diaria]").click()); await espera(4200); g = await p.evaluate(() => window.__fakeDb().gacha[0]);
  ok(g.diaria === hoy && await ex(p) === "" && await p.evaluate(() => !document.querySelector(".exclama")), "hechas las dos, ninguna exclamación");
  ok(await p.evaluate(async (s) => { try { await (await import("/js/nube.js")).invoca("anime", [{ media_id: 1, rareza: "n", media: { id: 1 } }], { semanal: s }); return "coló"; } catch (e) { return e.message; } }, semana) === "La tirada de esta semana ya está hecha.", "forzarla otra vez, no");
  await p.reload(); await p.waitForSelector(".gch-modo"); await espera(500); ok(await ex(p) === "" && await p.evaluate(() => document.querySelector("[data-semanal]").disabled), "y al recargar, tampoco");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
// La semana pasada no cuenta; de visita y sin migración
let t = await abre({ db: base({ semanal: semana - 1, diaria: hoy }), w: 1400, h: 900, anilist }); await t.p.waitForSelector(".hoy"); ok(/^Tirada gratis de la semana/.test(await ex(t.p)), "la de la semana pasada ya no vale: vuelve a salir");
await t.p.evaluate(() => { location.hash = "#/@kai/archivo"; }); await espera(1200); ok(await ex(t.p) === "", "visitando a otro, no"); await t.p.evaluate(() => { location.hash = "#/hoy"; }); await espera(800); ok(await ex(t.p) !== "", "y al volver, sí"); await t.cierra();
t = await abre({ db: base({ diaria: hoy }), w: 1400, h: 900, anilist, ls: { "fake-sinsemanal": "1" } }); await t.p.waitForSelector(".hoy"); ok(await ex(t.p) === "", "sin la migración: la del día hecha, sin exclamación"); await t.p.evaluate(() => { location.hash = "#/gacha"; }); await t.p.waitForSelector("[data-diaria]"); ok(await t.p.evaluate(() => !document.querySelector("[data-semanal]")), "ni botón de la semana"); ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
t = await abre({ db: base(), w: 1400, h: 900, anilist, ls: { "fake-sinsemanal": "1" } }); await t.p.waitForSelector(".hoy"); ok(/^Tirada gratis del día/.test(await ex(t.p)), "y con la del día por hacer, sí"); await t.p.evaluate(() => { location.hash = "#/gacha"; }); await t.p.waitForSelector("[data-diaria]"); await espera(500); await t.p.evaluate(() => document.querySelector("[data-diaria]").click()); await espera(4000); ok(await t.p.evaluate(() => window.__fakeDb().gacha[0].diaria) === hoy, "que se hace igual"); await t.cierra();
{ const db = base(); db.gacha = []; t = await abre({ db, w: 1400, h: 900, anilist }); await t.p.waitForSelector(".hoy"); ok(/día y de la semana/.test(await ex(t.p)), "cuenta nueva, sin fila del Gacha: también sale"); await t.cierra(); }
fin();
