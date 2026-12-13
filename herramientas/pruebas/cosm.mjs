import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S, ms = semilla.filter((e) => e.media).slice(0, 9);
const base = (n) => { const db = dbBase(121); db.cartas = ms.map((e, i) => ({ usuario: ERIC, media_id: e.mediaId, pozo: "anime", rareza: ["n", "r", "sr", "ssr"][i % 4], media: e.media, numero: i + 1, veces: 1, brillante: i < n, creado: "2026-11-28T10:00:00Z" })); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }]; return db; };
const perfil = (p) => p.evaluate(() => window.__fakeDb().perfiles.find((x) => x.alias === "eric"));
// Filas: marco, minifoto y título (los fondos se quitaron en la 0.9.2)
for (const [n, abiertos] of [[0, [0, 0, 0]], [1, [1, 1, 0]], [5, [1, 1, 1]]]) {
  const t = await abre({ db: base(n), w: 1400, h: 1000 }); const { p } = t; await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/perfil/editar-aspecto"; }); await p.waitForSelector(".cs-fila"); await espera(400);
  const e = await p.evaluate(() => [...document.querySelectorAll(".cs-fila:not(.cs-fila-banner, .cs-fila-nombre, .cs-fila-foto)")].map((f) => f.classList.contains("cerrada") ? 0 : 1)); ok(JSON.stringify(e) === JSON.stringify(abiertos), n + " brillantes", e.join());
  if (n === 0) { // Saltarse la web: la base de datos lo para
    const r = await p.evaluate(async () => { const N = await import("/js/nube.js"); const o = []; for (const a of [[null, "noche", null], [null, null, "Rey"]]) try { await N.cosmeticos(...a); o.push("coló"); } catch (x) { o.push(x.message); } try { await N.cambiaPerfil("11111111-1111-4111-8111-111111111111", { marco: "oro" }); o.push("coló"); } catch (x) { o.push(x.message); } return o; }); ok(!r.includes("coló"), "forzarlo lo rechaza la base de datos", r.join(" | ")); }
  if (n === 5) {
    const pulsa = async (s) => { await p.evaluate((s) => document.querySelector(s).click(), s); await espera(350); };
    await pulsa('[data-k="marco"][data-v="prisma"]');
    await p.evaluate(() => { document.querySelector(".cs-titulo:not(.cs-nombre) input").value = "  Rey <b>del</b> sofá  "; document.querySelector(".cs-titulo:not(.cs-nombre)").requestSubmit(); }); await espera(400);
    const x = await perfil(p); ok(x.marco === "prisma" && !x.fondo && x.titulo === "Rey <b>del</b> sofá", "se guardan marco y título", JSON.stringify([x.marco, x.fondo, x.titulo]));
    ok(await p.evaluate(() => document.querySelector(".id-titulo").textContent) === "«Rey <b>del</b> sofá»" && !await p.evaluate(() => document.querySelector(".id-titulo b")), "el título se escapa");
    ok(await p.evaluate(() => document.querySelector(".op-nv").classList.contains("marco-prisma")), "marco en la cabecera");
    // Escaparate: elegir los cinco
    await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".ep-favs"); await espera(400);
    ok(await p.evaluate(() => document.querySelectorAll(".ep-favs .ep-fav").length) === 5 && await p.evaluate(() => document.querySelectorAll(".ep-cartas .kc").length) === 5, "sin elegir: 5 mejores notas y 5 cartas");
    await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await espera(600); await p.waitForSelector("[data-elige=favoritos]"); await pulsa("[data-elige=favoritos]"); await p.evaluate(() => { const l = [...document.querySelectorAll(".ep-op")]; window.__ids = [l[7], l[3]].map((b) => +b.dataset.id); }); for (const i of [0, 1]) await p.evaluate((i) => document.querySelector(`.ep-op[data-id="${window.__ids[i]}"]`).click(), i); await pulsa("[data-guarda]");
    await pulsa("[data-elige=cartas]"); for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector(".ep-op:not(.on)")?.click()); await espera(100); ok(/5\/5/.test(await p.evaluate(() => document.querySelector("[data-cuenta]").textContent)), "tope de 5"); await pulsa("[data-guarda]"); await espera(900);
    const y = await perfil(p); const want = await p.evaluate(() => window.__ids); ok(JSON.stringify(y.escaparate.favoritos) === JSON.stringify(want) && y.escaparate.cartas.length === 5, "guardado en orden", JSON.stringify(y.escaparate));
    await p.evaluate(() => { location.hash = "#/perfil"; }); await espera(700); ok((await p.evaluate(() => [...document.querySelectorAll(".ep-favs .ep-fav")].length)) === 2, "el perfil enseña lo elegido");
    await p.evaluate(() => { location.hash = "#/operadores"; }); await espera(700); ok(await p.evaluate(() => /Rey/.test(document.querySelector(".op-tarjeta.soy-yo").textContent) && !!document.querySelector(".opt-av.marco-prisma")), "se ve en Operadores"); await p.screenshot({ path: S + "/ops.png" });
    // Otro operador lo ve
    await p.evaluate(() => localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: "22222222-2222-4222-8222-222222222222" } }))); await p.evaluate(() => { location.hash = "#/@eric/perfil"; location.reload(); }); await p.waitForSelector(".id-op", { timeout: 8000 }); await espera(900);
    ok(await p.evaluate(() => !!document.querySelector(".id-titulo") && !document.querySelector("[data-ep-edita]") && !document.querySelector(".cs-fila")), "otro operador lo ve y no lo puede editar");
    // Un marco inventado en la base de datos no pinta nada raro
    ok(await p.evaluate(async () => { const C = await import("/js/cosmeticos.js"); return C.claseMarco({ marco: 'x" onload=' }) === "" && C.claseFondo({ fondo: "zzz" }) === ""; }), "un id desconocido no pinta clase");
  }
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
const m = await abre({ db: base(5), w: 390, h: 844, movil: true }); await m.p.waitForSelector(".hoy"); await m.p.evaluate(() => { location.hash = "#/perfil/editar-aspecto"; }); await m.p.waitForSelector(".cs-fila"); await espera(600); ok(await m.p.evaluate(() => document.documentElement.scrollWidth) <= 390, "móvil sin desbordar"); const fuera = await m.p.evaluate(() => [...document.querySelectorAll(".escaparate *, #ajustes-aspecto *")].filter((x) => x.getBoundingClientRect().right > 391).length); ok(!fuera, "nada se sale", fuera); await m.p.screenshot({ path: S + "/perfil-movil.png" }); await m.cierra(); fin();
