// Preguntas frecuentes (0.9.3, punto 26): desde el menú ⋮, con buscador.
import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: dbBase(20), w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(300);
  await p.evaluate(() => { document.querySelector("#btn-menu").click(); document.querySelector('[data-acc="ayuda"]').click(); });
  await p.waitForSelector(".ay-temas"); await espera(300);
  const n = await p.evaluate(() => document.querySelectorAll(".ay-p").length);
  ok(n >= 25 && await p.evaluate(() => location.hash) === "#/ayuda", `${w}: se abre desde el menú`, n + " preguntas");
  const txt = await p.evaluate(() => document.querySelector(".ay-temas").textContent);
  ok(!/undefined|NaN|\$\{|\*\*/.test(txt), `${w}: sin huecos en el texto`);
  ok(/1 de cada 1000/.test(txt) && /64/.test(txt) && /SSR 3 %/.test(txt), `${w}: con las cifras del código`);
  await p.type(".ay-busca input", "eclipse"); await espera(200);
  const vis = await p.evaluate(() => [...document.querySelectorAll(".ay-p")].filter((d) => !d.hidden).map((d) => [d.querySelector("summary").textContent, d.open]));
  ok(vis.length >= 1 && vis.length < 5 && vis.every(([, o]) => o), `${w}: buscar filtra y abre`, vis.map((x) => x[0]).join(" | "));
  await p.evaluate(() => { const i = document.querySelector(".ay-busca input"); i.value = "zzzz"; i.dispatchEvent(new Event("input")); }); await espera(100);
  ok(await p.evaluate(() => !document.querySelector(".ay-nada").hidden), `${w}: sin resultados, lo dice`);
  await p.evaluate(() => { const i = document.querySelector(".ay-busca input"); i.value = ""; i.dispatchEvent(new Event("input")); document.querySelector(".ay-p").open = true; }); await espera(100);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  await p.screenshot({ path: `${S}/ayuda-${w}.png` });
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
