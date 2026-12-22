// Ajuste de Animaciones (menú ⋮) y filtro anime/manga de Hoy
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", ahora = Math.floor(Date.now() / 1000);
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w);
  const t = await abre({ db: dbBase(121), w, h, movil }), { p } = t; await p.waitForSelector(".hoy");
  const dur = () => p.evaluate(async () => { const { reducido } = await import("/js/ui.js"); const e = document.querySelector(".vh"); return [reducido(), getComputedStyle(e).transitionDuration.split(",")[0], document.documentElement.dataset.anima || "", document.querySelector(".menu-valor").textContent]; });
  const sistema = (v) => p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: v }]);
  const pulsa = async () => { await p.evaluate(() => { const m = document.querySelector("#menu"); if (m.hidden) document.querySelector("#btn-menu").click(); document.querySelector("[data-acc=animaciones]").click(); }); await espera(150); };
  await sistema("no-preference"); let d = await dur(); ok(!d[0] && d[1] !== "1e-05s" && d[3] === "Según el sistema", "de serie: lo que diga el sistema (con animaciones)", d.join()); const normal = d[1];
  await sistema("reduce"); d = await dur(); ok(d[0] && d[1] === "1e-05s", "el sistema las quita: sin animaciones", d.join());
  await pulsa(); d = await dur(); ok(!d[0] && d[1] === normal && d[3] === "Siempre", "«Siempre»: aunque el sistema las quite, las hay", d.join()); ok(await p.evaluate(() => !document.querySelector("#menu").hidden), "el menú sigue abierto"); await p.screenshot({ path: `${S}/menu-${w}.png` });
  await p.reload(); await p.waitForSelector(".hoy"); await espera(400); d = await dur(); ok(!d[0] && d[2] === "siempre" && d[3] === "Siempre", "y se recuerda al recargar", d.join());
  await pulsa(); await sistema("no-preference"); d = await dur(); ok(d[0] && d[1] === "1e-05s" && d[3] === "Nunca", "«Nunca»: aunque el sistema las permita, no", d.join());
  await pulsa(); d = await dur(); ok(!d[0] && d[2] === "" && d[3] === "Según el sistema" && await p.evaluate(() => localStorage.getItem("kiroku:animaciones")) === null, "y vuelta a empezar", d.join());
  await p.evaluate(() => localStorage.setItem("kiroku:animaciones", "loquesea")); await p.reload(); await p.waitForSelector(".hoy"); await espera(300); ok((await dur())[3] === "Según el sistema", "un valor raro no rompe nada");
  await p.evaluate(() => document.body.click()); ok(await p.evaluate(() => { const b = document.querySelector("#menu"); b.hidden = false; const r = b.getBoundingClientRect(); const bien = r.left >= 0 && r.right <= innerWidth && [...b.querySelectorAll("button")].every((x) => x.scrollWidth <= x.clientWidth + 1); b.hidden = true; return bien; }), "cabe en el menú");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
// ── Filtro de Hoy ──
let k = 0;
const mod = (e) => { if (e.usuario !== ERIC || !e.media) return e;
  if (e.tipo === "anime" && k < 6) { k++; return { ...e, estado: "viendo", progreso: 3, media: { ...e.media, status: "RELEASING", episodes: 12, nextAiringEpisode: { episode: 9, airingAt: ahora + 3600 * k } } }; }
  if (e.tipo === "manga") return { ...e, estado: "viendo", progreso: 5 };
  return e.estado === "viendo" ? { ...e, estado: "visto" } : e; };
const db = dbBase(121, mod), eric = db.entradas.filter((e) => e.usuario === ERIC && e.estado === "viendo"), nm = eric.filter((e) => e.tipo === "manga").length, na = eric.length - nm;
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w, `${na} anime y ${nm} manga`); let t = await abre({ db, w, h, movil, anilist: (q) => /airingSchedules/.test(q.query) ? { Page: { pageInfo: { hasNextPage: false }, airingSchedules: eric.filter((e) => e.tipo === "anime").map((e, i) => ({ mediaId: e.media_id, episode: 8, airingAt: ahora - 60 * (i + 1) })) } } : {} }), { p } = t; await p.waitForSelector(".vh"); await espera(1200);
  const ve = () => p.evaluate(() => ({ vh: document.querySelectorAll(".vh").length, n: +document.querySelector(".hoy-viendo .p-tit small").textContent, cal: document.querySelectorAll(".cal-ep").length, on: document.querySelector(".hoy-que-es .on").textContent, nota: document.querySelector("#hoy-cal > .tenue")?.textContent || "", calOculto: document.querySelector("#hoy-cal").hidden, an: document.documentElement.scrollWidth, q: document.querySelector("#hoy-que") === window.__q }));
  await p.evaluate(() => { window.__q = document.querySelector("#hoy-que"); }); const pon = async (x) => { await p.evaluate((x) => document.querySelector(`[data-que-es=${x}]`).click(), x); await espera(250); };
  let x = await ve(); const cal = x.cal; ok(x.on === "Todo" && x.n === na + nm && cal > 0, "de serie, todo", JSON.stringify(x));
  await pon("manga"); x = await ve(); ok(x.n === nm && x.cal === 0 && x.calOculto, "manga: solo manga, y sin el calendario (22-12: AniList no da horario de manga)", JSON.stringify(x)); await p.screenshot({ path: `${S}/hoy-manga-${w}.png` });
  await pon("anime"); x = await ve(); ok(x.n === na && x.cal === cal && !x.nota && !x.calOculto && x.q, "anime: solo anime, el calendario vuelve y lo demás no se repinta", JSON.stringify(x)); await p.screenshot({ path: `${S}/hoy-anime-${w}.png` });
  const u = await p.evaluate(() => document.querySelector("[data-mas]").dataset.mas); await p.evaluate(() => document.querySelector("[data-mas]").click()); await espera(1200); ok(await p.evaluate((u) => window.__fakeDb().entradas.find((e) => e.id === u).progreso === 4, u) && (await ve()).on === "Anime", "+1 funciona y el filtro se queda");
  await p.reload(); await p.waitForSelector(".vh"); await espera(800); x = await ve(); ok(x.on === "Anime" && x.n === na && x.an <= w, "se recuerda al recargar");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
{ const d2 = dbBase(60, (e) => e.estado === "viendo" && e.tipo === "manga" ? { ...e, estado: "visto" } : e); const t = await abre({ db: d2, w: 1400, h: 900 }); await t.p.waitForSelector(".hoy"); await t.p.evaluate(() => document.querySelector("[data-que-es=manga]").click()); ok(/ningún manga a medias/.test(await t.p.evaluate(() => document.querySelector(".hoy-viendo").textContent)), "sin manga a medias: lo dice"); await t.cierra(); }
fin();
