// Eric (20-12): «en el móvil, cuando cambias de pestaña desaparece la barra de
// abajo». Era la transición entre vistas: la vista se animaba en una capa por
// encima de todo y tapaba la barra (y la cabecera) mientras duraba. Ahora las
// dos tienen su propia capa, encima y quietas. Con las animaciones a 1/10, a
// mitad del cambio: la barra y la cabecera van en su capa y la vista no.
import { abre, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
for (const [w, h, movil] of [[390, 844, true], [1300, 900, false]]) {
  const t = await abre({ w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(600);
  const cdp = await p.target().createCDPSession();
  await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
  await p.evaluate(() => scrollTo(0, 600));
  await p.evaluate(() => document.querySelector('#nav a[href="#/archivo"]').click()); await espera(250);
  const r = await p.evaluate(() => ({ vt: document.documentElement.classList.contains("vt-vista"),
    nav: getComputedStyle(document.querySelector("#nav")).viewTransitionName, cab: getComputedStyle(document.querySelector(".cab")).viewTransitionName,
    vista: getComputedStyle(document.querySelector("#vista")).viewTransitionName,
    on: document.querySelector("#nav .pestana.on")?.getAttribute("href") }));
  ok(r.vt, `${w}: a mitad del cambio de pestaña`, JSON.stringify(r));
  ok(r.nav === "kiroku-nav" && r.cab === "kiroku-cab" && r.vista === "vista", `${w}: la barra y la cabecera van en su propia capa (encima de la vista)`);
  ok(r.on === "#/archivo", `${w}: y la barra ya marca la pestaña nueva`, r.on);
  await p.screenshot({ path: `${S}/barra-${w}.png` });
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 }); await espera(800);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
