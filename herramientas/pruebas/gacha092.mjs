// 0.9.2: calendario, Eclipse (ceremonia, insignia, aura, pedestal), tickets
// nuevos, intercambio sin repetidas, vitrinas, personajes, foto de perfil,
// fondos fuera, Privacidad en una pestaña y el resumen del año en Hoy.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const clave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, hoy = clave(new Date());
const G = (u, mas = {}) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, ...mas });
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: m.type === "MANGA" ? "manga" : "anime", rareza: "sr", media: m, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const media = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, studios: { nodes: [] }, averageScore: 70 + i % 25 }));
const PJ = "https://s4.anilist.co/file/anilistcdn/character/large/b1-abc.png";
const anilist = async (q) => {
  if (/description\(asHtml/.test(q.query)) return { Media: { id: q.variables.id, description: "", relations: { edges: [] }, tags: [], externalLinks: [], characters: { edges: [{ role: "MAIN", node: { name: { full: "Ana <b>" }, image: { large: PJ, medium: PJ } } }] } } };
  const out = {}; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media }; for (const m of q.query.matchAll(/(s\d+): Page/g)) out[m[1]] = { media: media.slice(0, 20) };
  if (/Page\(perPage: 14\)/.test(q.query)) return { Page: { media: media.slice(0, 5).map((m) => ({ ...m, popularity: 50000 })) } };
  return out;
};
const db_ = (p) => p.evaluate(() => window.__fakeDb());
const ir = async (p, h, sel) => { await p.evaluate((h) => { location.hash = h; }, h); await p.waitForSelector(sel); await espera(500); };

