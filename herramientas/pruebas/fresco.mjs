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
  // Explorar: tandas de 24 (para ver que recuerda dónde estabas)
  if (/sort: \$o/.test(q.query)) { const v = q.variables, desde = 20000 + (v.p - 1) * 24;
    return { Page: { pageInfo: { hasNextPage: v.p < 6 }, media: Array.from({ length: 24 }, (_, i) => ({ ...nodo(800, 0), id: desde + i, relations: undefined, title: { romaji: `Ex ${desde + i}`, english: `Ex ${desde + i}` }, studios: { nodes: [] }, nextAiringEpisode: null })) } }; }
  if (/season: \$s/.test(q.query)) return { Page: { pageInfo: { hasNextPage: false }, media: [] } };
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
    ok(nav.length === 6 && nav.every((x) => x.svg && !x.kj), "móvil: iconos de línea; también en la encendida (fase 2)", JSON.stringify(nav));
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
    cifras: !!document.querySelector(".hud-cifras") }));
  ok(!ar.anime && !ar.cifras, "Archivo: sin «Anime» en cada carta y sin cifras (25-12: están en el Perfil)", JSON.stringify(ar));
  await p.evaluate(() => scrollTo(0, innerHeight * 4)); await espera(400);
  ok(await p.evaluate(() => !document.querySelector(".a-arriba").hidden), "al bajar mucho sale «↑ Arriba»");
  await p.evaluate(() => document.querySelector(".a-arriba").click()); await espera(900);
  ok(await p.evaluate(() => scrollY < 50), "y lleva arriba", String(await p.evaluate(() => scrollY)));
  if (movil) {
    const col = async () => p.evaluate(() => getComputedStyle(document.querySelector("#coleccion .rejilla")).gridTemplateColumns.split(" ").length);
    ok(await col() === 3 && await p.evaluate(() => !document.querySelector("[data-grandes]")), "Archivo en el móvil: tres cartas por fila (fase 3), sin botón", String(await col()));
    await p.screenshot({ path: `${S}/fresco-archivo-${w}.png` });
  }

  // «Texto más grande»: en ⋮ → Ajustes; sin salirse de la pantalla
  await p.evaluate(() => document.querySelector('#menu [data-acc="texto"]').click()); await espera(400);
  const tg = await p.evaluate(() => ({ d: document.documentElement.dataset.texto, ancho: document.documentElement.scrollWidth, zona: !!document.querySelector('#menu .menu-grupo [data-acc="zona"]') }));
  ok(tg.d === "grande" && tg.ancho <= w && tg.zona, "Texto más grande: se aplica sin salirse; la Zona +18 va dentro de un grupo", JSON.stringify(tg));
  if (movil) await p.screenshot({ path: `${S}/fresco-grande-${w}.png` });
  await p.evaluate(() => document.querySelector('#menu [data-acc="texto"]').click()); await espera(300);
  ok(await p.evaluate(() => !document.documentElement.dataset.texto), "y se quita");

  // Sin conexión: la franja de arriba
  ok(await p.evaluate(() => { document.documentElement.classList.add("sin-red"); const c = getComputedStyle(document.body, "::before").content; document.documentElement.classList.remove("sin-red"); return /Sin conexión/.test(c); }), "sin conexión: la franja de arriba");

  // 22-12, cuarta tanda: Hoy abre lo que estás viendo en sus episodios
  await ve(p, "#/hoy", ".hoy");
  await p.evaluate(() => document.querySelector('.vh[data-uid] .vh-img, .vh[data-uid]')?.click()); await p.waitForSelector("#ficha[open] .reg-prog", { timeout: 6000 }).catch(() => {}); await espera(500);
  const ep = await p.evaluate(() => { const d = document.querySelector("#ficha"), r = d?.querySelector(".reg-prog")?.getBoundingClientRect(); return r ? { arriba: Math.round(r.top), abajo: Math.round(r.bottom), alto: innerHeight, desp: Math.round(d.scrollTop + (d.querySelector(".ficha-cuerpo, .fi-cuerpo")?.scrollTop || 0)) } : null; });
  ok(ep && ep.arriba >= 0 && ep.abajo <= ep.alto, "Hoy: «Viendo» abre la ficha con los episodios a la vista", JSON.stringify(ep));
  // 22-12, quinta tanda: datos en una línea sin puntos sueltos, contador centrado y Borrar en «Más opciones»
  const f5 = await p.evaluate(() => { const c = document.querySelector("#ficha .reg-prog-cab").getBoundingClientRect(), q = document.querySelector("#ficha .reg-paso").getBoundingClientRect(), m = document.querySelector("#ficha .fi-meta"), izq = m.getBoundingClientRect().left;
    const txt = [...m.querySelectorAll("li")].map((l) => { const r = document.createRange(); r.selectNodeContents(l); return Math.round(r.getBoundingClientRect().left - izq); });
    return { centro: Math.abs((c.left + c.right) / 2 - (q.left + q.right) / 2) < 3, dentro: txt[0] >= -1, dura: !!document.querySelector("#ficha .fi-dura")?.getClientRects().length, borra: !!document.querySelector("#ficha #rgv-mas [data-borra]") && !document.querySelector("#ficha #rgv-mas").getClientRects().length }; });
  ok(f5.centro && f5.dentro && f5.dura === !movil && f5.borra, "ficha: contador centrado, datos en su sitio y Borrar en la pestaña «Más»", JSON.stringify(f5));
  // La ficha, sin el kanji junto a cada título de sección
  ok(await p.evaluate(() => { const i = [...document.querySelectorAll("#ficha .p-tit > i")]; return i.length > 0 && i.every((x) => !x.getClientRects().length); }), "ficha: títulos de sección sin kanji");
  await p.evaluate(() => document.querySelector("#ficha").close()); await espera(400);

  // Perfil: la barra de XP sin la frase de debajo (va en el title)
  await ve(p, "#/perfil", ".xp");
  const xp = await p.evaluate(() => { const x = document.querySelector(".xp"); return { small: !!x.querySelector("small"), title: /faltan/.test(x.title) }; });
  ok(!xp.small && xp.title, "perfil: XP sin «faltan… para el NV», en el title", JSON.stringify(xp));

  // Archivo: con un estado elegido, las cartas no repiten su estado
  await ve(p, "#/archivo", "#coleccion .carta");
  await p.evaluate(() => document.querySelector('[data-f="estado"][data-v="visto"]').click()); await espera(600);
  const ue = await p.evaluate(() => ({ cls: document.querySelector("#coleccion").classList.contains("un-estado"), visibles: [...document.querySelectorAll("#coleccion .carta-estado")].filter((x) => x.getClientRects().length).length }));
  await p.evaluate(() => document.querySelector('[data-f="estado"][data-v="todos"]').click()); await espera(600);
  const te = await p.evaluate(() => [...document.querySelectorAll("#coleccion .carta-estado")].filter((x) => x.getClientRects().length).length);
  ok(ue.cls && ue.visibles === 0 && te > 0, "Archivo: con «Visto» elegido, sin «VISTO» en cada carta; con Todos, vuelve", JSON.stringify({ ...ue, todos: te }));

  // Explorar recuerda dónde estabas al volver de otra pestaña
  await ve(p, "#/temporada", "#catalogo .t-carta");
  for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector(".cargar-mas")?.click()); await espera(900); }
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight * .7)); await espera(400);
  const y0 = await p.evaluate(() => scrollY);
  await ve(p, "#/archivo", "#coleccion"); const yA = await p.evaluate(() => scrollY);
  await ve(p, "#/temporada", "#catalogo .t-carta"); await espera(600);
  const y1 = await p.evaluate(() => scrollY);
  ok(y0 > 500 && yA === 0 && Math.abs(y1 - y0) < 30, "Explorar: al volver de otra pestaña sigue donde estabas (y las demás, arriba)", JSON.stringify({ y0, archivo: yA, vuelta: y1 }));

  // Gente: en el móvil, pestañas (una cosa cada vez); en ancho, las dos columnas
  await ve(p, "#/operadores", ".op-tarjeta");
  const gz = () => p.evaluate(() => { const v = (s) => !!document.querySelector(s)?.getClientRects().length; return { nav: v(".ops-indice"), lista: v(".ops-lista"), feed: v(".ops-feed"), busca: v(".ops-busca"), sola: [...document.querySelectorAll(".opt-af")].filter((x) => x.getClientRects().length && ![...x.children].slice(1).some((y) => y.getClientRects().length)).length, ancho: document.documentElement.scrollWidth }; });
  let g5 = await gz();
  ok(g5.lista && g5.busca && !g5.sola && (movil ? g5.nav && !g5.feed : !g5.nav && g5.feed) && g5.ancho <= w, "Gente: pestañas en el móvil, dos columnas en ancho, sin «Afinidad» vacía", JSON.stringify(g5));
  if (movil) { await p.evaluate(() => document.querySelector('[data-ir=".ops-feed"]').click()); await espera(300); g5 = await gz();
    ok(g5.feed && !g5.lista && !g5.busca, "Gente: «Actividad» la enseña sola", JSON.stringify(g5)); }

  // En el móvil, ninguna letra por debajo de 10 px
  if (movil) { const peq = []; for (const r of ["hoy", "archivo", "perfil", "operadores", "gacha", "tier"]) { await ve(p, "#/" + r); peq.push(...await p.evaluate((r) => [...document.querySelectorAll("body *")].filter((x) => x.getClientRects().length && !x.closest("svg") && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 10).map((x) => `${r}: ${x.tagName}.${x.className} ${getComputedStyle(x).fontSize}`), r)); }
    ok(!peq.length, "móvil: nada de texto por debajo de 10 px", [...new Set(peq)].slice(0, 5).join(" | ")); }

  // Gacha: el ×10 sin «SR o más segura» y sin el párrafo de debajo del desglose
  await ve(p, "#/gacha", ".btn-invocar.x10");
  const ga = await p.evaluate(() => ({ x10: document.querySelector(".btn-invocar.x10 small")?.textContent, parr: /Además, el Recuerdo/.test(document.body.textContent) }));
  ok(ga.x10 === "10 tickets" && !ga.parr, "Gacha: ×10 sin subtítulo largo y sin el párrafo de los fragmentos", JSON.stringify(ga));
  // 22-12: errores en cristiano, logros por cercanía, sin rombos de adorno, Noticias con Reintentar
  const er = await p.evaluate(async () => { const U = await import("/js/ui.js"), N = await import("/js/nube.js");
    return [U.legible(new TypeError("Cannot read properties of undefined (reading 'media')")), U.queFallo(new Error("relation \"x\" does not exist")), U.legible(new Error("error 500")), U.legible(new TypeError("Failed to fetch")), U.queFallo(new Error("no hay conexión a internet")), U.queFallo(N.traduce({ message: "kiroku_recos_max" })), U.queFallo(new Error("AniList no lo encuentra"))]; });
  ok(JSON.stringify(er) === JSON.stringify(["prueba otra vez", "Algo ha fallado. Prueba otra vez.", "prueba otra vez", "el servidor no responde", "No hay conexión a internet", "Ya tiene el máximo de recomendaciones tuyas pendientes.", "AniList no lo encuentra"]), "los errores técnicos no se enseñan; los nuestros, tal cual", JSON.stringify(er));
  await p.evaluate(() => { location.hash = "#/perfil/logros"; }); await p.waitForSelector("[data-logros-todos]"); await espera(400);
  const lg = () => p.evaluate(() => { const l = [...document.querySelectorAll(".p-logros .logros:not(.logros-hechos) .logro")]; return { n: l.length, a: l.map((x) => parseFloat(x.querySelector(".logro-prog span").style.width)), alto: +(document.documentElement.scrollHeight / innerHeight).toFixed(1) }; });
  // Cabecera del perfil: en una línea fuera del Escaparate (móvil); entera en él
  const cab = () => p.evaluate(() => ({ alto: document.querySelector(".id-op").offsetHeight, bot: document.querySelector(".id-acc").offsetHeight > 0, nom: document.querySelector(".id-nombre").offsetHeight > 0, nv: document.querySelector(".id-nv-t").offsetHeight > 0, ancho: document.documentElement.scrollWidth <= innerWidth }));
  const c1 = await cab(); await p.evaluate(() => document.querySelector('[data-pf-ir="escaparate"]').click()); await espera(300); const c2 = await cab(); await p.evaluate(() => document.querySelector('[data-pf-ir="logros"]').click()); await espera(300); const c3 = await cab();
  ok(c2.bot && !c2.nv && c1.nom && c1.ancho && (movil ? c1.alto < 80 && c1.nv && !c1.bot && c3.alto === c1.alto : c1.bot && c1.alto === c2.alto), "Perfil: cabecera corta en el móvil fuera del Escaparate", JSON.stringify([c1, c2]));
  const l1 = await lg(); await p.evaluate(() => document.querySelector("[data-logros-todos]").click()); await espera(400); const l2 = await lg();
  ok(l1.n === 6 && l1.a.every((x, i) => !i || x <= l1.a[i - 1]) && l2.n > 6 && l2.alto > l1.alto, "Logros: los 6 más cerca y «Ver los demás»", JSON.stringify([l1, l2.n, l2.alto]));
  ok(await p.evaluate(() => { const c = [...document.querySelectorAll(".p-logros .logro.casi")], t = [...document.querySelectorAll(".p-logros .logro:not(.hecho)")]; return c.length > 0 && t.every((x) => x.classList.contains("casi") === (parseFloat(x.querySelector(".logro-prog span").style.width) >= 80)) && getComputedStyle(c[0]).opacity === "1"; }), "los logros del 80 % para arriba, encendidos");
  ok(await p.evaluate(() => [...document.querySelectorAll(".id-acc .btn i")].every((i) => getComputedStyle(i).display === "none") && document.querySelectorAll("#menu .menu-rapido button").length === 4 && document.querySelector('#menu .menu-grupo [data-acc="tutorial"]')), "perfil sin kanji en los botones; menú de cuatro, con el Tutorial en Ayuda");
  await p.evaluate(() => { location.hash = "#/listas"; }); await p.waitForSelector("[data-nueva2]"); ok(await p.evaluate(() => !document.querySelector("[data-nueva]").offsetWidth), "Listas vacías: un solo botón");
  await p.evaluate(() => { location.hash = "#/novedades"; }); await p.waitForSelector(".pc-todo"); await espera(400);
  const nv = await p.evaluate(() => { const td = document.querySelector(".pc-todo"), u = td.closest(".parche"); for (let d = td.parentElement.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;   /* la 1.0.2 ya no es la última */ const ver = () => [...u.querySelectorAll("li")].filter((x) => x.checkVisibility()).length, v = ver(); td.querySelector("summary").click(); return [v, ver()]; });
  ok(nv[0] >= 8 && nv[0] <= 12 && nv[1] > nv[0] * 2, "Novedades: unos diez puntos y «Ver todo»", nv.join());
  await p.evaluate(() => { location.hash = "#/tier"; }); await p.waitForSelector(".tier-c .cartel-gen"); await espera(400);
  const tp = await p.evaluate(() => [...document.querySelectorAll(".tier:not(.tier-sin) .tier-c")].filter((c) => c.querySelector(".cartel-gen")).map((c) => { const g = c.querySelector(".cg-t"), r = document.createRange(); r.selectNodeContents(g); const n = c.querySelector(":scope > span").getBoundingClientRect(); return [g.textContent, Math.round(Math.min(r.getBoundingClientRect().bottom, g.getBoundingClientRect().bottom) - (n.bottom - 14))]; }).filter((x) => x[1] > 1));
  ok(!tp.length, "Ranking sin portada: la nota no tapa el nombre", JSON.stringify(tp));
  await p.evaluate(() => { location.hash = "#/buzon"; }); await p.waitForSelector("[data-ajustes]"); await espera(500);
  const bz = await p.evaluate(() => { const t = document.querySelector(".bz-pest"), a = document.querySelector("[data-ajustes]").getBoundingClientRect(), h = document.querySelector(".vista-tit").getBoundingClientRect(); return { ajustes: a.right <= innerWidth && a.top < h.bottom,  sub: !!document.querySelector(".vista-cab .vista-sub"), rombo: t ? getComputedStyle(t.children[0], "::before").content : "none", ancho: document.documentElement.scrollWidth <= innerWidth }; });
  ok(bz.ajustes && !bz.sub && bz.rombo === "none" && bz.ancho, "Buzón: «Ajustes» junto al título, sin frase ni rombos", JSON.stringify(bz));
  await p.evaluate(() => { location.hash = "#/noticias"; }); await p.waitForSelector("#vista [data-reintenta]"); ok(true, "Noticias: si falla, Reintentar");
  await p.evaluate(() => { location.hash = "#/tier"; }); await p.waitForSelector(".tf-anios .chip"); await espera(500);
  if (movil) ok(await p.evaluate(() => Math.round(document.querySelector(".tf-anios .chip").getBoundingClientRect().left) === Math.round(document.querySelector(".tiers").getBoundingClientRect().left)), "Ranking: los filtros, alineados con la tabla");
  // La nota media, igual en Perfil y Gente; ninguna nota con punto
  const media = {}, puntos = [];
  for (const [r, s, m] of [["perfil/cifras", ".id-cifras", ".id-cifras div:last-child dd"], ["operadores", ".opt-cifras", ".opt-cifras"], ["tier", ".tier-c", null], ["archivo", "#coleccion .carta", null]]) {
    await p.evaluate((r) => { location.hash = "#/" + r; }, r); await p.waitForSelector(s); await espera(1700);
    if (m) media[r] = await p.evaluate((m, g) => g ? [...[...document.querySelectorAll(".op-tarjeta")].at(-1).querySelectorAll(".opt-cifras div")].find((d) => /media/i.test(d.textContent))?.querySelector("dd").textContent : document.querySelector(m).textContent, m, r === "operadores");
    puntos.push(...await p.evaluate(() => [...document.querySelectorAll(".carta-rango b, .tier-c > span, dd, .fila-nota b, .ep-nota, .histo-pie b")].map((x) => x.textContent.trim()).filter((t) => /^\d\.\d+$/.test(t))));
  }
  ok(/^\d,\d\d$/.test(media.operadores) && new Set(Object.values(media)).size === 1 && !puntos.length, "la nota media, igual en los dos sitios, y las notas con coma", JSON.stringify([media, puntos.slice(0, 5)]));
  // Escribirla con coma o con punto vale igual
  await p.evaluate(() => document.querySelector("#coleccion .carta .carta-rango").closest(".carta").click()); await p.waitForSelector("dialog[open] #fn-num"); await espera(600);
  const esc1 = async (v) => { await p.evaluate((v) => { const n = document.querySelector("dialog[open] #fn-num"); n.focus(); n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); n.blur(); }, v); await espera(300); return p.evaluate(() => [document.querySelector("dialog[open] #fn-num").value, document.querySelector("#fn-rango").value]); };
  const n1 = await esc1("7,3"), n2 = await esc1("6.4");
  ok(n1.join() === "7,3,7.3" && n2.join() === "6,4,6.4", "Ficha: la nota se escribe con coma o con punto", JSON.stringify([n1, n2]));
  await p.evaluate(() => document.querySelector("dialog[open]").close()); await espera(300);
  // El número de un filtro, a la altura de su palabra
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-filtros [data-solo='amigos']"); await espera(500);
  // Fase 5: sin amigos ya no sale el 0; aquí se pone un número para medirlo
  await p.evaluate(() => { const c = document.querySelector(".ops-filtros [data-solo='amigos']"); if (!c.querySelector("small")) c.insertAdjacentHTML("beforeend", "<small>2</small>"); });
  const alt = await p.evaluate(() => { const c = document.querySelector(".ops-filtros .chip small").closest(".chip"), m = c.querySelector("small"), base = (n) => { const i = document.createElement("span"); i.style.cssText = "display:inline-block;width:0;height:0"; n.append(i); const y = i.getBoundingClientRect().bottom; i.remove(); return y; };
    const x = document.createElement("span"); c.insertBefore(x, c.firstChild); x.append(x.nextSibling); return Math.abs(base(x) - base(m)); });
  ok(alt < .75, "Gente: el número de «Amigos», a la altura de la palabra", alt.toFixed(2) + " px");
  // Archivo: el contador, solo al filtrar
  await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(400);
  const ct = () => p.evaluate(() => { const c = document.querySelector(".resultado-cuenta"); return [c.offsetHeight > 0, c.textContent.replace(/\s+/g, " ").trim()]; });
  const r1 = await ct(); await p.evaluate(() => document.querySelector('[data-f="estado"][data-v="viendo"]').click()); await espera(500); const r2 = await ct();
  await p.evaluate(() => document.querySelector("[data-limpia]").click()); await espera(500); const r3 = await ct();
  ok(!r1[0] && r2[0] && /^\d+ de \d+ Quitar filtros$/.test(r2[1]) && !r3[0], "Archivo: «N de 121» solo al filtrar", JSON.stringify([r1, r2, r3]));
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".btn-invocar"); await espera(400);
  if (movil) { await p.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true }); await espera(500);
    const inv = await p.evaluate(() => [Math.round(document.querySelector(".btn-invocar").getBoundingClientRect().bottom + scrollY), Math.round(document.querySelector(".nav").getBoundingClientRect().top), document.documentElement.scrollWidth]);
    ok(inv[0] <= inv[1] && inv[2] <= 360, "Gacha: en un móvil de 360 × 640, Invocar se ve sin bajar", JSON.stringify(inv)); }
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
