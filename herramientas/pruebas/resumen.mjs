// Resumen del año como historias (0.9.2): pantallas, toque, mantener,
// deslizar, teclas, que pasen solas, cambiar de año y la imagen del final.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const S = process.env.S;
const db = dbBase(121);
const c = semilla.filter((e) => e.media).slice(3, 6);
db.cartas = c.map((e, i) => ({ usuario: ERIC, media_id: e.mediaId, pozo: "anime", rareza: ["r", "ssr", "sr"][i], media: e.media, numero: i + 1, veces: 1, brillante: i === 1, creado: "2026-11-28T10:00:00Z" }));
db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0 }];
const pantalla = (p) => p.evaluate(() => document.querySelector(".wr-marco")?.dataset.pantalla);
const terminaAnimaciones = (p) => p.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));

for (const [w, h, movil, nombre] of [[1280, 900, false, "pc"], [390, 844, true, "movil"]]) {
  const t = await abre({ db, w, h, movil, real: process.env.REAL === "1" }); const { p } = t;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector("[data-resumen]");
  await espera(1200);
  await p.evaluate(() => document.querySelector("[data-resumen]").click());
  await p.waitForSelector(".wrapped[open] .wp-portada", { timeout: 8000 });
  const ids = await p.evaluate(async () => { const m = await import("/js/resumen.js"), A = await import("/js/almacen.js"); return m.aniosCon(A.propias()); });
  ok(true, `${nombre}: se abre en la portada`, ids.join(","));
  // Marco: 9:16 en el ordenador, toda la pantalla en el móvil
  const m = await p.evaluate(() => { const r = document.querySelector(".wr-marco").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  ok(movil ? m[0] === w && m[1] === h : Math.abs(m[0] / m[1] - 9 / 16) < .01, `${nombre}: tamaño del marco`, m.join("×"));
  const n = await p.evaluate(() => document.querySelectorAll(".wr-barras i").length);
  // Recorrer todas con →, con una captura de cada una
  const vistas = [];
  for (let k = 0; k < n; k++) {
    await espera(250); await terminaAnimaciones(p); await espera(150);
    const id = await pantalla(p); vistas.push(id);
    await p.screenshot({ path: `${S}/wr-${nombre}-${k}-${id}.png` });
    // Nada se sale del marco por abajo
    const sale = await p.evaluate(() => { const m = document.querySelector(".wr-marco").getBoundingClientRect(); return [...document.querySelectorAll(".wr-pant *")].filter((e) => !e.closest(".wr-muro, .wr-jp, .solo-lector") && e.getBoundingClientRect().bottom > m.bottom + 1 && e.getBoundingClientRect().height).map((e) => e.className || e.tagName).slice(0, 3); });
    ok(!sale.length, `${nombre}: ${id} cabe`, sale.join(" "));
    if (k < n - 1) await p.keyboard.press("ArrowRight");
  }
  ok(vistas[0] === "portada" && vistas.at(-1) === "final" && new Set(vistas).size === n, `${nombre}: ${n} pantallas`, vistas.join(" › "));
  await p.keyboard.press("ArrowRight"); await espera(200); ok(await pantalla(p) === "final", `${nombre}: la última se queda`);
  // La imagen
  await p.waitForSelector(".wrapped [data-baja]:not([disabled])", { timeout: 25000 });
  const url = await p.evaluate(() => new Promise((r) => { try { document.querySelector(".wrapped canvas").toBlob((b) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch (e) { r("ERR " + e.message); } }));
  ok(url.startsWith("data:image/png"), `${nombre}: el canvas se puede exportar (no contaminado)`, Math.round(url.length * .75 / 1024) + " KB");
  if (url.startsWith("data:") && movil) writeFileSync(S + "/resumen.png", Buffer.from(url.split(",")[1], "base64"));
  // ← vuelve; tocar a la izquierda vuelve, a la derecha avanza
  await p.keyboard.press("ArrowLeft"); await espera(200); ok(await pantalla(p) === vistas.at(-2), `${nombre}: ← vuelve`);
  const caja = await p.evaluate(() => { const r = document.querySelector(".wr-marco").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const toca = async (fx, fy = .6, ms = 60) => { await p.mouse.move(caja.x + caja.w * fx, caja.y + caja.h * fy); await p.mouse.down(); await espera(ms); await p.mouse.up(); await espera(250); };
  await toca(.12); ok(await pantalla(p) === vistas.at(-3), `${nombre}: tocar a la izquierda vuelve`);
  await toca(.8); ok(await pantalla(p) === vistas.at(-2), `${nombre}: tocar a la derecha avanza`);
  // Mantener pulsado pausa (la barra no avanza) y al soltar no cambia de pantalla
  await p.evaluate(() => document.querySelector("[data-otra]") || null);
  await p.keyboard.press("Home"); // nada
  await p.evaluate(() => {});
  await p.mouse.move(caja.x + caja.w * .7, caja.y + caja.h * .5); await p.mouse.down(); await espera(400);
  const b1 = await p.evaluate(() => getComputedStyle(document.querySelectorAll(".wr-barras b")[[...document.querySelectorAll(".wr-barras b")].findIndex((b) => b.style.getPropertyValue("--p") !== "1")]).getPropertyValue("--p"));
  const pausado = await p.evaluate(() => document.querySelector(".wrapped").classList.contains("pausado"));
  await espera(800);
  const b2 = await p.evaluate(() => getComputedStyle(document.querySelectorAll(".wr-barras b")[[...document.querySelectorAll(".wr-barras b")].findIndex((b) => b.style.getPropertyValue("--p") !== "1")]).getPropertyValue("--p"));
  await p.mouse.up(); await espera(250);
  ok(pausado && b1 === b2 && await pantalla(p) === vistas.at(-2), `${nombre}: mantener pulsado pausa y no cambia`, `${b1} → ${b2}`);
  // Pasa sola: la portada dura 5 s
  await p.keyboard.press("ArrowLeft"); for (let k = 0; k < n; k++) await p.keyboard.press("ArrowLeft");
  ok(await pantalla(p) === "portada", `${nombre}: vuelta al principio`);
  await espera(5600); ok(await pantalla(p) === vistas[1], `${nombre}: pasa sola a la siguiente`, await pantalla(p));
  // El botón de pausa la para
  await p.click("[data-pausa]"); const antes = await pantalla(p); await espera(6800); ok(await pantalla(p) === antes, `${nombre}: con pausa no pasa`); await p.click("[data-pausa]");
  // Deslizar a la izquierda avanza; hacia abajo cierra
  const desliza = async (dx, dy) => { await p.mouse.move(caja.x + caja.w * .5, caja.y + caja.h * .4); await p.mouse.down(); await p.mouse.move(caja.x + caja.w * .5 + dx, caja.y + caja.h * .4 + dy, { steps: 6 }); await p.mouse.up(); await espera(300); };
  const a0 = vistas.indexOf(await pantalla(p)); await desliza(-140, 0); ok(vistas.indexOf(await pantalla(p)) === a0 + 1, `${nombre}: deslizar avanza`);
  await desliza(0, 200); ok(await p.evaluate(() => !document.querySelector(".wrapped").open), `${nombre}: deslizar hacia abajo cierra`);
  // Otro año, desde la portada
  if (ids.length > 1) {
    await p.evaluate(() => document.querySelector("[data-resumen]").click()); await p.waitForSelector(".wp-portada [data-anio]");
    await p.evaluate((a) => document.querySelector(`.wp-portada [data-anio="${a}"]`).click(), ids.at(-1)); await espera(300);
    ok(await p.evaluate((a) => document.querySelector(".wr-logo").textContent.includes(a) && document.querySelector(`[data-anio="${a}"]`).getAttribute("aria-pressed") === "true", ids.at(-1)), `${nombre}: cambia de año`);
    await p.keyboard.press("Escape"); await espera(200);
  }
  if (!movil) {
    const calc = await p.evaluate(async () => { const m = await import("/js/resumen.js"), A = await import("/js/almacen.js"); return m.aniosCon(A.propias()).map((a) => { const d = m.datosDelAnio(a, A.propias(), A.coleccionPropia().cartas); return { a, t: d.titulos, h: Math.round(d.horas), meses: d.meses.reduce((x, y) => x + y, 0), g: d.generos.length, al: d.anilist }; }); });
    console.log(JSON.stringify(calc));
    const an = calc.map((x) => x.t).reduce((a, b) => a + b, 0); ok(an === db.entradas.filter((e) => e.usuario === ERIC && e.anio && e.estado !== "pendiente").length, "cuadra con los registros con año", an);
  }
  ok(!t.errores.length, `${nombre}: sin errores`, t.errores.join("|")); await t.cierra();
}

// Sin animaciones: las cifras salen ya puestas
{
  const t = await abre({ db, w: 390, h: 844, movil: true, ls: { "kiroku:animaciones": "nunca" } }); const { p } = t;
  await p.waitForSelector(".vh"); await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector("[data-resumen]"); await espera(800);
  await p.evaluate(() => document.querySelector("[data-resumen]").click()); await p.waitForSelector(".wp-portada");
  await p.keyboard.press("ArrowRight"); await espera(60);
  ok(await p.evaluate(() => { const b = document.querySelector("[data-cuenta]"); return b && b.textContent === Number(b.dataset.cuenta).toLocaleString("es-ES", { minimumFractionDigits: +b.dataset.dec, maximumFractionDigits: +b.dataset.dec }); }), "sin animaciones: la cifra ya está");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
// Con IMG=1 (portadas de verdad): una portada que el navegador ya tiene en caché
// sin CORS (como las del Archivo) se puede dibujar igual en el canvas (8-12)
if (process.env.IMG === "1") {
  const t = await abre({ db, w: 1280, h: 900, imagenes: true }); const { p } = t; await p.waitForSelector(".vh, .hoy");
  const u = semilla.find((e) => e.media?.coverImage?.large).media.coverImage.large;
  const r = await p.evaluate(async (u) => {
    const carga = (src, cors) => new Promise((ok) => { const im = new Image(); if (cors) im.crossOrigin = "anonymous"; im.onload = () => ok("bien"); im.onerror = () => ok("falla"); im.src = src; });
    await carga(u, false);                       // la del Archivo
    return [await carga(u, true), await carga(u + "?cors=1", true)];
  }, u);
  ok(r[1] === "bien", "portada en caché sin CORS: con ?cors=1 se puede usar", `sin arreglo: ${r[0]}, con arreglo: ${r[1]}`);
  await t.cierra();
}
fin();
