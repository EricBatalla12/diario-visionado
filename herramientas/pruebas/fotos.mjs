// Capturas con portadas y fuentes de verdad (gasta cupo de AniList)
import { abre, dbBase, espera, ERIC, semilla, perfil, KAI } from "./lib.mjs";
const S = process.env.S, ms = semilla.filter((e) => e.media).map((e) => e.media);
const db = dbBase(121, (e, i) => e.usuario === ERIC && i < 14 && e.media ? { ...e, estado: i % 3 ? "viendo" : "pendiente", progreso: i % 3 ? 4 + i % 5 : 0 } : e);
db.perfiles[0] = { ...db.perfiles[0], marco: "aurora", fondo: "horizonte", titulo: "Guardián del Shinkai", publico: true };
db.cartas = ms.slice(20, 27).map((m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "ssr", "r"][i % 4], media: m, numero: i + 1, veces: 1, brillante: i < 5, creado: "2026-11-28T10:00:00Z" }));
db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }];
db.listas = [{ id: "aaaaaaaa-0000-4000-8000-000000000001", usuario: ERIC, nombre: "Para ver con amigos", descripcion: "Lo que pongo cuando hay visita.", numerada: true, ve: "enlace", items: ms.slice(30, 36).map((m) => ({ id: m.id, t: m.title.english || m.title.romaji, c: m.coverImage.large, y: m.seasonYear, f: m.format, n: "" })), creado: "", editado: "2026-11-29T00:00:00Z" }];
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  const t = await abre({ db, w, h, movil, real: true }); const { p } = t; await p.waitForSelector(".vh"); await espera(3500);
  await p.evaluate(() => { document.querySelector("[data-elige]")?.click(); document.querySelector("#avisos").replaceChildren(); }); await espera(1500); await p.screenshot({ path: `${S}/f-hoy-${w}.png`, fullPage: true });
  for (const v of ["perfil", "listas/aaaaaaaa-0000-4000-8000-000000000001", "@kai/comparar"]) { await p.evaluate((v) => { location.hash = "#/" + v; }, v); await espera(2600); await p.evaluate(() => document.querySelector("#avisos").replaceChildren()); await p.screenshot({ path: `${S}/f-${v.split("/").at(-1).slice(0, 8)}-${w}.png` }); }
  console.log(w, t.errores.filter((e) => !/falso/.test(e)));
  await t.cierra();
}
