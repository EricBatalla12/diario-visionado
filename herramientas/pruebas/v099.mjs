// 0.9.9: la lista B de Eric del 12-12 (y los marcos y Gente del 13-12). Lo que
// cubren otras pruebas: Explorar (explorar.mjs), anchura (anchura.mjs), la
// zona (zona.mjs) y lo que tarda Gente y Explorar (medir-*.mjs).
//   node herramientas/pruebas/v099.mjs     (S=carpeta para las capturas)
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ms = semilla.filter((e) => e.media?.type === "ANIME" && e.media.coverImage).map((e) => e.media);
const G = (u, mas = {}) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, ...mas });
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: "anime", rareza: "sr", media: m, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
// 20 cartas para los sets (la imitación de AniList da estas 20 a cada set)
const SET = Array.from({ length: 20 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, studios: { nodes: [] }, averageScore: 80 }));
// Saga de 3 temporadas (como en sagas.mjs)
const n0 = (i, prof, N = 3) => { const ed = []; if (i > 0) ed.push(["PREQUEL", i - 1]); if (i < N - 1) ed.push(["SEQUEL", i + 1]);
  return { id: 500 + i, type: "ANIME", format: "TV", status: "FINISHED", episodes: 12, seasonYear: 2000 + i, startDate: { year: 2000 + i }, title: { romaji: "Temporada " + (i + 1) }, coverImage: { large: "https://s4.anilist.co/x.jpg" }, genres: ["Comedy"], studios: { nodes: [] },
    relations: { edges: ed.map(([relationType, k]) => ({ relationType, node: prof === 0 ? { id: 500 + k, type: "ANIME", format: "TV" } : n0(k, prof - 1) })) } }; };
const ahora = Math.floor(Date.now() / 1000);
const anilist = async (q) => {
  if (/airingSchedules/.test(q.query)) return { Page: { airingSchedules: [{ mediaId: 7701, episode: 11, airingAt: ahora + 3600 }, { mediaId: 7702, episode: 12, airingAt: ahora + 7200 }], pageInfo: { hasNextPage: false } } };
  if (q.variables?.ids) return { Page: { media: q.variables.ids.filter((x) => x >= 500 && x < 503).map((x) => n0(x - 500, 1)) } };
  const out = {}; for (const m of q.query.matchAll(/(s\d+): Page/g)) out[m[1]] = { media: SET }; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media: SET };
  return Object.keys(out).length ? out : null;
};
const emision = (id, eps, prox) => ({ ...ms[0], id, episodes: eps, status: "RELEASING", nextAiringEpisode: { airingAt: ahora + 3600, episode: prox }, endDate: null });
const base = () => {
  const db = dbBase(60, (e, i) => i === 0 ? { ...e, media_id: 7701, media: emision(7701, 12, 11), titulo: "Penúltima", estado: "viendo", progreso: 10 }
    : i === 1 ? { ...e, media_id: 7702, media: emision(7702, 12, 12), titulo: "Final", estado: "viendo", progreso: 11 } : e);
  db.admins = [{ usuario: ERIC }]; db.amistades = [];
  // Eric: el set Leyendas completo y cobrado; busca dos cartas y ya tiene una
  db.cartas = [...SET.map((m, i) => carta(ERIC, m, i, { brillante: i === 0 })), carta(KAI, ms[30], 0)];
  db.gacha = [G(ERIC, { premios: ["leyendas"], busca: [{ id: SET[3].id, t: "Ya la tengo", c: SET[3].coverImage.large, r: "sr" }, { id: ms[30].id, t: "Aún no", c: ms[30].coverImage.large, r: "sr" }] }), G(KAI)];
  db.perfiles[0] = { ...db.perfiles[0], creado: "2026-12-01T10:00:00Z", emblema: "https://s4.anilist.co/file/anilistcdn/character/large/b1-abc.png" };   // menos de un mes
  db.ranking_aviso = [];
  return db;
};
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = async (p, h, ms_ = 1500) => { await p.evaluate((h) => { location.hash = h; }, h); await espera(ms_); };
const pulsa = async (p, s, ms_ = 600) => { const si = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, s); await espera(ms_); return si; };

