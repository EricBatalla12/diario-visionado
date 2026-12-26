// Fase 4 (25-12): Gacha y Álbum, Gente, la visita a otra persona, Noticias, Buzón y
// Apoyar, a cinco anchos y a 1440 × 720. Lo que se ve de entrada, contraste, zonas
// táctiles, teclado, carga, vacío y error, y que lo guardado sigue igual.
import { abre, dbBase, espera, ok, fin, semilla, ERIC, KAI, MIO } from "./lib.mjs";
import { mide } from "./mide.mjs";
const S = process.env.S || "/tmp";
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1024, 768, false], [1440, 900, false], [1440, 720, false]];
const hace = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media).slice(0, 14);
const carta = (m, i, usuario = ERIC) => ({ usuario, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "r", "n"][i % 4], media: m, numero: i + 1, veces: 1 + i % 2, brillante: false, despierta: "x", regalo_de: null, creado: "2026-11-28T10:00:00Z" });
const G = (usuario) => ({ usuario, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, invitaciones: 0, adviento: [], adviento_tickets: 0 });
const datos = ({ amigo = true, apoyo = [] } = {}) => {
  const db = dbBase(60);
  db.cartas = [...ms.map((m, i) => carta(m, i)), ...ms.slice(0, 5).map((m, i) => carta(m, i, KAI))]; db.gacha = [G(ERIC), G(KAI)];
  // Mio tiene lo más reciente de todo, pero no es amigo: no puede salir en la actividad
  db.entradas.filter((e) => e.usuario === MIO).slice(0, 5).forEach((e, i) => { e.editado = hace(-1 - i); });
  db.amistades = amigo ? [{ id: crypto.randomUUID(), de: KAI, para: ERIC, creado: hace(9000), aceptada: hace(8000) }] : [];
  db.mensajes = [{ id: "m1", de: KAI, para: ERIC, texto: "Hola", creado: hace(5), leido: null }];
  db.recomendaciones = [{ id: "r1", de: KAI, para: ERIC, media_id: ms[3].id, media: ms[3], titulo: ms[3].title.romaji, tipo: "anime", mensaje: "Creo que te va a encantar.", estado: "pendiente", creado: hace(3), resuelto: null }];
  db.apoyo = apoyo;
  return db;
};
const firma = (p) => p.evaluate((u) => { const d = window.__fakeDb(); return JSON.stringify([d.entradas.filter((e) => e.usuario === u).map((e) => [e.id, e.estado, e.nota, e.progreso, e.anio, e.mes]), (d.cartas || []).length, (d.gacha || []).map((g) => [g.usuario, g.gastados, g.fragmentos, g.adviento_tickets, (g.adviento || []).length])]); }, ERIC);
const ve = async (p, r, sel) => { await p.evaluate((x) => { location.hash = x; scrollTo(0, 0); }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(700); await p.evaluate(() => { scrollTo(0, 0); document.querySelector("#avisos")?.replaceChildren(); }); };
const pulsa = async (p, sel, espero = 450) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await espera(espero); };
const mira = async (p, que, dedo) => { const m = await p.evaluate(mide); ok(m.ancho <= 0, `${que}: sin scroll horizontal`, m.ancho); ok(!m.poco.length, `${que}: contraste`, m.poco.slice(0, 4).join(" | ")); if (dedo) ok(!m.chico.length, `${que}: 44 × 44`, m.chico.slice(0, 5).join(" | ")); };
const caja = (p, sel) => p.evaluate((s) => { const x = [...document.querySelectorAll(s)].find((e) => e.checkVisibility()); if (!x) return null; const r = x.getBoundingClientRect(); return { arriba: Math.round(r.top), abajo: Math.round(r.bottom), izq: Math.round(r.left), der: Math.round(r.right), alto: Math.round(r.height) }; }, sel);
const J = JSON.stringify;
const NOTICIAS = (con) => J({ fuentes: [{ id: "ramen", nombre: "Ramen Para Dos", idioma: "es" }], noticias: [
  ...(con ? [{ id: "a", fuente: "ramen", idioma: "es", titulo: "Anuncian la fecha de Frieren", resumen: "La nueva temporada de Frieren llega en enero.", url: "https://ramenparados.com/a", fecha: hace(2), foto: null }] : []),
  { id: "b", fuente: "ramen", idioma: "es", titulo: "Nueva película de un estudio", resumen: "Se estrena en verano.", url: "https://ramenparados.com/b", fecha: hace(3), foto: null }] });

