// Tutorial por capítulos: recorre las secciones, no se sale de la pantalla y
// vuelve a donde estabas. También en una cuenta vacía.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const g = (db) => { db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, semanal: null }]; Object.assign(db.perfiles[0], { marco: null, fondo: null, titulo: null, banner: null, escaparate: {}, publico: false }); return db; };
for (const [w, h, movil, n] of [[1400, 900, false, 121], [390, 844, true, 121], [360, 640, true, 121], [1400, 900, false, 0]]) {
  console.log(w, n ? "" : "cuenta vacía");
  const db = g(dbBase(n || 1)); if (!n) db.entradas = [];
  const t = await abre({ db, w, h, movil, ruta: "/_prueba/index.html#/tier" }), { p } = t; await p.waitForSelector("#nav .pestana"); await espera(1800);
  await p.evaluate(async () => (await import("/js/tutorial.js")).arranca()); await espera(400);
  const fallos = [], rutas = new Set(), sin = []; let total = 0;
  for (let k = 0; k < 60; k++) {
    await espera(950);
    const x = await p.evaluate(() => { const b = document.querySelector(".tuto-burbuja").getBoundingClientRect(), f = document.querySelector(".tuto-foco").getBoundingClientRect(), c = document.querySelector(".tuto"); return { t: document.querySelector("#tuto-t").textContent, n: document.querySelector(".tuto-cab small").textContent, b: [b.left, b.top, b.right, b.bottom].map(Math.round), centro: c.classList.contains("centro"), f: [f.top, f.bottom].map(Math.round), hash: location.hash, fin: document.querySelector("[data-tuto=sigue]").textContent === "Empezar", an: document.documentElement.scrollWidth, sw: document.querySelector(".tuto-burbuja").scrollWidth - document.querySelector(".tuto-burbuja").clientWidth, sh: innerHeight }; });
    total++; rutas.add(x.hash); if (x.centro) sin.push(x.t);
    if (x.b[0] < 0 || x.b[1] < 0 || x.b[2] > w || x.b[3] > h || x.sw > 0) fallos.push("burbuja fuera: " + x.t + x.b);
    if (!x.centro && (x.f[1] <= 0 || x.f[0] >= h)) fallos.push("foco fuera: " + x.t + x.f);
    if (movil && w === 390 && ["Lo que tienes a medias", "Invocar", "Tiradas gratis", "Aspecto"].includes(x.t) || (!movil && n && ["Los episodios de la semana", "Invocar", "La ficha"].includes(x.t))) await p.screenshot({ path: `${S}/tuto-${w}-${total}.png` });
    if (x.fin) break;
    await p.evaluate(() => document.querySelector("[data-tuto=sigue]").click());
  }
  ok(total >= 25, "pasos", total); ok(["hoy", "archivo", "perfil", "tier", "temporada", "gacha", "operadores"].every((r) => rutas.has("#/" + r)), "pasa por todas las secciones", [...rutas].join()); ok(!fallos.length, "nada se sale", fallos.join(" | "));
  ok(n ? sin.length <= 3 : sin.length < total, "lo que se enseña está", sin.join(" | "));
  await p.evaluate(() => document.querySelector("[data-tuto=sigue]").click()); await espera(900); ok(await p.evaluate(() => !document.querySelector(".tuto") && location.hash === "#/tier"), "al acabar vuelve a donde estabas");
  if (n === 121 && w === 1400) {
    await p.evaluate(async () => (await import("/js/tutorial.js")).arranca()); await espera(500); await p.evaluate(() => document.querySelector('[data-cap="5"]').click()); await espera(1500); ok(await p.evaluate(() => location.hash === "#/gacha" && document.querySelector("#tuto-t").textContent === "Invocar"), "saltar a un capítulo");
    await p.keyboard.press("ArrowLeft"); await espera(1200); ok(await p.evaluate(() => location.hash) === "#/temporada", "atrás con la flecha cambia de sección");
    for (let k = 0; k < 4; k++) await p.keyboard.press("ArrowRight"); await espera(1500); ok(await p.evaluate(() => document.querySelector("#tuto-t").textContent) === "El álbum", "ir deprisa no se lía", await p.evaluate(() => document.querySelector("#tuto-t").textContent));
    await p.keyboard.press("Escape"); await espera(900); ok(await p.evaluate(() => !document.querySelector(".tuto") && location.hash === "#/tier"), "Esc lo cierra y vuelve");
  }
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
