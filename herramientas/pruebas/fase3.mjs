// Fase 3 (25-12): Archivo, Ranking, Explorar y buscador, a cinco anchos. Lo que se ve
// de entrada, los filtros en chips que se quitan, tres por fila en el móvil, los meses
// con pocos títulos juntos, el título en el Ranking, «Para ti» y las siguientes
// temporadas (cargando, vacías y con AniList caído) y el buscador de todo a la vez.
import { abre, dbBase, espera, ok, fin, semilla, ERIC } from "./lib.mjs";
import { mide } from "./mide.mjs";
const S = process.env.S || "/tmp";
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1024, 768, false], [1440, 900, false]];
const base = semilla.find((e) => e.media?.type === "ANIME").media;
const M = (id, tit, mas = {}) => ({ ...base, id, type: "ANIME", format: "TV", status: "FINISHED", title: { english: tit, romaji: tit, native: null }, genres: ["Drama"], averageScore: 80, episodes: 12, nextAiringEpisode: null, studios: { nodes: [] }, isAdult: false, ...mas });
// Una saga: tienes la 1 (800) y la 2 está anunciada (801)
const nodo = (id) => ({ ...M(id, id === 800 ? "La saga" : "La saga: segunda parte"), status: id === 800 ? "FINISHED" : "NOT_YET_RELEASED", seasonYear: id === 800 ? 2024 : 2027, season: "SPRING", startDate: { year: id === 800 ? 2024 : 2027, month: 4, day: 1 } });
const conRel = (id) => ({ ...nodo(id), relations: { edges: [id === 800 ? { relationType: "SEQUEL", node: nodo(801) } : { relationType: "PREQUEL", node: nodo(800) }] } });
let como = "bien", recs = 0, busca = 0, suelta = null;
const anilist = async (q) => {
  if (/recommendations\(/.test(q.query)) {
    recs++;
    if (como === "mal") return { __status: 500, __errors: [{ message: "Internal Server Error", status: 500 }] };
    if (como === "lento") await new Promise((r) => { suelta = r; });
    if (como === "vacio") return { Page: { media: q.variables.ids.map((id) => ({ id, recommendations: { nodes: [] } })) } };
    return { Page: { media: q.variables.ids.map((id, i) => ({ id, recommendations: { nodes: [
      { rating: 100, mediaRecommendation: M(5000, "Sale por todas") },
      { rating: 90, mediaRecommendation: M(+q.variables.ids[0], "La que ya tienes") },
      { rating: 80, mediaRecommendation: M(801, "La saga: segunda parte") },
      { rating: 70, mediaRecommendation: M(5900, "Para mayores", { isAdult: true }) },
      { rating: 60, mediaRecommendation: M(5100 + i, `Recomendada ${"ABCDEFGHIJ"[i]}`) },
      { rating: 10, mediaRecommendation: M(5200 + i, `Otra ${"ABCDEFGHIJ"[i]}`) }] } })) } };
  }
  if (/sort: \$o/.test(q.query)) return { Page: { pageInfo: { hasNextPage: false }, media: Array.from({ length: 24 }, (_, i) => M(7000 + i, `Popular ${i}`)) } };
  if (/SEARCH_MATCH/.test(q.query)) { busca++; return { anime: { media: [M(6001, "Prueba del anime"), M(6003, "Prueba de la película", { format: "MOVIE" })] }, manga: { media: [M(6002, "Prueba del manga", { type: "MANGA", format: "MANGA", episodes: null, chapters: 9 })] } }; }
  if (q.variables?.ids && /relations/.test(q.query)) return { Page: { media: q.variables.ids.filter((x) => x === 800 || x === 801).map(conRel) } };
  return {};
};
// 60 títulos, uno sin ficha (sin portada) y con nota, y la saga
const datos = (saga = true) => {
  const db = dbBase(60), e0 = db.entradas.find((e) => e.usuario === ERIC && e.media_id);
  const mas = (n, x) => db.entradas.push({ ...e0, id: `11111111-0000-4000-8000-9999999999${n}`, comentario: "", ...x });
  mas("01", { media_id: null, media: null, titulo: "Uno que AniList no tiene", tipo: "anime", estado: "visto", nota: 9.2, anio: 2026, mes: 3 });
  if (saga) mas("02", { media_id: 800, media: { ...nodo(800), studio: null, saga: { id: 800, n: 1, de: 2, t: "La saga", p: "c" } }, titulo: "La saga", tipo: "anime", estado: "visto", nota: 9.8, anio: 2026, mes: 3 });
  return db;
};
const firma = (p) => p.evaluate((u) => { const d = window.__fakeDb(); return JSON.stringify([d.entradas.filter((e) => e.usuario === u).map((e) => [e.id, e.estado, e.nota, e.progreso, e.anio, e.mes]), (d.cartas || []).length, (d.gacha || []).map((g) => [g.gastados, g.fragmentos])]); }, ERIC);
const ve = async (p, r, sel) => { await p.evaluate((x) => { location.hash = x; scrollTo(0, 0); }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(500); await p.evaluate(() => document.querySelector("#avisos")?.replaceChildren()); };
const pulsa = async (p, sel, ms = 350) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await espera(ms); };
const elige = async (p, sel, v) => { await p.evaluate((s, v) => { const x = document.querySelector(s); if (v == null) v = [...x.options].find((o) => o.value && o.value !== "todos").value; x.value = v; x.dispatchEvent(new Event("change", { bubbles: true })); }, sel, v ?? null); await espera(350); };
const mira = async (p, que, dedo) => { const m = await p.evaluate(mide); ok(m.ancho <= 0, `${que}: sin scroll horizontal`, m.ancho); ok(!m.poco.length, `${que}: contraste`, m.poco.slice(0, 4).join(" | ")); if (dedo) ok(!m.chico.length, `${que}: 44 × 44`, m.chico.slice(0, 5).join(" | ")); };
const visible = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((x) => x.checkVisibility()).length, sel);

