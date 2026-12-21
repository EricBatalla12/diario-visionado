// Explorar (0.9.3, B14): pestaña en Temporada con todo AniList y filtros,
// de 24 en 24 con «Cargar más», caché de 7 días y «ocultar lo que ya tengo».
import { abre, dbBase, espera, ok, fin, semilla, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media?.type === "ANIME").media;
const M = (id, tipo) => ({ ...base, id, type: tipo, title: { english: `Título ${id}`, romaji: `Titulo ${id}` }, averageScore: 70, studios: { nodes: [] }, nextAiringEpisode: null });
let pedidas = [], nulos = [];
const anilist = async (q) => {
  // Desde el 9-12 AniList falla o no da nada con un filtro a null: no se manda ninguno
  if (/sort: \$o/.test(q.query)) { const v = q.variables; pedidas.push(v);
    for (const [k, x] of Object.entries(v)) if (x == null || !q.query.includes(`$${k}:`)) nulos.push(k);
    for (const k of q.query.match(/\$\w+(?=:)/g) || []) if (!(k.slice(1) in v)) nulos.push(k); const desde = (v.p - 1) * 24 + (v.t === "MANGA" ? 50000 : 10000); return { Page: { pageInfo: { hasNextPage: v.p < 2 }, media: Array.from({ length: 24 }, (_, i) => M(desde + i, v.t)) } }; }
  if (/season: \$s/.test(q.query)) return { Page: { pageInfo: { hasNextPage: false }, media: [] } };
  return {};
};
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  pedidas = []; nulos = [];
  const db = dbBase(30); db.entradas.push({ ...db.entradas[0], id: "11111111-0000-4000-8000-999999999999", media_id: 10001, media: M(10001, "ANIME"), titulo: "Título 10001", estado: "pendiente" });
  const t = await abre({ db, w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".ex-filtros"); await espera(500);
  // 0.9.9: la pestaña se llama Explorar, se abre en Explorar y «Esta temporada» es un botón grande
  ok(await p.evaluate(() => document.querySelector(".vista-tit span")?.textContent === "Explorar" && !document.querySelector("[data-modo]") && /Esta temporada/.test(document.querySelector("[data-esta]")?.textContent || "")),
    `${w}: se abre en Explorar, con el botón «Esta temporada»`);
  ok(await p.evaluate(() => [...document.querySelectorAll(".nav .pestana")].some((b) => /Explorar/.test(b.textContent))), `${w}: la pestaña se llama Explorar`);
  ok(pedidas.length === 1 && pedidas[0].t === "ANIME" && !("g" in pedidas[0]) && pedidas[0].o[0] === "POPULARITY_DESC", `${w}: Explorar pide anime por popularidad`, JSON.stringify(pedidas[0]));
  ok(await p.evaluate(() => document.querySelectorAll("#catalogo .t-carta").length) === 24, `${w}: 24 títulos`);
  // 1.0 (G): el «Por…» de la mezcla no sale fuera de ella (la posición de la lista se colaba como texto)
  ok(await p.evaluate(() => !document.querySelector("#catalogo .mz-por")), `${w}: las cartas de Explorar no llevan «Por…»`);
  // Filtros: género, año, orden
  const pon = (k, v) => p.evaluate((k, v) => { const s = document.querySelector(`[data-f="${k}"]`); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, k, v);
  await pon("genero", "Romance"); await espera(300); await pon("anio", "2024"); await espera(300); await pon("orden", "SCORE_DESC"); await espera(500);
  const u = pedidas.at(-1);
  ok(u.g?.[0] === "Romance" && u.d1 === 20240000 && u.d2 === 20250000 && u.o[0] === "SCORE_DESC", `${w}: filtros en la petición`, JSON.stringify(u));
  // Cargar más (0.9.9: añade lo nuevo sin repintar lo de antes)
  await p.evaluate(() => { window.__primera = document.querySelector("#catalogo .t-carta"); });
  const n0 = pedidas.length; await p.evaluate(() => document.querySelector("[data-mas]").click()); await espera(600);
  ok(await p.evaluate(() => window.__primera.isConnected && window.__primera === document.querySelector("#catalogo .t-carta")), `${w}: «Cargar más» no repinta las cartas de antes`);
  ok(pedidas.length === n0 + 1 && pedidas.at(-1).p === 2 && await p.evaluate(() => document.querySelectorAll("#catalogo .t-carta").length) === 48 && !await p.evaluate(() => document.querySelector("[data-mas]")), `${w}: cargar más (página 2) y se acaba`);
  // Manga: formato de manga y país
  await p.evaluate(() => document.querySelector('[data-tipo="MANGA"]').click()); await espera(500);
  ok(pedidas.at(-1).t === "MANGA" && await p.evaluate(() => !!document.querySelector('[data-f="pais"]') && [...document.querySelector('[data-f="formato"]').options].some((o) => o.value === "NOVEL")), `${w}: en manga, formatos de manga y país`);
  await pon("pais", "KR"); await espera(400); ok(pedidas.at(-1).c === "KR", `${w}: país (manhwa)`);
  // Caché: volver a anime con los mismos filtros no pide nada
  await p.evaluate(() => document.querySelector('[data-tipo="ANIME"]').click()); await espera(400);
  const n1 = pedidas.length; await p.evaluate(() => document.querySelector('[data-tipo="MANGA"]').click()); await espera(300); await p.evaluate(() => document.querySelector('[data-tipo="ANIME"]').click()); await espera(400);
  ok(pedidas.length === n1, `${w}: lo ya visto sale de la caché, sin pedir nada`, `${n1} → ${pedidas.length}`);
  // Quitar filtros y ocultar lo que ya tengo
  await p.evaluate(() => document.querySelector("[data-limpia]").click()); await espera(500);
  ok(await p.evaluate(() => [...document.querySelectorAll("[data-f]")].every((s) => !s.value)), `${w}: quitar filtros`);
  const con = await p.evaluate(() => !!document.querySelector('#catalogo [data-abre="10001"]'));
  await p.evaluate(() => document.querySelector("[data-ocultar]").click()); await espera(400);
  ok(con && await p.evaluate(() => !document.querySelector('#catalogo [data-abre="10001"]') && document.querySelectorAll("#catalogo .t-carta").length === 23), `${w}: ocultar lo que ya tengo`);
  // ＋ Pendiente
  const id = await p.evaluate(() => { const b = document.querySelector("#catalogo .t-anade"); b.click(); return +b.dataset.anade; }); await espera(800);
  ok(await p.evaluate((id) => window.__fakeDb().entradas.some((e) => e.media_id === id && e.estado === "pendiente") && !document.querySelector(`#catalogo [data-abre="${id}"]`), id), `${w}: ＋ Pendiente (y, al ocultar lo que tienes, se va)`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${S}/explorar-${w}.png` });
  // Recuerda la pestaña
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(400); await p.evaluate(() => { location.hash = "#/temporada"; }); await espera(600);
  ok(await p.evaluate(() => !!document.querySelector(".ex-filtros") && document.querySelector("[data-ocultar]").checked), `${w}: recuerda los filtros`);
  await p.evaluate(() => document.querySelector("[data-esta]").click()); await espera(600);
  ok(await p.evaluate(() => !!document.querySelector(".selector-temp") && !document.querySelector(".ex-filtros") && document.querySelector("[data-esta]").getAttribute("aria-pressed") === "true"), `${w}: «Esta temporada» enseña la temporada (con ◀ ▶)`);
  ok(pedidas.length >= 0 && await p.evaluate(() => !!document.querySelector("#catalogo")), `${w}: …con su catálogo`);
  await p.evaluate(() => document.querySelector("[data-esta]").click()); await espera(600);
  ok(await p.evaluate(() => !!document.querySelector(".ex-filtros") && !document.querySelector(".selector-temp")), `${w}: pulsarlo otra vez vuelve a todo AniList`);
  ok(!nulos.length, `${w}: ningún filtro va a null ni sobra en la consulta`, nulos.join(","));
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// 1.0 (AH): con «Ocultar lo que ya tengo» y toda la primera tanda en el archivo,
// salía «No hay nada». Ahora pide tandas hasta tener 12 que enseñar (como mucho 6).
for (const [paginas, tengo, esperado] of [[6, 41, "rellena"], [2, 48, "todo"]]) {
  let pids = [];
  const al = async (q) => { if (/sort: \$o/.test(q.query)) { const v = q.variables; pids.push(v.p); const desde = (v.p - 1) * 24 + 10000;
    return { Page: { pageInfo: { hasNextPage: v.p < paginas }, media: Array.from({ length: 24 }, (_, i) => M(desde + i, v.t)) } }; } return {}; };
  const db = dbBase(5);
  for (let i = 0; i < tengo; i++) db.entradas.push({ ...db.entradas[0], id: `11111111-0000-4000-8000-${String(900000 + i).padStart(12, "0")}`, media_id: 10000 + i, media: M(10000 + i, "ANIME"), titulo: `Título ${10000 + i}`, estado: "visto" });
  const t = await abre({ db, anilist: al, ls: { "kiroku:explora": JSON.stringify({ ocultar: true }) } }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".ex-filtros"); await espera(1200);
  const r = await p.evaluate(() => ({ n: document.querySelectorAll("#catalogo .t-carta").length, nada: document.querySelector(".ex-nada")?.textContent || "", mas: !!document.querySelector("[data-mas]"), ocultar: document.querySelector("[data-ocultar]").checked }));
  if (esperado === "rellena") {
    ok(r.ocultar && r.n === 31 && JSON.stringify(pids) === "[1,2,3]" && !r.nada, "AH: con las 41 primeras ya tuyas, pide 3 tandas y enseña 31", JSON.stringify({ ...r, pids }));
    const n0 = pids.length; await p.evaluate(() => document.querySelector("[data-mas]").click()); await espera(800);
    ok(pids.length === n0 + 1 && await p.evaluate(() => document.querySelectorAll("#catalogo .t-carta").length) === 55, "AH: «Cargar más» sigue de una en una cuando ya hay de sobra", JSON.stringify(pids));
  } else ok(r.n === 0 && /Ya tienes todo lo de aquí/.test(r.nada) && !r.mas && JSON.stringify(pids) === "[1,2]", "AH: si ya lo tienes todo, lo dice (no «No hay nada»)", JSON.stringify({ ...r, pids }));
  ok(!t.errores.length, `AH (${esperado}): sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
