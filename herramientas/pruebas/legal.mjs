// 1.0 (P): privacidad y aviso legal en #/privacidad, que se ve sin cuenta; enlaces
// en el pie, el ⋮, la entrada y el registro. Falla si falta el contacto en
// config.js (la web de verdad, no la de pruebas): así no se publica sin él.
import { readFileSync } from "node:fs";
import { abre, dbBase, espera, ok, fin, WEB } from "./lib.mjs";
const S = process.env.S || "/tmp";
const cfg = readFileSync(WEB + "/js/config.js", "utf8");
ok(/CONTACTO = \{ discord: "[^"]+"/.test(cfg), "config.js lleva el Discord del responsable (CONTACTO)", (cfg.match(/CONTACTO = .*/) || [""])[0]);
for (const [w, h, movil, ses] of [[1300, 900, false, null], [390, 844, true, null]]) {
  const t = await abre({ db: dbBase(10), w, h, movil, ses, ruta: "/_prueba/index.html#/privacidad" }), { p } = t;
  await p.waitForSelector(".lg", { timeout: 8000 }).catch(() => {});
  const x = await p.evaluate(() => ({ txt: document.querySelector(".lg")?.textContent || "", titulo: document.title, ancho: document.documentElement.scrollWidth <= innerWidth + 1, acceso: !!document.querySelector(".acceso, .ac-tit") }));
  ok(/Qué se guarda/.test(x.txt) && /Quién lo ve/.test(x.txt) && /Borrar cuenta/.test(x.txt) && /Aviso legal/.test(x.txt) && /14 años/.test(x.txt), `${w}: sin cuenta se ve la página entera`);
  ok(!x.acceso, `${w}: no pide entrar`);
  ok(x.ancho, `${w}: nada se sale a lo ancho`);
  await p.screenshot({ path: `${S}/legal-${w}.png`, fullPage: false });
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
{ // 24-12: los términos, también sin cuenta, y lo que falta por rellenar solo se ve en local
  const t = await abre({ db: dbBase(10), w: 390, h: 844, movil: true, ses: null, ruta: "/_prueba/index.html#/terminos" }), { p } = t;
  await p.waitForSelector(".lg", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => /Tu cuenta/.test(document.querySelector(".lg")?.textContent) && /Términos/.test(document.title) && !!document.querySelector('a[href="#/privacidad"]') && document.documentElement.scrollWidth <= innerWidth + 1), "términos de uso, sin cuenta");
  await t.cierra();
}
{ // Los enlaces: entrada (sin sesión), y pie y ⋮ con sesión
  let t = await abre({ db: dbBase(10), ses: null }), p = t.p;
  await p.waitForSelector(".ac-enlaces", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => { const a = document.querySelector('.ac-enlaces a[href="#/privacidad"]'); return a && a.target === "_blank"; }), "en la pantalla de entrada, en otra pestaña");
  await t.cierra();
  t = await abre({ db: dbBase(10) }); p = t.p; await p.waitForSelector(".hoy");
  ok(await p.evaluate(() => ["privacidad", "terminos"].every((x) => document.querySelector(`.pie a[href="#/${x}"][target="_blank"]`) && document.querySelector(`#menu a[href="#/${x}"]`)) && !!document.querySelector('#menu a[href="#/privacidad"][target="_blank"]')), "en el pie y en el ⋮");
  await t.cierra();
}
fin();
