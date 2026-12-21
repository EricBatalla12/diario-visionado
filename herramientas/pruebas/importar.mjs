import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
import { gzipSync } from "node:zlib"; import { writeFileSync } from "node:fs";
const S = process.env.S, real = process.env.REAL === "1";
const ms = semilla.filter((e) => e.media).map((e) => e.media);
const nodo = (m) => { const { studio, saga, ...r } = m; return { ...r, studios: { nodes: studio ? [{ name: studio }] : [] } }; };
const db = dbBase(20); // solo 20: el resto son nuevos
const ya = db.entradas.filter((e) => e.usuario === ERIC && e.media_id).map((e) => e.media_id);
const tenida = db.entradas.find((e) => e.usuario === ERIC && e.media_id && e.estado !== "pendiente" && e.nota != null); tenida.nota = null;
const nuevos = ms.filter((m) => !ya.includes(m.id) && m.type === "ANIME");
const E = (m, status, x = {}) => ({ status, score: 8.5, progress: 3, repeat: 0, startedAt: { year: 2024, month: 5 }, completedAt: { year: 2024, month: 6 }, media: { ...nodo(m), isAdult: false }, ...x });
const anilist = (q) => {
  if (/MediaListCollection/.test(q.query)) {
    if (q.variables.u === "nadie") return { __errors: [{ message: "User not found" }], __status: 404 };
    if (q.variables.t === "MANGA") return { MediaListCollection: { hasNextChunk: false, lists: [] } };
    return { MediaListCollection: { hasNextChunk: false, lists: [
      { entries: [E(nuevos[0], "COMPLETED"), E(nuevos[1], "COMPLETED", { repeat: 2 }), E(nuevos[2], "PLANNING", { score: 0, progress: 0 }), E(nuevos[3], "PAUSED"), E(nuevos[4], "DROPPED", { completedAt: { year: null, month: null } }), E(ms.find((m) => m.id === tenida.media_id), "COMPLETED", { score: 7 })] },
      { entries: [E(nuevos[0], "COMPLETED"), { ...E(nuevos[5], "COMPLETED"), media: { ...nodo(nuevos[5]), isAdult: true } }] }] } };
  }
  if (/idMal_in/.test(q.query)) return { Page: { media: ms.filter((m) => q.variables.ids.includes(m.idMal) && m.type === q.variables.t).map((m) => ({ ...nodo(m), isAdult: false })) } };
  return {};
};
const t = await abre({ db, anilist: real ? null : anilist, w: 390, h: 844, movil: true, real }); const { p } = t;
await p.waitForSelector(".hoy"); await espera(600);
const mias = () => p.evaluate(() => window.__fakeDb().entradas.filter((e) => e.usuario.startsWith("1111")));
const abreDlg = () => p.evaluate(() => document.querySelector('[data-acc="cuentas"]').click());
await abreDlg(); await p.waitForSelector(".ic-form");
if (!real) { await p.type(".ic-form input", "nadie"); await p.evaluate(() => document.querySelector(".ic-form").requestSubmit()); await p.waitForSelector(".importar .ac-error"); ok(/ningún usuario/.test(await p.evaluate(() => document.querySelector(".importar .ac-error").textContent)), "usuario inexistente: lo dice"); }
await p.evaluate(() => (document.querySelector(".ic-form input").value = "")); await p.type(".ic-form input", real ? "gazer" : "https://anilist.co/user/eric/animelist"); await p.evaluate(() => document.querySelector(".ic-form").requestSubmit());
const t0 = Date.now(); await p.waitForSelector("[data-importa]", { timeout: 40000 }); console.log("leída en", Date.now() - t0, "ms:", await p.evaluate(() => document.querySelector(".importar .imp-intro").textContent));
await p.evaluate(() => document.querySelectorAll(".ic-listas details").forEach((d) => (d.open = true))); await espera(300);
ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, "no desborda");
await p.screenshot({ path: S + "/importar.png" });
if (real) { console.log(await p.evaluate(() => document.querySelector("[data-importa]").textContent)); const a = (await mias()).length; const t1 = Date.now(); await p.evaluate(() => document.querySelector("[data-importa]").click()); console.log("importar:", Date.now() - t1, "ms"); await espera(4000); const b = await mias(); ok(b.length > a + 100, "importado de verdad", `${a}→${b.length}`); ok(b.filter((e) => e.media && !e.media.title).length === 0 && b.slice(a).every((e) => e.media.studio !== undefined && !("studios" in e.media)), "fichas con su forma"); ok(!t.errores.length, "sin errores", t.errores.join()); await t.cierra(); fin(); process.exit(); }
await p.evaluate(() => document.querySelector("[data-rellena]").click());
const antes = (await mias()).length;
await p.evaluate(() => document.querySelector("[data-importa]").click()); await espera(1500);
const l = await mias(), de = (m) => l.find((e) => e.media_id === m.id);
ok(l.length === antes + 5, "entran 5 (sin repetir, sin adultos, sin los que ya estaban)", `${antes}→${l.length}`);
ok(de(nuevos[0]).estado === "visto" && de(nuevos[0]).nota === 8.5 && de(nuevos[0]).anio === 2024 && de(nuevos[0]).mes === 6 && de(nuevos[0]).progreso === Math.max(3, nuevos[0].episodes || 0), "terminado: nota, fecha y episodios");
ok(de(nuevos[1]).estado === "revisto", "repetido → revisto"); ok(de(nuevos[2]).estado === "pendiente" && de(nuevos[2]).nota == null && de(nuevos[2]).anio == null, "plan → pendiente sin nota ni fecha");
ok(de(nuevos[3]).estado === "pausa" && de(nuevos[3]).progreso === 3 && de(nuevos[3]).mes === 5, "en pausa → En pausa (1.0, B), con su progreso"); ok(de(nuevos[4]).estado === "abandonado" && de(nuevos[4]).anio == null, "abandonado sin fecha → atemporal");
ok(l.find((e) => e.id === tenida.id).nota === 7, "rellena la nota que faltaba en lo que ya tenías");
await p.evaluate(() => [...document.querySelectorAll(".aviso button")].find((b) => b.textContent === "Deshacer").click()); await espera(1500);
ok((await mias()).length === antes && (await mias()).find((e) => e.id === tenida.id).nota == null, "se deshace de una vez");
// MAL
const manga = ms.find((m) => m.type === "MANGA" && m.idMal && !ya.includes(m.id));
const xml = `<?xml version="1.0"?><myanimelist><myinfo><user_id>1</user_id></myinfo>
<anime><series_animedb_id>${nuevos[6].idMal}</series_animedb_id><series_title><![CDATA[Uno & dos]]></series_title><my_watched_episodes>12</my_watched_episodes><my_start_date>0000-00-00</my_start_date><my_finish_date>2023-04-00</my_finish_date><my_score>9</my_score><my_status>Completed</my_status><my_times_watched>0</my_times_watched></anime>
<anime><series_animedb_id>${nuevos[7].idMal}</series_animedb_id><my_watched_episodes>2</my_watched_episodes><my_score>0</my_score><my_status>On-Hold</my_status></anime>
<anime><series_animedb_id>99999999</series_animedb_id><my_status>Plan to Watch</my_status></anime>
${manga ? `<manga><manga_mangadb_id>${manga.idMal}</manga_mangadb_id><my_read_chapters>7</my_read_chapters><my_score>10</my_score><my_status>Reading</my_status></manga>` : ""}</myanimelist>`;
writeFileSync(S + "/mal.xml.gz", gzipSync(xml)); writeFileSync(S + "/malo.xml", "<html><body>no</body></html>");
await abreDlg(); await p.waitForSelector("[data-pest=mal]"); await p.evaluate(() => document.querySelector("[data-pest=mal]").click());
await (await p.$(".imp-subir input")).uploadFile(S + "/malo.xml"); await p.waitForSelector(".importar .ac-error"); ok(/no es una exportación/.test(await p.evaluate(() => document.querySelector(".importar .ac-error").textContent)), "un XML cualquiera se rechaza");
await (await p.$(".imp-subir input")).uploadFile(S + "/mal.xml.gz"); await p.waitForSelector("[data-importa]"); console.log(await p.evaluate(() => document.querySelector(".importar .imp-intro").textContent));
await p.evaluate(() => document.querySelector("[data-importa]").click()); await espera(1500);
const l2 = await mias(), d2 = (m) => l2.find((e) => e.media_id === m.id);
ok(d2(nuevos[6])?.estado === "visto" && d2(nuevos[6]).nota === 9 && d2(nuevos[6]).anio === 2023 && d2(nuevos[6]).mes === 4, "MAL terminado"); ok(d2(nuevos[7])?.estado === "pausa" && d2(nuevos[7]).nota == null && d2(nuevos[7]).anio == null, "MAL en pausa → En pausa, sin nota");
if (manga) ok(d2(manga)?.tipo === "manga" && d2(manga).progreso === 7, "MAL manga");
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
