// 1.0 (AF): tráiler en la ficha. Botón solo si AniList lo tiene; el reproductor
// (youtube-nocookie) no se pide hasta pulsar; Dailymotion, enlace; un id raro, nada.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media);
const TR = { [ms[0].id]: { id: "dQw4w9WgXcQ", site: "youtube" }, [ms[1].id]: { id: "x8abcde", site: "dailymotion" }, [ms[2].id]: { id: 'a" onerror="x', site: "youtube" }, [ms[3].id]: null };
const anilist = async (q) => /externalLinks/.test(q.query) ? { Media: { id: q.variables.id, description: "Hola", tags: [], rankings: [], relations: { edges: [] }, characters: { edges: [] }, externalLinks: [], trailer: TR[q.variables.id] } } : {};
const db = dbBase(121), uid = (m) => db.entradas.find((e) => e.usuario === ERIC && e.media_id === m.id).id;
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db, w, h, movil, anilist, otras: (r) => /youtube-nocookie/.test(r.url()) ? { status: 200, contentType: "text/html", body: "<p>reproductor de imitación</p>" } : null }); const { p } = t; await p.waitForSelector(".hoy");
  const ficha = async (m) => { await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.cierra(); f.abre(u); }, uid(m)); await espera(900); };
  const yt = () => t.pet.filter((u) => /youtube/.test(u)).length;
  await ficha(ms[0]);
  ok(await p.evaluate(() => document.querySelector("[data-trailer]")?.textContent.includes("Tráiler")), `${w}: botón «▶ Tráiler» en la fila`);
  ok(yt() === 0 && await p.evaluate(() => !document.querySelector(".fi-tr-caja")), `${w}: sin pulsar, nada de YouTube`);
  await p.evaluate(() => document.querySelector("[data-trailer]").click()); await espera(500);
  const r = await p.evaluate(() => { const f = document.querySelector(".fi-tr-caja iframe"), c = f?.closest(".fi-tr-caja").getBoundingClientRect(), b = document.querySelector("[data-trailer]").getBoundingClientRect(); return f && { src: f.src, ancho: Math.round(c.width), alto: Math.round(c.height), debajo: c.top >= b.bottom - 1, sale: document.querySelector("#ficha").scrollWidth > document.querySelector("#ficha").clientWidth }; });
  ok(r && r.src.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?") && r.debajo && !r.sale && Math.abs(r.ancho / r.alto - 16 / 9) < 0.05, `${w}: al pulsar, el reproductor debajo, 16:9 y sin salirse`, JSON.stringify(r));
  await p.evaluate(() => document.querySelector(".fi-tr-caja").scrollIntoView({ block: "center" })); await espera(300); await p.screenshot({ path: `${S}/trailer-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-trailer]").click()); await espera(200);
  ok(await p.evaluate(() => !document.querySelector(".fi-tr-caja") && /▶ Tráiler/.test(document.querySelector("[data-trailer]").textContent)), `${w}: pulsar otra vez lo quita`);
  await ficha(ms[1]);
  ok(await p.evaluate(() => { const a = document.querySelector(".fi-tr"); return a?.tagName === "A" && a.href === "https://www.dailymotion.com/video/x8abcde" && a.target === "_blank" && /noopener/.test(a.rel); }), `${w}: Dailymotion, un enlace aparte`);
  await ficha(ms[2]); ok(await p.evaluate(() => !document.querySelector(".fi-tr")), `${w}: un id raro, sin botón`);
  await ficha(ms[3]); ok(await p.evaluate(() => !document.querySelector(".fi-tr")), `${w}: sin tráiler, sin botón`);
  ok(!t.errores.filter((e) => !/falso/.test(e)).length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
