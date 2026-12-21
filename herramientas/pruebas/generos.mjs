// 1.0 (H): «Géneros que no quiero ver». Se eligen en Explorar (🚫 Géneros fuera),
// van en la consulta de AniList (genre_not_in), se esconden también en «Esta
// temporada» y en la mezcla, y se guardan en la cuenta (tabla preferencias):
// valen al volver aunque este navegador no los tenga. Sin la migración, solo en
// este navegador.
import { abre, dbBase, espera, ok, fin, semilla, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media?.type === "ANIME").media;
const M = (id, genres) => ({ ...base, id, type: "ANIME", format: "TV", genres, title: { english: `T ${id}`, romaji: `T ${id}` }, averageScore: 70, studios: { nodes: [] }, nextAiringEpisode: null, isAdult: false });

for (const sin of [false, true]) {
  const n = sin ? "sin migrar" : "con la migración";
  let exp = [];
  const anilist = async (q) => {
    if (/recommendations\(/.test(q.query)) {
      const d = {};
      for (const [, alias, id] of q.query.matchAll(/(m\d+): Media\(id: (\d+)\)/g))
        d[alias] = { id: +id, recommendations: { nodes: [[9101, ["Horror"]], [9102, ["Comedy"]]].map(([r, g]) => ({ rating: 10, mediaRecommendation: M(r, g) })) } };
      return d;
    }
    if (/season: \$s/.test(q.query)) return { Page: { pageInfo: { hasNextPage: false }, media: [M(9201, ["Horror", "Drama"]), M(9202, ["Comedy"]), M(9203, ["Ecchi"])] } };
    if (/sort: \$o/.test(q.query)) { exp.push({ q: q.query, v: q.variables }); return { Page: { pageInfo: { hasNextPage: false }, media: [M(9301, ["Comedy"])] } }; }
    return {};
  };
  const db = dbBase(30);
  db.entradas.filter((e) => e.usuario === ERIC && e.media_id).forEach((e, i) => Object.assign(e, { estado: "visto", nota: 9 - i * 0.1 }));
  const t = await abre({ db, anilist, ls: sin ? { "fake-sinpreferencias": "1" } : {} }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".ex-filtros [data-fuera]"); await espera(500);
  ok(exp.length === 1 && !/genre_not_in/.test(exp[0].q), `${n}: sin géneros fuera, la consulta no lleva genre_not_in`);
  ok(await p.evaluate(() => document.querySelector(".ex-filtros [data-fuera]").textContent.trim()) === "🚫 Géneros fuera", `${n}: el botón, sin número`);
  // Elegir Terror y Ecchi
  await p.click(".ex-filtros [data-fuera]"); await p.waitForSelector(".fuera-dlg[open]");
  ok(await p.evaluate((sin) => (sin ? /en este navegador/ : /en tu cuenta/).test(document.querySelector(".fuera-dlg .cm-pie").textContent), sin), `${n}: dice dónde se guarda`);
  await p.click('.fuera-dlg [data-g="Horror"]'); await p.click('.fuera-dlg [data-g="Ecchi"]'); await p.click(".fuera-dlg [data-si]"); await espera(700);
  const ult = exp.at(-1);
  ok(/genre_not_in: \$gn/.test(ult.q) && JSON.stringify(ult.v.gn) === '["Ecchi","Horror"]', `${n}: la consulta pide sin Ecchi ni Terror`, JSON.stringify(ult.v));
  ok(await p.evaluate(() => document.querySelector(".ex-filtros [data-fuera]").textContent.trim()) === "🚫 Géneros fuera · 2", `${n}: el botón cuenta 2`);
  const guardado = await p.evaluate(() => window.__fakeDb().preferencias?.find((f) => f.usuario === "11111111-1111-4111-8111-111111111111")?.generos_fuera?.join());
  ok(sin ? !guardado : guardado === "Ecchi,Horror", sin ? `${n}: no va a la base de datos` : `${n}: se guarda en la cuenta`, String(guardado));
  // Elegir Terror en Género: ese sí sale
  await p.evaluate(() => { const s = document.querySelector('[data-f="genero"]'); s.value = "Horror"; s.dispatchEvent(new Event("change")); }); await espera(600);
  ok(JSON.stringify(exp.at(-1).v.gn) === '["Ecchi"]' && JSON.stringify(exp.at(-1).v.g) === '["Horror"]', `${n}: si eliges Terror en Género, sí lo busca`, JSON.stringify(exp.at(-1).v));
  await p.evaluate(() => { const s = document.querySelector('[data-f="genero"]'); s.value = ""; s.dispatchEvent(new Event("change")); }); await espera(400);
  // Esta temporada: se esconden en la web
  await p.click("[data-esta]"); await p.waitForSelector("#catalogo .t-carta"); await espera(300);
  const tm = await p.evaluate(() => ({ por: document.querySelectorAll("#catalogo .mz-por").length, t: [...document.querySelectorAll("#catalogo .t-carta h3")].map((h) => h.textContent).join(), f: document.querySelector(".ex-fuera-franja")?.textContent.trim() }));
  ok(tm.por === 0, `${n}: las cartas de «Esta temporada» no llevan «Por…»`, String(tm.por));
  ok(tm.t === "T 9202" && /Sin .*Ecchi.*Terror.*2 escondidos/.test(tm.f || ""), `${n}: «Esta temporada» esconde 2 y lo dice`, JSON.stringify(tm));
  if (!sin) await p.screenshot({ path: `${S}/generos-temporada.png` });
  // La mezcla, también
  await p.click("[data-esta]"); await espera(300); await p.click("[data-mezcla]"); await p.waitForSelector("[data-mz-pon]");
  await p.evaluate(() => document.querySelector("[data-mz-pon]").click()); await espera(200); await p.evaluate(() => document.querySelector("[data-mz-pon]").click());
  await p.waitForSelector(".mz-res .t-carta", { timeout: 6000 }).catch(() => {}); await espera(300);
  const mz = await p.evaluate(() => ({ t: [...document.querySelectorAll(".mz-res .t-carta h3")].map((h) => h.textContent).join(), f: document.querySelector(".mz-res .ex-fuera-franja")?.textContent.trim() }));
  ok(mz.t === "T 9102" && /1 escondido/.test(mz.f || ""), `${n}: la mezcla también`, JSON.stringify(mz));
  // «Cambiar» desde la franja abre el mismo diálogo; «Quitar todos»
  await p.click(".mz-res [data-fuera]"); await p.waitForSelector(".fuera-dlg[open]");
  if (!sin) await p.screenshot({ path: `${S}/generos-dialogo.png` });
  await p.click(".fuera-dlg [data-quita-todo]"); await p.click(".fuera-dlg [data-si]"); await espera(600);
  ok(await p.evaluate(() => document.querySelectorAll(".mz-res .t-carta").length === 2 && !document.querySelector(".ex-fuera-franja")), `${n}: sin géneros fuera, vuelven todas`);
  // Volver a ponerlos, y recargar sin la copia del navegador: con la migración, vuelven de la cuenta
  await p.click("[data-mezcla]"); await espera(300);
  await p.click(".ex-filtros [data-fuera]"); await p.waitForSelector(".fuera-dlg[open]"); await p.click('.fuera-dlg [data-g="Horror"]'); await p.click(".fuera-dlg [data-si]"); await espera(600);
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("kiroku:generos-fuera:")) localStorage.removeItem(k); window.__listo = true; location.hash = "#/hoy"; }); await espera(300);
  await p.reload(); await p.waitForSelector(".hoy"); await espera(800);
  await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".ex-filtros [data-fuera]"); await espera(600);
  const vuelta = await p.evaluate(() => document.querySelector(".ex-filtros [data-fuera]").textContent.trim());
  ok(sin ? vuelta === "🚫 Géneros fuera" : vuelta === "🚫 Géneros fuera · 1", sin ? `${n}: sin la copia del navegador, se pierden (como se avisa)` : `${n}: en otro navegador, vuelven de la cuenta`, vuelta);
  ok(!t.errores.length, `${n}: sin errores`, t.errores.join("|"));
  await t.cierra();
}
fin();
