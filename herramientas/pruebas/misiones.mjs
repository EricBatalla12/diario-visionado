import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S;
const base = () => { const db = dbBase(121); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }]; return db; };
// Con la migración
let t = await abre({ db: base(), w: 1300, h: 900 }), { p } = t;
await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".ms-lista"); await espera(500);   // 25-12 (fase 1): en el Gacha, plegadas
const ms = await p.evaluate(async () => (await import("/js/misiones.js")).lista()); console.log(JSON.stringify(ms));
ok(ms.length === 3 && ms.every((m) => m.hecho === 0 && !m.cobrada), "tres misiones a cero");
// Rotación: en 36 semanas salen todas y nunca se repite una en la misma semana
const rot = await p.evaluate(async () => { const M = await import("/js/misiones.js"); const s = new Set(); let repe = 0; for (let w = 100; w < 136; w++) { const l = M.deLaSemana(w, [{ tipo: "manga" }]); if (new Set(l).size < 3) repe++; l.forEach((x) => s.add(x)); } return [s.size, Object.keys(M.MISIONES).length, repe]; });
ok(rot[0] === rot[1] && !rot[2], "en 36 semanas salen todas, sin repetirse", rot.join());
const tk = () => p.evaluate(async () => { const G = await import("/js/gacha.js"), A = await import("/js/almacen.js"), St = await import("/js/stats.js"); return G.tickets(St.calcula(A.propias(), { logros: A.logrosPropios() }), A.coleccionPropia().gacha).porMisiones; });
// Cumplir cada una con datos de verdad
const cumple = async (id) => p.evaluate(async (id) => { const A = await import("/js/almacen.js"), M = await import("/js/misiones.js"); const s = { estado: "visto", tipo: "anime", progreso: 0 }, g = { accion: "Action", comedia: "Comedy", drama: "Drama", fantasia: "Fantasy", misterio: "Mystery" }[id];
  const uno = (x = {}) => A.anade({ ...s, titulo: "M " + id + Math.random(), media: { title: {}, episodes: 12, genres: g ? [g] : [], seasonYear: id === "antiguo" ? 1990 : new Date().getFullYear() }, mediaId: Math.floor(Math.random() * 1e6) + 5e6, ...x });
  if (id === "episodios") uno({ progreso: 12 }); else if (id === "notas") for (let i = 0; i < 5; i++) uno({ nota: 7 }); else if (id === "comentarios") for (let i = 0; i < 3; i++) uno({ comentario: "hola" });
  else if (id === "peli") uno({ tipo: "peli" }); else if (id === "olvidado") uno({ creado: Date.now() - 300 * 864e5 }); else if (id === "cartas") A.aplicaGacha({ cartas: Array.from({ length: 10 }, (_, i) => ({ media_id: 900 + i, pozo: "anime", rareza: "n", media: { title: {} }, numero: i + 1, veces: 1, brillante: false })) });
  else if (id === "capitulos") uno({ tipo: "manga", progreso: 20 }); else { uno(); uno(); } return M.lista().find((m) => m.id === id); }, id);
for (const m of ms) { const r = await cumple(m.id); ok(r.hecho >= r.meta, "se cumple: " + m.nombre, JSON.stringify(r.hecho)); }
await espera(6000);
ok((await p.evaluate(async () => (await import("/js/misiones.js")).lista())).every((m) => m.cobrada), "las tres cobradas solas"); ok(await tk() === 6, "+6 tickets", await tk());
ok(await p.evaluate(() => document.querySelectorAll(".ms-lista .hecha").length) === 3, "el Gacha las enseña hechas"); await p.screenshot({ path: S + "/misiones.png" });
await p.reload(); await p.waitForSelector(".ms-lista"); await espera(5500); ok(await tk() === 6 && await p.evaluate(() => document.querySelectorAll(".ms-lista .hecha").length) === 3, "al recargar siguen cobradas y no se repiten");
// Todas las demás, una a una
const otras = await p.evaluate(async () => Object.keys((await import("/js/misiones.js")).MISIONES));
for (const id of otras) { const d = await p.evaluate(async (id) => { const M = await import("/js/misiones.js"), A = await import("/js/almacen.js"), G = await import("/js/gacha.js"); return M.MISIONES[id].cuenta(A.propias(), G.semana()); }, id); await cumple(id).catch(() => {}); const z = await p.evaluate(async (id) => { const M = await import("/js/misiones.js"), A = await import("/js/almacen.js"), G = await import("/js/gacha.js"); return [M.MISIONES[id].cuenta(A.propias(), G.semana()), M.MISIONES[id].meta]; }, id); if (id !== "cartas") ok(z[0] - d >= z[1], "se puede cumplir " + id, `${d}→${z[0]}`); }
// Logros permanentes
await p.evaluate(() => { const d = window.__fakeDb(); }); 
const q = await p.evaluate(async () => { const A = await import("/js/almacen.js"), St = await import("/js/stats.js"); const s = St.calcula(A.propias(), { logros: A.logrosPropios() }); return { guardados: [...(A.logrosPropios() || [])].length, ahora: s.logros.filter((l) => l.ahora).length }; }); console.log(JSON.stringify(q));
// 25 s después del último cambio; la racha del diario se mira a los 9 s de entrar (1.0, Z) y cuenta como uno
await espera(31000);
const db1 = await p.evaluate(() => window.__fakeDb().logros.map((l) => l.logro)); ok(db1.length > 10, "a los ~25 s se guardan los conseguidos", db1.length);
const perdido = await p.evaluate(async () => { const A = await import("/js/almacen.js"), St = await import("/js/stats.js"); for (const e of A.propias().filter((x) => x.nota >= 10)) A.actualiza(e.uid, { nota: 9 }); const s = St.calcula(A.propias(), { logros: A.logrosPropios() }), l = s.logros.find((x) => x.id === "diez"); return [l.hecho, l.ahora, St.calcula(A.propias()).logros.find((x) => x.id === "diez").hecho]; });
ok(perdido[0] && !perdido[1] && !perdido[2], "quitar el 10 ya no pierde «Obra maestra»", perdido.join());
await p.evaluate(() => { location.hash = "#/perfil"; }); await espera(500); await p.evaluate(() => { location.hash = "#/operadores"; }); await espera(700);
ok(await p.evaluate(() => document.querySelectorAll(".op-tarjeta").length) === 3, "Operadores pinta"); ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
// Sin la migración
t = await abre({ db: base(), w: 1300, h: 900, ls: { "fake-sinfase2": "1" } }); p = t.p;
await p.waitForSelector(".hoy"); await espera(1500);
ok(await p.evaluate(() => !document.querySelector(".ms-lista, #hoy-misiones")), "sin migración: no hay misiones y no se rompe");
for (const v of ["perfil", "gacha", "operadores", "archivo", "@kai/perfil"]) { await p.evaluate((v) => { location.hash = "#/" + v; }, v); await espera(700); ok(await p.evaluate(() => document.querySelector("#vista").textContent.length) > 200, "sin migración: " + v); }
ok(!/no está disponible/.test(await p.evaluate(async () => { location.hash = "#/gacha"; await new Promise((r) => setTimeout(r, 600)); return document.querySelector("#vista").textContent; })), "sin migración: el Gacha funciona");
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
