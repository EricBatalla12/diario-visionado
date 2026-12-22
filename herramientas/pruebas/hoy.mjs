import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S, ahora = Math.floor(Date.now() / 1000);
// 5 viendo en emisión, 2 pendientes en emisión, 1 peli viendo, 1 manga viendo
let k = 0;
const mod = (e, i) => {
  if (e.usuario !== ERIC || !e.media) return e;
  const emite = (ep, dias) => ({ ...e.media, status: "RELEASING", episodes: 12, nextAiringEpisode: { episode: ep, airingAt: ahora + dias * 86400 } });
  if (e.tipo === "anime" && k < 12) {
    k++;
    if (k <= 4) return { ...e, estado: "viendo", progreso: k === 1 ? 11 : 4, media: k === 1 ? { ...e.media, episodes: 12, status: "FINISHED" } : emite(k === 2 ? 5 : 9, k) };
    if (k <= 6) return { ...e, estado: "pendiente", progreso: 0, media: emite(3, 2) };
    return { ...e, estado: "pendiente", progreso: 0 };
  }
  return e;
};
const db = dbBase(121, mod);
const ids = db.entradas.filter((e) => e.usuario === ERIC && e.media?.nextAiringEpisode).map((e) => e.media_id);
const t = await abre({ db, w: 390, h: 844, movil: true, anilist: (q) => /airingSchedules/.test(q.query) ? { Page: { pageInfo: { hasNextPage: false }, airingSchedules: ids.flatMap((id, i) => [{ mediaId: id, episode: 8, airingAt: ahora - 3600 * (i + 1) }, { mediaId: id, episode: 9, airingAt: ahora + 86400 * (i % 3 + 1) }]) } } : {} });
const { p } = t;
await p.waitForSelector(".vh"); await espera(1500);
ok(await p.evaluate(() => document.querySelector("#vista").dataset.vista) === "hoy", "sin hash abre Hoy");
ok(await p.evaluate(() => document.querySelectorAll(".vh").length) >= 4, "lista de viendo", await p.evaluate(() => document.querySelectorAll(".vh").length));
ok(await p.evaluate(() => document.querySelectorAll(".pestana").length) === 6, "6 pestañas (el Ranking va dentro del Archivo desde el 22-12)");
ok(await p.evaluate(() => document.querySelectorAll(".cal-ep").length) > 0, "calendario con episodios", await p.evaluate(() => document.querySelectorAll(".cal-ep").length));
ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, "sin desbordar a lo ancho", await p.evaluate(() => document.documentElement.scrollWidth));
const desborda = await p.evaluate(() => [...document.querySelectorAll("#vista *, .nav *")].filter((x) => !x.closest(".cal") && x.getBoundingClientRect().right > 391 && x.getClientRects().length).map((x) => x.className).slice(0, 5));
ok(!desborda.length, "nada se sale de la pantalla", desborda.join());
ok(await p.evaluate(() => { const c = document.querySelector(".cal").getBoundingClientRect(), h = (document.querySelector(".cal .es-hoy:not(.sin)") || document.querySelector(".cal .es-hoy ~ .cal-dia:not(.sin)") || document.querySelector(".cal .es-hoy")).getBoundingClientRect(); return h.left >= c.left - 1 && h.left < c.right - 80; }), "la semana es una tira y empieza en hoy (o en lo primero que venga)");
const minAncho = await p.evaluate(() => [...document.querySelectorAll(".pe-t")].map((x) => [x.textContent, x.scrollWidth, x.parentElement.clientWidth]).filter(([, a, b]) => a > b));
ok(!minAncho.length, "los rótulos de la barra caben a 390", JSON.stringify(minAncho));
await p.screenshot({ path: S + "/hoy-movil.png", fullPage: true });
// 0.9.7: en el móvil, Viendo enseña 4 y «Ver los N» despliega el resto
ok(await p.evaluate(() => document.querySelectorAll(".vh").length === 4 && /Ver los \d+/.test(document.querySelector("[data-todo]")?.textContent || "")), "en el móvil, 4 en Viendo y «Ver los N»", await p.evaluate(() => document.querySelectorAll(".vh").length));
await p.evaluate(() => document.querySelector("[data-todo]").click()); await espera(300);
ok(await p.evaluate(() => document.querySelectorAll(".vh").length > 4 && document.querySelector("[data-todo]").textContent === "Ver menos"), "«Ver los N» los enseña todos");
const estado = (uid) => p.evaluate((u) => { const e = window.__fakeDb().entradas.find((x) => x.id === u); return { estado: e.estado, progreso: e.progreso, anio: e.anio }; }, uid);
const uid4 = db.entradas.find((e) => e.usuario === ERIC && e.estado === "viendo" && e.progreso === 4).id;
const uid11 = db.entradas.find((e) => e.usuario === ERIC && e.estado === "viendo" && e.progreso === 11).id;
// +1 con el botón, tres veces = un aviso y un deshacer
for (let i = 0; i < 3; i++) { await p.evaluate((u) => document.querySelector(`[data-mas="${u}"]`).click(), uid4); await espera(60); }
ok(await p.evaluate(() => [...document.querySelectorAll(".aviso")].filter((a) => /Deshacer/.test(a.textContent)).length) === 1, "un solo aviso para tres +1", await p.evaluate(() => document.querySelector("#avisos").textContent));
await espera(1200); ok((await estado(uid4)).progreso === 7, "+3 guardado");
await p.evaluate(() => document.querySelector(".aviso button").click()); await espera(1200);
ok((await estado(uid4)).progreso === 4, "Deshacer vuelve a 4");
await p.evaluate(() => document.querySelector("#avisos").replaceChildren());
// Terminar
await p.evaluate((u) => document.querySelector(`[data-mas="${u}"]`).click(), uid11); await espera(1200);
const f = await estado(uid11); ok(f.estado === "visto" && f.progreso === 12 && f.anio === new Date().getFullYear(), "al llegar al total pasa a visto con fecha", JSON.stringify(f));
await espera(2500); await p.evaluate(() => document.querySelector("#avisos").replaceChildren());
// Deslizar de verdad con el dedo
const cdp = await p.createCDPSession();
const desliza = async (sel, dx, dy = 0, pasos = 12) => {
  const r = await p.evaluate((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(); return { x: b.left + b.width * .35, y: b.top + b.height / 2 }; }, sel);
  await espera(150);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [r] });
  for (let i = 1; i <= pasos; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: r.x + dx * i / pasos, y: r.y + dy * i / pasos }] }); await espera(16); }
  const foto = await p.evaluate((s) => document.querySelector(s)?.style.getPropertyValue("--desl"), sel);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await espera(1300);
  return foto;
};
const d1 = await desliza(`.vh[data-uid="${uid4}"]`, 120);
ok((await estado(uid4)).progreso === 5, "deslizar en Hoy suma 1", d1);
ok(!await p.evaluate(() => document.querySelector("#ficha").open), "y no abre la ficha");
await desliza(`.vh[data-uid="${uid4}"]`, 45);
ok((await estado(uid4)).progreso === 5, "corto no suma");
await desliza(`.vh[data-uid="${uid4}"]`, 10, -200);
ok((await estado(uid4)).progreso === 5, "en vertical no suma"); 
await p.evaluate(() => { scrollTo(0, 0); document.querySelector("#avisos").replaceChildren(); location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(900);
await p.evaluate(() => { const b = document.querySelector("[data-agrupa].on"); b?.click(); document.querySelector('[data-f="estado"][data-v="viendo"]').click(); }); await espera(500);
await desliza(`#coleccion [data-uid="${uid4}"]`, 110);
ok((await estado(uid4)).progreso === 6, "deslizar en el Archivo suma 1");
const y0 = await p.evaluate(() => { document.querySelector('[data-f="estado"][data-v="todos"]').click(); scrollTo(0, 300); return scrollY; }); await espera(300);
// Scroll vertical empezando encima de una carta deslizable
const r = await p.evaluate(() => { const b = [...document.querySelectorAll("#coleccion .desliza")].find((x) => { const q = x.getBoundingClientRect(); return q.top > 100 && q.bottom < 760; })?.getBoundingClientRect(); return b && { x: b.left + 40, y: b.top + 60 }; });
if (r) { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [r] }); for (let i = 1; i <= 10; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: r.x + 2, y: r.y - 15 * i }] }); await espera(16); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await espera(500);
  const y1 = await p.evaluate(() => scrollY); ok(y1 > y0 + 50, "el desplazamiento vertical sobre una carta sigue funcionando", `${y0}→${y1}`); } else console.log("  (sin carta a la vista para el scroll)");
