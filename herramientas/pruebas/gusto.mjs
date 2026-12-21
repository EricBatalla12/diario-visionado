// «Si te gustó esto» en la ficha (1.0, AI): 6 recomendaciones de AniList al
// final de la ficha, sin lo tuyo, lo de su saga ni los géneros que no quieres
// ver; se piden al llegar ahí (no al abrir) y quedan en la caché.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const SAGA = 777001;
const media = (id, t, mas = {}) => ({ id, idMal: null, type: "ANIME", format: "TV", status: "FINISHED", episodes: 12, chapters: null, duration: 24, season: "FALL", seasonYear: 2020,
  genres: ["Action"], averageScore: 80, popularity: 1000, title: { romaji: t, english: null, native: null }, coverImage: { extraLarge: null, large: null, color: null }, bannerImage: null,
  siteUrl: "", nextAiringEpisode: null, studios: { nodes: [] }, ...mas });
let pidenRec = 0;
const anilist = async (q) => {
  if (/recommendations\(/.test(q.query)) {
    pidenRec++;
    const ids = [...q.query.matchAll(/m(\d+): Media\(id: (\d+)\)/g)].map((x) => +x[2]), out = {};
    for (const id of ids) out[`m${id}`] = { id, recommendations: { nodes: [
      { rating: 99, mediaRecommendation: media(163623, "Ya lo tengo") },          // está en tu archivo
      { rating: 98, mediaRecommendation: media(SAGA, "Su secuela") },            // de su saga
      { rating: 97, mediaRecommendation: media(500001, "Con Ecchi", { genres: ["Ecchi"] }) },   // género escondido
      { rating: 96, mediaRecommendation: media(500002, "La de la ficha Season 2") },   // otra temporada de la misma (sin enlazar)
      ...Array.from({ length: 8 }, (_, i) => ({ rating: 90 - i, mediaRecommendation: media(600000 + i, `Recomendada ${"ABCDEFGH"[i]}`) })),
      { rating: 80, mediaRecommendation: media(600100, "Recomendada A 2nd Season") },   // temporada de otra que ya sale
    ] } };
    return out;
  }
  const m = /Media\(id: \$id/.test(q.query) || /query\(\$id: Int\)/.test(q.query) ? q.variables?.id : null;
  if (m) return { Media: { ...media(m, "La de la ficha"), description: "Sinopsis.", relations: { edges: [{ relationType: "SEQUEL", node: media(SAGA, "Su secuela") }] }, characters: { edges: [] }, tags: [], rankings: [], trailer: null, externalLinks: [], studios: { nodes: [] } } };
  return null;
};
const uid = "11111111-0000-4000-8000-000000000000";   // la primera de la semilla: 20912

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  pidenRec = 0;
  const db = { ...dbBase(5), preferencias: [{ usuario: ERIC, generos_fuera: ["Ecchi"], actualizado: new Date().toISOString() }] };
  const t = await abre({ db, w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".nav .pestana");
  await p.evaluate((u) => import("/js/ficha.js").then((f) => f.abre(u)), uid);
  await p.waitForSelector("#fi-gusto", { timeout: 8000 }).catch(() => {});
  await espera(800);
  ok(pidenRec === 0, `${w}: al abrir la ficha no se piden (están más abajo)`, pidenRec);
  await p.evaluate(() => document.querySelector("#fi-gusto").scrollIntoView());
  await p.waitForSelector(".gu-c", { timeout: 8000 }).catch(() => {});
  const v = await p.evaluate(() => ({ n: document.querySelectorAll(".gu-c").length, t: [...document.querySelectorAll(".gu-t")].map((x) => x.textContent), tit: document.querySelector("#fi-gusto .p-tit span")?.textContent }));
  ok(pidenRec === 1 && v.n === 6, `${w}: al llegar, 6 recomendaciones (una petición)`, JSON.stringify([pidenRec, v.n]));
  ok(v.tit === "Si te gustó esto", `${w}: con su título`);
  ok(!v.t.some((x) => /Ya lo tengo|Su secuela|Ecchi|Season/.test(x)) && v.t[0] === "Recomendada A", `${w}: sin lo tuyo, su saga, sus temporadas sueltas ni los géneros escondidos; por votos`, v.t.join(", "));
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(ancho <= w, `${w}: no se sale de lado`, ancho);
  await p.evaluate(() => document.querySelector("#fi-gusto .p-tit").scrollIntoView({ block: "start" })); await espera(300);
  await p.screenshot({ path: `${S}/gusto-${w}.png` });
  // ＋ Pendiente
  await p.evaluate(() => document.querySelector(".gu-c [data-gu-anade]").click()); await espera(900);
  let e = await p.evaluate((id) => window.__fakeDb().entradas.find((x) => x.usuario === id && x.media_id === 600000), ERIC);
  const b = await p.evaluate(() => { const x = document.querySelector(".gu-c [data-gu-anade]"); return [x.disabled, x.textContent]; });
  ok(e?.estado === "pendiente" && b[0] && /✓ Pendiente/.test(b[1]), `${w}: «＋ Pendiente» lo apunta`, JSON.stringify([e?.estado, b]));
  await p.evaluate(() => [...document.querySelectorAll(".avisos button, .aviso button")].find((x) => /Deshacer/.test(x.textContent))?.click()); await espera(900);
  e = await p.evaluate((id) => window.__fakeDb().entradas.find((x) => x.usuario === id && x.media_id === 600000), ERIC);
  ok(!e && await p.evaluate(() => !document.querySelector(".gu-c [data-gu-anade]").disabled), `${w}: Deshacer lo quita y el botón vuelve`);
  // Tocar la portada abre su ficha
  await p.evaluate(() => document.querySelectorAll(".gu-c [data-gu-ver]")[1].click()); await espera(900);
  ok(await p.evaluate(() => document.querySelector("dialog.ficha[open], dialog[open][data-media]")?.dataset.media) === "600001", `${w}: la portada abre su ficha`);
  // Volver a la primera: de la caché (la de la portada puede haber pedido las suyas)
  const antes = pidenRec;
  await p.evaluate((u) => import("/js/ficha.js").then((f) => f.abre(u)), uid); await p.waitForSelector("#fi-gusto", { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => document.querySelector("#fi-gusto").scrollIntoView()); await espera(1200);
  ok(pidenRec === antes && await p.evaluate(() => document.querySelectorAll(".gu-c").length) === 6, `${w}: otra vez, de la caché (sin pedir)`, pidenRec - antes);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}

// Sin recomendaciones: la sección no sale
{
  const t = await abre({ db: dbBase(5), anilist: async (q) => /recommendations\(/.test(q.query) ? { [`m20912`]: { id: 20912, recommendations: { nodes: [] } } } : anilist(q) }), { p } = t;
  await p.waitForSelector(".nav .pestana");
  await p.evaluate((u) => import("/js/ficha.js").then((f) => f.abre(u)), uid);
  await p.waitForSelector("#fi-gusto", { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => document.querySelector("#fi-gusto")?.scrollIntoView()); await espera(1200);
  ok(!(await p.$("#fi-gusto")), "sin recomendaciones, no sale nada");
  await t.cierra();
}
fin();