for (const [w, alto, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w);
  const db = dbBase(121), vistas = semilla.filter((e) => e.media?.type === "ANIME" && (e.estado === "visto" || e.estado === "revisto")).slice(0, 3).map((e) => e.media);
  db.gacha = [G(ERIC, { gastados: 0, diaria: hoy }), G(KAI)];   // el Recuerdo, ya recogido: «Recoger todo» es solo el calendario
  db.cartas = [carta(ERIC, vistas[0], 0, { despierta: "x", brillante: true }), carta(KAI, vistas[1], 0), carta(KAI, vistas[2], 1, { brillante: true })];
  db.perfiles[0] = { ...db.perfiles[0], fondo: "noche", emblema: PJ, escaparate: { w: ["cartas", "personajes"], vt: "rejilla", pj: [["b1-abc.png", "Ana"]] } };
  const t = await abre({ db, w, h: alto, movil, anilist, ls: { "fake-sinnavidad": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(400);
  // Resumen del año: en diciembre y la primera semana de enero, arriba en Hoy
  const mes = new Date().getMonth(), dia = new Date().getDate(), toca = mes === 11 || (mes === 0 && dia <= 7);
  ok(Boolean(await p.$(".hoy-resumen")) === toca, `resumen del año en Hoy ${toca ? "sí" : "no"} (por la fecha)`);
  // Calendario y tickets
  await ir(p, "#/gacha", "[data-recoge]");
  const antes = await p.evaluate(() => +document.querySelector(".gch-tk b").textContent.replace(/\D/g, ""));
  ok(await p.evaluate(() => /Día 1 de 7/.test(document.querySelector(".calendario").textContent) && /1 ticket/.test(document.querySelector("[data-recoge]").textContent)), "el calendario, en el día 1, en «Recoger todo»");
  await p.evaluate(() => document.querySelector("[data-recoge]").click()); await espera(500);
  const g = (await db_(p)).gacha.find((x) => x.usuario === "11111111-1111-4111-8111-111111111111");
  ok(g.calendario === 1 && g.cal_tickets === 1 && g.cal_dia === hoy, "recoger: un ticket", JSON.stringify([g.calendario, g.cal_tickets, g.cal_dia]));
  ok(await p.evaluate(() => !document.querySelector("[data-recoge]") && /Vuelve en/.test(document.querySelector(".calendario").textContent)), "y hasta mañana nada");
  const despues = await p.evaluate(() => +document.querySelector(".gch-tk b").textContent.replace(/\D/g, ""));
  ok(despues === antes + 1, "un ticket más", `${antes} → ${despues}`);
  ok(await p.evaluate(() => /2 por título terminado/.test(document.querySelector(".gch-tk-det").textContent)), "2 por título terminado en el desglose");
  if (!movil) await p.screenshot({ path: `${S}/calendario-${w}.png`, clip: await p.evaluate(() => { const r = document.querySelector(".calendario").getBoundingClientRect(); return { x: r.x - 8, y: r.y + scrollY - 8, width: r.width + 16, height: r.height + 16 }; }) });
  // Eclipse: forzada, sale a pantalla completa
  await p.evaluate(() => { window.__eclipse = true; }); await espera(100);
  await p.evaluate(() => document.querySelector('[data-invoca="1"]').click());
  await p.waitForSelector(".eclipse-capa", { timeout: 15000 }); await espera(4600);
  const r = await p.evaluate(() => { const c = document.querySelector(".eclipse-capa").getBoundingClientRect(); return [c.width, c.height, innerWidth, innerHeight]; });
  ok(r[0] === r[2] && r[1] === r[3], "Eclipse a pantalla completa", r.join());
  await p.screenshot({ path: `${S}/eclipse-${w}.png` });
  await p.evaluate(() => { window.__eclipse = false; document.querySelector(".eclipse-capa").click(); }); await espera(700);
  ok((await db_(p)).cartas.some((c) => c.usuario === "11111111-1111-4111-8111-111111111111" && c.eclipse), "la carta queda Eclipse");
  // Perfil: insignia, pedestal, vitrina en rejilla, personajes, sin fondo
  await ir(p, "#/perfil", ".wgs");
  ok(await p.evaluate(() => !!document.querySelector(".id-op .insignia-ecl") && !!document.querySelector(".vt-pedestal .kc.eclipse") && !!document.querySelector(".vt-rejilla")), "insignia, pedestal y vitrina en rejilla");
  ok(await p.evaluate(() => /Ana/.test(document.querySelector(".pj-uno")?.textContent || "") && !document.querySelector(".pj-otros")), "widget de personajes (en ficha, el estilo de serie)");
  ok(await p.evaluate(() => !document.querySelector(".id-op").className.includes("fondo-noche")), "el fondo viejo ya no se pinta");
  await p.screenshot({ path: `${S}/perfil092-${w}.png` });
  // Gente: aura e insignia
  await ir(p, "#/operadores", ".op-tarjeta");
  ok(await p.evaluate(() => !!document.querySelector(".op-tarjeta.aura-eclipse .insignia-ecl")), "aura e insignia en Gente");
  // Editar: Privacidad junta los tres; la minifoto como foto
  // 0.9.4: «quién te recomienda» va dentro de Privacidad, y hay pestaña Cuenta
  await ir(p, "#/perfil/editar-recos", "#privacidad .pv-fila");
  ok(await p.evaluate(() => !!document.querySelector('#privacidad [data-col="recibe_recos"]') && !document.querySelector("#ajustes-recos") && !!document.querySelector("#ajustes-publico") && document.querySelectorAll(".ed-pest").length === 4 && !!document.querySelector("#ajustes-cuenta")), "Privacidad junta lo de antes; el enlace viejo lleva allí (4 pestañas: Cuenta va dentro de Privacidad)");
  await ir(p, "#/perfil/editar-aspecto", "#ajustes-aspecto .cs-fila");
  ok(await p.evaluate(() => !/Fondo del perfil/.test(document.querySelector("#ajustes-aspecto").textContent)), "sin fila de fondos");
  // Desde 2026-12-16 la foto va aparte de la minifoto (lo prueba foto.mjs)
  ok(await p.evaluate(() => { const f = document.querySelector(".cs-fila-foto"); return f && !/Minifoto/.test(f.querySelector("h3").textContent) && !!f.querySelector("[data-foto-cuenta]") && !!f.querySelector("[data-foto-pj]"); }), "la foto de perfil, en su fila aparte de la minifoto");
  await p.evaluate(() => document.querySelector("[data-foto-pj]").click()); await p.waitForSelector("dialog[open] .cs-cara"); await p.evaluate(() => document.querySelector("dialog[open] .cs-cara").click()); await espera(700);
  ok((await db_(p)).perfiles[0].avatar_url === PJ, "un personaje, como foto de perfil");
  // Intercambio: su carta brillante única, por una mía de la misma rareza que no es repetida
  await ir(p, "#/@kai/gacha", "[data-cambia]");
  await p.evaluate((id) => document.querySelector(`[data-cambia="${id}"]`).click(), vistas[2].id); await espera(400);
  const ops = await p.evaluate(() => [...document.querySelectorAll("dialog[open] .ep-op")].map((b) => b.textContent));
  ok(ops.length >= 1 && ops.some((x) => /No la tiene/.test(x)), "puedo dar una no repetida, y dice que no la tiene", ops.join(" | "));
  await p.evaluate(() => document.querySelector("dialog[open] .ep-op").click()); await espera(100); await p.evaluate(() => document.querySelector("dialog[open] [data-si]").click()); await espera(600);
  const tr = (await db_(p)).intercambios.at(-1);
  // La suya es su única brillante: va brillante. La mía (la primera de la lista) también es única y brillante
  ok(tr && tr.pide_brilla === true && tr.da_brilla === true, "la brillante única va brillante, en los dos lados", JSON.stringify(tr && [tr.da_brilla, tr.pide_brilla]));
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
