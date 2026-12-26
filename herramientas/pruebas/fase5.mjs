// Fase 5 (25-12): la entrada (qué es KIROKU, capturas de verdad y «Probar sin
// cuenta»), la demo al día aunque pasen los meses, y los contadores a cero.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO } from "./lib.mjs";
import { mide } from "./mide.mjs";
const S = process.env.S || "/tmp", J = JSON.stringify;
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1024, 768, false], [1440, 900, false], [1440, 720, false]];
const mira = async (p, que, dedo) => { const m = await p.evaluate(mide); ok(m.ancho <= 0, `${que}: sin scroll horizontal`, m.ancho); ok(!m.poco.length, `${que}: contraste`, m.poco.slice(0, 4).join(" | ")); if (dedo) ok(!m.chico.length, `${que}: 44 × 44`, m.chico.slice(0, 5).join(" | ")); };
const ve = async (p, r, sel) => { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(700); };
// Un 0 suelto en un chip, una pestaña o una cuenta (no «0/12» ni «0 %»)
const ceros = (p) => p.evaluate(() => [...document.querySelectorAll("#vista :is(small, em, dd, b)")].filter((x) => x.textContent.trim() === "0" && x.checkVisibility() && !x.closest(".gch-cuenta, .comparar, .p-notas, .id-nv, .id-rango")).map((x) => x.parentElement.innerText.replace(/\s+/g, " ")));

// ── 1. La entrada
for (const [w, h, movil] of ANCHOS) {
  console.log(`\nEntrada ${w}×${h}`);
  const t = await abre({ db: dbBase(3), ses: null, w, h, movil }), { p } = t;
  await p.waitForSelector(".ac-visita"); await espera(1600);
  const x = await p.evaluate(() => { const c = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { arriba: r.top, abajo: r.bottom, izq: r.left, der: r.right, area: r.width * r.height }; };
    const ac = document.querySelector("#acceso"), v = document.querySelector(".ac-visita"), r = v.getBoundingClientRect();
    return { h1: document.querySelector("h1").textContent, vis: c(".ac-visita"), prov: [...document.querySelectorAll("[data-prov]")].map((b) => [b.getAttribute("aria-label"), b.getBoundingClientRect().bottom]), area: c(".ac-btn").area, ancho: ac.scrollWidth - ac.clientWidth,
      libre: v.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), imgs: [...document.querySelectorAll(".ac-ver img")].map((i) => i.naturalWidth), caen: [...document.querySelectorAll(".ac-decir > *")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length,
      titulo: c("h1"), carta: Math.max(...[...document.querySelectorAll(".ac-carta")].map((e) => e.getBoundingClientRect().right)) }; });
  ok(x.h1 === "Puntúa tu anime y colecciona cartas", "la frase", x.h1);
  ok(x.imgs.length === 4 && x.imgs.every(Boolean), "la captura del Archivo y las tres cartas", J(x.imgs));
  ok(x.vis.abajo <= h && x.libre && x.prov.every(([, b]) => b <= h), "«Probar sin cuenta», Discord y Google, a la vista sin bajar", J([x.vis.abajo, x.prov]));
  ok(x.vis.area > x.area && x.vis.arriba < x.prov[0][1] - 40, "probar sin cuenta es lo primero y lo más grande");
  ok(x.ancho <= 0 && !x.caen && x.carta <= w + 1, "nada se sale de lado", J([x.ancho, x.caen, x.carta]));
  await mira(p, "Entrada", w < 1024);
  // Con el teclado: lo primero, probar; y se ve dónde estás
  const orden = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press("Tab"); orden.push(await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return [e.className.split(" ")[0] || e.textContent, s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2]; })); if (!i) await p.screenshot({ path: `${S}/f5-entrada-${w}x${h}.png` }); }
  ok(orden[0][0] === "ac-visita" && orden[1][0] === "ac-btn" && orden.every(([, v]) => v), "teclado: orden y foco a la vista", J(orden));
  if (w === 390 || w === 1440 && h === 900) {
    await p.evaluate(() => document.querySelectorAll(".ac-ver img").forEach((i) => i.dispatchEvent(new Event("error")))); await espera(200);
    ok(await p.evaluate(() => !document.querySelector(".ac-ver") && document.querySelector(".ac-visita").checkVisibility() && document.querySelector("#acceso").scrollWidth <= innerWidth), "sin capturas (no cargan), sigue entera");
    await p.screenshot({ path: `${S}/f5-entrada-sin-${w}.png` });
    const a = await p.evaluate(async () => { const m = await import("/js/acceso.js"); m.pantallaEntrada("Has cancelado el permiso."); return { ya: !!document.querySelector(".ac-visita"), aviso: document.querySelector('.ac-error[role="alert"]')?.textContent }; });
    ok(a.ya && /cancelado/.test(a.aviso), "sale al momento, sin esperar a Supabase, y el error se lee", J(a));
    await espera(900); await mira(p, "Entrada con error", w < 1024);
  }
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}
{ // Sin animaciones, las cartas están ya puestas
  const t = await abre({ db: dbBase(3), ses: null, ls: { "kiroku:animaciones": "nunca" } }), { p } = t;
  await p.waitForSelector(".ac-carta"); const quieta = await p.evaluate(() => document.querySelector(".ac-portada").classList.contains("quieta"));
  ok(quieta === await p.evaluate(async () => (await import("/js/ui.js")).reducido()), "respeta «sin animaciones»", quieta);
  await t.cierra(); }

