// 1.0 (W): las sinopsis, en español por defecto (Eric, 18-12), con opción en el ⋮
// («Sinopsis: En español / Original»). Con el traductor del navegador ya
// descargado (aquí, de imitación) se traduce sola; si hay que descargarlo, con el
// botón; sin traductor, enlace a Google. Lo traducido se guarda.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const anilist = async (q) => /externalLinks/.test(q.query) ? { Media: { id: q.variables.id, description: "First line.<br><br>Second <i>line</i>.", tags: [], rankings: [], relations: { edges: [] }, characters: { edges: [] }, externalLinks: [], trailer: null } } : {};
const db = dbBase(30), e = db.entradas.find((x) => x.usuario === ERIC && x.media);
const imita = (disp) => (d) => { self.Translator = { availability: async () => d, create: async () => ({ translate: async (x) => { window.__trad = (window.__trad || 0) + 1; return "ES: " + x; } }) }; };
const sinopsis = (p) => p.evaluate(() => document.querySelector(".fi-sinopsis")?.textContent || "");
for (const modo of ["descargado", "por descargar", "sin traductor", "sin idioma"]) {
  const t = await abre({ db, anilist }), { p } = t;
  if (modo === "descargado") await p.evaluateOnNewDocument(imita("available"), "available");
  if (modo === "por descargar") await p.evaluateOnNewDocument(() => { self.Translator = { availability: async () => "downloadable", create: async () => ({ translate: async (x) => "ES: " + x }) }; });
  if (modo === "sin traductor") await p.evaluateOnNewDocument(() => { delete self.Translator; });
  if (modo === "sin idioma") await p.evaluateOnNewDocument(() => { self.Translator = { availability: async () => "unavailable", create: async () => { throw new Error("no"); } }; });
  await p.reload(); await p.waitForSelector(".hoy");
  const ficha = async () => { await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.cierra(); f.abre(u); }, e.id); await espera(1300); };
  await ficha();
  if (modo === "descargado") {
    ok(/ES: First line\./.test(await sinopsis(p)) && /automática/.test(await sinopsis(p)), `${modo}: por defecto sale en español, sin pulsar nada`);
    await p.evaluate(() => document.querySelector("[data-traduce]").click()); await espera(200);
    ok(/^First line/.test((await sinopsis(p)).trim()), `${modo}: «Ver en inglés» enseña el original`);
    // El ⋮: Sinopsis → Original
    ok(await p.evaluate(() => /En español/.test(document.querySelector('#menu [data-acc="idioma"]').textContent)), `${modo}: el ⋮ dice «Sinopsis: En español»`);
    await p.evaluate(async () => (await import("/js/ficha.js")).cierra());
    await p.evaluate(() => { document.querySelector("#btn-menu").click(); document.querySelector('#menu [data-acc="idioma"]').click(); }); await espera(200);
    ok(await p.evaluate(() => /Original/.test(document.querySelector('#menu [data-acc="idioma"]').textContent) && localStorage.getItem("kiroku:sinopsis") === "orig"), `${modo}: en el ⋮ se cambia a «Original» (y se recuerda)`);
    await p.evaluate(() => document.querySelector("#btn-menu").click());
    await ficha();
    ok(/^First line/.test((await sinopsis(p)).trim()) && await p.evaluate(() => !!document.querySelector("[data-traduce]")), `${modo}: con «Original», en inglés y con el botón para traducir`);
  } else if (modo === "por descargar") {
    ok(/^First line/.test((await sinopsis(p)).trim()), `${modo}: si hay que descargar el traductor, no lo hace solo`);
    await p.evaluate(() => document.querySelector("[data-traduce]").click()); await espera(400);
    ok(/ES: First/.test(await sinopsis(p)), `${modo}: con el botón, sí`);
    await ficha();
    ok(/ES: First/.test(await sinopsis(p)), `${modo}: y la siguiente vez sale ya en español (guardada)`);
  } else {
    if (modo === "sin idioma") { await p.evaluate(() => document.querySelector("#fi-det [data-traduce]").click()); await espera(400); }
    const a = await p.evaluate(() => { const x = document.querySelector("#fi-det a.tr-boton"); return x && { h: x.href, t: x.target }; });
    ok(a && a.h.startsWith("https://translate.google.com/?sl=en&tl=es") && /First%20line/.test(a.h) && a.t === "_blank", `${modo}: en inglés, con enlace al traductor de Google`, JSON.stringify(a));
  }
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, `${modo}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
