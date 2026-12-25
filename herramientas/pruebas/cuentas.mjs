// 0.9.1: saga = 1, Visto = todos los episodios, Al día, contemplativos, «Sin
// nota» en la tier list, Abandonado al añadir, filtros al visitar y que la
// página no salte al repintar un archivo grande.
import { abre, dbBase, entradas, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ahora = Math.floor(Date.now() / 1000);
const fila = (id, mediaId, titulo, estado, progreso, media, mas = {}) => ({ id, usuario: ERIC, media_id: mediaId, titulo, tipo: "anime", estado, nota: null, comentario: "", progreso,
  anio: 2026, mes: 11, generos: [], recomendado_por: null, creado: "2026-11-01T10:00:00Z", editado: "2026-11-01T10:00:00Z",
  media: { id: mediaId, type: "ANIME", format: "TV", title: { romaji: titulo }, coverImage: {}, genres: ["Action"], duration: 24, ...media }, ...mas });
const u = (n) => `11111111-0000-4000-8000-${String(n).padStart(12, "0")}`;
const mias = [
  fila(u(1), 900, "Saga T1", "visto", 12, { episodes: 12, status: "FINISHED", saga: { id: 900, n: 1, de: 2, t: "Saga" } }, { nota: 8 }),
  fila(u(2), 901, "Saga T2", "pendiente", 0, { episodes: 12, status: "FINISHED", saga: { id: 900, n: 2, de: 2, t: "Saga" } }),
  fila(u(3), 950, "En emisión", "viendo", 2, { episodes: 12, status: "RELEASING", nextAiringEpisode: { episode: 6, airingAt: ahora + 3600 } }),
  fila(u(4), 960, "Terminada", "viendo", 3, { episodes: 12, status: "FINISHED" }),
  fila(u(5), 2471, "Doraemon", "viendo", 500, { episodes: 1787, duration: 11, status: "FINISHED" }),
  fila(u(6), 970, "Vista sin nota", "visto", 24, { episodes: 24, status: "FINISHED" }),
];
const base = () => { const db = dbBase(0); db.entradas = [...mias, ...db.entradas.filter((e) => e.usuario !== ERIC)]; return db; };
const mod = (p, m) => p.evaluate((m) => import(m).then(() => true), m);

{ const t = await abre({ db: base(), w: 1300, h: 900 }), { p } = t;
  await p.waitForSelector(".vh"); await espera(600);
  // Contemplativos: Doraemon no suma episodios ni horas
  const s = await p.evaluate(async () => { const { calcula } = await import("/js/stats.js"); const A = await import("/js/almacen.js"); const s = calcula(A.propias()); return { eps: s.eps, titulos: s.titulos, vistos: s.titulosVistos, cont: s.contemplativos }; });
  ok(s.eps === 12 + 2 + 3 + 24 && s.cont === 1, "Doraemon no suma episodios", JSON.stringify(s));
  ok(s.titulos === 5 && s.vistos === 1, "saga = 1: 5 títulos y 1 visto (la saga a medias, no)", JSON.stringify(s));
  // Al día: solo en lo que se emite y va por detrás
  // 22-12: un solo botón; mantener pulsado +1 pone al día
  const ad = await p.evaluate(() => [...document.querySelectorAll("[data-aldia-n]")].map((b) => b.dataset.mas));
  ok(ad.length === 1, "«al día» solo en lo que se emite", ad.join());
  ok(await p.evaluate(() => !document.querySelector(".vh-aldia")), "y sin un segundo botón");
  await p.evaluate(() => document.querySelector("[data-aldia-n]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))); await espera(800);
  await p.evaluate(() => { const b = document.querySelector("[data-aldia-n]") || document.querySelector(".vh-mas"); b?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); }); await espera(300);
  const pr = await p.evaluate(async () => (await import("/js/almacen.js")).propias().find((e) => e.mediaId === 950));
  ok(pr.progreso === 5 && pr.estado === "viendo", "al día: hasta el 5, el último emitido", `${pr.progreso} ${pr.estado}`);
  // Archivo: con ⧉ Sagas los estados suman el total
  await p.evaluate(() => { localStorage.setItem("kiroku:filtros", JSON.stringify({ agrupa: true, modo: "cartas" })); location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(400);
  const ch = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-f="estado"]')].map((b) => [b.dataset.v, +(b.querySelector("small")?.textContent || 0)])));
  const suma = Object.entries(ch).filter(([k]) => k !== "todos").reduce((a, [, n]) => a + n, 0);
  ok(suma === ch.todos && ch.todos === 5 && ch.viendo === 3 && ch.pendiente === 1, "los estados suman el total; la saga a la que le falta la siguiente está en Pendiente (Eric, 9-12)", JSON.stringify(ch));
  ok(await p.evaluate(() => /Pendiente/.test(document.querySelector('#coleccion .carta-saga[data-saga="900"] .carta-estado')?.textContent || "")), "la carta de la saga dice Pendiente");
  const enFiltro = (v) => p.evaluate(async (v) => { document.querySelector(`[data-f="estado"][data-v="${v}"]`).click(); await new Promise((r) => setTimeout(r, 400)); return !!document.querySelector('#coleccion .carta-saga[data-saga="900"]'); }, v);
  ok(!await enFiltro("viendo") && await enFiltro("pendiente"), "con el filtro Viendo no sale; con Pendiente, sí");
  await p.evaluate(() => document.querySelector('[data-f="estado"][data-v="todos"]').click()); await espera(300);
  // Visto = todos los episodios
  const uidT = u(4), uidE = u(3);
  await p.evaluate(async (id) => (await import("/js/ficha.js")).abre(id), uidT); await p.waitForSelector("#ficha[open] [data-estado]"); await espera(300);
  await p.evaluate(() => document.querySelector('#ficha[open] [data-estado="visto"]').click()); await espera(200);
  let e = await p.evaluate(async (id) => (await import("/js/almacen.js")).entrada(id), uidT);
  ok(e.estado === "visto" && e.progreso === 12, "Visto completa los episodios", `${e.estado} ${e.progreso}`);
  await p.evaluate(() => document.querySelector('#ficha[open] [data-ep="-1"]').click()); await espera(200);
  e = await p.evaluate(async (id) => (await import("/js/almacen.js")).entrada(id), uidT);
  ok(e.estado === "viendo" && e.progreso === 11, "quitar uno vuelve a Viendo", `${e.estado} ${e.progreso}`);
  ok(await p.evaluate(() => !!document.querySelector("#ficha[open] .fi-reg #rgv-mas [data-borra]") && !document.querySelector("#ficha .fi-reg h3 [data-borra]")), "Borrar está en la pestaña «Más»");
  await p.keyboard.press("Escape"); await espera(400);
  await p.evaluate(async (id) => (await import("/js/ficha.js")).abre(id), uidE); await p.waitForSelector("#ficha[open] [data-estado]"); await espera(300);
  ok(await p.evaluate(() => document.querySelector("#ficha[open] [data-aldia]")?.hidden === true), "«Al día» de la ficha, oculto si ya vas al día");
  await p.evaluate(() => document.querySelector('#ficha[open] [data-estado="visto"]').click()); await espera(200);
  e = await p.evaluate(async (id) => (await import("/js/almacen.js")).entrada(id), uidE);
  ok(e.estado === "viendo", "lo que se emite no se puede dar por visto", e.estado);
  ok(await p.evaluate(() => /aún se emite/.test(document.querySelector("#avisos").textContent)), "y lo explica");
  await p.keyboard.press("Escape"); await espera(400);
  // Tier list: fila «Sin nota» con lo terminado sin nota
  await p.evaluate(() => { location.hash = "#/tier"; }); await p.waitForSelector(".tiers"); await espera(300);
  ok(await p.evaluate(() => document.querySelectorAll(".tier-sin .tier-c").length) === 1, "tier list: «Sin nota» con lo terminado sin nota");
  // Desplegables propios: el <select> sigue ahí, oculto, y cambia al elegir
  await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector('[data-sel="orden"] + .dsp-btn'); await espera(300);
  await p.evaluate(() => document.querySelector('[data-sel="orden"] + .dsp-btn').click()); await espera(200);
  await p.evaluate(() => [...document.querySelectorAll(".dsp-lista [data-i]")].find((b) => /Título/.test(b.textContent)).click()); await espera(400);
  ok(await p.evaluate(() => document.querySelector('[data-sel="orden"]').value === "titulo" && /Título/.test(document.querySelector('[data-sel="orden"] + .dsp-btn').textContent)), "desplegable propio: elige y el <select> cambia");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// Al visitar: «No lo he visto», «Su nota» y Abandonado al añadir
{ const db = base(); db.entradas = [...db.entradas.filter((e) => e.usuario !== KAI), ...entradas(KAI, 60)];
  const misIds = new Set(db.entradas.filter((e) => e.usuario === KAI).slice(0, 3).map((e) => e.media_id));
  db.entradas.push(...db.entradas.filter((e) => e.usuario === KAI && misIds.has(e.media_id)).map((e, i) => ({ ...e, id: u(100 + i), usuario: ERIC, estado: "visto" })));
  const t = await abre({ db, w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/@kai/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(500);
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-sel="orden"] option')].some((o) => o.textContent === "Su nota")), "al visitar, el orden dice «Su nota»");
  const antes = await p.evaluate(() => document.querySelector(".resultado-cuenta").textContent);
  await p.evaluate(() => document.querySelector("[data-novisto]").click()); await espera(400);
  const despues = await p.evaluate(() => document.querySelector(".resultado-cuenta").textContent);
  ok(antes !== despues && /57/.test(despues), "«No lo he visto» quita lo que ya terminaste", `${antes} → ${despues}`);
  await p.evaluate(() => document.querySelector("[data-novisto]").click()); await espera(300);
  let abierto = false;
  for (let k = 0; k < 40 && !abierto; k++) { await p.evaluate((k) => document.querySelectorAll("#coleccion .carta")[k].click(), k); await espera(600); abierto = await p.evaluate(() => !!document.querySelector('#ficha[open] [data-alta="abandonado"]')); if (!abierto) { await p.keyboard.press("Escape"); await espera(300); } }
  ok(abierto, "al añadir se puede elegir Abandonado");
  await p.screenshot({ path: `${S}/alta-movil.png` });
  if (abierto) { await p.evaluate(() => document.querySelector('#ficha[open] [data-alta="abandonado"]').click()); await espera(400);
    ok(await p.evaluate(async () => (await import("/js/almacen.js")).propias().some((e) => e.estado === "abandonado")), "y entra como Abandonado"); }
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// Repintar un archivo grande no mueve la página (antes subía más de 1000 px)
for (const [w, movil] of [[390, true], [1400, false]]) {
  const t = await abre({ db: dbBase(300), w, h: 844, movil }), { p } = t;
  await p.waitForSelector(".vh, .hoy"); await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(600);
  for (let i = 0; i < 8; i++) { await p.evaluate(() => scrollBy(0, 3000)); await espera(250); }
  await p.evaluate(() => { const c = [...document.querySelectorAll("#coleccion .carta")].at(-5); c.scrollIntoView({ block: "center" }); return 0; });
  await espera(1200);   // que se pinten los meses de alrededor
  // Dónde está la carta en la pantalla: la página puede no moverse y el contenido sí (24-12)
  const donde = () => p.evaluate(() => { const l = document.querySelectorAll("#coleccion .carta"); return Math.round(l[window.__i ??= l.length - 5].getBoundingClientRect().top); });
  const y0 = await donde(); await p.evaluate(() => document.querySelectorAll("#coleccion .carta")[window.__i].click());
  await espera(800);
  await p.evaluate(() => { const b = document.querySelector("#ficha[open] [data-paso='1']"); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1 })); b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerId: 1 })); });
  await espera(800); await p.keyboard.press("Escape"); await espera(1000);
  const y1 = await donde();
  ok(Math.abs(y1 - y0) < 5, `${w}: puntuar y cerrar no mueve el archivo`, `${y0} → ${y1}`);
  await t.cierra();
}
fin();