for (const [w, h, movil] of ANCHOS) {
  const n = `${w}×${h}`; console.log(`\n${n}`);
  const t = await abre({ db: datos(), w, h, movil, fecha: "2026-12-25T12:00:00+01:00" }), { p } = t, dedo = w < 1024;
  await p.waitForSelector(".hoy"); await espera(1500);
  const antes = await firma(p);

  // ── Gacha: el portal y, justo debajo, Invocar, sin bajar
  await ve(p, "#/gacha", "[data-invoca]");
  const al = await caja(p, "#altar"), inv = await caja(p, ".invocar-x");
  ok(inv.abajo <= h && inv.arriba >= 0, "Invocar se ve sin bajar", J(inv));
  if (!dedo) ok(al.alto <= 380 && inv.arriba >= al.abajo && inv.arriba - al.abajo < 40 && Math.abs((inv.izq + inv.der) - (al.izq + al.der)) < 4, "portal de 380 px como mucho e Invocar justo debajo", J([al, inv]));
  ok(await p.evaluate(() => { const b = document.querySelector("[data-invoca]"), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "y nada lo tapa");
  await mira(p, "Gacha", dedo);

  // ── Álbum: cartas primero
  await pulsa(p, "[data-modo='album']"); await p.waitForSelector(".album-rejilla .kc");
  const c1 = await caja(p, ".album-rejilla .kc");
  ok(c1.arriba < h * (movil ? .85 : .75), "Álbum: la primera carta, a la vista", c1.arriba);
  ok(await p.evaluate(() => [...document.querySelectorAll("[data-seccion]")].map((b) => b.dataset.seccion).join()) === "cartas,sets,busca" && !(await caja(p, ".album-sets, .bl-panel")), "tres pestañas; sets y «La busco» no salen entre las cartas");
  await mira(p, "Álbum", dedo);
  await pulsa(p, "[data-filtros]");
  ok((await caja(p, "#al-mas"))?.alto > 0 && /SSR \d/.test(await p.evaluate(() => document.querySelector("#al-mas").innerText.replace(/\s+/g, " "))), "«Filtros» con cuántas hay de cada");
  await mira(p, "Álbum con filtros", dedo);
  await pulsa(p, '[data-f="rar"][data-v="ssr"]'); await pulsa(p, "[data-filtros]");
  ok(await p.evaluate(() => !!document.querySelector("[data-quita]")?.checkVisibility() && document.querySelectorAll(".album-rejilla .kc").length === 4), "un filtro puesto se ve en un chip");
  await p.evaluate(() => document.querySelector("[data-quita]").focus()); await p.keyboard.press("Enter"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector("[data-quita]") && document.activeElement !== document.body), "se quita con el teclado y el foco no se pierde");
  for (const s of ["sets", "busca"]) { await pulsa(p, `[data-seccion="${s}"]`, 700); ok(await p.evaluate((s) => document.querySelector(`[data-seccion="${s}"]`).getAttribute("aria-selected") === "true" && !document.querySelector(".album-rejilla"), s), `pestaña «${s}»`); await mira(p, `Álbum, ${s}`, dedo); }
  await pulsa(p, "[data-seccion='cartas']"); await pulsa(p, "[data-modo='gacha'], [data-modo='invocar'], [data-modo]:not([data-modo='album'])");

  // ── Gente
  await ve(p, "#/operadores", ".ops-feed");
  await p.waitForSelector(".feed li, .ops-feed .feed-q", { timeout: 6000 }).catch(() => {});
  const g = await p.evaluate(() => ({ feed: document.querySelector(".ops-feed").checkVisibility(), kai: /Kai/.test(document.querySelector(".ops-feed").innerText), mio: /Mio/.test(document.querySelector(".ops-feed").innerText), medalla: !!document.querySelector(".opt-puesto, .ops-lista .metal"), izq: document.querySelector(".ops-feed").getBoundingClientRect().width, lado: document.querySelector(".ops-lado").getBoundingClientRect().width }));
  ok(g.feed && g.kai && !g.mio, "la actividad, de entrada y solo de tus amigos", J(g));
  ok(!g.medalla, "sin medallas ni puestos");
  if (w >= 1321) ok(g.izq > g.lado * 1.4, "y en la columna ancha", J(g));
  // 26-12: sin portada, el dibujo que la sustituye se quedaba con toda la sección (su hueco no tenía `position`)
  const sale = await p.evaluate(() => [...document.querySelectorAll(".cartel-gen")].filter((x) => x.checkVisibility() && x.getBoundingClientRect().width > x.parentElement.getBoundingClientRect().width + 2).length);
  const sueltos = await p.evaluate(() => ["feed-img", "hp-img", "mz-img", "cal-img", "carta-img", "cp-img", "em-img", "ep-img", "fila-img", "fpo-img", "ls-img", "qv-img", "vh-img", "tier-c", "wg-mini"].filter((c) => { const d = document.createElement("div"); d.className = c; document.querySelector("#vista").append(d); const x = getComputedStyle(d).position; d.remove(); return x === "static"; }));
  ok(!sale && !sueltos.length, "una portada que falta no se sale de su hueco", sale + " " + sueltos.join(" "));
  await mira(p, "Gente", dedo);
  if (await caja(p, "[data-ir='.ops-lista']")) { await pulsa(p, "[data-ir='.ops-lista']"); await mira(p, "Gente, lista", dedo); }
  const orden = await p.evaluate(() => [...document.querySelectorAll(".ops-lista > *")].map((x) => ({ yo: /@eric\b/.test(x.innerText), pct: +(/(\d+)\s*%/.exec(x.innerText)?.[1] ?? -1) })));
  ok(orden.at(-1).yo && orden.slice(0, -1).every((x, i, a) => !i || a[i - 1].pct >= x.pct), "por afinidad, y tú al final", J(orden));

  // ── La visita
  for (const [r, sel, on] of [["perfil", ".id-acc", "Perfil"], ["archivo", "#coleccion .carta", "Archivo"], ["gacha", ".album-rejilla", "Cartas"], ["comparar", ".cp-op", "Comparar"], ["tier", ".tier-c", "Archivo"], ["listas", ".vista-tit", "Perfil"]]) {
    await ve(p, `#/@kai/${r}`, sel);
    const v = await p.evaluate(() => ({ nav: [...document.querySelectorAll("#nav a")].map((a) => a.getAttribute("href")).join(), navOn: document.querySelector("#nav .on")?.innerText.trim(), q: document.querySelector(".visita-q")?.innerText.replace(/\s+/g, " "), pest: [...document.querySelectorAll(".visita-pest a")].map((a) => a.textContent.trim()).join(), on: [...document.querySelectorAll(".visita-pest [aria-current]")].map((a) => a.textContent.trim()).join(), sal: document.querySelectorAll('.visita-sal, #vista a[href="#/operadores"]').length }));
    ok(v.nav === "#/hoy,#/archivo,#/perfil,#/temporada,#/gacha,#/operadores" && /^Gente/.test(v.navOn), `@kai/${r}: tu menú, con «Gente» encendida`, J([v.nav, v.navOn]));
    ok(/Estás viendo a Kai/.test(v.q) && v.pest === "Archivo,Perfil,Cartas,Comparar" && v.on === on && v.sal === 1, `@kai/${r}: su nombre, sus pestañas («${on}») y una salida`, J([v.q, v.pest, v.on, v.sal]));
    if (r !== "comparar") await mira(p, `@kai/${r}`, dedo);
    else ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "@kai/comparar: sin scroll horizontal");
  }
  await ve(p, "#/@kai/perfil", ".id-acc");
  ok(await p.evaluate(() => [...document.querySelectorAll(".id-acc :is(a, button)")].map((b) => b.innerText.trim()).join()) === "Listas,Amigos,Escribir" && !await p.$('.id-op a[href$="/comparar"], .id-op a[href$="/gacha"]'), "su perfil: Listas, Amigos y Escribir, sin repetir pestañas");
  await ve(p, "#/@kai/archivo", "#coleccion .carta"); await p.evaluate(() => scrollTo(0, 900)); await espera(400);
  const fr = await p.evaluate(() => { const s = document.querySelector(".visita-sal"), r = s.getBoundingClientRect(), a = document.querySelector(".visita-pest a").getBoundingClientRect(), e = (r) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { sal: s.contains(e(r)), pest: !!e(a)?.closest(".visita-pest"), y: scrollY }; });
  ok(fr.y > 300 && fr.sal && fr.pest, "al bajar, las pestañas y la ✕ siguen a mano", J(fr));
  await p.evaluate(() => scrollTo(0, 0));
  await p.evaluate(() => [...document.querySelectorAll(".visita-pest a")].find((a) => a.textContent === "Cartas").focus()); await p.keyboard.press("Tab");
  ok(await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return a.textContent === "Comparar" && s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2; }), "con el teclado, el foco se ve");
  await p.keyboard.press("Enter"); await p.waitForSelector(".cp-op"); await espera(300);
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press("2"); await espera(900);
  ok(await p.evaluate(() => location.hash === "#/archivo" && !document.querySelector(".visita")), "la tecla 2 va a tu Archivo, y la franja se va");
  await ve(p, "#/@kai/perfil", ".id-acc"); await pulsa(p, ".visita-sal", 900);
  ok(await p.evaluate(() => location.hash === "#/operadores" && !document.querySelector(".visita")), "la ✕ vuelve a Gente");

  // ── Buzón
  await ve(p, "#/buzon", "[data-ajustes]");
  const aj = await caja(p, "[data-ajustes]"), tit = await caja(p, ".vista-tit"), filas = await p.evaluate(() => [...new Set([...document.querySelectorAll(".bz-pest .chip")].map((x) => Math.round(x.getBoundingClientRect().top)))].length);
  ok(aj.der <= w && aj.izq >= 0, "Buzón: «Ajustes» entero a la vista", J(aj));
  if (dedo) ok(aj.arriba < tit.abajo && aj.abajo > tit.arriba && filas <= 2, "junto al título, con las pestañas en dos filas como mucho", J([aj, tit, filas]));
  ok(await p.evaluate(() => { const l = document.querySelector(".bz-pest"); return (!l || l.scrollWidth <= l.clientWidth + 1) && [...document.querySelectorAll("#buzon-lista .btn")].every((b) => { const g = document.createRange(); g.selectNodeContents(b); const x = g.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.left >= y.left && x.right <= y.right; }); }), "nada que deslizar ni botones cortados");
  await mira(p, "Buzón", dedo);

  // ── Apoyar, sin nada recaudado
  await ve(p, "#/apoyar", ".ap-meta"); await espera(600);
  const ap = await p.evaluate(() => [...document.querySelectorAll(".ap-meta")].map((m) => [!!m.querySelector(".ap-barra").checkVisibility(), m.innerText.replace(/\s+/g, " ")]));
  ok(ap.length === 2 && ap.every(([b, x]) => !b && /Hacen falta \d+ €/.test(x) && !/\b0 €|0 %/.test(x)), "Apoyar a 0 €: sin barras, con lo que hace falta", J(ap));
  await mira(p, "Apoyar", dedo);

  ok(await firma(p) === antes, "notas, estados, tickets, cartas y adviento, intactos");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}

