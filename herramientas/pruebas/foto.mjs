// La foto de perfil, aparte de la minifoto (Eric, 13-12, con una captura: con
// la minifoto en «Ninguna», la foto salía con el personaje y «Tu minifoto»,
// con «?»). Antes la foto de personaje tenía que ser la minifoto; al cambiar o
// quitar la minifoto, la base de datos borraba la foto y la web no se enteraba.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media);
const PJ = "https://s4.anilist.co/file/anilistcdn/character/large/b1-abc.png", PJ2 = "https://s4.anilist.co/file/anilistcdn/character/large/b2-def.png";
const anilist = async (q) => {
  if (/description\(asHtml/.test(q.query)) {
    const u = q.variables.id === ms[0].id ? PJ : PJ2;
    return { Media: { id: q.variables.id, description: "", relations: { edges: [] }, tags: [], externalLinks: [], characters: { edges: [{ role: "MAIN", node: { name: { full: u === PJ ? "Ana" : "Beto" }, image: { large: u, medium: u } } }] } } };
  }
  return {};
};
const carta = (m, i, mas = {}) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: "sr", media: m, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const base = (cartas, perfil = {}) => { const db = dbBase(60); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [] }]; db.cartas = cartas; Object.assign(db.perfiles[0], perfil); return db; };
const D = (p) => p.evaluate(() => window.__fakeDb().perfiles[0]);
const aspecto = async (p) => { await p.evaluate(() => { location.hash = "#/perfil/editar-aspecto"; }); await p.waitForSelector("#ajustes-aspecto .cs-fila-foto"); await espera(400); };
const pulsa = async (p, sel, ms = 700) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await espera(ms); };
const fila = (p) => p.evaluate(() => { const f = document.querySelector(".cs-fila-foto"); return { cuenta: f.querySelector("[data-foto-cuenta]")?.getAttribute("aria-pressed"), pj: f.querySelector("[data-foto-pj]")?.getAttribute("aria-pressed"), img: f.querySelector("[data-foto-pj] img")?.src || null, dis: f.querySelector("[data-foto-pj]")?.disabled, txt: f.textContent }; });
const eligeEn = async (p, i) => {
  await p.waitForSelector("dialog[open] .cs-cara");
  await p.evaluate((i) => { const s = document.querySelector("dialog[open] select"); s.selectedIndex = i; s.dispatchEvent(new Event("change")); }, i);
  await espera(500); await p.waitForSelector("dialog[open] .cs-cara"); await pulsa(p, "dialog[open] .cs-cara", 900);
};

