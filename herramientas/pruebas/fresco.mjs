// La 1.0.2, tercera tanda (22-12, Eric: «añádelas todas y ponte a hacerlo todo»):
// Mensajes dentro del Buzón, «¿La siguiente?» al terminar algo, el buscador que
// recuerda y lleva a «@alias», «↑ Arriba» y cartas de dos en dos en el Archivo,
// cifras en una línea, «Texto más grande», franja sin conexión, la ficha con menos
// texto (título en una línea, ★ y ♥, etiquetas sin %, personajes en fila, solo el
// punto de guardado), Explorar y el Gacha con menos texto, el perfil sin
// «OPERADOR» e iconos de línea en las pestañas del móvil.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ve = async (p, h, sel) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 9000 }); await espera(700); };

// Una saga corta: T1 → T2, para «¿La siguiente?»
const DEF = { 800: { f: "TV", y: 2022, t: "Primera", rel: [["SEQUEL", 801]] }, 801: { f: "TV", y: 2024, t: "Segunda", rel: [["PREQUEL", 800]] } };
const nodo = (id, prof = 1) => { const d = DEF[id]; return { id, type: "ANIME", format: d.f, status: "FINISHED", episodes: 12, duration: 24, season: "SPRING", seasonYear: d.y,
  startDate: { year: d.y, month: 4, day: 1 }, title: { romaji: d.t, english: d.t }, coverImage: { large: "https://s4.anilist.co/x.jpg", medium: "https://s4.anilist.co/x.jpg" }, genres: ["Action"],
  relations: { edges: d.rel.map(([relationType, k]) => ({ relationType, node: prof === 0 ? { id: k, type: "ANIME", format: DEF[k].f } : nodo(k, prof - 1) })) } }; };
const anilist = async (q) => {
  if (q.variables?.ids) return { Page: { media: q.variables.ids.filter((x) => DEF[x]).map((x) => nodo(x, 1)) } };
  if (q.variables?.id && DEF[q.variables.id]) return { Media: { ...nodo(q.variables.id, 0), description: "", tags: [], externalLinks: [], characters: { edges: [] } } };
  return {};
};

