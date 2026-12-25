// Fase 1 (25-12): recortar. Misiones en el Gacha, ranking de la semana oculto, votación
// solo en Gente, «Recoger todo» con un solo aviso, Archivo sin cifras, palabras normales
// y logros que no empujan a falsear el archivo (sin quitárselos a quien los tenía).
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const fila = (u, x = {}) => ({ usuario: u, gastados: 3, fragmentos: 64, canjeados: 0, premios: [], piedad_anime: 4, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, adviento: [], adviento_tickets: 0, calendario: 0, cal_dia: null, cal_tickets: 0, extra_tickets: 0, ...x });
// Base con el sorteo puesto: 200 títulos que no son de Eric y los suyos
const NOTAS = [90, 80, 72, 60];
function base(g = {}, mas = {}) {
  const d = dbBase(120), ids = new Set(d.entradas.map((e) => e.media_id));
  d.gacha = [fila(ERIC, g)]; d.cartas = []; d.gacha_sets = {}; d.gacha_completo = "2026-12-24T10:00:00Z";
  const f = (m, general) => { const s = m.averageScore || 60; return { media_id: m.id, pozo: "anime", rareza: s >= 85 ? "ssr" : s >= 78 ? "sr" : s >= 70 ? "r" : "n", media: { ...m, type: "ANIME" }, general }; };
  d.gacha_pozo = [...Array.from({ length: 200 }, (_, i) => f({ ...ms[i % ms.length], id: 800000 + i, averageScore: NOTAS[i % 4], title: { romaji: `Título ${i}` } }, true)),
    ...[...new Map(d.entradas.filter((e) => e.usuario === ERIC && e.media && e.tipo !== "manga").map((e) => [e.media_id, f(e.media, false)])).values()]];
  return Object.assign(d, mas, { _ids: ids.size });
}
const LS = { "fake-pozo": "1", "fake-cerrado": "1" }, HOY25 = "2026-12-25T12:00:00+01:00", HOY26 = "2026-12-26T12:00:00+01:00";
const gacha = (p) => p.evaluate((u) => { const d = window.__fakeDb(); return { g: d.gacha.find((x) => x.usuario === u), n: d.cartas.filter((c) => c.usuario === u).reduce((a, c) => a + c.veces, 0), brillan: d.cartas.filter((c) => c.usuario === u && c.brillante).length }; }, ERIC);
const avisos = (p) => p.$$eval("#avisos .aviso", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
const guardaAvisos = (p) => p.evaluate(() => { window.__avisos = []; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((x) => x.classList?.contains("aviso") && window.__avisos.push(x.innerText.replace(/\s+/g, " ").trim())))).observe(document.querySelector("#avisos"), { childList: true }); });
const ve = async (p, r, sel, ms = 600) => { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(ms); };
const exclama = (p) => p.$$eval("#nav .exclama", (l) => l.map((x) => x.closest("a").getAttribute("href")));
const PALABRAS = /operador|expediente|\bpozos?\b|券|欠片|覚醒/i;
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1440, 900, false]];
const firma = (p) => p.evaluate((u) => JSON.stringify(window.__fakeDb().entradas.filter((e) => e.usuario === u).map((e) => [e.id, e.estado, e.nota, e.progreso, e.anio, e.mes])), ERIC);

