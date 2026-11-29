// Fondo de perfil con el banner de un título
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", real = process.env.REAL === "1", ms = semilla.filter((e) => e.media).map((e) => e.media);
const base = (n) => { const db = dbBase(121); db.cartas = ms.slice(0, 7).map((m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: "ssr", media: m, numero: i + 1, veces: 1, brillante: i < n, creado: "2026-11-28T10:00:00Z" })); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }]; Object.assign(db.perfiles[0], { banner: null, marco: null, fondo: null, titulo: null, escaparate: {}, publico: true }); return db; };
const ve = async (t) => { await t.p.waitForSelector("#vista > *"); await t.p.evaluate(() => { location.hash = "#/perfil"; }); await t.p.waitForSelector("[data-k]"); await espera(300); };
let t = await abre({ db: base(1), w: 1400, h: 1000 }); await ve(t); ok(await t.p.evaluate(() => document.querySelector("[data-banner]").disabled), "con 1 brillante, cerrado");
ok(/el banner pide 2/i.test(await t.p.evaluate(async () => { try { await (await import("/js/nube.js")).cosmeticos(null, "banner", null, "https://s4.anilist.co/file/anilistcdn/media/anime/banner/x.jpg"); return "coló"; } catch (e) { return e.message; } })), "y forzarlo, tampoco"); await t.cierra();
t = await abre({ db: base(2), w: 1400, h: 1000 }); await ve(t);
ok(await t.p.evaluate(() => !document.querySelector("[data-banner]").disabled && [...document.querySelectorAll('[data-k="fondo"]')].every((b) => b.disabled === !!b.dataset.v)), "con 2: banner y «Ninguno» abiertos, los demás fondos no");
await t.p.evaluate(() => document.querySelector("[data-banner]").click()); await espera(400); await t.p.evaluate(() => document.querySelector(".cs-banner").click()); await espera(600); ok(await t.p.evaluate(() => window.__fakeDb().perfiles[0].fondo) === "banner", "con 2 se pone");
await t.p.evaluate(() => document.querySelector('[data-k="marco"][data-v="oro"]').click()); await espera(500); ok(await t.p.evaluate(() => { const p = window.__fakeDb().perfiles[0]; return p.marco === "oro" && p.fondo === "banner"; }), "y cambiar el marco lo respeta");
await t.p.evaluate(() => document.querySelector('[data-k="fondo"][data-v=""]').click()); await espera(500); ok(await t.p.evaluate(() => window.__fakeDb().perfiles[0].fondo) === null, "y se quita"); ok(!t.errores.length, "sin errores", t.errores.join()); await t.cierra();
t = await abre({ db: base(3), w: 1400, h: 1000, ls: { "fake-sinbanner": "1" } }); await ve(t); ok(await t.p.evaluate(() => !document.querySelector("[data-banner]") && !!document.querySelector('[data-k="fondo"]')), "sin la migración no sale, y lo demás sigue"); await t.p.evaluate(() => document.querySelector('[data-k="fondo"][data-v="sol"]').click()); await espera(400); ok(await t.p.evaluate(() => window.__fakeDb().perfiles[0].fondo) === "sol", "y los otros fondos se ponen"); ok(!t.errores.length, "sin errores", t.errores.join()); await t.cierra();
for (const [w, h, movil] of [[1400, 1000, false], [411, 850, true]]) {
  t = await abre({ db: base(5), w, h, movil, real }); const { p } = t; await ve(t);
  await p.evaluate(() => document.querySelector("[data-banner]").click()); await espera(real ? 3500 : 500);
  const n = await p.evaluate(() => ({ n: document.querySelectorAll(".cs-banner").length, ancho: document.documentElement.scrollWidth, tot: +document.querySelector("dialog[open] .p-tit small").textContent, rep: new Set([...document.querySelectorAll(".cs-banner")].map((b) => b.dataset.u)).size })); ok(n.n === 24 && n.tot > 60 && n.rep === 24 && n.ancho <= w, `${w}: 24 banners de ${n.tot}, sin repetir`, JSON.stringify(n));
  await p.screenshot({ path: `${S}/banner-elige-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-mas]").click()); ok(await p.evaluate(() => document.querySelectorAll(".cs-banner").length) === 48, "ver más");
  await p.type("dialog[open] input[type=search]", "bleach"); await espera(real ? 2000 : 200); const l = await p.evaluate(() => [...document.querySelectorAll(".cs-banner")].map((b) => b.textContent)); ok(l.length > 0 && l.length < 10, "buscar", l.join(" | "));
  await p.evaluate(() => document.querySelector(".cs-banner").click()); await espera(real ? 3000 : 600);
  const x = await p.evaluate(() => { const pf = window.__fakeDb().perfiles[0]; return { f: pf.fondo, b: pf.banner, abierto: !!document.querySelector("dialog[open]"), bg: getComputedStyle(document.querySelector(".id-op")).backgroundImage, on: document.querySelector("[data-banner]").classList.contains("on") }; });
  ok(x.f === "banner" && x.b && x.bg.includes(x.b) && !x.abierto && x.on, "puesto y se ve", x.b);
  await p.evaluate(() => { document.querySelector("#avisos").replaceChildren(); scrollTo(0, 0); }); await p.screenshot({ path: `${S}/banner-${w}.png` });
  if (!movil) {
    await p.evaluate(() => document.querySelector('[data-k="marco"][data-v="oro"]').click()); await espera(500); ok(await p.evaluate(() => window.__fakeDb().perfiles[0].banner) === x.b, "cambiar el marco no quita el banner");
    // Kai lo ve, y en el enlace público también
    await p.evaluate((k) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: k } })); location.hash = "#/@eric/perfil"; location.reload(); }, KAI); await p.waitForSelector(".id-op.fondo-banner", { timeout: 8000 }); ok(true, "otro operador lo ve"); await p.evaluate(() => { location.hash = "#/p/eric"; }); await p.waitForSelector("#publico .id-op.fondo-banner", { timeout: 8000 }); ok(true, "y el enlace público"); await espera(real ? 2000 : 0); await p.screenshot({ path: `${S}/banner-pub.png` });
    // Direcciones malas en la base de datos: no se pinta nada
    for (const u of ["https://malo.example/x.jpg", "https://s4.anilist.co/file/anilistcdn/media/anime/banner/a.jpg');color:red;x:url('", "javascript:alert(1)", "https://s4.anilist.co.malo.com/file/anilistcdn/media/anime/banner/x.jpg"]) ok(await p.evaluate(async (u) => { const C = await import("/js/cosmeticos.js"); return C.claseFondo({ fondo: "banner", banner: u }) === "" && C.estiloFondo({ fondo: "banner", banner: u }) === ""; }, u), "dirección mala: nada", u.slice(0, 40));
  } else { await p.evaluate(() => document.querySelector('[data-k="fondo"][data-v=""]').click()); await espera(500); ok(await p.evaluate(() => { const pf = window.__fakeDb().perfiles[0]; return pf.fondo === null && pf.banner === null && !document.querySelector(".fondo-banner"); }), "quitarlo"); }
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