for (const [w, alto, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w);
  // Dos brillantes; minifoto puesta, foto de la cuenta
  const t = await abre({ db: base([carta(ms[0], 0, { brillante: true }), carta(ms[1], 1, { brillante: true })], { emblema: PJ2 }), w, h: alto, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await aspecto(p);
  let f = await fila(p);
  ok(f.cuenta === "true" && f.pj === "false" && !f.dis && !/Tu minifoto/.test(f.txt), "la foto va aparte: «La de tu cuenta» o un personaje, sin «Tu minifoto»", JSON.stringify(f));
  await p.evaluate(() => { document.querySelector(".cs-fila-foto").scrollIntoView({ block: "center" }); document.querySelector("#avisos").replaceChildren(); }); await espera(200);
  await p.screenshot({ path: `${S}/foto-antes-${w}.png` });
  // Elegir el personaje de otro título (no el de la minifoto)
  await pulsa(p, "[data-foto-pj]", 300);
  ok(await p.evaluate(() => /Foto de perfil/.test(document.querySelector("dialog[open] .p-tit").textContent)), "el diálogo dice «Foto de perfil»");
  await eligeEn(p, 0);
  let d = await D(p); f = await fila(p);
  ok(d.avatar_url === PJ && d.foto === PJ && d.emblema === PJ2, "foto: Ana; la minifoto sigue siendo Beto", JSON.stringify([d.avatar_url, d.foto, d.emblema]));
  ok(f.pj === "true" && f.cuenta === "false" && f.img === PJ && /Cambiar/.test(f.txt), "la fila lo enseña", JSON.stringify(f));
  ok(await p.evaluate((u) => document.querySelector(".cs-fila-foto [data-foto-pj] img")?.src === u, PJ), "con su cara");
  // El fallo de la captura: quitar la minifoto ya no toca la foto
  await pulsa(p, "[data-sin-emblema]", 900);
  d = await D(p); f = await fila(p);
  ok(d.emblema === null && d.avatar_url === PJ, "quitar la minifoto deja la foto", JSON.stringify([d.avatar_url, d.emblema]));
  ok(f.pj === "true" && f.img === PJ, "y la fila sigue diciendo personaje", JSON.stringify(f));
  // Cambiar la minifoto, tampoco
  await pulsa(p, "[data-emblema]", 300); await eligeEn(p, 1);
  d = await D(p);
  ok(d.emblema === PJ2 && d.avatar_url === PJ, "cambiar la minifoto tampoco", JSON.stringify([d.avatar_url, d.emblema]));
  // Tras recargar, lo mismo (lo que se ve es lo que hay en la base de datos)
  await p.reload(); await aspecto(p);
  f = await fila(p);
  ok(f.pj === "true" && f.img === PJ, "tras recargar, igual", JSON.stringify(f));
  ok(await p.evaluate((u) => document.querySelector(".id-avatar img, .id-foto")?.src === u || [...document.querySelectorAll("img")].some((i) => i.src === u && i.closest("header, .id-op, .cab")), PJ), "y la foto sale en la web");
  await p.evaluate(() => { document.querySelector(".cs-fila-foto").scrollIntoView({ block: "center" }); document.querySelector("#avisos").replaceChildren(); }); await espera(200);
  await p.screenshot({ path: `${S}/foto-despues-${w}.png` });
  // Volver a la de la cuenta
  await pulsa(p, "[data-foto-cuenta]", 900);
  d = await D(p); f = await fila(p);
  ok(d.foto === null && d.avatar_url === null && d.emblema === PJ2, "volver a la de la cuenta (la falsa no tiene foto)", JSON.stringify([d.avatar_url, d.foto]));
  ok(f.cuenta === "true" && f.pj === "false", "y la fila lo dice", JSON.stringify(f));
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, "sin desbordes");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// Sin brillantes: cerrada y dice lo que falta
{ const t = await abre({ db: base([carta(ms[0], 0)]), w: 1400, h: 900, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await aspecto(p);
  const f = await fila(p);
  ok(f.dis && f.cuenta === "true" && /te falta 1/.test(f.txt), "sin brillante, el personaje no se puede elegir", JSON.stringify(f));
  const e = await p.evaluate(async () => { const N = await import("/js/nube.js"); try { await N.ponFotoPerfil("https://s4.anilist.co/file/anilistcdn/character/large/b1-abc.png", 1); return "bien"; } catch (err) { return err.message; } });
  ok(/brillante/.test(e), "y la base de datos tampoco lo deja", e);
  ok(!t.errores.length, "sin errores", t.errores.join(" | ")); await t.cierra(); }

// Sin la migración: como antes (la minifoto de foto), pero al quitar la
// minifoto la web ya no se queda con la foto que la base de datos borró
{ const t = await abre({ db: base([carta(ms[0], 0, { brillante: true })], { emblema: PJ, avatar_url: PJ }), w: 1400, h: 900, anilist, ls: { "fake-sinfoto": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await aspecto(p);
  ok(await p.evaluate(() => !!document.querySelector('[data-foto-de="minifoto"][aria-pressed="true"]') && !document.querySelector("[data-foto-pj]")), "sin la migración, la fila de antes");
  await pulsa(p, "[data-sin-emblema]", 900);
  const d = await D(p);
  ok(d.emblema === null && d.avatar_url === null, "la base de datos de antes borra la foto", JSON.stringify([d.avatar_url, d.emblema]));
  ok(await p.evaluate((u) => !document.querySelector(`#ajustes-aspecto img[src="${u}"]`) && !!document.querySelector('[data-foto-de="proveedor"][aria-pressed="true"]'), PJ), "y la web ya no enseña el personaje (era el fallo)");
  ok(!t.errores.length, "sin errores", t.errores.join(" | ")); await t.cierra(); }
fin();
