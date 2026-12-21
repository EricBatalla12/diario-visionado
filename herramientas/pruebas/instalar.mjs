// 1.0 (S): «Instalar KIROKU». En el ⋮ solo si se puede: con el aviso del
// navegador (beforeinstallprompt, que aquí se finge) o en un iPhone (pasos a
// mano). En Hoy, una franja una sola vez en el móvil. Instalada, nada.
import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
const menu = (p) => p.evaluate(() => !document.querySelector('#menu [data-acc="instalar"]').hidden);
{ // PC sin aviso del navegador: nada
  const t = await abre({ db: dbBase(30) }), { p } = t; await p.waitForSelector(".hoy"); await espera(800);
  ok(!(await menu(p)) && !(await p.evaluate(() => document.querySelector(".inst-franja"))), "PC sin aviso del navegador: ni en el ⋮ ni en Hoy");
  // Llega el aviso del navegador: sale en el ⋮ y lo abre
  await p.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = async () => { window.__pidio = (window.__pidio || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: "dismissed" }); dispatchEvent(e); }); await espera(200);
  ok(await menu(p), "con el aviso del navegador, «Instalar KIROKU» en el ⋮");
  await p.evaluate(() => { document.querySelector("#btn-menu").click(); document.querySelector('#menu [data-acc="instalar"]').click(); }); await espera(400);
  ok(await p.evaluate(() => window.__pidio === 1 && !document.querySelector(".inst-pasos")), "lo pulsas y abre el aviso de instalar del navegador");
  ok(!t.errores.length, "PC: sin errores", t.errores.join("|")); await t.cierra();
}
{ // iPhone: sin aviso del navegador, pasos a mano; franja una vez en Hoy
  const t = await abre({ db: dbBase(30), w: 390, h: 844, movil: true }), { p } = t;
  await p.evaluateOnNewDocument(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" }));
  await p.reload(); await p.waitForSelector(".hoy"); await espera(800);
  ok(await menu(p) && await p.evaluate(() => !!document.querySelector(".inst-franja")), "iPhone: en el ⋮ y la franja en Hoy");
  await p.screenshot({ path: `${S}/instalar-hoy-390.png` });
  await p.evaluate(() => document.querySelector("[data-instala]").click()); await espera(400);
  ok(await p.evaluate(() => /Compartir/.test(document.querySelector("dialog.inst-pasos[open]")?.textContent || "") && !document.querySelector(".inst-franja")), "Instalar enseña los pasos de Safari (Compartir) y la franja se va");
  await p.screenshot({ path: `${S}/instalar-pasos-390.png` });
  await p.evaluate(() => document.querySelector("dialog.inst-pasos [data-ok]").click());
  await p.reload(); await p.waitForSelector(".hoy"); await espera(800);
  ok(await p.evaluate(() => !document.querySelector(".inst-franja")) && await menu(p), "la franja no vuelve; el ⋮ sigue");
  ok(!t.errores.length, "iPhone: sin errores", t.errores.join("|")); await t.cierra();
}
{ // Ya instalada (se abre como app): nada
  const t = await abre({ db: dbBase(30), w: 390, h: 844, movil: true }), { p } = t;
  await p.evaluateOnNewDocument(() => { Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1" }); Object.defineProperty(navigator, "standalone", { get: () => true }); });
  await p.reload(); await p.waitForSelector(".hoy"); await espera(800);
  ok(!(await menu(p)) && await p.evaluate(() => !document.querySelector(".inst-franja")), "instalada: ni en el ⋮ ni en Hoy");
  await t.cierra();
}
fin();
