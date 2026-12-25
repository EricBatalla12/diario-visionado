import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S;
for (const [w, h, movil] of [[1440, 1000, false], [390, 844, true]]) {
  const t = await abre({ w, h, movil }); const { p } = t;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/@kai/comparar"; });
  await p.waitForSelector(".cp-cab"); await espera(500);
  const r = await p.evaluate(() => ({ pct: document.querySelector(".cp-centro b").textContent, filas: document.querySelectorAll(".cp-lista li").length, pest: [...document.querySelectorAll(".pestana .pe-t")].map((x) => x.textContent), ancho: document.documentElement.scrollWidth, tit: document.title }));
  console.log(JSON.stringify(r)); ok(r.filas > 8, "hay filas"); ok(r.ancho <= w, "no desborda"); ok(await p.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)).backgroundColor; return c(".cp-gen .tu") !== c(".cp-gen .el"); }), "tus barras y las suyas, de distinto color (25-12)");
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
// 24-12: la cabecera sin nada tapado ni repetido, y «Para ver juntos»
const PJ = "https://s4.anilist.co/file/anilistcdn/character/large/";
for (const [w, movil] of [[1280, false], [390, true], [300, true]]) for (const foto of [true, false]) {
  const db = dbBase(121), kai = db.perfiles[1].id;
  Object.assign(db.perfiles[1], { emblema: PJ + "b2-x.png", avatar_url: foto ? PJ + "b1-x.png" : null });
  (db.amistades ||= []).push({ de: db.perfiles[0].id, para: kai, creado: "2026-12-01T10:00:00Z", aceptada: "2026-12-01T11:00:00Z" });
  // Once pendientes de los dos: nueve que se ven, un manga y uno sin estrenar
  const suyas = db.entradas.filter((e) => e.usuario === kai && e.media_id), de = new Map(db.entradas.filter((e) => e.usuario !== kai && e.media_id).map((e) => [e.media_id, e]));
  for (const e of db.entradas) if (e.estado === "pendiente") e.estado = "visto";
  const com = suyas.filter((e) => de.has(e.media_id)).slice(0, 11);
  com.forEach((e, i) => { for (const x of [e, de.get(e.media_id)]) { x.estado = "pendiente"; x.tipo = i === 9 ? "manga" : "anime"; x.media = { ...x.media, status: i === 10 ? "NOT_YET_RELEASED" : "FINISHED" }; } });
  const no = [9, 10].map((i) => de.get(com[i].media_id).id);
  const t = await abre({ w, h: 844, movil, db }), { p } = t, n = `${w}${foto ? " con foto" : ""}`;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/@kai/perfil"; }); await p.waitForSelector(".id-op .am-boton"); await espera(500);
  const c = await p.evaluate(() => { const q = (s) => document.querySelector(".id-op " + s), a = q(".id-nv").getBoundingClientRect(), b = q(".emblema").getBoundingClientRect(), txt = q("").innerText;
    return { pisa: a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, amigos: (txt.match(/amigos/gi) || []).length, kanji: [...document.querySelectorAll(".id-op .id-kanji, .id-op .id-rango i, .id-op .id-kanji-mini")].length }; }).catch((e) => ({ error: e.message }));
  ok(c.pisa === false, `${n}: el personaje no tapa el nivel`, JSON.stringify(c)); ok(c.amigos === 1 && c.kanji === 1, `${n}: «Amigos» y el kanji del rango, una vez`, JSON.stringify(c));
  if (S) await (await p.$(".id-op")).screenshot({ path: `${S}/cabecera-${w}-${foto}.png` });
  if (foto) { await t.cierra(); continue; }
  await p.evaluate(() => { location.hash = "#/@kai/comparar"; }); await p.waitForSelector("#cp-juntos"); await espera(400);
  const j = () => p.evaluate(() => { const c = document.querySelector("#cp-juntos"); return { primero: c.parentElement.firstElementChild === c, filas: c.querySelectorAll(".cp-lista li").length, sale: c.querySelector(".cp-toca")?.dataset.cp.slice(2) || null, boton: c.querySelector("[data-cp-azar]")?.textContent, todos: Boolean(c.querySelector("[data-cp-todos]")), ancho: document.documentElement.scrollWidth }; });
  let r = await j(); ok(r.primero && r.filas === 8 && !r.sale && r.todos && r.ancho <= w, `${n}: «Para ver juntos», lo primero y con ocho`, JSON.stringify(r));
  const salen = []; for (let i = 0; i < 9; i++) { await p.evaluate(() => document.querySelector("[data-cp-azar]").click()); r = await j(); salen.push(r.sale); }
  ok(new Set(salen).size === 9 && !salen.some((x) => no.includes(x)) && r.boton === "Otro ↻" && r.ancho <= w, `${n}: nueve sorteos sin repetir, sin el manga ni lo que no se ha estrenado`, JSON.stringify([salen, no]));
  await espera(500); if (S) await p.screenshot({ path: `${S}/juntos-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-cp-todos]").click()); r = await j(); ok(r.filas === 11 && !r.todos && r.sale, `${n}: «Ver los 11»`, JSON.stringify(r));
  await p.evaluate(() => document.querySelector(".cp-toca").click()); await espera(300); ok(await p.evaluate(() => document.querySelector("#ficha").open), `${n}: el elegido abre tu ficha`);
  ok(!t.errores.length, `${n}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
