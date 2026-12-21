// 0.9.7: la portada vuela a la ficha y vuelve (Hoy y Archivo), la transición entre pestañas,
// la barra del +1 y que con las animaciones quitadas no pase nada de esto
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
let k = 0;
const db = dbBase(121, (e) => { if (e.usuario !== ERIC || !e.media || e.tipo !== "anime" || k >= 4) return e; k++; return { ...e, estado: "viendo", progreso: 4, media: { ...e.media, episodes: 12, status: "FINISHED" } }; });
for (const [n, w, h, movil] of [["pc", 1400, 1000, false], ["movil", 390, 844, true]]) {
  const t = await abre({ db, w, h, movil, imagenes: true }); const { p } = t; p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".vh"); await espera(2000);
  await p.evaluate(() => document.querySelector("#avisos")?.replaceChildren());
  // Abrir: tiene que haber una transición con la portada
  await p.evaluate(() => { window.__vt = []; const o = document.startViewTransition.bind(document); document.startViewTransition = (f) => { const v = o(f); window.__vt.push(v); return v; }; });
  await p.click(".vh .vh-abre"); await espera(140);
  const grupo = await p.evaluate(() => document.getAnimations().some((a) => a.effect?.pseudoElement === "::view-transition-group(kiroku-portada)"));
  ok(grupo, n + ": al abrir, la portada vuela (hay ::view-transition-group(kiroku-portada))");
  await p.screenshot({ path: `${S}/vuelo-${n}-ida.png` });
  await espera(700);
  ok(await p.evaluate(() => document.querySelector("#ficha").open), n + ": la ficha queda abierta");
  
  ok(await p.evaluate(() => !document.querySelector("[style*='view-transition-name']")), n + ": no queda ningún nombre puesto tras la ida");
  // Cerrar con Esc
  await p.keyboard.press("Escape"); await espera(140);
  ok(await p.evaluate(() => document.getAnimations().some((a) => a.effect?.pseudoElement === "::view-transition-group(kiroku-portada)")), n + ": al cerrar con Esc, vuelve volando");
  await p.screenshot({ path: `${S}/vuelo-${n}-vuelta.png` });
  await espera(700);
  ok(await p.evaluate(() => !document.querySelector("#ficha").open), n + ": la ficha se cierra");
  ok(await p.evaluate(() => !document.querySelector("#ficha").classList.contains("vuela")), n + ": todo vuelve como estaba");
  ok(await p.evaluate(() => !document.querySelector("[style*='view-transition-name']")), n + ": sin nombres sueltos tras la vuelta");
  // Cerrar con ✕ y tras sumar dentro de la ficha (Hoy se repinta)
  await p.click(".vh .vh-abre"); await espera(800);
  await p.evaluate(() => document.querySelector("#ficha [data-cierra]").click()); await espera(800);
  ok(await p.evaluate(() => !document.querySelector("#ficha").open && !document.querySelector("#ficha").classList.contains("vuela")), n + ": ✕ también cierra y limpia");
  // Pulsar +1: la barra se anima desde donde estaba
  const uid = await p.evaluate(() => document.querySelector(".vh").dataset.uid);
  await p.evaluate((u) => document.querySelector(`[data-mas="${u}"]`).click(), uid); await espera(60);
  ok(await p.evaluate((u) => document.querySelector(`.vh[data-uid="${u}"] .vh-barra i`).getAnimations().length > 0 && document.querySelector(`.vh[data-uid="${u}"] .vh-prog em`).classList.contains("sube"), uid), n + ": +1 anima la barra y la cifra");
  // Entre pestañas: transición solo de la vista
  await espera(1500);
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(60);
  // En el móvil (21-12), un fundido CSS en vez de View Transition, que era lo lento
  ok(await p.evaluate((m) => m ? document.querySelector("#vista").classList.contains("entra") && !document.documentElement.classList.contains("vt-vista")
    : document.getAnimations().some((a) => a.effect?.pseudoElement === "::view-transition-new(vista)"), n === "movil"), n + (n === "movil" ? ": al cambiar de pestaña, la vista entra con un fundido corto" : ": al cambiar de pestaña, la vista entra con transición"));
  await p.waitForSelector("#coleccion .carta"); await espera(900);
  ok(await p.evaluate(() => !document.documentElement.classList.contains("vt-vista")), n + ": y la clase se quita al acabar");
  // Desde una carta del Archivo
  await p.click("#coleccion .carta"); await espera(140);
  ok(await p.evaluate(() => document.getAnimations().some((a) => a.effect?.pseudoElement === "::view-transition-group(kiroku-portada)")), n + ": desde el Archivo, la portada vuela");
  await p.screenshot({ path: `${S}/vuelo-${n}-archivo.png` });
  await espera(700);
  ok(await p.evaluate(() => document.querySelector("#ficha").open), n + ": y la ficha se abre");
  if (movil) await p.evaluate(() => document.querySelector("#ficha [data-cierra]").click()); else await p.mouse.click(5, h - 60);
  await espera(140);
  ok(await p.evaluate(() => document.getAnimations().some((a) => a.effect?.pseudoElement === "::view-transition-group(kiroku-portada)")), n + (movil ? ": ✕ la cierra volando" : ": pulsar fuera la cierra volando"));
  await espera(700);
  ok(await p.evaluate(() => !document.querySelector("#ficha").open && !document.querySelector("[style*='view-transition-name']")), n + ": cerrada y limpia");
  await p.evaluate(() => { location.hash = "#/hoy"; }); await p.waitForSelector(".vh"); await espera(900);
  // Con animaciones «nunca», nada de esto
  await espera(2500); await p.evaluate(() => { localStorage.setItem("kiroku:animaciones", "nunca"); }); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".vh"); await espera(1500);
  await p.evaluate(() => { window.__n = 0; const o = document.startViewTransition.bind(document); document.startViewTransition = (f) => { window.__n++; return o(f); }; });
  await p.click(".vh .vh-abre"); await espera(300);
  ok(await p.evaluate(() => window.__n === 0 && document.querySelector("#ficha").open), n + ": con animaciones quitadas, la ficha se abre sin transición");
  await p.keyboard.press("Escape"); await espera(300);
  ok(!t.errores.length, n + ": sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
