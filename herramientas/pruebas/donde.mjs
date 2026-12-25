// Dónde verlo: la fila de botones de la ficha, los enlaces que se enseñan y que
// al llegar no se mueve nada (ni cuesta una petición más).
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S, ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media), man = semilla.find((e) => e.media?.type === "MANGA")?.media;
const L = (site, url, mas = {}) => ({ site, url, type: "STREAMING", color: "#F88B24", notes: null, isDisabled: false, ...mas });
const enlaces = {
  [ms[0].id]: [L("Hulu", "http://www.hulu.com/x"), L("YouTube", "https://youtube.com/@canal", { notes: "Channel" }), L("YouTube", "https://youtube.com/playlist?list=a", { notes: "Muse Asia" }), L("Netflix", "https://www.netflix.com/title/1"), L("Crunchyroll", "http://www.crunchyroll.com/x"), L("Crunchyroll", "https://www.crunchyroll.com/y"),
    L("Twitter", "https://x.com/x", { type: "SOCIAL" }), L("Max", "https://max.com/x", { isDisabled: true }), L("Disney Plus", "javascript:alert(1)"), L("Bilibili TV", "https://bilibili.tv/1", { color: 'red" onclick="x' }), L('<img src=x onerror=alert(1)>', 'https://a.b/"><b>')],
  [ms[1].id]: [], [ms[2].id]: [L("Hulu", "https://www.hulu.com/x")],
};
let tardanza = 900, caida = false;
const pedidas = [];
const anilist = async (q) => {
  if (!/externalLinks/.test(q.query)) return {};
  pedidas.push(q.variables.id); await espera(tardanza);
  if (caida) return { __errors: [{ message: "caída" }] };
  return { Media: { id: q.variables.id, description: "Hola", tags: [], rankings: [], relations: { edges: [] }, characters: { edges: [] }, externalLinks: enlaces[q.variables.id] || [] } };
};
const db = dbBase(121); db.listas = [{ id: "aaaaaaaa-0000-4000-8000-000000000001", usuario: ERIC, nombre: "Top", descripcion: "", numerada: false, ve: "yo", items: [], creado: "", editado: "2026-11-29T00:00:00Z" }];
const uid = (m) => db.entradas.find((e) => e.usuario === ERIC && e.media_id === m.id).id;
const viejo = { [`kiroku:c:det:${ms[3].id}`]: JSON.stringify({ id: ms[3].id, description: "vieja", relations: { edges: [] } }), "kiroku:c:indice": JSON.stringify({ [`det:${ms[3].id}`]: Date.now() }) };
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  console.log(movil ? "Móvil" : "PC"); pedidas.length = 0; caida = false;
  const t = await abre({ db, w, h, movil, anilist, ls: viejo }); const { p } = t; await p.waitForSelector(".hoy");
  const ficha = async (m, ms2 = 400) => { await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.cierra(); f.abre(u); }, uid(m)); await espera(ms2); };
  const caja = (s) => p.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { x: Math.round(r.x), y: Math.round(r.y + document.querySelector("#ficha").scrollTop), b: Math.round(r.bottom + document.querySelector("#ficha").scrollTop), d: Math.round(r.right), h: Math.round(r.height) }; }, s);
  await ficha(ms[0], 600);
  const antes = await caja("#fi-donde"), hueco = await caja("#fi-donde");
  ok(/Buscando/.test(await p.evaluate(() => document.querySelector("#fi-donde").textContent)), "el hueco está desde que se abre");
  await espera(900);
  const luego = await caja("#fi-donde"), rec = await caja("[data-abre-reco]"), lis = await caja("[data-ls-abre]"), don = await caja("#fi-donde");
  ok(antes.y === luego.y && hueco.h === don.h, "al llegar no se mueve nada", `${antes.y} → ${luego.y}, alto ${hueco.h} → ${don.h}`);
  ok(rec.b <= lis.y && rec.d - rec.x > lis.d - lis.x, "Recomendar, a lo ancho y por encima de Listas (24-12)", `${JSON.stringify(rec)} ${JSON.stringify(lis)}`);
  if (!movil) ok(Math.abs((don.y + don.b) / 2 - (lis.y + lis.b) / 2) <= 2, "y dónde verlo a su lado"); else ok(don.y >= lis.b && don.y - lis.b <= 12, "y dónde verlo debajo", don.y - lis.b);
  const jw = await p.evaluate(() => { const a = document.querySelector(".fd-jw"); return a && [a.href, a.rel, a.target]; });
  ok(jw && /^https:\/\/www\.justwatch\.com\/es\/buscar\?q=/.test(jw[0]) && /noopener/.test(jw[1]) && jw[2] === "_blank", "JustWatch, con el título y en pestaña nueva", jw?.[0]);
  const r = await p.evaluate(() => [...document.querySelectorAll(".fd-p:not(.fd-jw)")].map((a) => ({ t: a.textContent, u: a.href, o: a.hidden, r: a.rel, b: a.target })));
  ok(r.filter((x) => !x.o).map((x) => x.t).join() === "Crunchyroll,Netflix,YouTube", "delante, las de España, sin repetir y en orden", r.map((x) => x.t + (x.o ? "*" : "")).join());
  ok(r.filter((x) => x.o).map((x) => x.t).join().startsWith("Hulu,Bilibili TV") && r.filter((x) => x.o).length === 3, "el resto, detrás de ＋N");
  ok(r.every((x) => x.u.startsWith("https://") && /noopener/.test(x.r) && x.b === "_blank"), "solo https y en pestaña nueva"); ok(!await p.evaluate(() => document.querySelector("#fi-donde img, #fi-donde b, #fi-donde [onclick]")), "se escapa");
  await p.evaluate(() => document.querySelector(".fd-mas").click()); ok(await p.evaluate(() => !document.querySelector(".fd-p[hidden], .fd-mas")), "＋N las enseña");
  if (movil) ok((await caja("#fi-donde")).h === hueco.h, "en una tira, sin crecer");
  ok(pedidas.length === 1, "una sola petición a AniList por la ficha", pedidas.length);
  // Kai comenta en la semilla: en la ficha de otro no sale su comentario
  const kai = db.entradas.find((e) => e.usuario === KAI && e.comentario && e.media?.type === "ANIME"); await ficha(kai.media, 1300);
  ok(await p.evaluate((c) => document.querySelectorAll(".fi-otros li").length === 1 && document.querySelector("#fi-otros").textContent.includes(c.trim().slice(0, 20)), kai.comentario), "otros operadores, con su comentario (1.0, AD)"); await ficha(ms[0], 1300); await p.evaluate(() => document.querySelector(".fd-mas").click());
  // Lo que se despliega va debajo y los botones no se mueven
  await p.evaluate(() => document.querySelector("[data-ls-abre]").click()); await espera(400);
  const l2 = await caja("[data-ls-abre]"), ops = await caja(".ls-ops"); ok(l2.y === lis.y && l2.x === lis.x && ops.y >= l2.b, "Listas se abre debajo, sin moverse", JSON.stringify([lis, l2, ops])); await p.evaluate(() => document.querySelector("[data-ls]").click()); await espera(400); ok(/✓ Top/.test(await p.evaluate(() => document.querySelector("[data-ls]").textContent)), "y sigue añadiendo");
  await p.evaluate(() => document.querySelector("[data-ls-abre]").click()); await p.evaluate(() => document.querySelector("[data-abre-reco]").click()); await espera(700);
  const pan = await caja(".fi-reco.panel"), l3 = await caja("[data-ls-abre]"); ok(pan && Math.abs(pan.y - rec.y) <= 60 && pan.d <= w, "Recomendar se abre en su sitio, a lo ancho", JSON.stringify(pan)); await p.screenshot({ path: `${S}/donde-reco-${w}.png` }); await p.evaluate(() => document.querySelector("[data-cancela]").click()); await espera(100); ok(await p.evaluate(() => !!document.querySelector("[data-abre-reco]")), "y Cancelar vuelve al botón");
  ok(await p.evaluate(() => document.querySelector("#ficha").scrollWidth <= document.querySelector("#ficha").clientWidth), "nada se sale a lo ancho");
  const van = pedidas.length; await ficha(ms[0], 300); ok(pedidas.length === van && await p.evaluate(() => document.querySelectorAll(".fd-p:not(.fd-jw)").length === 6), "al volver a abrirla, ninguna y al momento");
  await ficha(ms[1], 1300); ok(/no tiene dónde/.test(await p.evaluate(() => document.querySelector("#fi-donde").textContent)) && await p.evaluate(() => !!document.querySelector("#fi-donde .fd-jw")), "sin enlaces: lo dice, y queda JustWatch");
  await ficha(ms[2], 1300); ok(/Solo fuera/i.test(await p.evaluate(() => document.querySelector("#fi-donde").textContent)), "solo de fuera: lo dice");
  await ficha(ms[3], 1300); ok(pedidas.includes(ms[3].id), "la ficha guardada de antes se vuelve a pedir");
  caida = true; await ficha(ms[4], 1300); ok(!await p.evaluate(() => document.querySelector("#fi-donde")?.offsetHeight), "si AniList falla, el hueco no se ve"); caida = false;
  if (man) { await ficha(man, 300); ok(!await p.evaluate(() => document.querySelector("#fi-donde")) && await p.evaluate(() => !!document.querySelector("[data-ls-abre]")), "un manga no lo lleva"); }
  ok(!t.errores.filter((e) => !/falso/.test(e)).length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