// ── B14 y 1.0 (K): el aviso del ranking sale cuando la cuenta cumple el mes ──
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const n = `${w}:`;
  // Cuenta del 1-12: el 18-12 aún no le toca
  let t = await abre({ db: base(), w, h, movil, anilist, fecha: "2026-12-18T12:00:00+01:00", ls: { ["kiroku:ranking-aviso:" + ERIC]: "" } }), p = t.p;
  await p.waitForSelector(".hoy"); await espera(3500);
  ok(await p.evaluate(() => !document.querySelector("dialog.rk-aviso")), `${n} K: con menos de un mes de cuenta, el aviso del ranking aún no sale`);
  await t.cierra();
  // El 2-1 ya ha cumplido el mes: sale, diciendo que ya entra
  t = await abre({ db: base(), w, h, movil, anilist, fecha: "2027-01-02T12:00:00+01:00", ls: { ["kiroku:ranking-aviso:" + ERIC]: "" } }); p = t.p;
  await p.waitForSelector(".hoy"); await espera(3500);
  ok(await p.evaluate(() => !!document.querySelector("dialog.rk-aviso[open]")), `${n} B14/K: al cumplir el mes, sale el aviso del ranking`);
  const txt = await p.evaluate(() => document.querySelector("dialog.rk-aviso")?.textContent || "");
  ok(/ya entra en el ranking/.test(txt) && /sinceridad/.test(txt) && /Atemporal/.test(txt) && /un mes/.test(txt) && !/la tuya entra el/.test(txt), `${n} B14/K: «Tu cuenta ya entra», sinceridad, Atemporal y un mes`);
  if (movil) await p.screenshot({ path: `${S}/v099-aviso-ranking-${w}.png` });
  await p.evaluate(() => { document.querySelector("dialog.rk-aviso textarea").value = "Me gusta, pero con trampas no"; document.querySelector("dialog.rk-aviso [data-ok]").click(); }); await espera(900);
  const d0 = await D(p);
  ok(d0.ranking_aviso.length === 1 && d0.ranking_aviso[0].opinion === "Me gusta, pero con trampas no", `${n} B14: «Lo he leído» lo apunta, con la opinión`);
  ok(await p.evaluate(() => !document.querySelector("dialog.rk-aviso")), `${n} B14: y se cierra`);
  await t.cierra();
}

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const n = `${w}:`;
  // La opinión que se dejó al leer el aviso (arriba, en otra sesión), para que el admin la lea
  const db0 = base(); db0.ranking_aviso = [{ usuario: ERIC, leido: "2027-01-02T11:00:00Z", opinion: "Me gusta, pero con trampas no" }];
  const t = await abre({ db: db0, w, h, movil, anilist, imagenes: Boolean(process.env.IMG) }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(3500);
  let db;

  // ── B17: lo que ya tienes sale de «La busco» en la base de datos ────────
  db = await D(p);
  const busca = db.gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111").busca.map((x) => x.t);
  ok(busca.length === 1 && busca[0] === "Aún no", `${n} B17: la que ya tienes se quita de «La busco» (en la base de datos)`, busca.join(","));

  // ── B16: calendario de Hoy y fin en Viendo ──────────────────────────────
  const hoy = await p.evaluate(() => [[...document.querySelectorAll(".cal-fin")].map((x) => x.textContent), [...document.querySelectorAll(".vh-acaba")].map((x) => x.textContent)]);
  ok(hoy[0].includes("¡Solo una semana más!") && hoy[0].includes("Último episodio"), `${n} B16: el calendario avisa del penúltimo y del último`, hoy[0].join(" | "));
  ok(hoy[1].length >= 2 && hoy[1].every((x) => /^Acaba el /.test(x)), `${n} B16: Viendo dice cuándo acaba`, hoy[1].join(" | "));

  // ── B2: rayitas de pantalla ─────────────────────────────────────────────
  await pulsa(p, "#btn-menu", 300);
  const val = () => p.evaluate(() => [document.documentElement.dataset.rayas || "", document.querySelector('[data-acc="rayas"] .menu-valor').textContent, getComputedStyle(document.querySelector(".amb-crt")).backgroundImage]);
  let v = await val();
  ok(v[0] === "" && v[1] === "Sí" && /repeating/.test(v[2]), `${n} B2: por defecto, con rayitas`);
  await pulsa(p, '[data-acc="rayas"]', 300); v = await val();
  ok(v[0] === "no" && v[1] === "No" && !/repeating/.test(v[2]) && await p.evaluate(() => localStorage.getItem("kiroku:rayas") === "no" && getComputedStyle(document.querySelector(".amb-rejilla")).display === "none"), `${n} B2: «Rayitas de pantalla» las quita (y se recuerda)`);
  await pulsa(p, '[data-acc="rayas"]', 300); v = await val();
  ok(v[0] === "" && /repeating/.test(v[2]), `${n} B2: y las devuelve`);
  await pulsa(p, "#btn-menu", 300);

  // ── B1: set completo y cartas cambiadas ─────────────────────────────────
  await ve(p, "#/gacha", 1500); await pulsa(p, "[data-modo='album']", 2500);
  ok(await p.evaluate(() => document.querySelector('.set[data-set="leyendas"]')?.classList.contains("hecho")), `${n} B1: con todas las cartas, el set está completo`);
  await p.evaluate(() => { const d = window.__fakeDb(); d.cartas = d.cartas.filter((c) => c.media_id !== 9005); window.__fakeReset(d); location.reload(); }); await espera(3500);
  await ve(p, "#/gacha", 1500); await pulsa(p, "[data-modo='album']", 2500);
  const set = await p.evaluate(() => { const b = document.querySelector('.set[data-set="leyendas"]'); return b && [b.classList.contains("hecho"), b.title, b.querySelector("small").textContent]; });
  ok(set && !set[0] && /Premio ya cobrado/.test(set[1]) && /19\/20/.test(set[2]), `${n} B1: si cambias una, deja de estar completo (el premio cobrado se queda)`, JSON.stringify(set));
  ok(!(await D(p)).gacha[0].premios.includes("x") && (await D(p)).gacha[0].premios.length === 1, `${n} B1: el premio no se toca`);

  // ── B9: índice de Gente en el móvil ─────────────────────────────────────
  await ve(p, "#/operadores", 2500);
  const ind = await p.evaluate(() => { const n = document.querySelector(".ops-indice"); return n && [getComputedStyle(n).display, [...n.querySelectorAll("[data-ir]")].map((b) => b.textContent)]; });
  ok(ind && (w <= 1320 ? ind[0] !== "none" : ind[0] === "none") && ind[1].some((x) => /Actividad/.test(x)), `${n} B9: el índice sale solo cuando lo de al lado va debajo`, JSON.stringify(ind));
  if (w <= 1320) {
    await pulsa(p, '.ops-indice [data-ir=".ops-feed"]', 3000);
    // A la vista (en una página corta no puede subir hasta arriba del todo)
    ok(await p.evaluate(() => { const t = document.querySelector(".ops-feed").getBoundingClientRect().top; return t >= -5 && t < innerHeight - 120; }), `${n} B9: «Actividad» lleva directo`);
    await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${S}/v099-gente-${w}.png` });
  }
  ok(/un mes después de crearla/.test(await p.evaluate(() => document.querySelector(".sem")?.textContent || "")) || !(await p.evaluate(() => !!document.querySelector(".sem"))), `${n} B14: en el ranking, cuándo entra tu cuenta`);

  // ── B10 y B11: Editar perfil → Aspecto ──────────────────────────────────
  await ve(p, "#/perfil", 1800);
  ok(await p.evaluate(() => { const h = document.querySelector("#op-nombre"); return h && !h.isContentEditable && !h.hasAttribute("contenteditable"); }), `${n} B11: el nombre del perfil ya no se edita pulsándolo`);
  await ve(p, "#/perfil/editar-aspecto", 1800);
  const asp = await p.evaluate(() => [!!document.querySelector(".cs-fila-nombre input[name=n]"), !!document.querySelector(".cs-fila-foto"), [...document.querySelectorAll('[data-k="marco"]')].map((b) => b.dataset.v)]);
  ok(asp[0], `${n} B11: hay un campo para el nombre en Aspecto`);
  ok(asp[1], `${n} B10: la foto de perfil va en su fila, aparte de la minifoto`);
  ok(["sombra", "tinta", "carmesi", "jade"].every((m) => asp[2].includes(m)), `${n} marcos nuevos: Sombra, Tinta, Carmesí y Jade`, asp[2].join(","));
  await p.evaluate(() => { const f = document.querySelector(".cs-nombre"); f.n.value = "Eric Nuevo"; f.requestSubmit(); }); await espera(900);
  ok((await D(p)).perfiles[0].nombre === "Eric Nuevo", `${n} B11: cambiar el nombre desde ahí lo guarda`);
  await pulsa(p, '[data-k="marco"][data-v="sombra"]', 900);
  ok((await D(p)).perfiles[0].marco === "sombra" && await p.evaluate(() => !!document.querySelector(".marco-sombra")), `${n} marcos: poner Sombra`);
  if (!movil) await p.screenshot({ path: `${S}/v099-aspecto-${w}.png`, fullPage: true });

  // ── B13: Apoyar y la ayuda ──────────────────────────────────────────────
  await ve(p, "#/apoyar", 1500);
  ok(await p.evaluate(() => { const m = document.querySelector(".ap-meta-2"); return m && /Play Store/.test(m.textContent) && /25/.test(m.textContent); }), `${n} B13: segundo objetivo, 25 para la Play Store`);
  await ve(p, "#/ayuda", 1500);
  ok(/¿Por qué no está en la Play Store\?/.test(await p.evaluate(() => document.querySelector("#vista").textContent)), `${n} B13: pregunta en la ayuda`);

  // ── B14: el admin ve las opiniones ──────────────────────────────────────
  await ve(p, "#/admin/opiniones", 1800);
  ok(/Me gusta, pero con trampas no/.test(await p.evaluate(() => document.querySelector("#adm")?.textContent || "")), `${n} B14: el admin lee las opiniones`);

  // ── B5 y B6: saga, puntuar una a una ────────────────────────────────────
  await ve(p, "#/hoy", 800);
  await p.evaluate(async () => (await import("/js/ficha.js")).abre(null, { id: 500, type: "ANIME", title: { romaji: "Temporada 1" }, coverImage: { large: "https://s4.anilist.co/x.jpg" }, genres: [] }));
  await espera(3500); await pulsa(p, "[data-sg-aviso]", 500);
  const sg = await p.evaluate(() => { const s = document.querySelector(".sgf-cada summary"); return s && [getComputedStyle(s).borderTopStyle, s.textContent, document.querySelector("[data-sgf-nota-saga]").hidden]; });
  ok(sg && sg[0] === "solid" && /Nota y comentario por temporada/.test(sg[1]) && !sg[2], `${n} B5: la línea «por temporada», destacada (con la barra de la saga a la vista)`);
  await pulsa(p, ".sgf-cada summary", 500);
  const una = await p.evaluate(() => [document.querySelector("[data-sgf-nota-saga]").hidden, document.querySelectorAll(".sgf-c .sgf-c-img").length, document.querySelectorAll('.sgf-c input[type=range]').length]);
  ok(una[0] && una[1] === 3 && una[2] === 3, `${n} B6: al abrirla, fuera la barra de la saga y cada temporada con su portada y su barra`, JSON.stringify(una));
  await p.evaluate(() => { const r = document.querySelector('[data-sgf-cr="500"]'); r.value = "9.2"; r.dispatchEvent(new Event("input", { bubbles: true })); const r2 = document.querySelector('[data-sgf-cr="502"]'); r2.value = "6"; r2.dispatchEvent(new Event("input", { bubbles: true })); });
  ok(await p.evaluate(() => document.querySelector('[data-sgf-cn="500"]').value === "9.2"), `${n} B6: la barra y la cifra van a la par`);
  if (movil) await p.screenshot({ path: `${S}/v099-saga-${w}.png` });
  await pulsa(p, "[data-sgf-ok]", 2500);
  db = await D(p);
  const notas = [500, 501, 502].map((id) => db.entradas.find((e) => e.media_id === id && e.usuario === "11111111-1111-4111-8111-111111111111")?.nota ?? "—");
  ok(notas[0] === 9.2 && notas[1] === "—" && notas[2] === 6 && db.entradas.filter((e) => [500, 501, 502].includes(e.media_id) && e.usuario === "11111111-1111-4111-8111-111111111111").length === 3, `${n} B6: cada una con su nota (la que no tiene, sin nota)`, JSON.stringify(notas));
  await p.evaluate(() => document.querySelector("#ficha")?.close());

  ok(!t.errores.length, `${n} sin errores`, t.errores.join(" | "));
  await t.cierra();
}
fin();
