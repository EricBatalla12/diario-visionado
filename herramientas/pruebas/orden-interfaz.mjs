// «El orden» (25-12): la interfaz sin cajas dentro de cajas (css/orden.css) en todas
// las pantallas, y Visto atemporal de un toque al añadir (ficha, buscador y Explorar).
import { abre, espera, ok, fin, ERIC, dbBase } from "./lib.mjs";
const S = process.env.S || ".";
const ficha = (id, status = "FINISHED") => ({ id, idMal: null, type: "ANIME", format: "TV", status, title: { romaji: "Prueba " + id, english: null, native: null }, episodes: 12, chapters: null,
  duration: 24, season: "FALL", seasonYear: 2020, startDate: { year: 2020, month: 10, day: 1 }, endDate: null, averageScore: 80, popularity: 1000, genres: ["Drama"], coverImage: { large: null, color: "#ff6b1a" }, bannerImage: null,
  siteUrl: "https://anilist.co/anime/" + id, studios: { nodes: [] }, relations: { edges: [] }, nextAiringEpisode: status === "RELEASING" ? { episode: 5, airingAt: Math.floor(Date.now() / 1000) + 9e4 } : null });
const LISTA = [ficha(900001), ficha(900002), ficha(900003, "RELEASING")];
const anilist = () => ({ anime: { media: LISTA }, manga: { media: [] }, Page: { media: LISTA, airingSchedules: [], pageInfo: { hasNextPage: false } } });
const mias = (p) => p.evaluate(async () => (await import("/js/almacen.js")).propias().filter((e) => e.mediaId >= 900000).map((e) => ({ id: e.mediaId, estado: e.estado, anio: e.anio, mes: e.mes, progreso: e.progreso })));
const ve = async (p, r) => { await p.evaluate((r) => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); location.hash = r; }, r); await espera(900); };

// 1 · Atemporal de un toque
{
  const t = await abre({ w: 390, h: 844, movil: true, db: dbBase(40), anilist }), { p } = t; await espera(900);
  const abreAlta = (i) => p.evaluate(async (m) => { (await import("/js/ficha.js")).abre(null, m); }, { ...LISTA[i], studio: null });
  await abreAlta(0); await espera(700);
  await p.evaluate(() => document.querySelector("#ficha [data-sinfecha]").click()); await espera(600);
  let e = (await mias(p)).find((x) => x.id === 900001);
  ok(e?.estado === "visto" && e.anio == null && e.mes == null && e.progreso === 12, "Ficha: «Visto atemporal» lo añade visto, entero y sin fecha", JSON.stringify(e));
  ok(await p.evaluate(() => document.querySelector("#ficha [data-atemporal]")?.classList.contains("on")), "Y su registro sale con ∞ Atemporal puesto");
  await ve(p, "#/temporada"); await abreAlta(2); await espera(700);
  await p.evaluate(() => document.querySelector("#ficha [data-sinfecha]").click()); await espera(600);
  e = (await mias(p)).find((x) => x.id === 900003);
  ok(e?.estado === "viendo" && e.anio != null, "Lo que aún se emite queda en Viendo, con su fecha", JSON.stringify(e));
  await ve(p, "#/hoy"); await ve(p, "#/temporada"); await espera(900);
  const hay = await p.evaluate(() => { const b = document.querySelector('.t-anade[data-anade="900002"]'); b?.click(); return !!b; }); await espera(400);
  ok(hay && (await mias(p)).find((x) => x.id === 900002)?.estado === "pendiente", "Explorar: «＋» sigue dejándolo en Pendiente");
  await p.evaluate(() => [...document.querySelectorAll(".aviso button")].find((b) => /Ya lo vi/.test(b.textContent))?.click()); await espera(400);
  e = (await mias(p)).find((x) => x.id === 900002);
  ok(e?.estado === "visto" && e.anio == null && e.progreso === 12, "Y «∞ Ya lo vi», en el aviso, lo pasa a Visto atemporal", JSON.stringify(e));
  ok(await p.evaluate(() => /Visto/.test(document.querySelector('.t-ya[data-anade="900002"]')?.textContent || "")), "La carta lo enseña como Visto");
  ok(!t.errores.length, "Sin errores", t.errores.join(" | "));
  await t.cierra();
}
{
  const t = await abre({ w: 1280, h: 900, db: dbBase(40), anilist }), { p } = t; await espera(900);
  await p.keyboard.press("/"); await espera(400); await p.keyboard.type("Prueba"); await espera(1800);
  const n = await p.evaluate(() => { const b = document.querySelector("dialog[open] .pa-atemp"); b?.click(); return !!b; }); await espera(700);
  const e = (await mias(p))[0];
  ok(n && e?.estado === "visto" && e.anio == null, "Buscador: «∞» lo añade como Visto atemporal", JSON.stringify(e));
  await t.cierra();
}