console.log("\nApoyar con 3 €");
{ const t = await abre({ db: datos({ apoyo: [{ id: "a", cantidad: 3, moneda: "EUR", tipo: "Donation" }] }), w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".hoy"); await ve(p, "#/apoyar", ".ap-meta"); await espera(800);
  const v = await p.evaluate(() => [...document.querySelectorAll(".ap-meta")].map((m) => [m.querySelector(".ap-barra").checkVisibility(), m.innerText.replace(/\s+/g, " ")]));
  ok(v[0][0] && /3 € de 10 €/.test(v[0][1]) && !v[1][0] && /Hacen falta/.test(v[1][1]), "la primera con su barra; la segunda, aún sin ella", J(v)); await t.cierra(); }

console.log("\nGente sin amigos, cargando y sin red");
{ const t = await abre({ db: datos({ amigo: false }), w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1200);
  await p.evaluate(() => { window.__fallaRed = true; location.hash = "#/operadores"; }); await p.waitForSelector("#op-cuerpo .vacio", { timeout: 15000 }).catch(() => {});
  ok(/No se pudo leer/.test(await p.evaluate(() => document.querySelector("#op-cuerpo").innerText)), "sin red lo dice");
  await p.evaluate(() => { window.__fallaRed = false; window.__latencia = 1500; location.hash = "#/hoy"; }); await espera(500);
  await p.evaluate(() => { location.hash = "#/operadores"; }); await espera(500);
  ok(await p.evaluate(() => !!document.querySelector(".cargando")), "mientras lee, «Cargando»");
  await p.evaluate(() => { window.__latencia = 0; }); await p.waitForSelector(".ops-lista .opt, .ops-lista > *", { timeout: 9000 }); await espera(800);
  await pulsa(p, "[data-ir='.ops-feed']");
  const v = await p.evaluate(() => document.querySelector(".ops-feed").innerText.replace(/\s+/g, " "));
  ok(!/Kai|Mio/.test(v) && !!await p.$("[data-ve-gente]"), "sin amigos: no enseña la de otros y te lleva a buscarlos", v);
  await mira(p, "Gente sin amigos", true);
  await pulsa(p, "[data-ve-gente]"); ok((await caja(p, ".ops-lista"))?.alto > 0, "y el botón abre la lista");
  await t.cierra(); }

console.log("\nNoticias");
for (const con of [true, false]) {
  const db = datos(), mia = db.entradas.find((x) => x.usuario === ERIC);
  Object.assign(mia, { titulo: "Frieren", estado: "viendo", media: { ...(mia.media || {}), title: { romaji: "Sousou no Frieren", english: "Frieren" } } });
  const t = await abre({ db, w: 390, h: 844, movil: true }), { p } = t;
  await p.evaluateOnNewDocument((d) => { const f = window.fetch; window.fetch = (u, ...x) => String(u).endsWith("/api/noticias") ? Promise.resolve(new Response(d, { headers: { "content-type": "application/json" } })) : f(u, ...x); }, NOTICIAS(con));
  await p.reload(); await p.waitForSelector(".hoy"); await ve(p, "#/noticias", "[data-nw-lista] .nw-item");
  const v = await p.evaluate(() => [document.querySelector("[data-nw-f].on").dataset.nwF, document.querySelectorAll("[data-nw-lista] .nw-item").length, document.querySelector("[data-nw-f=sigues]").disabled]);
  ok(J(v) === J(con ? ["sigues", 1, false] : ["todas", 1, true]), con ? "se abre en «De lo que tienes»" : "sin nada tuyo, en «Todas»", J(v));
  await mira(p, "Noticias", true);
  if (con) { await pulsa(p, "[data-nw-f=todas]"); await ve(p, "#/hoy", ".hoy"); await ve(p, "#/noticias", "[data-nw-lista] .nw-item"); ok(await p.evaluate(() => document.querySelector("[data-nw-f].on").dataset.nwF) === "todas", "y se queda en la que elijas"); }
  await t.cierra(); }

console.log("\nPortadas que no cargan");
{ const db = datos(); for (const x of [...db.entradas, ...db.cartas]) if (x.media) x.media = { ...x.media, coverImage: { large: "/no-existe.jpg", extraLarge: "/no-existe.jpg", medium: "/no-existe.jpg" } };
  const t = await abre({ db, w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".hoy"); await ve(p, "#/operadores", ".ops-feed"); await espera(800);
  const f = await p.evaluate(() => { const l = [...document.querySelectorAll(".feed-img")]; return { n: l.length, rotas: l.filter((x) => { const i = x.matches("img") ? x : x.querySelector("img"); return i && i.checkVisibility() && i.complete && !i.naturalWidth; }).length, sale: document.documentElement.scrollWidth - innerWidth }; });
  ok(f.n > 0 && !f.rotas && f.sale <= 0, "la actividad pone el cartel de letras, sin imágenes rotas", J(f));
  await p.screenshot({ path: `${S}/fase4-sinportada.png` }); await t.cierra(); }
fin();