for (const [w, h, movil] of ANCHOS) {
  console.log(`\n${w}`); como = "bien"; busca = 0;
  const t = await abre({ db: datos(), w, h, movil, anilist, fecha: "2026-12-25T12:00:00+01:00" }), { p } = t, dedo = w < 1024;
  await p.waitForSelector(".hoy"); await espera(1500);
  const antes = await firma(p);

  // ── Archivo
  await ve(p, "#/archivo", "#coleccion .carta");
  ok(await p.evaluate(() => { const x = document.querySelector("h1.vista-tit"); return x.checkVisibility() && /^Archivo/.test(x.textContent.trim()); }), "Archivo: título a la vista");
  ok(await visible(p, "#ar-mas") === 0 && await visible(p, '.filtros [data-f="estado"]') >= 6 && await visible(p, ".filtros .campo-busca input") === 1 && await visible(p, "[data-filtros]") === 1, "solo estado, búsqueda y orden; el resto, en «Filtros»");
  ok(await p.evaluate(() => document.querySelector(".campo-busca input").placeholder) === "Buscar en mi archivo", "«Buscar en mi archivo»");
  await mira(p, "Archivo", dedo);
  const cs = await p.evaluate(() => { const r = [...document.querySelectorAll("#coleccion .rejilla")].sort((a, b) => b.children.length - a.children.length)[0], c = r.querySelector(".carta"), ts = getComputedStyle(c.querySelector("h3")); return { col: getComputedStyle(r).gridTemplateColumns.split(" ").length, letra: parseFloat(ts.fontSize), estado: !!c.querySelector(".carta-estado")?.checkVisibility(), top: Math.round(document.querySelector("#coleccion .carta").getBoundingClientRect().top) }; });
  if (movil) ok(cs.col === 3 && cs.letra >= 12 && cs.estado, "tres por fila, con título de 12 px y estado", JSON.stringify(cs));
  ok(cs.top < h * .55, "la primera carta, en la mitad de arriba", cs.top);
  // Meses: ninguno suelto con menos de 4
  const g = await p.evaluate(() => [...document.querySelectorAll("#coleccion .grupo")].map((x) => [x.querySelector("h2, .grupo-cab")?.textContent.replace(/\s+/g, " ").trim(), x.querySelectorAll(".carta").length]));
  const MES = /^(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre)/;
  ok(g.length > 1 && !g.some(([tit, n]) => MES.test(tit) && n < 4) && g.some(([tit]) => /–/.test(tit)), "los meses con pocos títulos van por trimestre o año", g.map((x) => x.join(" ×")).slice(0, 6).join(" | "));
  // Filtros
  await pulsa(p, "[data-filtros]");
  ok(await visible(p, "#ar-mas .dsp-btn, #ar-mas select") >= 3 && await visible(p, "[data-agrupa]") === 1, "«Filtros» abre tipo, año, género y sagas");
  await mira(p, "Archivo con filtros", dedo);
  await elige(p, '#ar-mas [data-f="genero"], #ar-mas [data-sel="genero"]');
  await pulsa(p, "[data-filtros]");
  ok(await visible(p, ".chip-quita") === 1 && await visible(p, "#ar-mas") === 0, "cerrados, lo puesto se ve en un chip");
  await p.evaluate(() => document.querySelector(".chip-quita").focus()); await p.keyboard.press("Enter"); await espera(400);
  ok(await visible(p, ".chip-quita") === 0 && await p.evaluate(() => document.activeElement !== document.body), "se quita con el teclado y el foco no se pierde");
  // Vacío
  await p.type(".campo-busca input", "zzzzzz"); await espera(700);
  const v = await p.evaluate(() => { const b = document.querySelector("#coleccion [data-limpia], .vacio [data-limpia]"), r = b?.getBoundingClientRect(); return r && { cen: Math.abs((r.left + r.right) / 2 - document.documentElement.clientWidth / 2), t: b.textContent.trim() }; });
  ok(v && v.cen < 12 && /Quitar filtros/.test(v.t), "sin resultados, «Quitar filtros» centrado", JSON.stringify(v));
  await p.screenshot({ path: `${S}/fase3-vacio-${w}.png` });
  await pulsa(p, "#coleccion [data-limpia], .vacio [data-limpia]");
  ok(await visible(p, "#coleccion .carta") > 5, "y devuelve el archivo");
  // Lista
  await pulsa(p, '.conmuta [data-v="dossier"]', 600);
  const li = await p.evaluate(() => [...document.querySelectorAll("#coleccion [data-uid]")].filter((x) => !/sin AniList/.test(x.textContent)).slice(0, 8).map((x) => x.textContent.replace(/\s+/g, " ")));
  // En el manga, AniList no da el año en lo que se guarda: ahí no hay
  ok(li.length > 3 && li.every((x) => /(Visto|Viendo|Pendiente|Revisto|En pausa|Abandonado)(TV|ONA|OVA|Película|Manga|Manhwa|Novela|Especial|Anime|Serie)/.test(x) && (!/(TV|ONA|OVA|Película)( |·|$)/.test(x) || /· (19|20)\d\d/.test(x))), "lista: estado, tipo y año", li.join(" | "));
  await mira(p, "Lista", dedo);
  await p.screenshot({ path: `${S}/fase3-lista-${w}.png` });
  await pulsa(p, '.conmuta button:not([data-v="dossier"])');

  // ── Ranking
  await ve(p, "#/tier", ".tier-c");
  const gen = await p.evaluate(() => { const c = [...document.querySelectorAll(".tier-c")].find((x) => /AniList no tiene/.test(x.dataset.t)), x = c?.querySelector(".cg-t"); return x && { t: x.textContent, v: x.checkVisibility(), px: parseFloat(getComputedStyle(x).fontSize) }; });
  ok(gen?.v && gen.px >= 12 && /AniList no tiene/.test(gen.t), "Ranking: sin portada, el título siempre", JSON.stringify(gen));
  await mira(p, "Ranking", dedo);
  const sel = await p.evaluate(() => { const c = [...document.querySelectorAll(".tier-c")].find((x) => !x.querySelector(".cartel-gen")); c.id = "la-c"; return c.dataset.t; });
  const globo = () => p.evaluate(() => { const x = document.querySelector(".tier-globo"), r = x.getBoundingClientRect(); return { on: x.checkVisibility(), t: x.textContent, cabe: r.left >= 0 && r.right <= innerWidth, ficha: document.querySelector("#ficha").open }; });
  if (movil) {
    await p.tap("#la-c"); await espera(300); let x = await globo();
    ok(x.on && x.t.includes(sel) && x.cabe && !x.ficha, "el primer toque enseña el título", JSON.stringify(x));
    await p.screenshot({ path: `${S}/fase3-ranking-${w}.png` });
    await p.tap("#la-c"); await espera(900); x = await globo(); ok(x.ficha, "el segundo abre la ficha");
  } else {
    await p.hover("#la-c"); await espera(300); let x = await globo(); ok(x.on && x.t.includes(sel) && x.cabe, "al pasar el ratón sale el título", JSON.stringify(x));
    await p.screenshot({ path: `${S}/fase3-ranking-${w}.png` });
    await p.mouse.move(2, 2); await espera(200); ok(!(await globo()).on, "y se va");
    await p.keyboard.press("Tab"); await p.evaluate(() => document.querySelector("#la-c").focus()); await espera(200); ok((await globo()).on, "con el teclado, también");
    await p.keyboard.press("Enter"); await espera(900); ok((await globo()).ficha, "Intro abre la ficha");
  }
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close())); await espera(300);

  // ── Explorar
  await ve(p, "#/temporada", "#para-ti .fpo-c .t-carta"); await espera(900);
  const ex = await p.evaluate(() => { const y = (s) => { const n = document.querySelector(s); return n ? Math.round(n.getBoundingClientRect().top) : null; }, b = [...document.querySelectorAll(".ex-esta")].map((x) => x.getBoundingClientRect()), nav = document.querySelector("#nav").getBoundingClientRect();
    return { orden: [y(".ex-esta-caja"), y("#para-ti"), y("#continua"), y("#catalogo .t-carta")], fila: b.length === 2 && Math.abs(b[0].top - b[1].top) < 2, portada: Math.round(document.querySelector("#para-ti .t-carta").getBoundingClientRect().bottom), tope: innerWidth < 1024 ? nav.top : innerHeight, mezcla: document.querySelector("[data-mezcla]").textContent.replace(/\s+/g, " ").trim(),
      parati: [...document.querySelectorAll("#para-ti .fpo-c")].map((c) => c.querySelector("h3").textContent), por: document.querySelector("#para-ti .fpo-por").textContent, sig: [...document.querySelectorAll("#continua .fpo-abre")].map((c) => c.textContent.replace(/\s+/g, " ").trim()), tit: document.querySelector("#continua .p-tit span")?.textContent }; });
  ok(ex.orden.every((x, i, l) => x != null && (!i || x > l[i - 1])), "accesos, «Para ti», siguientes temporadas y populares, por ese orden", ex.orden.join());
  ok(ex.fila && /2 o 3 títulos/.test(ex.mezcla), "los dos accesos en una fila, y la mezcla dice qué hace", ex.mezcla);
  ok(ex.portada <= ex.tope, "una fila de portadas entera sin hacer scroll", `${ex.portada} de ${ex.tope}`);
  ok(ex.parati[0] === "Sale por todas" && !ex.parati.some((x) => /ya tienes|mayores|La saga/.test(x)) && new Set(ex.parati).size === ex.parati.length, "«Para ti»: arriba la que sale por varias; sin lo tuyo, tus sagas ni +18", ex.parati.slice(0, 5).join(" | "));
  ok(/^Porque te gustó .+/.test(ex.por), "y dice por qué", ex.por);
  ok(ex.tit === "Siguientes temporadas" && ex.sig.length === 1 && /segunda parte.*2027/i.test(ex.sig[0]), "«Siguientes temporadas»: la que falta, con su fecha", ex.sig.join(" | "));
  await mira(p, "Explorar", dedo);
  await p.screenshot({ path: `${S}/fase3-explorar-${w}.png` });
  await elige(p, '.ex-filtros [data-f="genero"]', "Romance"); await elige(p, '.ex-filtros [data-f="anio"]', "2024"); await espera(400);
  ok(await visible(p, ".ex-puestos .chip-quita") === 2 && /Romance/.test(await p.evaluate(() => document.querySelector(".ex-puestos").textContent)), "los filtros puestos, en chips");
  await mira(p, "Explorar con filtros", dedo);
  await pulsa(p, '.ex-puestos [data-quita="genero"]', 600);
  ok(await visible(p, ".ex-puestos .chip-quita") === 1 && await p.evaluate(() => document.querySelector('.ex-filtros [data-f="genero"]').value === ""), "se quitan de uno en uno");
  await pulsa(p, ".ex-puestos [data-limpia]", 500); ok(await visible(p, ".ex-puestos .chip-quita") === 0, "o todos");
  const n0 = recs; await ve(p, "#/hoy", ".hoy"); await ve(p, "#/temporada", "#para-ti .t-carta"); ok(recs === n0, "al volver, «Para ti» no pregunta otra vez");

  // ── Buscador
  await p.evaluate(() => document.querySelector("#btn-busca").click()); await p.waitForSelector("#pa-q"); await p.type("#pa-q", "prueba del"); await espera(1300);
  const bu = await p.evaluate(() => [...document.querySelectorAll("#pa-res .pa-f:not(.pa-manual)")].map((f) => `${f.querySelector(".pa-et")?.textContent}: ${f.querySelector("b").textContent}`));
  ok(busca === 1 && ["Anime: Prueba del anime", "Manga: Prueba del manga", "Película: Prueba de la película"].every((x) => bu.includes(x)), "Buscador: anime y manga a la vez, con etiqueta y en una petición", `${busca} · ${bu.join(" | ")}`);
  await mira(p, "Buscador", dedo);
  await p.screenshot({ path: `${S}/fase3-buscador-${w}.png` });
  await p.keyboard.press("Escape"); await espera(300);
  ok(await firma(p) === antes, "notas, estados, cartas y tickets, intactos");
  ok(!t.errores.length, "sin errores", t.errores.slice(0, 2).join(" | "));
  await t.cierra();
}

