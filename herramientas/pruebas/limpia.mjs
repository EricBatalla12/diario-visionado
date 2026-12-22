// La 1.0.2, «más limpio» (22-12, Eric: «quita los kanjis de las cajas del
// escaparate» y las ideas para limpiar la interfaz): iconos en la cabecera,
// el Perfil en pestañas, pistas que se van, explicaciones plegadas y menos kanji
import { abre, dbBase, espera, ok, fin, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ve = async (p, h, sel) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 9000 }); await espera(700); };
const jp = /[\u4e00-\u9fff]/;
for (const [w, h, movil] of [[1400, 950, false], [390, 844, true]]) {
  console.log(w);
  const t = await abre({ w, h, movil }), { p } = t; await p.waitForSelector(".hoy"); await espera(600);
  // Cabecera: icono, sin 便 ni 受; con nombre solo en pantallas anchas
  const cab = await p.evaluate(() => ["#btn-buzon"].map((s) => { const b = document.querySelector(s); return { svg: !!b.querySelector("svg"), kanji: /[\u4e00-\u9fff]/.test(b.textContent), txt: getComputedStyle(b.querySelector(".bz-txt")).display !== "none", al: b.getAttribute("aria-label") }; }));
  ok(cab.every((x) => x.svg && !x.kanji && x.al), "Buzón (con Mensajes dentro): icono, sin kanji y con su nombre para lectores", JSON.stringify(cab));
  ok(await p.evaluate(() => !document.querySelector("#btn-msj")), "un solo botón: sin el de Mensajes aparte (22-12)");
  ok(cab[0].txt === !movil, movil ? "en el móvil, solo el icono" : "en el ordenador, también el nombre");
  // Pista: sale hoy; con cinco días ya vistos, no
  ok(await p.evaluate(() => !!document.querySelector(".vh-pista")), "la pista de deslizar sale los primeros días");
  await p.evaluate(() => { localStorage.setItem("kiroku:pista:desliza", JSON.stringify({ n: 5, d: "2000-01-01" })); location.hash = "#/archivo"; });
  await espera(700); await ve(p, "#/hoy", ".hoy");
  ok(await p.evaluate(() => !document.querySelector(".vh-pista")), "y al sexto día ya no");
  // Perfil en pestañas
  await ve(p, "#/perfil", ".pf-pest");
  const vis = () => p.evaluate(() => [...document.querySelectorAll(".pf-tab")].filter((x) => !x.hidden).map((x) => x.dataset.pf).join());
  ok(await p.evaluate(() => [...document.querySelectorAll("[data-pf-ir]")].map((b) => b.dataset.pfIr).join()) === "escaparate,cifras,logros" && await vis() === "escaparate", "Perfil: tres pestañas, empieza en el escaparate");
  ok(await p.evaluate(() => !document.querySelector(".wg > h3 > i") && [...document.querySelectorAll(".wg > h3")].every((x) => !/[\u4e00-\u9fff]/.test(x.textContent))), "las cajas del escaparate, sin kanji");
  await p.screenshot({ path: `${S}/limpia-perfil-${w}.png` });
  await p.evaluate(() => document.querySelector('[data-pf-ir="logros"]').click()); await espera(300);
  ok(await vis() === "logros" && await p.evaluate(() => document.querySelector(".p-logros").getClientRects().length > 0 && document.querySelector('[data-pf-ir="logros"]').getAttribute("aria-selected") === "true"), "Logros, a un toque");
  await ve(p, "#/hoy", ".hoy"); await ve(p, "#/perfil", ".pf-pest");
  ok(await vis() === "logros", "la pestaña se recuerda al volver");
  await ve(p, "#/perfil/cifras", ".pf-pest");
  ok(await vis() === "cifras" && await p.evaluate(() => document.querySelector(".p-sinc").getClientRects().length > 0), "#/perfil/cifras abre Estadísticas");
  await p.evaluate(() => document.querySelector('[data-pf-ir="escaparate"]').click()); await espera(500);
  ok(await p.evaluate(() => { const c = document.querySelector(".wgs"); return c && c.getBoundingClientRect().height > 100; }), "al volver al escaparate se coloca bien");
  // Privacidad: sin kanji en los botones; lo largo, plegado
  await ve(p, "#/perfil/editar-privacidad", "#privacidad .pv-fila");
  ok(await p.evaluate(() => [...document.querySelectorAll(".pv-niveles button")].every((b) => !/[\u4e00-\u9fff]/.test(b.textContent))), "Privacidad: los botones, sin kanji");
  ok(await p.evaluate(() => !!document.querySelector("#ajustes-publico details.pv-mas:not([open])") && !!document.querySelector("#ajustes-cuenta details.pv-mas:not([open])")), "«¿Qué enseña?» y lo de otra cuenta de Google, plegados");
  ok(await p.evaluate(() => [...document.querySelectorAll(".ed-pest")].every((x) => !/[\u4e00-\u9fff]/.test(x.textContent))), "las pestañas de Editar perfil, sin kanji");
  await p.screenshot({ path: `${S}/limpia-priv-${w}.png` });
  // Gente: invitar plegado sin nadie a medias
  await ve(p, "#/operadores", ".ops-lista");
  const inv = await p.evaluate(() => { const d = document.querySelector(".inv-plegable"); return d ? d.open : "sin"; });
  ok(inv === false || inv === "sin", "Gente: el enlace para invitar, plegado", String(inv));
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nada se sale por los lados");
  ok(!t.errores.length, "sin errores", t.errores.join("|"));
  await t.cierra();
}
// El perfil de otro sin escaparate empieza en Estadísticas
{ const db = dbBase(121); for (const x of db.perfiles) x.escaparate = { w: [] };
  const t = await abre({ db, ses: KAI, w: 1200, h: 900 }), { p } = t; await p.waitForSelector(".hoy");
  await ve(p, "#/@eric/perfil", ".pf-pest");
  ok(await p.evaluate(() => !document.querySelector('[data-pf-ir="escaparate"]') && [...document.querySelectorAll(".pf-tab")].filter((x) => !x.hidden).map((x) => x.dataset.pf).join() === "cifras"), "sin escaparate que ver: sin esa pestaña, en Estadísticas");
  await t.cierra(); }
fin();
