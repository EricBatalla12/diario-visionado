// 1.0 (V, M y Z): la presentación de la 1.0 con el regalo de la beta (10 tickets)
// y la insignia «Fundador». Las reglas de la base de datos, en pg_obsequios.sql;
// aquí, con la imitación (lib.mjs la apaga con "fake-sinobsequios": aquí se enciende).
import { ok, fin, abre, dbBase, espera, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const base = (creado) => {
  const db = dbBase(20);
  Object.assign(db.perfiles.find((p) => p.id === ERIC), { creado, normas: "2026-11-02T10:00:00Z" });
  db.ranking_aviso = [{ usuario: ERIC, creado: "2026-11-02T10:00:00Z" }];
  return db;
};
// La nota de novedades sin ver (como quien entra hoy por primera vez desde la 1.0)
const ls = (mas = {}) => ({ "fake-sinobsequios": "0", [`kiroku:ranking-aviso:${ERIC}`]: "1", "kiroku:parche-visto": "2026-12-20", ...mas });
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso")].map((a) => a.textContent).join(" | "));
const extra = (p) => p.evaluate(() => window.__fakeDb().gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111")?.extra_tickets || 0);

// ── Cuenta de la beta: sale la presentación, una sola vez ──
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const tt = await abre({ db: base("2026-11-21T10:00:00Z"), w, h, movil, ls: ls(), fecha: "2026-12-22T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy");
  const hay = await p.waitForSelector("dialog.wrapped[open] .wp-portada", { timeout: 9000 }).then(() => true, () => false);
  ok(hay, `${w}: al entrar, la presentación de la 1.0`);
  if (!hay) { await p.screenshot({ path: `${S}/presentacion-mal-${w}.png` }); await tt.cierra(); continue; }
  let v = await p.evaluate(() => ({ t: document.querySelector(".wr-escena").textContent.replace(/\s+/g, " "), logo: document.querySelector(".wr-logo").textContent, barras: document.querySelectorAll(".wr-barras i").length,
    lab: document.querySelector("dialog.wrapped").getAttribute("aria-label") }));
  ok(/KIROKU sale de la beta/.test(v.t) && /1\.0/.test(v.t) && /@/.test(v.t) && /si algo falla, cuéntalo por Discord/.test(v.t), `${w}: la portada (1.0, el alias y el aviso de fallos)`, v.t);
  ok(v.barras === 6 && /1\.0/.test(v.logo) && v.lab === "KIROKU 1.0", `${w}: 6 pantallas`, JSON.stringify(v));
  ok(await extra(p) === 10, `${w}: los 10 tickets ya están cobrados`, String(await extra(p)));
  ok(!/se ha actualizado/.test(await avisos(p)), `${w}: sin el aviso de novedades (lo tapa la presentación)`, await avisos(p));
  await p.screenshot({ path: `${S}/presentacion-portada-${w}.png` });
  // Pasarlas con la flecha (el teclado) hasta el regalo
  const ids = [];
  for (let i = 0; i < 6; i++) { ids.push(await p.evaluate(() => document.querySelector(".wr-marco").dataset.pantalla)); await p.keyboard.press("ArrowRight"); await espera(250); }
  ok(ids.join(",") === "portada,archivo,fichas,gente,mas,regalo", `${w}: las pantallas, en orden`, ids.join(","));
  await espera(2200); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
  v = await p.evaluate(() => {
    const d = document.querySelector("dialog.wrapped"), r = d.querySelector(".p10-acc").getBoundingClientRect();
    return { t: d.querySelector(".wr-escena").textContent.replace(/\s+/g, " "), fu: !!d.querySelector(".p10-regalo .insignia-fu"), abajo: r.bottom, alto: innerHeight, ancho: document.documentElement.scrollWidth,
      sig: d.querySelector("[data-sig]").disabled };
  });
  ok(/Por estar en la beta/.test(v.t) && /10/.test(v.t) && /tickets para el Gacha/.test(v.t) && /Fundador/.test(v.t) && v.fu, `${w}: al final, el regalo: 10 tickets y la insignia`, v.t);
  ok(v.abajo <= v.alto && v.ancho <= w && v.sig, `${w}: los botones caben y es la última`, JSON.stringify(v));
  // Las pantallas de lo nuevo no se salen
  await p.keyboard.press("ArrowLeft"); await espera(300); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
  v = await p.evaluate(() => { const e = document.querySelector(".wr-escena"), l = e.querySelector(".p10-lista").getBoundingClientRect(), m = document.querySelector(".wr-marco").getBoundingClientRect(); return { l: [l.top, l.bottom, l.right], m: [m.top, m.bottom, m.right] }; });
  ok(v.l[1] <= v.m[1] + 1 && v.l[2] <= v.m[2] + 1, `${w}: la lista de «Explorar y Hoy» cabe en la pantalla`, JSON.stringify(v));
  await p.screenshot({ path: `${S}/presentacion-mas-${w}.png` });
  await p.keyboard.press("ArrowRight"); await espera(2000); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
  await p.screenshot({ path: `${S}/presentacion-regalo-${w}.png` });
  // «Ir al Gacha»: cierra y va; allí se ven los 10
  await p.evaluate(() => document.querySelector("[data-p10-gacha]").click());
  await p.waitForFunction(() => location.hash === "#/gacha" && !document.querySelector("dialog.wrapped[open]"), { timeout: 5000 }).catch(() => {});
  ok(await p.evaluate(() => location.hash === "#/gacha" && !document.querySelector("dialog.wrapped[open]")), `${w}: «Ir al Gacha» cierra y lleva al Gacha`);
  await espera(800);
  ok(await p.evaluate(() => /Votaciones y aniversarios\s*\+10/.test(document.body.textContent)), `${w}: en el Gacha, los 10 tickets`);
  // La insignia, en la cabecera y en el perfil
  ok(await p.evaluate(() => !!document.querySelector(".op-nombre .insignia-fu")), `${w}: «Fundador» en la cabecera`);
  await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".id-nombre", { timeout: 8000 }); await espera(400);
  ok(await p.evaluate(() => !!document.querySelector(".insignia-fu[title*='Fundador']")), `${w}: y en el perfil`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w, `${w}: la cabecera con la insignia no desborda`);
  // Recargar: no vuelve a salir ni suma más; la novedad ya está vista
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(300);
  await p.reload(); await p.waitForSelector(".hoy"); await espera(4000);
  ok(!(await p.$("dialog.wrapped[open]")) && await extra(p) === 10, `${w}: al recargar, ni presentación ni más tickets`);
  ok(!/se ha actualizado/.test(await avisos(p)), `${w}: ni el aviso de novedades (ya vista)`, await avisos(p));
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}

// ── En otro navegador, ya cobrado: nada ──
{
  const db = base("2026-11-21T10:00:00Z");
  db.obsequios = [{ usuario: ERIC, motivo: "beta", tickets: 10, creado: "2026-12-22T10:00:00Z", cobrado: "2026-12-22T10:00:00Z" }];
  const tt = await abre({ db, ls: ls(), fecha: "2026-12-22T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(4500);
  ok(!(await p.$("dialog.wrapped[open]")), "ya cobrado en otro navegador: sin presentación");
  ok(/se ha actualizado/.test(await avisos(p)), "y sale el aviso de novedades de siempre", await avisos(p));
  await tt.cierra();
}

// ── Cuenta de después de la 1.0: ni regalo ni insignia ──
{
  const tt = await abre({ db: base("2026-12-22T08:00:00+01:00"), ls: ls(), fecha: "2026-12-23T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(4500);
  ok(!(await p.$("dialog.wrapped[open]")) && await extra(p) === 0, "cuenta del 22-12: sin presentación ni tickets");
  ok(!(await p.$(".insignia-fu")), "ni insignia de Fundador");
  ok(await p.evaluate(() => !window.__fakeDb().obsequios?.length), "ni fila de regalo");
  await tt.cierra();
}

// ── Sin la migración: lo de siempre ──
{
  const tt = await abre({ db: base("2026-11-21T10:00:00Z"), ls: ls({ "fake-sinobsequios": "1" }), fecha: "2026-12-22T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(4500);
  ok(!(await p.$("dialog.wrapped[open]")) && /se ha actualizado/.test(await avisos(p)), "sin la migración: sin presentación y con el aviso de novedades", await avisos(p));
  ok(!!(await p.$(".op-nombre .insignia-fu")), "la insignia sale igual (es de la fecha de alta)");
  ok(!tt.errores.length, "sin errores", tt.errores.join("|"));
  await tt.cierra();
}

// ── Otro regalo que apunta el admin: un aviso corto ──
{
  const db = base("2026-11-21T10:00:00Z");
  db.obsequios = [{ usuario: ERIC, motivo: "beta", tickets: 10, creado: "2026-12-22T10:00:00Z", cobrado: "2026-12-22T10:00:00Z" },
    { usuario: ERIC, motivo: "disculpa-1", tickets: 3, creado: "2026-12-23T10:00:00Z", cobrado: null }];
  const tt = await abre({ db, ls: ls({ "kiroku:parche-visto": "1.0" }), fecha: "2026-12-23T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.waitForFunction(() => /Tienes un regalo: 3 tickets/.test([...document.querySelectorAll(".aviso")].map((a) => a.textContent).join()), { timeout: 8000 }).catch(() => {});
  ok(/Tienes un regalo: 3 tickets/.test(await avisos(p)) && !(await p.$("dialog.wrapped[open]")) && await extra(p) === 3, "otro regalo: aviso «Tienes un regalo: 3 tickets», sin presentación", await avisos(p));
  await tt.cierra();
}

// ── Una cuenta recién creada no la ve (ni en la visita sale nada: visita.mjs) ──
fin();