// Pulsación larga sigue levantando
const c = await p.evaluate(() => { scrollTo(0, 0); document.querySelector('[data-f="estado"][data-v="viendo"]').click(); const b = document.querySelector("#coleccion .desliza").getBoundingClientRect(); return { x: b.left + 40, y: b.top + 60 }; }); await espera(400);
const c2 = await p.evaluate(() => { const b = document.querySelector("#coleccion .desliza").getBoundingClientRect(); return { x: b.left + 40, y: b.top + 60 }; });
const antes = (await estado(uid4)).progreso;
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [c2] }); await espera(520);
ok(await p.evaluate(() => document.body.classList.contains("arrastrando")), "la pulsación larga sigue levantando la carta");
for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: c2.x + 15 * i, y: c2.y }] }); await espera(16); }
ok(await p.evaluate(() => !document.querySelector(".deslizando")), "arrastrando no desliza");
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await espera(900);
ok((await estado(uid4)).progreso === antes, "y no suma");
// ¿Qué veo hoy?
await p.evaluate(() => { location.hash = "#/hoy"; }); await p.waitForSelector("[data-elige]"); await espera(600);
const vistos = new Set();
for (let i = 0; i < 8; i++) { await p.evaluate(() => document.querySelector("[data-elige]").click()); await espera(40); vistos.add(await p.evaluate(() => document.querySelector(".qv-d h3").textContent)); }
ok(vistos.size >= 4, "«Otro» va cambiando", vistos.size + " distintos de " + await p.evaluate(() => document.querySelector(".hoy-que .p-tit small").textContent));
const uidE = await p.evaluate(() => document.querySelector("[data-empieza]").dataset.empieza);
await p.evaluate(() => document.querySelector("[data-empieza]").click()); await espera(1200);
ok((await estado(uidE)).estado === "viendo", "Empezar lo pasa a viendo");
for (const q of ["rato", "peli", "tarde", "maraton", "leer", "da"]) { await p.select('[data-q="tiempo"]', q); ok(await p.evaluate(() => document.querySelector('[data-q="tiempo"]').value) === q, "elegir tiempo: " + q); }
ok(!t.errores.length, "sin errores de consola", t.errores.join(" | "));
await t.cierra();
// Escritorio + aviso de episodio
const t2 = await abre({ db, w: 1440, h: 1000, ls: { ["kiroku:episodios:" + ERIC]: JSON.stringify(Object.fromEntries(ids.map((id) => [id, 1]))) } });
await t2.p.waitForSelector(".vh"); await espera(1000);
ok(/Han salido|Ya ha salido/.test(await t2.p.evaluate(() => document.querySelector("#avisos").textContent)), "avisa de episodios nuevos", await t2.p.evaluate(() => document.querySelector("#avisos").textContent));
await t2.p.reload(); await t2.p.waitForSelector(".vh"); await espera(800);
ok(!/salido/.test(await t2.p.evaluate(() => document.querySelector("#avisos").textContent)), "y solo una vez");
await t2.p.evaluate(() => document.querySelector("[data-elige]").click()); await espera(600);
await t2.p.screenshot({ path: S + "/hoy-pc.png", fullPage: true });
ok(!t2.errores.length, "sin errores", t2.errores.join(" | "));
await t2.cierra(); fin();
