// Reto del año (1.0, Y): ponérselo en Hoy (títulos u horas), la barra y el
// ritmo, «Ahora no», cambiarlo, quitarlo con Deshacer, diciembre (el del año
// siguiente), el widget del escaparate (el tuyo y el de otro) y el logro
// «Palabra cumplida». Se guarda en `perfiles.escaparate.rt`.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const MARZO = "2027-03-15T12:00:00+01:00", DICIEMBRE = "2027-12-10T12:00:00+01:00";
// 6 de las primeras de Eric, Vistas en 2027; el resto como estén
const db = (rtEric, rtKai, n2027 = 6) => {
  const d = dbBase(30, (e, i) => i < n2027 ? { ...e, estado: "visto", anio: 2027, mes: 2 } : e.anio === 2027 ? { ...e, anio: 2025 } : e);
  d.entradas = d.entradas.map((e) => e.usuario === KAI && e.anio === 2027 ? { ...e, anio: 2025 } : e);
  for (const p of d.perfiles) { if (p.id === ERIC && rtEric) p.escaparate = { rt: rtEric }; if (p.id === KAI && rtKai) p.escaparate = { rt: rtKai }; }
  return d;
};
const rt = (p) => p.evaluate((id) => window.__fakeDb().perfiles.find((x) => x.id === id).escaparate?.rt ?? null, ERIC);
const texto = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() || null, sel);
const pulsa = (p, sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso, .avisos > *")].map((x) => x.textContent).join(" | "));

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  // 1. Sin reto, en marzo: la oferta en Hoy
  let t = await abre({ db: db(null, null), w, h, movil, fecha: MARZO }), { p } = t;
  await p.waitForSelector(".hoy-cab", { timeout: 9000 });
  ok(/Reto 2027/.test(await texto(p, "#hoy-reto .p-tit") || ""), `${w}: sin reto, Hoy ofrece «Reto 2027»`);
  ok(/también lo que ya llevas/.test(await texto(p, ".rt-oferta") || ""), `${w}: avisa de que cuenta lo ya visto`);
  // Ponérselo: menos del mínimo no vale
  await pulsa(p, "[data-rt-cambia]"); await p.waitForSelector(".rt-form");
  await p.evaluate(() => { const f = document.querySelector(".rt-form"); f.meta.value = "5"; f.requestSubmit(); }); await espera(500);
  ok((await rt(p)) === null && /entre 12 y 2\.?000/.test(await avisos(p)), `${w}: menos de 12 títulos no se guarda`, await avisos(p));
  await p.evaluate(() => { const f = document.querySelector(".rt-form"); f.meta.value = "12"; f.requestSubmit(); }); await espera(1200);
  ok(JSON.stringify(await rt(p)) === "[[2027,12,\"t\"]]", `${w}: se guarda en el perfil`, JSON.stringify(await rt(p)));
  const barra = await texto(p, "#hoy-reto .rt-barra");
  ok(/6\s*\/ 12 títulos/.test(barra) && /50 %/.test(barra), `${w}: la barra: 6 de 12 (50 %)`, barra);
  ok(/Vas 4 títulos por delante/.test(barra), `${w}: el ritmo (el 15-3 tocarían 2)`, barra);
  const caja = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, r: document.querySelector("#hoy-reto").getBoundingClientRect().width }));
  ok(caja.ancho <= w, `${w}: no se sale de lado`, JSON.stringify(caja));
  await p.evaluate(() => document.querySelector("#hoy-reto").scrollIntoView({ block: "center" })); await espera(300);
  await p.screenshot({ path: `${S}/reto-hoy-${w}.png` });
  // Cambiar a horas
  await pulsa(p, "[data-rt-cambia]"); await p.waitForSelector(".rt-form");
  await p.evaluate(() => document.querySelector('[data-rt-tipo="h"]').click());
  ok(await p.evaluate(() => document.querySelector(".rt-form").meta.value) === "300" && /Horas de lo que apuntes/.test(await texto(p, ".rt-ayuda")), `${w}: «Horas» cambia el número y la explicación`);
  await p.evaluate(() => { const f = document.querySelector(".rt-form"); f.meta.value = "50"; f.requestSubmit(); }); await espera(1200);
  ok(JSON.stringify(await rt(p)) === "[[2027,50,\"h\"]]" && /\/ 50 horas/.test(await texto(p, "#hoy-reto .rt-barra")), `${w}: reto en horas`, await texto(p, "#hoy-reto .rt-barra"));
  // Quitar y Deshacer
  await pulsa(p, "[data-rt-quita]"); await espera(1000);
  ok((await rt(p)) === null && !(await p.$("#hoy-reto")), `${w}: «Quitar» lo borra (y no vuelve a ofrecerlo)`);
  await p.evaluate(() => [...document.querySelectorAll(".avisos button, .aviso button")].find((x) => /Deshacer/.test(x.textContent))?.click()); await espera(1200);
  ok(JSON.stringify(await rt(p)) === "[[2027,50,\"h\"]]", `${w}: Deshacer lo devuelve`, JSON.stringify(await rt(p)));
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}

