// 1.0.3: el Gacha lo sortea la base de datos (kiroku_tira). Que la web ya no elige la
// carta, que el admin rellena el pozo (y sigue donde se cortó), que sin rellenar todo
// va como antes, y que los sets son los mismos en la web y en el .sql.
import { readFileSync } from "node:fs";
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla, WEB } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);

// AniList de mentira: 60 títulos por rareza y pozo, en páginas de 50
const NOTA = { ssr: 90, sr: 80, r: 72, n: 60 }, BASE = { ANIME: 10000, MANGA: 50000 };
const otras = [];
let pet = 0, corta = Infinity, sinFin = true;   // `sinFin`: todas las páginas llenas (el sorteo de la web elige una al azar)
const ficha = (id, tipo, nota, k) => ({ ...ms[k % ms.length], id, type: tipo, averageScore: nota, title: { romaji: `Título ${id}` }, studios: { nodes: [] } });
const anilist = async ({ query: q }) => {
  if (/averageScore_|^query \{ s\d|s0: /.test(q)) pet++; else otras.push(q.slice(0, 90)); if (pet > corta) return { __status: 500, __errors: [{ message: "caído" }] };
  const out = {};
  for (const x of q.matchAll(/(p\d+): Page\(page: (\d+), perPage: 50\)[^]*?type: (\w+),[^]*?(averageScore_[^)]*?), sort: \[POP/g)) {
    const r = /greater: 84/.test(x[4]) ? "ssr" : /greater: 77/.test(x[4]) ? "sr" : /greater: 69/.test(x[4]) ? "r" : "n", pag = +x[2], de = BASE[x[3]] + Object.keys(NOTA).indexOf(r) * 1000 + (pag - 1) * 50;
    out[x[1]] = { pageInfo: { hasNextPage: sinFin || pag < 2 }, media: Array.from({ length: sinFin || pag === 1 ? 50 : pag === 2 ? 10 : 0 }, (_, i) => ficha(de + i, x[3], NOTA[r], i)) };
  }
  for (const x of q.matchAll(/(s\d+): (Page\(perPage: (\d+)\)|Studio)[^]*?(?=s\d+: |$)/g)) {
    const tipo = /type: MANGA/.test(x[0]) ? "MANGA" : "ANIME", l = Array.from({ length: 12 }, (_, i) => ({ ...ficha(BASE[tipo] + i * 1000 % 4000 + i, tipo, 80, i), format: "MOVIE" }));
    out[x[1]] = /Studio/.test(x[2]) ? { media: { nodes: l } } : { media: l };
  }
  const ids = q.match(/id_in: \[([\d,]+)\]/)?.[1].split(",").map(Number);
  if (ids && !Object.keys(out).length) out.Page = { media: ids.map((i) => ficha(i, "ANIME", 88, i)) };
  return out;
};
const fila = (u) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, adviento: [], adviento_tickets: 0 });
const db = dbBase(150); db.gacha = [fila(ERIC)]; db.cartas = []; db.admins = [{ usuario: ERIC }];
const LS = { "fake-pozo": "1" };
const tiene = (p, t) => p.evaluate((t) => window.__peticiones.filter((x) => x.includes(t)).length, t);
const base = (p) => p.evaluate(() => { const d = window.__fakeDb(); return { n: (d.gacha_pozo || []).filter((x) => x.general).length, sets: Object.keys(d.gacha_sets || {}).length, completo: Boolean(d.gacha_completo) }; });

// Los sets, iguales en gacha.js y en el .sql
let lleno;
{ const t = await abre({ db, ls: LS, anilist }), { p } = t; await p.waitForSelector(".hoy");
  const sets = await p.evaluate(async () => { const G = await import("/js/gacha.js"); return { a: G.SETS.anime.filter((s) => !s.evento).map((s) => s.id), m: G.SETS.manga.map((s) => s.id), todos: [...G.SETS.anime, ...G.SETS.manga].map((s) => s.id) }; });
  const sql = readFileSync(WEB + "/../supabase/esquema.sql", "utf8"), f = sql.slice(sql.indexOf("function public.kiroku_sets_banner"), sql.indexOf("$$;", sql.indexOf("function public.kiroku_sets_banner")));
  const de = (ini, fin) => [...f.slice(f.indexOf(ini), f.indexOf(fin, f.indexOf(ini))).matchAll(/'([a-z-]+)'/g)].map((x) => x[1]).filter((x) => !["winter", "spring", "summer", "fall", "-", "anime"].includes(x));
  const A = de("array['leyendas'", "'isekai'").concat("isekai"), M = de("array['leyendas-m'", "] end");
  ok(A.map((x) => x === "temporada-" ? "T" : x).join() === sets.a.map((x) => x.startsWith("temporada-") ? "T" : x).join(), "los sets de anime van en el mismo orden en el .sql", `${A} / ${sets.a}`);
  ok(M.join() === sets.m.join(), "y los de manga", `${M} / ${sets.m}`);
  const pr = sql.slice(sql.indexOf("function public.kiroku_premio"), sql.indexOf("$$;", sql.indexOf("function public.kiroku_premio")));
  ok(sets.todos.every((s) => s.startsWith("temporada-") || pr.includes(`'${s}'`)), "y todos están en kiroku_premio");

  // Sin rellenar: como antes, con AniList y kiroku_invoca
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(600);
  await p.click('[data-invoca="1"]'); await p.waitForFunction(() => document.querySelector("#revelada .kc, #revelada [data-enfoca], #revelada > *"), { timeout: 12000 }); await espera(400);
  ok(await tiene(p, "rpc kiroku_invoca") === 1 && (await p.evaluate(() => window.__fakeDb().cartas.length)) === 1, "con el pozo sin rellenar, invoca como antes");

  // Rellenar: se corta a medias, y sigue por donde iba
  sinFin = false; corta = pet + 3;
  ok(/caído/.test(await p.evaluate(async () => { try { await (await import("/js/pozo.js")).revisa(); return "bien"; } catch (e) { return e.message; } })), "si AniList se cae a medias, para");
  const a = await base(p); corta = Infinity;
  ok(a.n > 0 && !a.completo, "y no se da por completo", JSON.stringify(a));
  const antes = pet; ok(await p.evaluate(async () => (await import("/js/pozo.js")).revisa()) === true, "a la siguiente, sigue");
  const b = await base(p); ok(b.n === 480 && b.completo && b.sets === 23, "480 títulos y los 23 sets", JSON.stringify(b));
  ok(pet - antes <= 5 + 6 + 3 + 1, "sin repetir lo que ya tenía", String(pet - antes));
  ok(await p.evaluate(async () => { const d = window.__fakeDb(), hay = new Set(d.gacha_pozo.map((x) => x.media_id)); return d.entradas.filter((e) => ["visto", "revisto"].includes(e.estado) && e.media_id).every((e) => hay.has(e.media_id)); }), "y lo terminado que no estaba, para el Recuerdo");
  ok(await p.evaluate(async () => (await import("/js/pozo.js")).revisa()) === false, "si está al día, no hace nada");
  await p.evaluate(() => { location.hash = "#/admin/uso"; }); await p.waitForSelector("#adm-pozo:not([hidden])", { timeout: 6000 }).catch(() => {});
  ok(/480 títulos y 23 sets/.test(await p.evaluate(() => document.querySelector("#adm-pozo")?.textContent || "")), "Admin → Uso dice cómo está");
  await p.evaluate(() => document.querySelector("#adm-pozo").scrollIntoView({ block: "center" })); await p.screenshot({ path: `${S}/pozo-admin.png` });
  lleno = await p.evaluate(() => window.__fakeDb()); ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}