// ── 2. La demo: hoy, dentro de cuatro meses y dentro de año y medio
for (const fecha of ["2026-12-26T12:00:00+01:00", "2027-04-20T12:00:00+02:00", "2028-06-15T12:00:00+02:00"]) {
  console.log(`\nDemo el ${fecha.slice(0, 10)}`);
  const t = await abre({ ruta: "/visita/#/operadores", ses: null, fecha, w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".feed li", { timeout: 20000 }); await espera(800);
  const d = await p.evaluate(({ KAI, MIO }) => { const db = window.__fakeDb(), h = new Date(), dias = (x) => (Date.now() - Date.parse(x)) / 864e5, mes = h.getFullYear() * 12 + h.getMonth();
    const de = (u) => db.entradas.filter((e) => e.usuario === u), mia = de("11111111-1111-4111-8111-111111111111"), clave = (e) => e.anio * 12 + e.mes - 1;
    return { feed: [...document.querySelectorAll(".feed li small")].map((x) => x.textContent), quien: new Set([...document.querySelectorAll(".feed-q a")].map((x) => x.textContent.trim().slice(-3))).size,
      amigos: [KAI, MIO].map((u) => de(u).filter((e) => dias(e.editado) <= 10 && dias(e.editado) >= 0).length), futuro: db.entradas.filter((e) => dias(e.editado) < 0 || (e.mes && clave(e) > mes)).length,
      mes: Math.max(...mia.filter((e) => e.mes).map(clave)) - mes, viendo: mia.filter((e) => e.estado === "viendo").map((e) => e.progreso), saga: mia.filter((e) => !("saga" in e.media)).length,
      raro: db.entradas.filter((e) => e.media.status === "NOT_YET_RELEASED" && e.estado !== "pendiente").length }; }, { KAI, MIO });
  ok(d.amigos.every((n) => n >= 5) && d.quien === 2, "los dos amigos, con cinco cosas o más en diez días", J(d.amigos));
  ok(d.mes === 0 && !d.futuro, "lo último tuyo es de este mes y nada del futuro", J([d.mes, d.futuro]));
  ok(d.viendo.length === 3 && d.viendo.every((x) => x > 0) && !d.raro, "lo que está en Viendo va empezado y nada sin estrenar sale visto", J(d.viendo));
  ok(!d.saga, "las sagas vienen puestas");
  ok(await p.evaluate(() => { const f = document.querySelector(".vis-franja"), o = document.querySelector('#menu [data-vis="otra"]'); return f.getBoundingClientRect().height <= 56 && !!o && f.querySelectorAll("button").length === 1; }), "el aviso de visita, en una línea; «Empezar de nuevo», en ⋮");
  await mira(p, "Demo, Gente", true);
  if (fecha.startsWith("2026")) {
    ok(/Aún no ha votado nadie/.test(await p.evaluate(() => document.querySelector(".vo-cuenta")?.textContent || "")), "la votación invita en vez de decir 0 votos");
    const antes = Date.now(); await ve(p, "#/temporada", "#vista"); // Las cartas, no solo el título de la fila (el 25-12 el título salía y las cartas no llegaban)
    await p.waitForFunction(() => document.querySelectorAll("#vista .fpo-p [data-cn]").length, { timeout: 8000 }).catch(() => {});
    ok(await p.evaluate(() => document.querySelectorAll("#vista .fpo-p [data-cn]").length) >= 3, "«Siguientes temporadas» trae sus cartas");
    ok(Date.now() - antes < 3500, "«Siguientes temporadas» sale enseguida", Date.now() - antes + " ms");
    for (const v of ["archivo", "tier", "perfil", "gacha", "@kai/archivo", "@kai/gacha"]) { await ve(p, "#/" + v, "#vista > *"); const c = await ceros(p); ok(!c.length, `sin ceros: ${v}`, c.join(" | ")); }
  }
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// ── 3. Una cuenta recién creada
for (const [w, h, movil] of ANCHOS.slice(0, 5)) {
  console.log(`\nCuenta nueva ${w}×${h}`);
  const db = dbBase(3); db.entradas = db.entradas.filter((e) => e.usuario !== ERIC);
  const t = await abre({ db, w, h, movil }), { p } = t; await espera(1200);
  for (const v of ["archivo", "tier", "perfil", "gacha", "operadores"]) { await ve(p, "#/" + v, "#vista > *"); const c = await ceros(p); ok(!c.length, `sin ceros: ${v}`, c.join(" | ")); }
  await ve(p, "#/perfil", ".id-nada"); await mira(p, "Perfil vacío", w < 1024);
  await p.screenshot({ path: `${S}/f5-perfil-${w}.png` });
  await p.evaluate(() => document.querySelector(".id-nada [data-arranque-rapido]").focus()); await p.keyboard.press("Enter"); await espera(900);
  ok(await p.evaluate(() => !!document.querySelector("dialog[open]")), "«Marcar lo que ya he visto» abre el arranque rápido, con el teclado");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// ── 4. Con cosas, los números siguen
{ const t = await abre({ db: dbBase(60) }), { p } = t; await espera(1000); await ve(p, "#/archivo", "[data-f='estado']");
  const n = await p.evaluate(() => { const c = document.querySelector("[data-f='estado'][data-v='visto'] small"); return +c?.textContent; });
  ok(n > 0, "«Visto» sigue con su número", n);
  await ve(p, "#/perfil", ".id-cifras"); ok(!(await p.$(".id-nada")), "y el Perfil con sus cifras");
  await t.cierra(); }

// ── 5. El arranque (26-12): cada dato a la vista (en el móvil, los puntos los echaban fuera) y con su color
for (const w of [390, 300]) { const t = await abre({ db: dbBase(20), w, h: 800, movil: true }), { p } = t;
  await p.evaluateOnNewDocument(() => { sessionStorage.removeItem("kiroku:arrancado"); const q = setTimeout; window.setTimeout = (f, ms, ...a) => q(f, ms === 450 ? 9000 : ms, ...a); });
  await p.reload(); await p.waitForFunction(() => document.querySelectorAll(".ar-lineas p").length === 6, { timeout: 20000 }).catch(() => {}); await espera(400);
  const d = await p.evaluate(() => ({ b: [...document.querySelectorAll(".ar-lineas p b")].filter((b) => b.textContent).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, r.left >= 0 && r.right <= innerWidth && r.width > 0, getComputedStyle(b).color]; }), pie: document.querySelector(".ar-pie")?.textContent }));
  ok(d.b.length === 5 && d.b.every((x) => x[1]) && new Set(d.b.map((x) => x[2])).size === 5 && d.pie === "Toca para entrar", `${w}: el arranque enseña sus cinco datos, cada uno de un color`, J(d));
  await p.click("#arranque"); await espera(700); ok(!(await p.$("#arranque")), `${w}: se salta con un toque`);
  await t.cierra(); }
fin();