for (const w of [390, 300]) {
  const t = await abre({ w, h: 844, movil: true, db: dbBase(40), anilist }), { p } = t; await espera(900);
  const cabe = (sel) => p.evaluate((s) => { const l = [...document.querySelectorAll(s)]; return l.length > 0 && l.every((b) => { const r = b.getBoundingClientRect(), c = b.closest("dialog").getBoundingClientRect(); return r.right <= c.right && b.scrollWidth <= b.clientWidth + 1; }); }, sel);
  await p.evaluate(async (m) => { (await import("/js/ficha.js")).abre(null, m); }, { ...LISTA[0], studio: null }); await espera(700);
  ok(await cabe("#ficha .fi-estados button"), `${w}px: los botones de añadir caben enteros`);
  await p.screenshot({ path: `${S}/orden-alta-${w}.png` });
  await p.evaluate(async () => { document.querySelector("#ficha").close(); (await import("/js/paleta.js")).abre(); }); await espera(400); await p.keyboard.type("Prueba"); await espera(1800);
  ok(await cabe("dialog[open] .pa-btns button"), `${w}px: y los del buscador`);
  await p.screenshot({ path: `${S}/orden-buscador-${w}.png` });
  await t.cierra();
}

// 2 · El orden, en todas las pantallas y anchos: nada se sale y las secciones no llevan caja
const VISTAS = ["hoy", "archivo", "tier", "perfil", "perfil/cifras", "perfil/logros", "perfil/editar", "perfil/editar-escaparate", "perfil/editar-privacidad", "temporada", "gacha", "operadores", "buzon", "listas", "novedades", "ayuda", "privacidad", "@kai/perfil", "@kai/comparar"];
for (const [w, movil, grande] of [[390, true], [300, true], [390, true, true], [1024, false], [1400, false]]) {
  const t = await abre({ w, h: 860, movil, db: dbBase(121), ls: grande ? { "kiroku:texto-grande": "1" } : {} }), { p } = t; await espera(900);
  if (grande) await p.evaluate(() => { document.documentElement.dataset.texto = "grande"; });
  const mal = [];
  for (const v of VISTAS) {
    await ve(p, "#/" + v);
    const r = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, fuera = [];
      const recorta = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(x).overflowX) && x.id !== "vista") return true; return false; };
      const z = +getComputedStyle(document.body).zoom || 1;
      for (const e of document.querySelectorAll("#vista *")) { const q = e.getBoundingClientRect(); if (q.width && q.right > W * (z > 1 ? 1 : 1) + 1.5 && !recorta(e)) fuera.push(e.className?.baseVal ?? e.className ?? e.tagName); }
      return { fuera: fuera.slice(0, 3), ancho: document.documentElement.scrollWidth - W };
    });
    if (r.fuera.length || r.ancho > 1) mal.push(v + ": " + JSON.stringify(r));
  }
  ok(!mal.length, `${w}px${grande ? " con texto grande" : ""}: nada se sale en ${VISTAS.length} pantallas`, mal.join(" · "));
  if (!grande) {
    const caja = async (r, sel) => { await ve(p, "#/" + r); return p.evaluate((s) => { const e = document.querySelector(s); if (!e) return "no está"; const c = getComputedStyle(e); return [c.backgroundImage, c.backgroundColor, c.borderTopColor].join() === "none,rgba(0, 0, 0, 0),rgba(0, 0, 0, 0)" ? "" : c.background + c.border; }, sel); };
    const c = [await caja("hoy", ".hoy-viendo"), await caja("perfil/cifras", ".p-sinc"), await caja("perfil/logros", ".p-logros"), await caja("perfil", ".id-op")].filter(Boolean);
    ok(!c.length, `${w}px: las secciones van sin caja`, c.join(" · "));
  }
  await p.screenshot({ path: `${S}/orden-${w}${grande ? "-grande" : ""}.png` });
  await t.cierra();
}

// 3 · Lo que es de KIROKU sigue: el banner del perfil, los kanji y la serif
{
  const db = dbBase(40); Object.assign(db.perfiles.find((x) => x.id === ERIC), { fondo: "banner", banner: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/1-OquNCNB6srGe.jpg" });
  const t = await abre({ w: 1280, h: 900, db }), { p } = t; await espera(900); await ve(p, "#/perfil");
  const r = await p.evaluate(() => { const e = document.querySelector("#vista .id-op"); return { clase: e.className, fondo: getComputedStyle(e).backgroundImage }; });
  ok(/fondo-banner/.test(r.clase) && /anilist/.test(r.fondo), "El banner del perfil sigue ahí", JSON.stringify(r).slice(0, 200));
  await ve(p, "#/hoy");
  const h = await p.evaluate(() => { const i = document.querySelector(".hoy-viendo > .p-tit > i"), s = document.querySelector(".hoy-viendo > .p-tit > span"); return { kanji: getComputedStyle(i).color, op: getComputedStyle(i).opacity, serif: getComputedStyle(s).fontFamily }; });
  ok(h.kanji === "rgb(255, 107, 26)" && h.op === "1" && /Shippori/.test(h.serif), "Cada sección, con su kanji (naranja: 1.2.1) y su título en serif", JSON.stringify(h));
  await t.cierra();
}
fin();
