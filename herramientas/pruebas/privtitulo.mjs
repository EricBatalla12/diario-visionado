// 1.0 (D): privacidad por título. En la ficha, «🔓 Visible» → «🔒 Solo yo» (con su
// nota y Deshacer) y se guarda; en tu Archivo, el candado en la carta y el botón
// «🔒 Solo yo» que enseña solo esos. Desde otra cuenta (Kai): ni en su archivo, ni
// en «quién lo ha visto» (el enlace público, en pg_privtitulo.sql). Sin la migración, sin botón.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const D = (p) => p.evaluate(() => window.__fakeDb());
const abreFicha = (p, uid) => p.evaluate(async (uid) => (await import("/js/ficha.js")).abre(uid), uid);
const cierraFicha = (p) => p.evaluate(async () => (await import("/js/ficha.js")).cierra());

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  const yo = db.perfiles.find((x) => x.id === ERIC);
  Object.assign(yo, { ve_archivo: "todos", ve_comentarios: "todos", publico: true });
  const e = db.entradas.find((x) => x.usuario === ERIC && x.media_id && x.estado === "visto");
  Object.assign(e, { comentario: "lo que pensé", nota: 9.5 });
  // Kai tiene el mismo título (para «quién lo ha visto» desde su lado)
  const k = db.entradas.find((x) => x.usuario === KAI && x.media_id);
  if (k) Object.assign(k, { media_id: e.media_id, media: e.media, titulo: e.titulo });

  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy");
  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] [data-solo-yo]", { timeout: 6000 }).catch(() => {});
  const antes = await p.evaluate(() => ({ b: document.querySelector("dialog[open] [data-solo-yo]")?.textContent, nota: document.querySelector("dialog[open] .fi-solo-nota")?.hidden }));
  ok(antes.b === "🔓 Visible" && antes.nota === true, `${w}: en Tu registro, «🔓 Visible»`, JSON.stringify(antes));
  await p.click("dialog[open] [data-solo-yo]"); await espera(300);
  const desp = await p.evaluate(() => ({ b: document.querySelector("dialog[open] [data-solo-yo]")?.textContent, on: document.querySelector("dialog[open] [data-solo-yo]")?.getAttribute("aria-pressed"),
    nota: document.querySelector("dialog[open] .fi-solo-nota")?.hidden, aviso: [...document.querySelectorAll(".aviso")].map((a) => a.textContent).join("|") }));
  ok(desp.b === "🔒 Solo yo" && desp.on === "true" && desp.nota === false, `${w}: al pulsarlo, «🔒 Solo yo» y la nota «Solo lo ves tú»`, JSON.stringify(desp));
  ok(/solo lo ves tú/.test(desp.aviso) && /Deshacer/.test(desp.aviso), `${w}: avisa, con Deshacer`, desp.aviso);
  await p.evaluate(() => document.querySelector("dialog[open] .fi-reg").scrollIntoView({ block: "start" })); await espera(200);
  await p.screenshot({ path: `${S}/privtitulo-ficha-${w}.png` });
  await p.waitForFunction((id) => window.__fakeDb().entradas.find((x) => x.id === id)?.solo_yo === true, { timeout: 8000 }, e.id).catch(() => {});
  ok((await D(p)).entradas.find((x) => x.id === e.id)?.solo_yo === true, `${w}: se guarda en la base de datos`);
  // Deshacer y volver a ponerlo
  await p.evaluate(() => [...document.querySelectorAll(".aviso button")].find((b) => /Deshacer/.test(b.textContent))?.click()); await espera(300);
  ok(await p.evaluate(() => document.querySelector("dialog[open] [data-solo-yo]")?.textContent) === "🔓 Visible", `${w}: Deshacer lo deja visible`);
  await p.click("dialog[open] [data-solo-yo]"); await espera(200);
  await cierraFicha(p); await espera(300);

  // El Archivo
  await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta", { timeout: 8000 }); await espera(500);
  const arch = await p.evaluate((uid) => ({ candado: Boolean(document.querySelector(`.carta[data-uid="${uid}"] .carta-solo`)) || [...document.querySelectorAll(".carta-saga")].some((c) => c.querySelector(".carta-solo")),
    boton: document.querySelector(".filtros [data-solo-yo]")?.textContent.trim(), cartas: document.querySelectorAll("#coleccion .carta").length }), e.id);
  ok(arch.candado, `${w}: en el Archivo, la carta lleva el 🔒`);
  ok(/Solo yo\s*1/.test(arch.boton || ""), `${w}: y hay un botón «🔒 Solo yo 1»`, arch.boton);
  await p.click("[data-filtros]"); await espera(200);   // va dentro de «Filtros» (fase 3)
  await p.click(".filtros [data-solo-yo]"); await espera(500);
  const solo = await p.evaluate(() => ({ n: document.querySelectorAll("#coleccion .carta").length, cuenta: document.querySelector(".resultado-cuenta")?.textContent }));
  ok(solo.n === 1, `${w}: al pulsarlo, solo esa (1 de ${arch.cartas})`, JSON.stringify(solo));
  await p.screenshot({ path: `${S}/privtitulo-archivo-${w}.png` });
  await p.click(".filtros [data-solo-yo]"); await espera(300);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|"));
  const dbDespues = await D(p);
  await t.cierra();

  // Desde Kai: no está en ningún sitio
  const t2 = await abre({ db: dbDespues, ses: KAI, w, h, movil }), { p: q } = t2;
  await q.waitForSelector(".hoy"); await espera(600);
  const kai = await q.evaluate(async ({ ERIC, KAI, id, media, alias }) => {
    const n = await import("/js/nube.js");
    const suyas = await n.entradasDe(ERIC), otros = await n.otrosDe(media, KAI);
    return { enSuArchivo: suyas.some((x) => x.id === id), cuantas: suyas.length, enOtros: otros.some((x) => x.usuario === ERIC), enOtrosN: otros.length };
  }, { ERIC, KAI, id: e.id, media: e.media_id, alias: yo.alias });
  ok(!kai.enSuArchivo && kai.cuantas > 0, `${w}: Kai lee el archivo de Eric sin él (${kai.cuantas} entradas)`, JSON.stringify(kai));
  ok(!kai.enOtros, `${w}: y en «quién lo ha visto» de ese título no sale Eric`, JSON.stringify(kai));
  await q.evaluate((a) => { location.hash = `#/@${a}/archivo`; }, yo.alias); await q.waitForSelector("#coleccion .carta", { timeout: 8000 }).catch(() => {}); await espera(600);
  ok(await q.evaluate((t) => ![...document.querySelectorAll("#coleccion .carta h3")].some((h) => h.textContent === t), e.titulo), `${w}: visitando su Archivo, no está`);
  ok(await q.evaluate(() => !document.querySelector(".filtros [data-solo-yo], .carta-solo")), `${w}: ni botón ni candados en lo de otro`);
  ok(!t2.errores.length, `${w}: Kai, sin errores`, t2.errores.join("|"));
  await t2.cierra();
}

// Sin la migración: ni botón ni filtro, y todo carga
{
  const db = dbBase(30);
  const e = db.entradas.find((x) => x.usuario === ERIC && x.media_id);
  const t = await abre({ db, ls: { "fake-sinsoloyo": "1" } }), { p } = t;
  await p.waitForSelector(".hoy");
  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] .fi-reg", { timeout: 6000 }); await espera(300);
  ok(await p.evaluate(() => !document.querySelector("dialog[open] [data-solo-yo]")), "sin la migración, no hay botón");
  await cierraFicha(p);
  await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta", { timeout: 8000 }); await espera(300);
  ok(await p.evaluate(() => document.querySelectorAll("#coleccion .carta").length > 0 && !document.querySelector(".filtros [data-solo-yo]")), "y el Archivo carga, sin el filtro");
  ok(!t.errores.length, "sin la migración, sin errores", t.errores.join("|"));
  await t.cierra();
}
fin();
