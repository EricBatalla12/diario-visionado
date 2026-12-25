// 25-12: menos carga (Eric): Hoy sin «Esta semana» cuando no hay nada tuyo, el
// móvil sin el cuadro del nivel arriba, el Buzón solo con las pestañas que tienen
// algo (y lo enviado debajo de lo recibido) y los tres botones de la ficha en «Más».
import { abre, dbBase, ok, fin, espera, ERIC } from "./lib.mjs";
const S = process.env.S;
for (const [w, movil] of [[390, true], [300, true], [1400, false]]) {
  const db = dbBase(121), KAI = db.perfiles.find((x) => x.alias === "kai").id;
  for (const e of db.entradas) if (e.media) e.media.nextAiringEpisode = null;
  const m = db.entradas.find((e) => e.usuario === ERIC && e.media_id && e.media).media;
  const suelta = db.entradas.find((e) => e.usuario === ERIC && !e.media_id);
  const t = await abre({ w, h: 844, movil, db, anilist: async () => ({ Page: { pageInfo: { hasNextPage: false }, airingSchedules: [], media: [] } }) }), { p } = t; await p.waitForSelector(".vh"); await espera(1200);
  const ve = (s) => p.evaluate((s) => !!document.querySelector(s)?.getClientRects().length, s);
  const ancho = async (n) => { const a = await p.evaluate(() => document.documentElement.scrollWidth); ok(a <= w, `${w}: ${n} no desborda`, a); };
  ok(!await ve("#hoy-cal") && !await ve(".vh-pista"), `${w}: Hoy, sin nada esta semana no sale el panel ni la frase`);
  ok(await ve("#op") === !movil && await ve("#btn-buzon") && await ve("#btn-menu"), `${w}: ${movil ? "el nivel no sale arriba" : "el nivel sigue arriba"}`);
  if (S) await p.screenshot({ path: `${S}/aligera-hoy-${w}.png` });

  const buzon = async () => { await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(400); await p.evaluate(() => { location.hash = "#/buzon"; }); await p.waitForSelector("#bz-env > *", { timeout: 8000 }); await espera(600);
    return p.evaluate(() => ({ pest: [...document.querySelectorAll("[data-pestana]")].map((x) => x.dataset.pestana).join(), aj: !!document.querySelector("[data-ajustes]"), vacio: /No tienes recomendaciones/.test(document.querySelector("#buzon-lista").textContent) })); };
  let b = await buzon(); ok(b.pest === "" && b.aj && b.vacio, `${w}: Buzón vacío, sin pestañas`, JSON.stringify(b));
  // Una que me mandan, una que mando y un amigo
  await p.evaluate((E, K, m) => { const d = window.__fakeDb(); const r = (de, para, id) => ({ id, de, para, media_id: m.id, media: m, nota: null, mensaje: "", regalo: false, creado: new Date().toISOString() });
    d.recomendaciones.push(r(K, E, "11111111-1111-4111-8111-111111111111"), r(E, K, "22222222-2222-4222-8222-222222222222"));
    d.amistades.push({ de: E, para: K, creado: "2026-12-01T10:00:00Z", aceptada: "2026-12-01T11:00:00Z" }); window.__fakeReset(d); }, ERIC, KAI, m);
  await p.evaluate(() => { location.hash = "#/hoy"; }); await p.reload(); await p.waitForSelector(".vh"); await espera(1500);
  b = await buzon(); ok(/recibidas/.test(b.pest) && /amigos/.test(b.pest) && !/enviadas|cambios/.test(b.pest), `${w}: solo las pestañas que tienen algo`, b.pest);
  const j = await p.evaluate(() => ({ rec: document.querySelectorAll("#buzon-lista > .bz-carta").length, env: document.querySelectorAll("#bz-env .bz-carta").length, tit: document.querySelector("#bz-env .p-tit span")?.textContent, filas: new Set([...document.querySelectorAll(".bz-pest > *")].map((x) => Math.round(x.getBoundingClientRect().top))).size }));
  ok(j.rec === 1 && j.env === 1 && j.tit === "Has mandado" && j.filas === 1, `${w}: lo recibido y, debajo, lo enviado`, JSON.stringify(j)); await ancho("Buzón");
  if (S) await p.screenshot({ path: `${S}/aligera-buzon-${w}.png` });
  await p.evaluate(() => document.querySelector("#bz-env [data-cancela]").click()); await espera(900);
  ok(await p.evaluate(() => !window.__fakeDb().recomendaciones.some((r) => r.id.startsWith("2")) && !document.querySelector("#bz-env .bz-carta") && document.querySelectorAll("#buzon-lista > .bz-carta").length === 1), `${w}: Cancelar quita la enviada y deja la recibida`);
  await p.evaluate(() => document.querySelector("#buzon-lista [data-descarta]").click()); await espera(700);
  ok(await p.evaluate(() => /No tienes recomendaciones/.test(document.querySelector("#buzon-lista").textContent)), `${w}: sin ninguna, lo dice`);
  await p.evaluate(() => { location.hash = "#/buzon/cambios"; }); await espera(700); ok(await p.evaluate(() => document.querySelector("[data-pestana].on")?.dataset.pestana) === "cambios", `${w}: por un enlace, la vacía se abre`);

  // Ficha: los tres botones, dentro de «Más»
  const ficha = async (sel) => { await p.evaluate(async (s) => { const A = await import("/js/almacen.js"); (await import("/js/ficha.js")).abre(A.propias().find((e) => s ? e.mediaId : !e.mediaId).uid); }, sel); await p.waitForSelector("#ficha[open] .fi-reg"); await espera(500); };
  await ficha(true);
  const f1 = [await ve("#ficha [data-vincula]"), await ve("#ficha [data-comparte-t]")];
  await p.evaluate(() => document.querySelector("#ficha [data-rgp=mas]").click()); await espera(250);
  const f2 = [await ve("#ficha [data-vincula]"), await ve("#ficha [data-comparte-t]"), await ve("#ficha [data-borra]")];
  ok(!f1.some(Boolean) && f2.every(Boolean) && await p.evaluate(() => document.querySelectorAll("#ficha [data-vincula]").length) === 1, `${w}: Vínculo, AniList e Imagen, solo en «Más»`, JSON.stringify([f1, f2]));
  ok(await p.evaluate(() => { const c = document.querySelector("#rgv-mas").getBoundingClientRect(); return [...document.querySelectorAll("#rgv-mas .btn")].every((x) => x.getBoundingClientRect().right <= c.right + 1); }), `${w}: caben en «Más»`);
  await p.evaluate(() => document.querySelector("#ficha .rgp").scrollIntoView({ block: "center" })); await espera(200); if (S) await p.screenshot({ path: `${S}/aligera-mas-${w}.png` });
  if (suelta) { await ficha(false); ok(await ve("#ficha [data-vincula]"), `${w}: sin AniList, «Vincular» sigue a la vista`); }
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