for (const [w, h, movil] of ANCHOS) {
  console.log(`\n${w}`);
  const t = await abre({ db: base(), w, h, movil, ls: LS, fecha: HOY25 }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(2500);
  const antes = await firma(p);
  ok(!(await p.$("dialog[open]")), "al entrar no salta la ventana de la votación ni la del ranking");
  ok(!(await p.$("#hoy-misiones")) && !(await p.$("[data-adviento], [data-adviento-ir]")), "Hoy, sin misiones ni botón propio del adviento");
  ok((await exclama(p)).join() === "#/gacha", "una sola exclamación, en Gacha", (await exclama(p)).join());
  for (const [r, sel] of [["#/hoy", ".hoy"], ["#/archivo", "#coleccion .carta"], ["#/gacha", "[data-recoge]"], ["#/operadores", ".op-tarjeta"], ["#/perfil/logros", ".p-logros"]]) {
    await ve(p, r, sel);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${r}: sin scroll horizontal`);
    const mal = await p.evaluate((re) => { const x = new RegExp(re, "i"); return [...document.querySelectorAll("body *")].filter((n) => !n.closest("script, style") && n.checkVisibility?.() && [...n.childNodes].some((c) => c.nodeType === 3 && x.test(c.data))).map((n) => n.textContent.trim().slice(0, 60)); }, PALABRAS.source);
    ok(!mal.length, `${r}: sin «operador», «expediente», «pozo», 券 ni 欠片`, mal.slice(0, 3).join(" | "));
  }
  await ve(p, "#/archivo", "#coleccion .carta");
  ok(!(await p.$(".hud-cifras, .cifra")), "el Archivo, sin las cifras del Perfil");
  await ve(p, "#/perfil/cifras", ".id-cifras");
  ok(/Vistos.*Episodios.*Horas.*Nota media/s.test(await p.$eval(".id-cifras", (x) => x.textContent)), "que siguen en el Perfil");
  await ve(p, "#/operadores", ".op-tarjeta", 900);
  ok(!(await p.$(".ops-sem, [data-ir='.ops-sem']")) && !(await p.evaluate(() => window.__peticiones.some((x) => /kiroku_semana\b/.test(x)))), "Gente, sin el ranking de la semana (ni se pide)");
  ok(await p.evaluate(() => /Invita a un amigo/.test(document.querySelector(".ops-inv")?.textContent || "")) && await p.evaluate(() => /Anime de la temporada/.test(document.querySelector(".ops-voto")?.textContent || "")), "invitar y la votación siguen en Gente");
  // Gacha: el título, los tickets con su palabra y las misiones plegadas
  await ve(p, "#/gacha", "[data-recoge]");
  ok(await p.$eval(".vista-tit span", (x) => x.textContent) === "Gacha", "el título de la página es «Gacha»");
  ok(await p.evaluate(() => /64\s*fragmentos/.test(document.querySelector(".gch-frag").textContent) && /tickets/.test(document.querySelector(".gch-tk summary").textContent)), "«64 fragmentos» y «tickets», escritos");
  ok(await p.evaluate(() => { const d = document.querySelector("#gch-conseguir"); return !d.open && d.querySelectorAll(".ms-lista li").length === 3; }), "las tres misiones, plegadas en «Conseguir tickets»");
  await p.focus("#gch-conseguir summary"); await p.keyboard.press("Enter"); await espera(200);
  ok(await p.$eval("#gch-conseguir", (d) => d.open), "se abre con el teclado");
  await p.screenshot({ path: `${S}/fase1-gacha-${w}.png` });
  // Recoger todo, con el teclado: calendario, regalo del 25 y Recuerdo
  ok(/2 cartas · 1 ticket/.test(await p.$eval("[data-recoge]", (x) => x.textContent)), "el botón dice lo que da", await p.$eval("[data-recoge]", (x) => x.textContent.replace(/\s+/g, " ")));
  const r = await p.$eval("[data-recoge]", (b) => { b.scrollIntoView({ block: "center" }); const q = b.getBoundingClientRect(); return [q.width, q.height]; });
  ok(r[0] >= 44 && r[1] >= 44, "y mide 44 px o más", r.map(Math.round).join("×"));
  await p.focus("#gch-conseguir summary"); await p.focus("[data-recoge]"); await p.keyboard.press("Shift"); await espera(100);
  ok(await p.$eval("[data-recoge]", (b) => { const s = getComputedStyle(b); return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || s.boxShadow !== "none"; }), "el foco se ve");
  await guardaAvisos(p);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelectorAll("#revelada [data-enfoca]").length === 2, { timeout: 9000 }).catch(() => {});
  await p.waitForFunction(() => window.__avisos.some((x) => /Recogido/.test(x)), { timeout: 9000 }).catch(() => {});
  const g = await gacha(p), av = (await p.evaluate(() => window.__avisos)).filter((x) => !/Logro/.test(x));
  ok(g.n === 2 && g.brillan >= 1 && g.g.adviento.join() === "2026-12-25" && g.g.calendario === 1 && g.g.diaria === "2026-12-25", "recoge el calendario, el regalo y el Recuerdo", JSON.stringify([g.n, g.brillan, g.g.adviento, g.g.calendario, g.g.diaria]));
  ok(g.g.gastados === 3 && g.g.fragmentos === 64, "sin gastar tickets ni fragmentos");
  ok(av.length === 1 && /Recogido: 2 cartas y 1 ticket\./.test(av[0]) && /es brillante/.test(av[0]), "un solo aviso, con el total", av.join(" || "));
  ok(await p.evaluate(() => { const a = document.querySelector("#altar").getBoundingClientRect(), l = [...document.querySelectorAll("#revelada .gc-hueco")].map((x) => x.getBoundingClientRect()); return Math.abs((Math.min(...l.map((r) => r.left)) + Math.max(...l.map((r) => r.right))) / 2 - (a.left + a.right) / 2) < 4; }), "las cartas, centradas en el altar");
  ok(!(await exclama(p)).length && !(await p.$("[data-recoge]")), "ya no queda nada: ni botón ni exclamación");
  await p.screenshot({ path: `${S}/fase1-recogido-${w}.png` });
  ok(await firma(p) === antes, "tus títulos, notas y estados, intactos");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// Desde Hoy, un día normal: casilla de 2 tickets + calendario + Recuerdo. 4 días de racha
{ console.log("\nDesde Hoy, el 26");
  const t = await abre({ db: base({ adviento: ["2026-12-20", "2026-12-21", "2026-12-25"], adviento_tickets: 4, calendario: 6, cal_dia: "2026-12-25", diaria: "2026-12-25", racha: 3 }), w: 390, h: 844, movil: true, ls: LS, fecha: HOY26 }), { p } = t;
  await p.waitForSelector("[data-recoge-ir]"); await espera(600); await guardaAvisos(p);
  await p.evaluate(() => document.querySelector("[data-recoge-ir]").click());
  await p.waitForFunction(() => window.__avisos.some((x) => /Recogido/.test(x)), { timeout: 12000 }).catch(() => {});
  const g = await gacha(p), av = (await p.evaluate(() => window.__avisos)).filter((x) => !/Logro/.test(x));
  ok(/#\/gacha/.test(await p.evaluate(() => location.hash)), "el botón de Hoy lleva al Gacha y lo recoge");
  ok(g.n === 1 && g.g.adviento_tickets === 6 && g.g.calendario === 7 && g.g.fragmentos === 74 && g.g.racha === 4, "casilla, séptimo día (5 tickets y 10 fragmentos) y Recuerdo", JSON.stringify(g));
  ok(av.length === 1 && /1 carta, 7 tickets y 10 fragmentos/.test(av[0]) && /4 días seguidos/.test(av[0]), "un aviso con todo", av.join(" || "));
  await t.cierra();
}
// La red se cae a mitad: dice qué se recogió y qué no; a la siguiente, solo lo que falta
{ console.log("\nCon fallos");
  const t = await abre({ db: base({ adviento: ["2026-12-25"] }), w: 390, h: 844, movil: true, ls: LS, fecha: HOY26 }), { p } = t;
  await p.waitForSelector(".hoy"); await ve(p, "#/gacha", "[data-recoge]"); await guardaAvisos(p);
  await p.evaluate(() => { const r = setInterval(() => { if (window.__peticiones.some((x) => /kiroku_calendario/.test(x))) { window.__fallaRed = true; clearInterval(r); } }, 2); document.querySelector("[data-recoge]").click(); });
  await p.waitForFunction(() => window.__avisos.some((x) => /Recogido/.test(x)), { timeout: 12000 }).catch(() => {});
  let av = await p.evaluate(() => window.__avisos), g = await gacha(p);
  ok(av.some((x) => /Recogido: 1 ticket\./.test(x) && /No se pudo recoger el adviento y el Recuerdo del día/.test(x)), "dice lo recogido y lo que no", av.join(" || "));
  ok(g.g.calendario === 1 && g.g.adviento.length === 1 && !g.g.diaria, "y es verdad");
  await p.evaluate(() => { window.__fallaRed = false; window.__avisos = []; }); await p.waitForFunction(() => document.querySelector("[data-recoge]")?.disabled === false, { timeout: 5000 }).catch(() => {});
  ok(/1 carta · 2 tickets/.test(await p.$eval("[data-recoge]", (x) => x.textContent)), "el botón se queda con lo que falta");
  await p.evaluate(() => document.querySelector("[data-recoge]").click());
  await p.waitForFunction(() => window.__avisos.some((x) => /Recogido/.test(x)), { timeout: 12000 }).catch(() => {});
  g = await gacha(p); ok(g.g.calendario === 1 && g.g.adviento.length === 2 && g.g.adviento_tickets === 2 && g.g.diaria && g.n === 1, "y la segunda vez no repite nada", JSON.stringify(g.g));
  await t.cierra();
}
{ const t = await abre({ db: base({ adviento: ["2026-12-25"] }), w: 390, h: 844, movil: true, ls: LS, fecha: HOY26 }), { p } = t;
  await p.waitForSelector(".hoy"); await ve(p, "#/gacha", "[data-recoge]");
  await p.evaluate(() => { window.__fallaRed = true; document.querySelector("[data-recoge]").click(); });
  await p.waitForSelector(".altar-fallo", { timeout: 9000 }).catch(() => {}); await espera(600);
  ok(/No se pudo recoger lo de hoy/.test(await p.evaluate(() => document.querySelector(".altar-fallo")?.textContent || "")), "sin red desde el principio: lo dice en el altar");
  await p.evaluate(() => { window.__fallaRed = false; document.querySelector("[data-fallo]").click(); }); await espera(900);
  if (await p.$('[data-fallo="otra"]')) await p.click('[data-fallo="otra"]');
  await p.waitForFunction((u) => window.__fakeDb().gacha.find((x) => x.usuario === u).diaria, { timeout: 9000 }, ERIC).catch(() => {});
  const g = await gacha(p); ok(g.n === 1 && g.g.calendario === 1 && g.g.adviento.length === 2, "y «Reintentar» lo recoge todo", JSON.stringify(g.g));
  ok(!t.errores.length, "sin errores", t.errores.join(" | ")); await t.cierra();
}

// Logros
{ console.log("\nLogros");
  const RET = ["blanda", "dura", "paleta", "soltar", "monte"], NUEVOS = ["estaci", "saldar", "partes", "detodo"];
  const d = base(); d.logros = [{ usuario: ERIC, logro: "blanda", creado: "2026-12-01T00:00:00Z" }, { usuario: ERIC, logro: "dura", creado: "2026-12-01T00:00:00Z" }];
  // «monte» le salía como conseguido y no llegó a guardarse
  const t = await abre({ db: d, w: 390, h: 844, movil: true, ls: { ...LS, [`kiroku:logros:${ERIC}`]: JSON.stringify(["blanda", "dura", "monte"]) }, fecha: HOY26 }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1500);
  const r = await p.evaluate(async (RET, NUEVOS) => {
    const S = await import("/js/stats.js"), A = await import("/js/almacen.js");
    const l = A.propias(), sin = S.calcula(l, { logros: new Set() }), con = S.calcula(l, { logros: new Set(["blanda", "dura"]) });
    const e = (x) => ({ uid: Math.random() + "", tipo: "anime", estado: "visto", nota: null, comentario: "", progreso: 1, generos: [], creado: 0, anio: null, mes: null, ...x, media: { episodes: 1, genres: [], ...x.media } });
    const de = (lista, id) => { const y = S.calcula(lista).logros.find((k) => k.id === id); return `${y.actual}/${y.objetivo}`; };
    const cinco = (f) => Array.from({ length: 5 }, (_, i) => e(f(i))), junio = Date.parse("2026-06-10T12:00:00Z");
    return { n: S.LOGROS.length, ids: new Set([...S.LOGROS, ...S.RETIRADOS].map((k) => k.id)).size, activos: S.LOGROS.map((k) => k.id), sinRet: sin.logros.filter((k) => RET.includes(k.id)).length,
      conRet: con.logros.filter((k) => RET.includes(k.id) && k.hecho).map((k) => k.id), xp: con.op.xp - sin.op.xp,
      est: [de(["WINTER", "SPRING", "SUMMER", "FALL"].flatMap((s) => cinco(() => ({ media: { season: s } }))), "estaci"), de(Array.from({ length: 20 }, () => e({ media: { season: "FALL" } })), "estaci"), de(cinco(() => ({ estado: "pendiente", media: { season: "FALL" } })), "estaci")],
      todo: [de([e({}), e({ tipo: "manga" }), e({ tipo: "peli" })], "detodo"), de([e({}), e({ tipo: "manga", estado: "pendiente" })], "detodo")],
      partes: [de(cinco(() => ({ apartados: { historia: 8 } })), "partes"), de(cinco(() => ({ apartados: null })), "partes")],
      // apuntados el 10 de junio: terminados en julio cuentan; en junio o sin mes, no; pendientes, tampoco
      sald: [de(cinco(() => ({ creado: junio, anio: 2026, mes: 7 })), "saldar"), de(cinco(() => ({ creado: junio, anio: 2026, mes: 6 })), "saldar"), de(cinco(() => ({ creado: junio, anio: null })), "saldar"), de(cinco(() => ({ creado: junio, anio: 2026, mes: 7, estado: "pendiente" })), "saldar")],
      guardados: window.__fakeDb().logros.map((x) => x.logro) };
  }, RET, NUEVOS);
  ok(r.n === 66 && r.ids === 71 && NUEVOS.every((x) => r.activos.includes(x)) && !RET.some((x) => r.activos.includes(x)), "66 logros: cinco retirados y cuatro nuevos", `${r.n} ${r.ids}`);
  ok(r.sinRet === 0, "a quien no los tenía, los retirados no le salen");
  ok(r.conRet.join() === "blanda,dura" && r.xp === 200, "quien los tenía los conserva, con su experiencia", `${r.conRet} ${r.xp}`);
  ok(r.est.join() === "20/20,5/20,0/20", "Cuatro estaciones: 5 de cada una, terminados", r.est.join());
  ok(r.todo.join() === "3/3,1/3", "De todo un poco", r.todo.join());
  ok(r.partes.join() === "5/5,0/5", "Por partes", r.partes.join());
  ok(r.sald.join() === "5/5,0/5,0/5,0/5", "Cuenta pendiente", r.sald.join());
  ok(r.guardados.includes("monte"), "el retirado que faltaba por guardar se guarda", r.guardados.join());
  await ve(p, "#/perfil/logros", ".p-logros");
  const v = await p.evaluate(() => ({ hechos: [...document.querySelectorAll(".logros-hechos b")].filter((x) => x.checkVisibility()).map((x) => x.textContent), faltan: [...document.querySelectorAll(".logros:not(.logros-hechos) b")].map((x) => x.textContent), n: document.querySelectorAll(".logros-hechos .logro").length }));
  ok(["Mano blanda", "Mano dura", "Montaña de pendientes"].every((x) => v.hechos.includes(x)) && v.hechos.length === v.n, "en el móvil, los conseguidos llevan su nombre escrito", `${v.hechos.length} de ${v.n}`);
  await p.screenshot({ path: `${S}/fase1-logros.png`, fullPage: true });
  await ve(p, "#/operadores", ".op-tarjeta", 900);
  const gente = await p.evaluate(() => +[...document.querySelectorAll(".soy-yo dt")].find((x) => x.textContent === "Logros").nextElementSibling.textContent);
  ok(gente === v.n, "Gente y el Perfil dicen los mismos", `${gente} / ${v.n}`);
  ok(!t.errores.length, "sin errores", t.errores.join(" | ")); await t.cierra();
}
fin();
