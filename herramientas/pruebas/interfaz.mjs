// 24-12: las ocho cosas de interfaz: radar sin cortar, Ranking a cinco por fila,
// «Tasas» despegado, filtros de Explorar en una fila, lo elegido en naranja,
// «＋» sobre la portada, el perfil del ordenador repartido y Gente en una fila.
import { abre, dbBase, ok, fin, espera, semilla, ERIC } from "./lib.mjs";
const S = process.env.S, NARANJA = "rgb(255, 107, 26)";
const base = semilla.find((e) => e.media?.type === "ANIME").media;
const anilist = async (q) => /sort: \$o/.test(q.query) ? { Page: { pageInfo: { hasNextPage: false }, media: Array.from({ length: 24 }, (_, i) => ({ ...base, id: 10000 + i, episodes: 24, averageScore: 85, nextAiringEpisode: null, studios: { nodes: [] }, title: { english: `Un título bastante largo para dos líneas ${i}`, romaji: `T ${i}` } })) } }
  : /season: \$s/.test(q.query) ? { Page: { pageInfo: { hasNextPage: false }, media: [] } } : {};
for (const [w, movil] of [[390, true], [300, true], [1400, false], [1280, false]]) {
  const db = dbBase(121);
  // Los géneros más largos, a los dos lados del radar
  const GS = ["Drama", "Sci-Fi", "Supernatural", "Mahou Shoujo", "Slice of Life", "Psychological", "Supernatural", "Adventure"];
  db.entradas.forEach((e, i) => { if (e.media) e.media.genres = GS.filter((_, k) => (i + k) % 9 !== k % 3); });
  (db.amistades ||= []).push({ de: ERIC, para: db.perfiles[1].id, creado: "2026-12-01T10:00:00Z", aceptada: "2026-12-01T11:00:00Z" });
  const t = await abre({ w, h: 844, movil, db, anilist }), { p } = t; await p.waitForSelector(".vh"); await espera(600);
  const ir = async (h, sel) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForSelector(sel, { timeout: 15000 }); await espera(600); };
  const foto = async (n) => { if (S) await p.screenshot({ path: `${S}/interfaz-${n}-${w}.png` }); };
  const ancho = async (n) => { const a = await p.evaluate(() => document.documentElement.scrollWidth); ok(a <= w, `${w}: ${n} no desborda`, a); };

  await ir("#/perfil/cifras", ".radar");
  const r = await p.evaluate(() => { const s = document.querySelector(".radar"), c = s.getBoundingClientRect(), ts = [...s.querySelectorAll(".r-et")].map((x) => ({ t: x.textContent, b: x.getBoundingClientRect() }));
    return { fuera: ts.filter(({ b }) => b.left < c.left - .5 || b.right > c.right + .5 || b.top < c.top - .5 || b.bottom > c.bottom + .5).map((x) => x.t), n: ts.length, letra: 11 * c.width / s.viewBox.baseVal.width }; });
  ok(r.n > 4 && !r.fuera.length && (w < 390 || r.letra >= 9.5), `${w}: los géneros caben enteros en el radar`, JSON.stringify(r));
  await ancho("Estadísticas");

  await ir("#/perfil/escaparate", ".id-op");
  const pf = await p.evaluate(() => { const q = (s) => document.querySelector(".id-op " + s).getBoundingClientRect(); const a = q(".id-cab"), c = q(".id-cifras"), b = q(".id-acc"), o = document.querySelector(".id-op").getBoundingClientRect(); return { derecha: c.left > a.right - 1 && b.left > a.right - 1, dentro: c.right <= o.right && b.right <= o.right, alto: Math.round(o.height) }; });
  ok(pf.dentro && (movil ? !pf.derecha : pf.derecha && pf.alto < 235), `${w}: perfil, ${movil ? "como estaba" : "cifras y botones a la derecha"}`, JSON.stringify(pf)); await foto("perfil");

  await ir("#/tier", ".tier-items .tier-c");
  const tr = await p.evaluate(() => { const f = [...document.querySelectorAll(".tier-items")].find((x) => x.children.length >= 8), xs = [...f.children].map((x) => x.getBoundingClientRect()), fila = xs.filter((x) => Math.abs(x.top - xs[0].top) < 3), caja = f.getBoundingClientRect();
    const a = document.querySelector(".vista-tit span").getBoundingClientRect(), b = document.querySelector(".tier-conmuta").getBoundingClientRect(); return { n: fila.length, hueco: Math.round(caja.right - fila.at(-1).right), titulo: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) }; });
  ok(!movil || (tr.hueco < 14 && (w !== 390 || (tr.n === 5 && tr.titulo < 8))), `${w}: Ranking sin hueco a la derecha`, JSON.stringify(tr)); await ancho("Ranking"); await foto("ranking");

  await ir("#/gacha", ".tasas");
  const ta = await p.evaluate(() => { const h = document.querySelector(".tasas").previousElementSibling, a = h.previousElementSibling; return h.getBoundingClientRect().top - a.getBoundingClientRect().bottom; });
  ok(ta >= 14, `${w}: «Tasas» despegado del calendario`, ta);

  await ir("#/operadores", ".op-tarjeta"); await p.evaluate(() => document.querySelector("[data-ir='.ops-lista']")?.click()); await espera(300);
  const g = await p.evaluate(() => { const a = document.querySelector("[data-solo]").getBoundingClientRect(), b = document.querySelector(".ops-busca").getBoundingClientRect(), i = document.querySelector("[data-ops-busca]"); const c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(i).font; return { fila: Math.abs(a.top - b.top) < 6, cabe: c.measureText(i.placeholder).width <= i.clientWidth, on: getComputedStyle(document.querySelector("[data-solo].on")).backgroundColor }; });
  ok((g.fila || w === 300) && g.cabe, `${w}: Gente, filtro y buscador en una fila`, JSON.stringify(g)); ok(g.on === NARANJA, `${w}: lo elegido, en naranja`, g.on); await ancho("Gente"); await foto("gente");

  await ir("#/temporada", ".t-carta");
  const e = await p.evaluate(() => { const c = document.querySelector(".t-carta:has(.t-anade)"), a = c.getBoundingClientRect(), b = c.querySelector(".t-anade").getBoundingClientRect(), h = c.querySelector(".carta-pie h3"), rg = document.createRange(); rg.selectNodeContents(h); const x = rg.getBoundingClientRect();
    const fs = [...document.querySelectorAll(".ex-filtros > *")].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); });
    return { dentro: b.right <= a.right && b.bottom <= a.bottom && b.top > a.top, tapa: x.right > b.left && x.bottom > b.top, lado: b.width, zona: (() => { const n = c.querySelector(".t-anade"), y = (b.top + b.bottom) / 2; let k = 0; for (let x = Math.ceil(b.left) - 12; x < b.right + 12; x++) if (n.contains(document.elementFromPoint(x, y))) k++; return k; })(), nombre: c.querySelector(".t-anade").getAttribute("aria-label"), filas: Math.max(...fs) - Math.min(...fs), on: getComputedStyle(document.querySelector(".ex-tipo .chip.on")).backgroundColor, id: c.querySelector(".t-anade").dataset.anade }; });
  ok(e.dentro && !e.tapa && Math.abs(e.lado - 28) < .5 && e.zona >= (movil ? 40 : 28) && /^Añadir «.+» a pendientes$/.test(e.nombre), `${w}: «＋» en la portada, sin tapar el título`, JSON.stringify(e));
  ok((movil || e.filas < 24) && e.on === NARANJA, `${w}: Explorar, los filtros en una fila`, JSON.stringify(e));
  await p.evaluate((id) => document.querySelector(`.t-anade[data-anade="${id}"]`).click(), e.id); await espera(400);
  const y = await p.evaluate((id) => { const b = document.querySelector(`.t-ya[data-anade="${id}"]`), c = b?.closest(".t-carta"); if (!c) return null; const x = b.getBoundingClientRect(), n = c.querySelector(".carta-comunidad")?.getBoundingClientRect(), m = c.querySelector(".carta-emision")?.getBoundingClientRect(); const pisa = (q) => q && x.left < q.right && q.left < x.right && x.top < q.bottom && q.top < x.bottom; return { txt: b.textContent, pisa: Boolean(pisa(n) || pisa(m)), mas: Boolean(c.querySelector(".t-anade")) }; }, e.id);
  ok(y?.txt === "✓ Pendiente" && !y.pisa && !y.mas, `${w}: al apuntarla, su estado arriba y sin «＋»`, JSON.stringify(y));
  await ancho("Explorar"); await foto("explorar");
  await p.evaluate((id) => document.querySelector(`.t-ya[data-anade="${id}"]`).click(), e.id); await espera(300); ok(await p.evaluate(() => document.querySelector("#ficha").open), `${w}: el estado abre tu ficha`); await p.evaluate(() => document.querySelector("#ficha").close());

  await ir("#/archivo", ".carta"); if (!movil) ok(await p.evaluate(() => getComputedStyle(document.querySelector('.chip[data-v="todos"]')).backgroundColor) === NARANJA, `${w}: «Todos» del Archivo, en naranja`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
