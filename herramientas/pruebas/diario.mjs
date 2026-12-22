// 1.0 (C): el diario con fechas en el Perfil. Mapa de calor del último año,
// cifras y rachas, «tu hora» (solo en el tuyo), el detalle de un día, que un +1
// se apunte hoy, el de otro sin la hora y, sin la migración, que no salga.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";

// Filas del diario: `dias` días hacia atrás desde hoy, a las 22:00
function siembra(db, usuario, dias) {
  const mias = db.entradas.filter((e) => e.usuario === usuario && e.media_id);
  db.visionados = db.visionados || [];
  dias.forEach((d, i) => {
    const e = mias[i % mias.length], cuando = new Date(); cuando.setDate(cuando.getDate() - d); cuando.setHours(22, 0, 0, 0);
    db.visionados.push({ id: db.visionados.length + 1, usuario, media_id: e.media_id, manga: e.tipo === "manga", desde: i % 5, hasta: i % 5 + 1 + (i % 3), termina: i % 7 === 0, cuando: cuando.toISOString() });
  });
}
// Las de hace 1 a 40 días casi seguidas y unas sueltas de hace meses
const DIAS = [...Array.from({ length: 40 }, (_, i) => i + 1).filter((d) => d % 4), 100, 101, 150, 200, 300];