// «Para ti»: cargando, AniList caído y sin nada que enseñar; y con pocas notas no sale
for (const caso of ["lento", "mal", "vacio", "pocas"]) {
  console.log(`\nPara ti: ${caso}`); como = caso; suelta = null; recs = 0;
  const db = datos(false); if (caso === "pocas") db.entradas.forEach((e, i) => { if (e.usuario === ERIC && i > 3) e.nota = null; });
  const t = await abre({ db, w: 390, h: 844, movil: true, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(300); await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector("#catalogo .t-carta", { timeout: 9000 }); await espera(500);
  if (caso === "lento") {
    const a = await p.evaluate(() => { const c = document.querySelector("#para-ti"); return [!!c.querySelector("[aria-busy]"), document.querySelector("#catalogo").getBoundingClientRect().top]; });
    ok(a[0], "mientras carga, se nota"); await p.screenshot({ path: `${S}/fase3-cargando.png` });
    como = "bien"; for (let i = 0; i < 20 && !suelta; i++) await espera(100); suelta?.(); await p.waitForSelector("#para-ti .t-carta", { timeout: 9000 }); await espera(300);
    const b = await p.evaluate(() => document.querySelector("#catalogo").getBoundingClientRect().top); ok(Math.abs(b - a[1]) < 24, "y al llegar no mueve lo de abajo", `${Math.round(a[1])} → ${Math.round(b)}`);
  } else if (caso === "mal") {
    await p.waitForSelector("#para-ti [data-reintenta]", { timeout: 25000 }).catch(() => {});
    ok(await visible(p, "#para-ti [data-reintenta]") === 1 && await visible(p, "#catalogo .t-carta") > 5, "si falla, lo dice y lo demás sigue", await p.evaluate(() => document.querySelector("#para-ti")?.textContent.replace(/\s+/g, " ").trim()));
    await mira(p, "con el fallo", true); como = "bien"; await pulsa(p, "#para-ti [data-reintenta]", 1500); ok(await visible(p, "#para-ti .t-carta") > 3, "«Reintentar» lo trae");
  } else ok(!(await p.$("#para-ti")), caso === "vacio" ? "sin recomendaciones, no sale" : "con menos de 5 notas, no sale y no pregunta", caso === "pocas" ? String(recs) : "");
  ok(!(await p.$("#continua")), "sin sagas, «Siguientes temporadas» no sale");
  ok(!t.errores.length, "sin errores", t.errores.slice(0, 2).join(" | ")); await t.cierra();
}
fin();