for (const [w, h, movil] of [[1400, 950, false], [390, 844, true]]) {
  console.log(w);
  const db = dbBase(121);
  db.entradas.push({ id: "cafe0000-0000-4000-8000-000000000800", usuario: ERIC, media_id: 800, media: { ...nodo(800, 0), relations: undefined, saga: { id: 800, n: [800, 801] } },
    titulo: "Primera", tipo: "anime", estado: "viendo", nota: null, comentario: "", progreso: 11, anio: 2025, mes: 3, generos: [], creado: "2025-01-01T00:00:00Z", editado: "2025-03-01T00:00:00Z" });
  const t = await abre({ db, w, h, movil, anilist }), { p } = t; await p.waitForSelector(".hoy"); await espera(900);

  // Pestañas: en el móvil, un dibujo; el kanji, solo en la encendida
  if (movil) {
    const nav = await p.evaluate(() => [...document.querySelectorAll("#nav .pestana")].map((a) => ({ on: a.classList.contains("on"),
      svg: !!a.querySelector(".pe-ic svg")?.getClientRects().length, kj: !!a.querySelector(".pe-kj")?.getClientRects().length })));
    ok(nav.length === 6 && nav.every((x) => x.on ? x.kj && !x.svg : x.svg && !x.kj), "móvil: iconos de línea; el kanji solo en la encendida", JSON.stringify(nav));
  }
  // Un solo botón para Buzón y Mensajes
  ok(await p.evaluate(() => !document.querySelector("#btn-msj") && !!document.querySelector("#btn-buzon")), "un solo botón: el Buzón (con Mensajes dentro)");
  // Hoy: el resumen del año, sin cifras
  ok(await p.evaluate(() => !document.querySelector(".hoy-resumen .hr-t small")), "Hoy: «Tu año», sin la línea de cifras");

  // «¿La siguiente?»: terminar la primera ofrece la segunda; «＋ Pendiente» la apunta
  await p.evaluate(async () => { const A = await import("/js/almacen.js"); const e = A.porMedia(800); A.actualiza(e.uid, { estado: "visto", progreso: 12 }); });
  await p.waitForFunction(() => [...document.querySelectorAll(".aviso")].some((a) => /La siguiente/i.test(a.textContent)), { timeout: 9000 }).catch(() => {});
  const sig = await p.evaluate(() => { const a = [...document.querySelectorAll(".aviso")].find((x) => /La siguiente/i.test(x.textContent)); return a ? a.textContent : null; });
  ok(/Segunda/.test(sig || ""), "al terminar algo con continuación, «¿La siguiente?» la ofrece", sig);
  if (sig) {
    await p.evaluate(() => [...document.querySelectorAll(".aviso")].find((x) => /La siguiente/i.test(x.textContent)).querySelector("button").click());
    await espera(400);
    ok(await p.evaluate(async () => (await import("/js/almacen.js")).porMedia(801)?.estado === "pendiente"), "«＋ Pendiente» la apunta en Pendiente");
  }

  // Buscador: vacío, las últimas fichas abiertas; «@kai» lleva a su perfil
  await p.evaluate(async () => { const A = await import("/js/almacen.js"), F = await import("/js/ficha.js"); F.abre(A.propias()[3].uid); });
  await p.waitForSelector("#ficha[open]"); await espera(600);
  // Ficha: menos texto
  const fi = await p.evaluate(() => { const alt = document.querySelector(".fi-alt"), d = document.querySelector("#ficha");
    return { alt: alt ? getComputedStyle(alt).whiteSpace : "sin", small: [...d.querySelectorAll(".fi-cifras small")].map((s) => s.textContent).join(), pct: /\d%/.test(d.querySelector(".fi-tags")?.textContent || ""),
      fondo: getComputedStyle(d).backgroundImage.includes("radial") }; });
  ok((fi.alt === "nowrap" || fi.alt === "sin") && !/AniList|Popularidad/i.test(fi.small) && !fi.pct && fi.fondo, "ficha: título alternativo en una línea, ★/♥ sin etiquetas, sin %, con el halo", JSON.stringify(fi));
  if (movil) {
    // Los estados, en dos filas de tres: ninguno cortado (Eric, 22-12: «se sale el texto»)
    const es = await p.evaluate(() => [...document.querySelectorAll(".reg-estados button")].map((x) => ({ t: x.textContent.trim(), corta: x.scrollWidth > x.clientWidth + 1, y: Math.round(x.getBoundingClientRect().top) })));
    ok(es.length === 6 && es.every((x) => !x.corta) && new Set(es.map((x) => x.y)).size === 2, "móvil: los seis estados en dos filas, sin cortar", JSON.stringify(es));
    await p.screenshot({ path: `${S}/fresco-ficha-${w}.png` });
  }
  await p.evaluate(() => document.querySelector("#ficha").close()); await espera(300);
  await p.evaluate(() => document.querySelector("#btn-busca").click()); await p.waitForSelector("#pa-q"); await espera(400);
  const bus = await p.evaluate(() => ({ h: document.querySelector("#pa-res h4")?.textContent, n: document.querySelectorAll("#pa-res .pa-f").length }));
  ok(/hace poco/.test(bus.h || "") && bus.n >= 1, "buscador vacío: las fichas abiertas hace poco", JSON.stringify(bus));
  await p.type("#pa-q", "@kai"); await espera(300);
  ok(await p.evaluate(() => /@kai/.test(document.querySelector("#pa-res")?.textContent || "")), "«@kai»: sale su perfil");
  await p.keyboard.press("Enter"); await espera(800);
  ok(await p.evaluate(() => location.hash.startsWith("#/@kai")), "Intro: lleva a su perfil", await p.evaluate(() => location.hash));
  ok(await p.evaluate(() => !/OPERADOR/.test(document.querySelector(".id-cab")?.textContent || "")), "perfil: sin «OPERADOR ·» delante del alias");
  await ve(p, "#/hoy", ".hoy");

  // Archivo: sin «Anime» en las cartas, «↑ Arriba» al bajar, cifras en una línea y (móvil) dos por fila
  await ve(p, "#/archivo", "#coleccion .carta");
  const ar = await p.evaluate(() => ({ anime: [...document.querySelectorAll("#coleccion .fila-ep small")].some((s) => s.textContent.trim() === "Anime"),
    cifras: getComputedStyle(document.querySelector(".hud-cifras")).display }));
  ok(!ar.anime && (movil ? ar.cifras === "flex" : ar.cifras === "grid"), "Archivo: sin «Anime» en cada carta; cifras en una línea en el móvil", JSON.stringify(ar));
  await p.evaluate(() => scrollTo(0, innerHeight * 4)); await espera(400);
  ok(await p.evaluate(() => !document.querySelector(".a-arriba").hidden), "al bajar mucho sale «↑ Arriba»");
  await p.evaluate(() => document.querySelector(".a-arriba").click()); await espera(900);
  ok(await p.evaluate(() => scrollY < 50), "y lleva arriba", String(await p.evaluate(() => scrollY)));
  if (movil) {
    const col = async () => p.evaluate(() => getComputedStyle(document.querySelector("#coleccion .rejilla")).gridTemplateColumns.split(" ").length);
    const antes = await col();
    await p.evaluate(() => document.querySelector("[data-grandes]").click()); await espera(500);
    ok(antes === 3 && await col() === 2, "⊞: cartas de dos en dos", `${antes} → ${await col()}`);
    await p.screenshot({ path: `${S}/fresco-archivo-${w}.png` });
    await p.evaluate(() => document.querySelector("[data-grandes]").click()); await espera(300);
  } else ok(await p.evaluate(() => !document.querySelector("[data-grandes]")?.getClientRects().length), "en el ordenador no sale ⊞");

  // «Texto más grande»: en ⋮ → Ajustes; sin salirse de la pantalla
  await p.evaluate(() => document.querySelector('#menu [data-acc="texto"]').click()); await espera(400);
  const tg = await p.evaluate(() => ({ d: document.documentElement.dataset.texto, ancho: document.documentElement.scrollWidth, zona: !!document.querySelector('#menu .menu-grupo [data-acc="zona"]') }));
  ok(tg.d === "grande" && tg.ancho <= w && tg.zona, "Texto más grande: se aplica sin salirse; la Zona +18 va dentro de un grupo", JSON.stringify(tg));
  if (movil) await p.screenshot({ path: `${S}/fresco-grande-${w}.png` });
  await p.evaluate(() => document.querySelector('#menu [data-acc="texto"]').click()); await espera(300);
  ok(await p.evaluate(() => !document.documentElement.dataset.texto), "y se quita");

  // Sin conexión: la franja de arriba
  ok(await p.evaluate(() => { document.documentElement.classList.add("sin-red"); const c = getComputedStyle(document.body, "::before").content; document.documentElement.classList.remove("sin-red"); return /Sin conexión/.test(c); }), "sin conexión: la franja de arriba");

  // Gacha: el ×10 sin «SR o más segura» y sin el párrafo de debajo del desglose
  await ve(p, "#/gacha", ".btn-invocar.x10");
  const ga = await p.evaluate(() => ({ x10: document.querySelector(".btn-invocar.x10 small")?.textContent, parr: /Además, el Recuerdo/.test(document.body.textContent) }));
  ok(ga.x10 === "10 tickets" && !ga.parr, "Gacha: ×10 sin subtítulo largo y sin el párrafo de los fragmentos", JSON.stringify(ga));
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