// Las cuentas, sin navegador
{
  const t = await abre({ db: dbBase(5) }), { p } = t; await p.waitForSelector(".hoy");
  const r = await p.evaluate(async () => {
    const D = await import("/js/diario.js");
    const hoy = new Date(2026, 11, 18); // jueves
    const f = (dia, n = 1, mas = {}) => ({ dia, media_id: 1, manga: false, desde: 0, hasta: n, termina: false, ...mas });
    const a = D.calcula([f("2026-12-15"), f("2026-12-08", 3), f("2026-12-01"), f("2026-11-10"), f("2026-11-03")], hoy);
    const b = D.calcula([f("2026-12-08"), f("2026-12-01")], hoy); // esta semana aún sin nada: la racha sigue
    const c = D.calcula([f("2026-11-24")], hoy);
    const d = D.calcula([f("2026-12-17", 0, { termina: true }), f("2026-12-17", 2, { manga: true })], hoy);
    const hora = D.tuHora(Array.from({ length: 12 }, (_, i) => ({ ...f(`2026-12-${String(i % 6 + 1).padStart(2, "0")}`), cuando: new Date(2026, 11, 6 + 7 * (i % 2), 22, 30).toISOString() })));
    return { a: [a.racha, a.mejor, a.dias, a.eps], b: b.racha, c: c.racha, d: [d.porDia.get("2026-12-17").n, d.caps, d.eps], hora, poca: D.tuHora([f("2026-12-01", 1, { cuando: new Date().toISOString() })]) };
  });
  ok(r.a.join() === "3,3,5,7", "racha de 3 semanas, mejor 3, 5 días y 7 episodios", JSON.stringify(r.a));
  ok(r.b === 2, "la racha sigue viva mientras no acaba la semana", r.b);
  ok(r.c === 0, "sin nada la semana pasada, racha 0", r.c);
  ok(r.d.join() === "3,2,0", "terminar sin sumar cuenta 1; el manga, en capítulos", JSON.stringify(r.d));
  ok(r.hora === "los domingos por la noche", "«tu hora»", r.hora);
  ok(r.poca === null, "con poco, «tu hora» no dice nada");
  await t.cierra();
}

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(40);
  siembra(db, ERIC, DIAS); siembra(db, KAI, [2, 3, 9]);
  const v = db.entradas.find((e) => e.usuario === ERIC && e.tipo === "anime" && e.media_id && e.estado === "viendo")
    || db.entradas.find((e) => e.usuario === ERIC && e.tipo === "anime" && e.media_id);
  v.estado = "viendo"; v.progreso = 2; v.media = { ...v.media, episodes: 12 };
  const t = await abre({ db, w, h, movil }), { p } = t; await p.waitForSelector(".hoy"); await espera(400);
  await p.evaluate(() => { location.hash = "#/perfil/cifras"; });
  await p.waitForSelector(".p-diario:not([hidden]) .dr-celdas", { timeout: 8000 }).catch(() => {});
  const m = await p.evaluate(() => {
    const n = document.querySelector(".p-diario");
    return { visible: n && !n.hidden, celdas: n?.querySelectorAll(".dr-c:not(.dr-ley .dr-c)").length, con: n?.querySelectorAll("button.dr-c").length,
      tit: n?.querySelector(".p-tit span")?.textContent, hora: n?.querySelector(".dr-hora")?.textContent || "", cifras: [...(n?.querySelectorAll(".dr-cifras dd") || [])].map((x) => x.textContent) };
  });
  ok(m.visible && m.tit === "Tu diario", `${w}: sale «Tu diario» en el Perfil`);
  ok(m.celdas >= 52 * 7 + 1 && m.celdas <= 53 * 7, `${w}: un año de cuadrados`, m.celdas);
  ok(m.con === new Set(DIAS).size, `${w}: un cuadrado con color por día con algo`, `${m.con} de ${new Set(DIAS).size}`);
  ok(/Ves más .+ por la noche/.test(m.hora), `${w}: «tu hora»`, m.hora);
  ok(m.cifras[0] === String(new Set(DIAS).size), `${w}: los días, en las cifras`, m.cifras.join("|"));
  if (movil) {
    const sc = await p.evaluate(() => { const s = document.querySelector(".dr-scroll"); return { fin: s.scrollWidth - s.clientWidth - s.scrollLeft, ancho: s.scrollWidth > s.clientWidth }; });
    ok(sc.ancho && sc.fin < 2, `${w}: el mapa se desplaza y empieza en lo último`, JSON.stringify(sc));
  }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  await p.evaluate(() => document.querySelector(".p-diario").scrollIntoView({ block: "center" })); await espera(300);
  // Tocar un día: lo de ese día
  await p.evaluate(() => [...document.querySelectorAll("button.dr-c")].at(-1).click()); await espera(300);
  const d = await p.evaluate(() => { const c = document.querySelector(".dr-dia"); return { ve: !c.hidden, h: c.querySelector("h3")?.textContent, n: c.querySelectorAll(".dr-t").length, txt: c.textContent }; });
  ok(d.ve && d.n >= 1 && /de (diciembre|noviembre|enero)/.test(d.h) && /ep\.|cap\.|terminado|vista/.test(d.txt), `${w}: al tocar un día, lo que viste`, JSON.stringify(d).slice(0, 160));
  await p.screenshot({ path: `${S}/diario-${w}.png` });
  // Su título abre la ficha
  await p.evaluate(() => document.querySelector(".dr-dia .dr-t").click()); await espera(800);
  ok(await p.evaluate(() => !!document.querySelector(".ficha, #ficha:not([hidden]), .fi-reg, .reg")), `${w}: el título abre la ficha`);
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(400);
  // Un +1 se apunta hoy
  await p.evaluate(async (id) => { const P = await import("/js/progreso.js"), A = await import("/js/almacen.js"); A.actualiza(id, P.cambiosProgreso(A.entrada(id), 3).cambios); await A.vacia(); }, v.id); await espera(900);
  const fila = await p.evaluate((mid) => window.__fakeDb().visionados.filter((x) => x.media_id === mid).at(-1), v.media_id);
  ok(fila && fila.desde === 2 && fila.hasta === 3, `${w}: el +1 queda apuntado (2 → 3)`, JSON.stringify(fila));
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(400);
  await p.evaluate(() => { location.hash = "#/perfil/cifras"; }); await espera(1200);
  ok(await p.evaluate(() => { const c = document.querySelector(".dr-c.dr-hoy"); return c?.tagName === "BUTTON" && /n[1-4]/.test(c.className); }), `${w}: y el cuadrado de hoy se pinta`);
  // El de otro: sin «tu hora»
  await p.evaluate(() => { location.hash = "#/@kai/perfil"; });
  await p.waitForFunction(() => document.querySelector(".p-diario:not([hidden]) .p-tit span")?.textContent === "Su diario", { timeout: 8000 }).catch(() => {});
  const k = await p.evaluate(() => ({ tit: document.querySelector(".p-diario .p-tit span")?.textContent, hora: !!document.querySelector(".p-diario .dr-hora"), con: document.querySelectorAll(".p-diario button.dr-c").length }));
  ok(k.tit === "Su diario" && !k.hora && k.con === 3, `${w}: el de otro, sin la hora`, JSON.stringify(k));
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// Sin la migración no sale; sin nada apuntado, la explicación
{
  const t = await abre({ db: dbBase(10), ls: { "fake-sindiario": "1" } }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/perfil/cifras"; }); await espera(1500);
  ok(await p.evaluate(() => document.querySelector(".p-diario")?.hidden === true && !!document.querySelector(".p-logros")), "sin la migración, el diario no sale y el Perfil sigue");
  ok(!t.errores.length, "sin errores (sin la migración)", t.errores.join("|")); await t.cierra();
}
{
  const t = await abre({ db: dbBase(10) }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/perfil/cifras"; }); await espera(1500);
  ok(await p.evaluate(() => /Desde la 1\.0/.test(document.querySelector(".p-diario:not([hidden]) .dr-vacio")?.textContent || "")), "vacío: explica que empieza ahora");
  await t.cierra();
}
fin();