// 2. «Ahora no»: no vuelve a salir; desde el escaparate, sí
{
  const t = await abre({ db: db(null, null), fecha: MARZO }), { p } = t;
  await p.waitForSelector("#hoy-reto", { timeout: 9000 });
  await pulsa(p, "[data-rt-no]"); await espera(400);
  ok(!(await p.$("#hoy-reto")), "«Ahora no» lo quita de Hoy");
  await p.reload({ waitUntil: "load" }); await p.waitForSelector(".hoy-cab", { timeout: 9000 }); await espera(600);
  ok(!(await p.$("#hoy-reto")), "y al volver a entrar sigue sin salir");
  await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await p.waitForSelector('[data-pone="reto"]', { timeout: 9000 });
  ok(await p.evaluate(() => document.querySelector('[data-pone="reto"]').getAttribute("aria-pressed")) === "true", "el widget «Reto del año» viene puesto de serie");
  await pulsa(p, "[data-rt-hoy]"); await p.waitForSelector("#hoy-reto", { timeout: 9000 }).catch(() => {});
  ok(!!(await p.$("#hoy-reto .rt-oferta")), "«Ponérmelo en Hoy» lo vuelve a ofrecer");
  await t.cierra();
}

// 3. Cumplirlo: el logro
{
  const t = await abre({ db: db(null, null, 12), fecha: MARZO }), { p } = t;
  await p.waitForSelector("#hoy-reto", { timeout: 9000 });
  await pulsa(p, "[data-rt-cambia]"); await p.waitForSelector(".rt-form");
  await p.evaluate(() => { const f = document.querySelector(".rt-form"); f.meta.value = "12"; f.requestSubmit(); }); await espera(1500);
  ok(/Cumplido/.test(await texto(p, "#hoy-reto .rt-barra") || ""), "con 12 de 12: «✓ Cumplido»");
  ok(/Palabra cumplida/.test(await avisos(p)), "y el logro «Palabra cumplida»", await avisos(p));
  await t.cierra();
}

// 4. Diciembre: el de este año y la oferta del siguiente; el widget de otro
{
  const t = await abre({ db: db([[2027, 20, "t"]], [[2027, 100, "t"]]), fecha: DICIEMBRE }), { p } = t;
  await p.waitForSelector("#hoy-reto", { timeout: 9000 });
  const r = await texto(p, "#hoy-reto");
  ok(/Reto 2027/.test(r) && /Y para 2028/.test(r) && !!(await p.$('.rt-oferta[data-rt-anio="2028"]')), "en diciembre: el de 2027 y la oferta del 2028", r);
  await p.evaluate(() => document.querySelector('[data-rt-cambia="2028"]').click()); await p.waitForSelector(".rt-form");
  await p.evaluate(() => { const f = document.querySelector(".rt-form"); f.meta.value = "30"; f.requestSubmit(); }); await espera(1200);
  ok(JSON.stringify(await rt(p)) === "[[2027,20,\"t\"],[2028,30,\"t\"]]", "caben los dos", JSON.stringify(await rt(p)));
  ok(/Empieza el 1 de enero/.test(await texto(p, '[data-rt-anio="2028"]') || ""), "el de 2028, «Empieza el 1 de enero»");
  // El escaparate de Kai: su reto, «Va … por detrás»
  await p.evaluate(() => { location.hash = "#/@kai/perfil"; }); await p.waitForSelector(".wg-reto", { timeout: 9000 }).catch(() => {});
  const k = await texto(p, ".wg-reto");
  ok(/\/ 100 títulos/.test(k || "") && /Va .*por detrás/.test(k || ""), "en el perfil de Kai sale su reto", k);
  await p.evaluate(() => document.querySelector(".wg-reto").scrollIntoView({ block: "center" })); await espera(300);
  await p.screenshot({ path: `${S}/reto-escaparate.png` });
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// 5. Hoy (diciembre de 2026, sin reto): ofrece el de 2027, no el de 2026
{
  const t = await abre({ db: db(null, null), fecha: "2026-12-21T12:00:00+01:00" }), { p } = t;
  await p.waitForSelector("#hoy-reto", { timeout: 9000 });
  ok(/Reto 2027/.test(await texto(p, "#hoy-reto .p-tit")) && !(await p.$('[data-rt-anio="2026"]')), "el 21-12-2026 ofrece el de 2027");
  await t.cierra();
}
fin();
