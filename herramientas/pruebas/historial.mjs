// 1.0.3: el historial del Gacha. «Últimas» sale de la base de datos (aunque recargues),
// 10 y «Ver todas»; una SSR dice a la cuántas salió; tocar una la enseña. Y sin la
// migración 2027-01-06, como antes: lo de la sesión.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const nueva = () => { const db = dbBase(150), ms = db.entradas.filter((e) => e.usuario === ERIC && e.media).slice(0, 30);
  db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 4, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, adviento: [], adviento_tickets: 0 }];
  db.cartas = ms.map((e, i) => ({ usuario: ERIC, media_id: e.media_id, pozo: "anime", rareza: ["n", "r", "sr", "ssr"][i % 4], media: { ...e.media, id: e.media_id }, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: new Date().toISOString(), editado: new Date().toISOString() }));
  db.gacha_historial = [...ms.map((e, i) => ({ id: i + 1, usuario: ERIC, media_id: e.media_id, titulo: `Hist ${i + 1}`, pozo: "anime", rareza: ["n", "r", "sr", "ssr"][i % 4], via: "tirada", nueva: i % 2 === 0, brilla: i === 28, eclipse: i === 27, tras: i % 4 === 3 ? 12 + i : null, creado: new Date(Date.now() - 864e5).toISOString() })),
    { id: 99, usuario: KAI, media_id: 1, titulo: "De Kai", pozo: "anime", rareza: "n", via: "tirada", nueva: true, brilla: false, eclipse: false, tras: null, creado: new Date().toISOString() }];
  return db; };
const filas = (p) => p.evaluate(() => [...document.querySelectorAll(".historial li")].map((l) => l.textContent.replace(/\s+/g, " ").trim()));
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: nueva(), w, h, movil }), { p } = t;
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".historial li"); await espera(400);
  let l = await filas(p);
  ok(l.length === 10 && l[0].startsWith("Hist 30") && !l.join().includes("De Kai"), `${w}: las 10 últimas, las tuyas y la más nueva primero`, l[0]);
  ok(l.some((x) => /a la 39/.test(x)) && l.some((x) => /蝕/.test(x)) && l.some((x) => /✦/.test(x)), "a la cuántas salió la SSR, y las especiales", l.join(" / "));
  await p.evaluate(() => document.querySelector("[data-hist-todo]").click()); await espera(300);
  ok((await filas(p)).length === 30, "«Ver todas»"); 
  ok(await p.evaluate(() => { const o = document.querySelector(".historial"); return o.scrollHeight > o.clientHeight && o.clientHeight <= 420 && document.documentElement.scrollWidth <= innerWidth + 1; }), "con su propio desplazamiento, sin salirse", await p.evaluate(() => { const o = document.querySelector(".historial"); return [o.className, o.scrollHeight, o.clientHeight, getComputedStyle(o).maxHeight, document.documentElement.scrollWidth, innerWidth].join(); }));
  await p.evaluate(() => document.querySelector(".historial").scrollIntoView({ block: "center" })); await espera(200); await p.screenshot({ path: `${S}/historial-${w}.png` });
  await p.evaluate(() => document.querySelectorAll("[data-hist]")[2].click()); await espera(900);
  ok(await p.evaluate(() => !!document.querySelector("#revelada .kc, #revelada [data-previa], #revelada .revelada, #revelada > *")), "tocar una enseña su carta");
  ok(!t.errores.length, "sin errores", t.errores.join(" | ").slice(0, 300)); await t.cierra();
}
{ // Invocar la apunta arriba, y sigue al recargar
  const t = await abre({ db: nueva(), w: 1300, h: 900 }), { p } = t;
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".historial li"); await espera(300);
  await p.evaluate(async () => { const n = await import("/js/nube.js"), m = JSON.parse(localStorage.getItem("fake-sb-db") || "{}"); const c = m.cartas?.[0]; await n.invoca("anime", [{ media_id: c.media_id, rareza: "ssr", media: c.media }]); });
  await p.reload(); await p.waitForSelector(".historial li"); await espera(400);
  const l = await filas(p); ok(/a la 5(?!\d)/.test(l[0]) && !/NUEVA/.test(l[0]), "tras recargar, la recién sacada (a la 5: llevaba 4)", l[0]);
  await t.cierra();
}
{ const t = await abre({ db: nueva(), w: 1300, h: 900, ls: { "fake-sin106": "1" } }), { p } = t;
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("#altar"); await espera(600);
  ok(!(await filas(p)).length && !t.errores.length, "sin la migración: nada, y sin errores", t.errores.join(" | ").slice(0, 200)); await t.cierra(); }
fin();
