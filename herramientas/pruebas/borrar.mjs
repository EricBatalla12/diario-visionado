// 1.0 (P): «Borrar cuenta» borra también la cuenta de acceso (kiroku_borra_cuenta)
// y todo lo demás; sin la migración, como antes (el perfil). Pide el alias.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
for (const sin of [false, true]) {
  const n = sin ? "sin migrar" : "con la migración";
  const t = await abre({ db: dbBase(30), ls: sin ? { "fake-sinborrar": "1" } : {} }), { p } = t;
  await p.waitForSelector(".hoy");
  const abreBorrar = () => p.evaluate(() => { document.querySelector("#btn-menu").click(); document.querySelector('[data-acc="borra-cuenta"]').click(); });
  // 1.0 (H): un diálogo, ya no un prompt; primero «Descarga tu archivo»
  await abreBorrar(); await p.waitForSelector(".borra-dlg[open]");
  const ini = await p.evaluate(() => ({ si: document.querySelector("[data-bc-si]").disabled, txt: document.querySelector(".bc-aviso").textContent }));
  ok(ini.si && /30 registros/.test(ini.txt), `${n}: se abre el diálogo, con lo que se borra y el botón apagado`, ini.txt);
  await p.type("[data-bc-alias]", "otro"); await espera(100);
  ok(await p.evaluate(() => document.querySelector("[data-bc-si]").disabled), `${n}: con otro alias, no deja borrar`);
  await p.evaluate(() => { document.querySelector("[data-bc-alias]").value = ""; }); await p.type("[data-bc-alias]", "Eric"); await espera(100);
  ok(await p.evaluate(() => !document.querySelector("[data-bc-si]").disabled && !document.querySelector("[data-bc-sin]").hidden), `${n}: con el alias (sin mirar mayúsculas), deja; y avisa de que no lo has descargado`);
  // Descargar: el JSON de exportar, con tus 30 registros
  await p.evaluate(() => { window.__bajado = null; const o = URL.createObjectURL; URL.createObjectURL = (b) => { window.__bajado = b; return o(b); }; HTMLAnchorElement.prototype.click = function () { window.__nombre = this.download; }; });
  await p.click("[data-bc-baja]"); await espera(200);
  const baj = await p.evaluate(async () => ({ n: window.__bajado ? JSON.parse(await window.__bajado.text()).entradas.length : -1, nombre: window.__nombre, btn: document.querySelector("[data-bc-baja]").textContent, sin: document.querySelector("[data-bc-sin]").hidden }));
  ok(baj.n === 30 && /^kiroku-eric-/.test(baj.nombre || "") && /Descargado \(30/.test(baj.btn) && baj.sin, `${n}: «Descargar mi archivo» baja el JSON con todo y quita el aviso`, JSON.stringify(baj));
  ok(await p.evaluate(() => window.__fakeDb().perfiles.some((x) => x.alias === "eric")), `${n}: descargar no borra nada`);
  // Cancelar no borra
  await p.click(".borra-dlg .fi-acc [data-cierra]"); await espera(200);
  ok(await p.evaluate(() => !document.querySelector(".borra-dlg[open]") && window.__fakeDb().perfiles.some((x) => x.alias === "eric")), `${n}: Cancelar cierra sin borrar`);
  await abreBorrar(); await p.waitForSelector(".borra-dlg[open]");
  ok(await p.evaluate(() => document.querySelector("[data-bc-alias]").value === "" && document.querySelector("[data-bc-si]").disabled), `${n}: al volver a abrirlo, empieza de cero`);
  await p.type("[data-bc-alias]", "eric"); await p.click("[data-bc-si]"); await espera(2500);
  const d = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem("fake-sb-db")); return { perfil: d.perfiles.some((x) => x.alias === "eric"), entradas: d.entradas.filter((e) => e.usuario === "11111111-1111-4111-8111-111111111111").length, acceso: (d.cuentas_borradas || []).includes("11111111-1111-4111-8111-111111111111") }; });
  ok(!d.perfil && d.entradas === 0, `${n}: borra el perfil y el archivo`, JSON.stringify(d));
  ok(d.acceso === !sin, sin ? `${n}: la cuenta de acceso se queda (como antes)` : `${n}: y la cuenta de acceso`, JSON.stringify(d));
  ok(!t.errores.filter((x) => !/falso|Unauthorized|permission/.test(x)).length, `${n}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
