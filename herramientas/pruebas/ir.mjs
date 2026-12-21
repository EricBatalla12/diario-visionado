// 1.0 (AG): formato, temporada, estudio y géneros de la ficha llevan a Explorar
// con ese filtro (el estudio, con una consulta propia de AniList y sin adultos).
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media?.type === "ANIME" && e.media.season && e.media.genres?.length).media;
const M = (id, extra = {}) => ({ ...base, id, title: { english: `Título ${id}`, romaji: `Titulo ${id}` }, studios: { nodes: [{ id: 11, name: "MADHOUSE" }] }, nextAiringEpisode: null, ...extra });
const pedidas = [];
const anilist = async (q) => {
  if (/externalLinks/.test(q.query)) return { Media: { ...M(q.variables.id), description: "Hola", tags: [], rankings: [], relations: { edges: [] }, characters: { edges: [] }, externalLinks: [], trailer: null } };
  if (/Studio\(id/.test(q.query)) { pedidas.push({ estudio: q.variables }); return { Studio: { media: { pageInfo: { hasNextPage: false }, nodes: [M(70001), M(70002, { isAdult: true }), M(70003, { format: "MUSIC" })] } } }; }
  if (/sort: \$o/.test(q.query)) { pedidas.push({ explora: q.variables }); return { Page: { pageInfo: { hasNextPage: false }, media: [M(60001)] } }; }
  if (/season: \$s/.test(q.query)) { pedidas.push({ temporada: q.variables }); return { Page: { pageInfo: { hasNextPage: false }, media: [M(50001)] } }; }
  return {};
};
const db = dbBase(60), e = db.entradas.find((x) => x.usuario === ERIC && x.media_id === base.id);
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  pedidas.length = 0;
  const t = await abre({ db, w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy");
  const ficha = async () => { await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.cierra(); f.abre(u); }, e.id); await espera(900); };
  const pulsa = async (s) => { await p.evaluate((s) => document.querySelector(s).click(), s); await espera(900); };
  const fichaAbierta = () => p.evaluate(() => document.querySelector("#ficha").open);
  await ficha();
  const botones = await p.evaluate(() => [...document.querySelectorAll("#ficha .fi-ir")].map((b) => b.textContent));
  ok(botones.length >= 4, `${w}: formato, temporada, estudio y géneros se pueden pulsar`, botones.join(" | "));
  await p.screenshot({ path: `${S}/ir-ficha-${w}.png` });
  // Un género
  await pulsa("#ficha .fi-gen .fi-ir");
  const g = await p.evaluate(() => ({ hash: location.hash, gen: document.querySelector('[data-f="genero"]')?.value }));
  ok(!(await fichaAbierta()) && g.hash === "#/temporada" && g.gen === base.genres[0] && pedidas.at(-1)?.explora?.g?.[0] === base.genres[0], `${w}: un género abre Explorar con ese género`, JSON.stringify(g));
  // El formato
  await ficha(); await pulsa("#ficha .fi-meta .fi-ir");
  ok(await p.evaluate((f) => document.querySelector('[data-f="formato"]')?.value === f && !document.querySelector('[data-f="genero"]').value, base.format) && pedidas.at(-1)?.explora?.fo?.[0] === base.format, `${w}: el formato, solo (sin el género de antes)`);
  // La temporada
  await ficha(); await pulsa('#ficha .fi-meta .fi-ir[data-ir*="temporada"]');
  const tmp = await p.evaluate(() => ({ sel: document.querySelector(".st-actual")?.textContent.replace(/\s+/g, " ").trim(), on: document.querySelector("[data-esta]")?.getAttribute("aria-pressed") }));
  ok(tmp.on === "true" && tmp.sel?.includes(String(base.seasonYear)) && pedidas.at(-1)?.temporada?.y === base.seasonYear, `${w}: la temporada abre «Esta temporada» en esa`, JSON.stringify([tmp, pedidas.at(-1)]));
  // El estudio (cuando llega su id con el detalle)
  await ficha(); await pulsa('#ficha .fi-meta .fi-ir[data-ir*="estudio"]');
  const est = await p.evaluate(() => ({ franja: document.querySelector(".ex-estudio b")?.textContent, ids: [...document.querySelectorAll("#catalogo [data-abre]")].map((x) => +x.dataset.abre), genero: !!document.querySelector('[data-f="genero"]') }));
  ok(await p.evaluate(() => { const i = document.querySelector("[data-esta] i")?.textContent, s = document.querySelector("[data-esta] small")?.textContent || ""; return { 冬: "Invierno", 春: "Primavera", 夏: "Verano", 秋: "Otoño" }[i] && s.startsWith({ 冬: "Invierno", 春: "Primavera", 夏: "Verano", 秋: "Otoño" }[i]); }), `${w}: «Esta temporada» vuelve a la de ahora (kanji y texto)`);
  ok(est.franja === "MADHOUSE" && !est.genero && pedidas.at(-1)?.estudio?.e === 11, `${w}: el estudio, con su franja y su consulta`, JSON.stringify(est));
  ok(JSON.stringify(est.ids) === "[70001]", `${w}: sin adultos ni música`, JSON.stringify(est.ids));
  await p.screenshot({ path: `${S}/ir-estudio-${w}.png` });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  await pulsa("[data-sin-estudio]");
  ok(await p.evaluate(() => !document.querySelector(".ex-estudio") && !!document.querySelector('[data-f="genero"]')), `${w}: ✕ quita el estudio`);
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
