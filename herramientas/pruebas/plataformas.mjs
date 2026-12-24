// 1.0.3: «Solo en mis plataformas» en Explorar y en ¿Qué veo hoy? Se eligen una vez;
// AniList filtra por sitio (licensedById_in) y lo que solo está en otra zona se quita
// aquí. Y los textos de Admin, plegados. Con REAL=1, contra AniList de verdad.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", REAL = process.env.REAL === "1", base = semilla.find((e) => e.media?.type === "ANIME").media;
const L = (site, notes = null) => ({ site, url: `https://x.test/${site}`, type: "STREAMING", color: null, notes, isDisabled: false });
let vars = [], lotes = [], falla = false;
const al = async (q) => {
  if (/licensedById_in/.test(q.query) || /sort: \$o/.test(q.query)) { vars.push(q.variables); const de = (q.variables.p - 1) * 24;
    return { Page: { pageInfo: { hasNextPage: q.variables.p < 5 }, media: Array.from({ length: 24 }, (_, i) => ({ ...base, id: 70000 + de + i, title: { romaji: `Ex ${de + i}` }, ...(q.variables.l ? { externalLinks: i % 3 ? [L("Netflix", i % 3 === 1 ? "Asia" : null)] : [L("YouTube", "Muse Asia")] } : {}) })) } }; }
  if (/id_in: \$ids\) \{ id externalLinks/.test(q.query)) { lotes.push(q.variables.ids); if (falla) return { __status: 500, __errors: [{ message: "caído" }] }; return { Page: { media: q.variables.ids.map((id, i) => ({ id, externalLinks: i % 2 ? [L("Netflix")] : [L("Crunchyroll"), L("Hulu")] })) } }; }
  return {};
};
const elige = async (p, ...l) => { await p.waitForSelector("dialog[open] [data-pl]"); await p.evaluate((l) => { for (const b of document.querySelectorAll("dialog[open] [data-pl]")) if (b.classList.contains("on") !== l.includes(b.dataset.pl)) b.click(); document.querySelector("dialog[open] [data-si]").click(); }, l); };
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  vars = []; lotes = [];
  const db = dbBase(121), t = await abre({ db, w, h, movil, anilist: REAL ? null : al, real: REAL }), { p } = t; await p.waitForSelector(".hoy-que [data-plat]");
  const pend = db.entradas.filter((e) => e.usuario === ERIC && e.estado === "pendiente" && e.media_id && e.tipo !== "manga").length;
  // Hoy: marcarla sin plataformas las pregunta; cancelar la deja sin marcar
  await p.evaluate(() => document.querySelector(".hoy-que [data-plat]").click()); await p.waitForSelector("dialog[open] [data-pl]");
  await p.screenshot({ path: `${S}/plat-dlg-${w}.png` });
  await p.evaluate(() => document.querySelector("dialog[open] .fi-acc [data-cierra]").click()); await espera(200);
  ok(!(await p.evaluate(() => document.querySelector(".hoy-que [data-plat]").checked)) && !lotes.length, `${w}: cancelar la deja sin marcar`);
  await p.evaluate(() => document.querySelector(".hoy-que [data-plat]").click()); await elige(p, "Netflix"); await espera(REAL ? 6000 : 900);
  const cuenta = () => p.evaluate(() => [document.querySelector(".hoy-que [data-plat]").checked, parseInt(document.querySelector(".hoy-que .p-tit small").textContent), document.querySelector(".qv-boton").textContent, !!document.querySelector(".hoy-que [data-plat-edita]")].join());
  if (REAL) console.log(w, "pendientes", pend, await cuenta());
  else {
    const estrenados = db.entradas.filter((e) => e.usuario === ERIC && e.estado === "pendiente" && e.media_id && e.tipo !== "manga");
    const esperado = estrenados.filter((e) => lotes[0].indexOf(e.media_id) % 2 && e.media?.status !== "NOT_YET_RELEASED").length;
    ok(lotes.length === Math.ceil(pend / 50) && await cuenta() === `true,${esperado},${esperado ? "Elige" : "Nada"},true`, `solo los de Netflix (${esperado} de ${pend})`, await cuenta());
    await p.reload(); await p.waitForSelector(".hoy-que [data-plat]"); await espera(700);
    ok(lotes.length === 1 && await cuenta() === `true,${esperado},${esperado ? "Elige" : "Nada"},true`, "al recargar se acuerda, sin volver a pedirlo", await cuenta());
  }
  await p.evaluate(() => document.querySelector("#hoy-que").scrollIntoView({ block: "center" })); await espera(200); await p.screenshot({ path: `${S}/plat-hoy-${w}.png` });
  // Explorar
  await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".ex-filtros"); await espera(REAL ? 4000 : 800);
  if (movil) await p.evaluate(() => document.querySelector("[data-ex-filtros]").click());
  await p.evaluate(() => document.querySelector(".ex-filtros [data-plat]").click()); await espera(REAL ? 6000 : 1200);
  const n = await p.evaluate(() => document.querySelectorAll("#catalogo .t-carta").length);
  if (REAL) { console.log(w, "Explorar en Netflix:", n); ok(n >= 12, "de verdad: hay de sobra", n); }
  else { ok(JSON.stringify(vars.at(-1).l) === "[10]" && vars[0].l === undefined, "AniList filtra por Netflix (10), y sin marcar no se manda", JSON.stringify(vars.at(-1)));
    ok(n === 16 && vars.length === 3, "fuera lo que solo está en Asia, y pide otra tanda si quedan pocas", `${n} cartas, ${vars.length} peticiones`); }
  await p.screenshot({ path: `${S}/plat-ex-${w}.png` });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "nada se sale");
  await p.evaluate(() => document.querySelector('[data-tipo="MANGA"]').click()); await espera(700); ok(!(await p.evaluate(() => document.querySelector(".ex-filtros [data-plat]"))), "en Manga no sale");
  ok(!t.errores.length, "sin errores", t.errores.join(" | ").slice(0, 300)); await t.cierra();
  if (REAL) break;
}
if (!REAL) {
  falla = true; const t = await abre({ db: dbBase(121), anilist: al, ls: { "kiroku:mis-plataformas": '["Netflix"]' } }), { p } = t; await p.waitForSelector(".hoy-que [data-plat]");
  await p.evaluate(() => document.querySelector(".hoy-que [data-plat]").click()); await p.waitForFunction(() => !document.querySelector(".hoy-que [data-plat]").checked, { timeout: 30000 }).catch(() => {});
  ok(await p.evaluate(() => !document.querySelector(".hoy-que [data-plat]").checked && document.querySelector(".qv-boton").textContent === "Elige" && /AniList no contesta/.test(document.body.textContent)), "si AniList falla, se desmarca y lo dice"); await t.cierra();
  const db = dbBase(20); db.admins = [{ usuario: ERIC }]; const a = await abre({ db, w: 1300, h: 900 });
  for (const x of ["", "/usuarios", "/uso", "/errores", "/opiniones"]) { await a.p.evaluate((x) => { location.hash = "#/admin" + x; }, x); await a.p.waitForSelector(".adm-que"); await espera(500);
    ok(await a.p.evaluate(() => !document.querySelector(".adm-que").open && !document.querySelector(".vista-cab .vista-sub")), `Admin${x}: el texto, plegado`); }
  await a.p.evaluate(() => document.querySelector(".adm-que summary").click()); await a.p.screenshot({ path: `${S}/admin-que.png` }); await a.cierra();
}
fin();