// Con el pozo lleno y lo viejo cerrado: la web no manda ninguna carta
for (const [w, h, movil, quien] of [[390, 844, true, ERIC], [1300, 900, false, KAI]]) {
  const d = structuredClone(lleno); d.cartas = []; d.gacha = [fila(ERIC), fila(KAI)];
  const t = await abre({ db: d, ls: { ...LS, "fake-cerrado": "1" }, w, h, movil, ses: quien, anilist, fecha: "2026-12-25T12:00:00" }), { p } = t; await p.waitForSelector("#vista > *"); await espera(500);
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(900);
  const cartas = () => p.evaluate((u) => window.__fakeDb().cartas.filter((c) => c.usuario === u).reduce((a, c) => a + c.veces, 0), quien);
  const pulsa = async (sel, n) => { const x = await cartas(); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForFunction((u, n) => window.__fakeDb().cartas.filter((c) => c.usuario === u).reduce((a, c) => a + c.veces, 0) >= n, { timeout: 9000 }, quien, x + n).catch(() => {}); await p.waitForFunction(() => !document.querySelector("#altar.invocando") && !document.querySelector("[data-invoca='1'][disabled]"), { timeout: 20000 }).catch(() => {}); await espera(500); return await cartas() - x; };
  const p0 = pet;
  ok(await pulsa('[data-invoca="1"]', 1) === 1 && await pulsa('[data-invoca="10"]', 10) === 10, `${w}: ×1 y ×10`);
  // 25-12 (fase 1): «Recoger todo» abre el regalo del 25 y saca el Recuerdo
  const s0 = await tiene(p, "rpc kiroku_adviento_abre"); ok(await pulsa("[data-recoge]", 2) === 2, `${w}: «Recoger todo»: el Recuerdo y el regalo`);
  const rec = await p.evaluate((u) => { const d = window.__fakeDb(), c = d.cartas.filter((x) => x.usuario === u).sort((a, b) => b.numero - a.numero); return d.entradas.some((e) => e.usuario === u && c.some((x) => x.media_id === e.media_id && x.despierta)); }, quien);
  ok(rec, `${w}: y es de algo suyo terminado`);
  ok(await tiene(p, "rpc kiroku_adviento_abre") === s0 + 1 && await p.evaluate((u) => window.__fakeDb().cartas.some((c) => c.usuario === u && c.brillante), quien), `${w}: el regalo del 25, brillante`);
  ok(await p.evaluate(() => { const b = [...document.querySelectorAll("[data-banner]")].find((x) => x.dataset.banner !== "todo"); b?.click(); return Boolean(b); }), `${w}: hay un set esta semana`); await espera(500);
  const s1 = await p.evaluate((u) => window.__fakeDb().cartas.filter((c) => c.usuario === u).map((c) => c.media_id), quien);
  ok(await pulsa('[data-invoca="1"]', 1) === 1, `${w}: del set`);
  ok(await tiene(p, "rpc kiroku_tira") === 4 && await tiene(p, "rpc kiroku_invoca") === 0 && pet === p0, `${w}: todo por kiroku_tira, sin mandar cartas ni preguntar a AniList`, `${await tiene(p, "rpc kiroku_tira")} ${await tiene(p, "rpc kiroku_invoca")} ${pet - p0} ${otras.slice(-4)}`);
  ok(await tiene(p, "rpc kiroku_sets") >= 1, `${w}: los sets los lee de la base`);
  if (quien === KAI) ok(!(await p.evaluate(async () => (await import("/js/pozo.js")).revisa())), "quien no es admin no rellena nada");
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
