// 1.0 (G): «Haz una mezcla» en Explorar. Eliges 2 o 3 de tu archivo (lo mejor
// puntuado, o buscando), KIROKU pide a AniList sus recomendaciones en una sola
// consulta, quita lo que ya tienes y deja arriba lo que sale en más de uno, con
// «Por A y B». Se recuerda lo elegido; la segunda vez, de la caché.
import { abre, dbBase, espera, ok, fin, semilla, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media?.type === "ANIME").media;
const M = (id) => ({ ...base, id, type: "ANIME", format: "TV", title: { english: `Reco ${id}`, romaji: `Reco ${id}` }, averageScore: 75, studios: { nodes: [] }, nextAiringEpisode: null, isAdult: false });

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  const mias = db.entradas.filter((e) => e.usuario === ERIC && e.media_id);
  // A y B: las dos mejor puntuadas (salen primero en las sugerencias); C, otra tuya
  mias.forEach((e, i) => Object.assign(e, { estado: "visto", nota: i === 0 ? 9.9 : i === 1 ? 9.8 : 5 }));
  const [A, B, C] = mias;
  // A: X 100, Y 50, Z 10 y C (que ya tienes); B: Y 30, W 20 y A (es una de la mezcla); un +18, fuera
  const RECS = { [A.media_id]: [[9001, 100], [9002, 50], [9003, 10], [C.media_id, 80], [9009, 90, true]], [B.media_id]: [[9002, 30], [9004, 20], [A.media_id, 60]] };
  let consultas = 0, ids = [];
  const anilist = async (q) => {
    if (/recommendations\(.*perPage: 12\)/.test(q.query)) return { Page: { media: [] } };   // «Para ti»: aquí no cuenta (fase3.mjs)
    if (/recommendations\(/.test(q.query)) {
      consultas++;
      const d = [];
      for (const id of q.variables.ids) {
        ids.push(id);
        d.push({ id, recommendations: { nodes: (RECS[id] || []).map(([r, votos, adulto]) => ({ rating: votos, mediaRecommendation: { ...M(r), isAdult: Boolean(adulto) } })) } });
      }
      return { Page: { media: d } };
    }
    if (/sort: \$o/.test(q.query)) return { Page: { pageInfo: { hasNextPage: false }, media: [] } };
    return {};
  };
  const t = await abre({ db, w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector("[data-mezcla]"); await espera(400);
  await p.evaluate((s) => document.querySelector(s).click(), "[data-mezcla]"); await p.waitForSelector(".mz"); await espera(200);
  const ini = await p.evaluate(() => ({ sug: [...document.querySelectorAll("[data-mz-pon]")].map((b) => +b.dataset.mzPon), nada: document.querySelector(".mz-res .ex-nada")?.textContent || "" }));
  ok(ini.sug[0] === A.media_id && ini.sug[1] === B.media_id, `${w}: sugiere lo que mejor has puntuado`, ini.sug.join());
  ok(/Elige dos o tres/.test(ini.nada) && consultas === 0, `${w}: sin elegir, no pide nada`, ini.nada);
  await p.evaluate((id) => document.querySelector(`[data-mz-pon="${id}"]`).click(), A.media_id); await espera(200);
  ok(await p.evaluate(() => /uno más/.test(document.querySelector(".mz-res .ex-nada")?.textContent || "")) && consultas === 0, `${w}: con uno, pide otro`);
  // El segundo, buscándolo
  await p.type("[data-mz-busca]", B.titulo.slice(0, 6)); await espera(200);
  ok(await p.evaluate((id) => Boolean(document.querySelector(`[data-mz-pon="${id}"]`)), B.media_id), `${w}: el buscador encuentra el segundo`);
  await p.evaluate((id) => document.querySelector(`[data-mz-pon="${id}"]`).click(), B.media_id);
  await p.waitForSelector(".mz-res .t-carta", { timeout: 6000 }).catch(() => {}); await espera(300);
  const r = await p.evaluate(() => ({ cartas: [...document.querySelectorAll(".mz-res .t-carta")].map((c) => [c.querySelector("h3").textContent, c.querySelector(".mz-por")?.textContent]),
    cuenta: document.querySelector(".mz-cuenta")?.textContent.trim() }));
  ok(consultas === 1 && ids.length === 2, `${w}: una sola consulta para los dos`, `${consultas} ${ids}`);
  ok(r.cartas.map((c) => c[0]).join() === "Reco 9002,Reco 9001,Reco 9004,Reco 9003", `${w}: arriba la que sale en los dos; luego por votos medidos contra su primera`, r.cartas.map((c) => c[0]).join());
  ok(r.cartas[0][1] === `Por ${A.titulo} y ${B.titulo}` && r.cartas[1][1] === `Por ${A.titulo}`, `${w}: cada carta dice por qué`, JSON.stringify(r.cartas.slice(0, 2)));
  ok(!r.cartas.some((c) => /9009/.test(c[0])), `${w}: sin +18, ni lo que ya tienes, ni las de la mezcla`);
  ok(/1.*sale en más de uno.*4 en total/.test(r.cuenta || ""), `${w}: «1 sale en más de uno · 4 en total»`, r.cuenta);
  await p.screenshot({ path: `${S}/mezcla-${w}.png` });
  // Añadir una a pendientes
  await p.evaluate((s) => document.querySelector(s).click(), ".mz-res .t-carta [data-anade]"); await espera(600);
  ok(await p.evaluate(() => document.querySelector(".mz-res .t-carta .t-ya")?.textContent) === "✓ Pendiente", `${w}: ＋ Pendiente la apunta y se queda a la vista`);
  ok(await p.evaluate(() => window.__fakeDb().entradas.some((e) => e.media_id === 9002 && e.estado === "pendiente")), `${w}: …en pendientes`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|"));
  // Se recuerda, y la segunda vez sale de la caché
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(300); await p.evaluate(() => { location.hash = "#/temporada"; }); await espera(400);
  ok(await p.evaluate(() => document.querySelector("[data-mezcla]")?.getAttribute("aria-pressed") === "true"), `${w}: Explorar vuelve a la mezcla`);
  await p.waitForSelector(".mz-res .t-carta", { timeout: 6000 }).catch(() => {}); await espera(200);
  const vuelta = await p.evaluate(() => ({ el: document.querySelectorAll(".mz-el").length, n: document.querySelectorAll(".mz-res .t-carta").length }));
  ok(vuelta.el === 2 && vuelta.n === 4 && consultas === 1, `${w}: al volver, la misma mezcla y sin consultar otra vez`, JSON.stringify(vuelta) + " " + consultas);
  // Quitar una
  await p.evaluate((s) => document.querySelector(s).click(), `[data-mz-quita="${B.media_id}"]`); await espera(200);
  ok(await p.evaluate(() => document.querySelectorAll(".mz-el").length === 1 && !document.querySelector(".mz-res .t-carta")), `${w}: quitar una vuelve a pedir otra`);
  ok(!t.errores.length, `${w}: sin errores al final`, t.errores.join("|"));
  await t.cierra();
}
fin();
