// 1.0 (AB y AC): el anime de la temporada (votar en Gente, el podio al cerrar,
// las de antes, el aviso al entrar) y el aniversario de la cuenta (aviso con lo del
// año, 5 tickets una vez, insignia de los años). Las reglas de la base de datos,
// en pg_temporada.sql; aquí, con la imitación y la fecha fingida.
import { ok, fin, abre, dbBase, espera, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const OTOÑO = (titulo, id, estado = "visto", extra = {}) => ({ estado, media_id: id, titulo, media: { id, season: "FALL", seasonYear: 2026, title: { romaji: titulo }, coverImage: { large: `https://s4.anilist.co/file/x/${id}.jpg` } }, ...extra });
const base = ({ creado = "2026-11-01T10:00:00Z" } = {}) => {
  const db = dbBase(30);
  const yo = db.perfiles.find((p) => p.id === ERIC);
  Object.assign(yo, { creado, normas: "2026-11-02T10:00:00Z" });
  const mias = db.entradas.filter((x) => x.usuario === ERIC);
  Object.assign(mias[0], OTOÑO("Otoño Uno", 9001));
  Object.assign(mias[1], OTOÑO("Otoño Dos", 9002, "viendo"));
  Object.assign(mias[2], OTOÑO("Otoño Pendiente", 9003, "pendiente"));
  db.ranking_aviso = [{ usuario: ERIC, creado: "2026-11-02T10:00:00Z" }];
  return db;
};
const ls = { [`kiroku:ranking-aviso:${ERIC}`]: "1" };
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso")].map((a) => a.textContent).join(" | "));

// ── Votación abierta (20-12-2026: la del otoño, del 18 al 31) ──
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const tt = await abre({ votoAviso: true, db: base(), w, h, movil, ls, fecha: "2026-12-20T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.waitForSelector("dialog.vo-dlg[open]", { timeout: 8000 }).catch(() => {});
  let dv = await p.evaluate(() => { const d = document.querySelector("dialog.vo-dlg[open]"); if (!d) return null; const r = d.getBoundingClientRect();
    return { t: d.textContent.replace(/\s+/g, " "), cartas: d.querySelectorAll(".vo-dlg-cartas > *").length, dentro: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  ok(dv && /¿El anime del otoño 2026\?/.test(dv.t) && /hasta el 31 de diciembre/.test(dv.t) && /entre 2 de lo tuyo/.test(dv.t) && /1 ticket/.test(dv.t) && dv.cartas === 2 && dv.dentro, `${w}: al entrar, la ventana de que ya se vota (con lo tuyo, y cabe)`, JSON.stringify(dv));
  await p.screenshot({ path: `${S}/votacion-ventana-${w}.png` });
  await new Promise((r) => setTimeout(r, 4000));
  ok(!!(await p.$("dialog.vo-dlg[open]")), `${w}: no se va sola`);
  if (w === 390) {   // «Hoy no» la cierra; «Votar ahora» se mira en la de 1300
    await p.evaluate(() => document.querySelector("[data-vo-luego]").click()); await espera(300);
    ok(!(await p.$("dialog.vo-dlg[open]")) && await p.evaluate(() => location.hash) !== "#/operadores", `${w}: «Hoy no» la cierra y te deja donde estabas`);
    await p.reload(); await p.waitForSelector(".hoy"); await espera(4500);
    ok(!(await p.$("dialog.vo-dlg[open]")), `${w}: el mismo día no vuelve`);
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("kiroku:voto-aviso:FALL-2026:")) localStorage.setItem(k.replace(/\d{4}-\d\d-\d\d$/, "2026-12-19"), "1"), localStorage.removeItem(k); });
    await p.reload(); await p.waitForSelector(".hoy");
    ok(await p.waitForSelector("dialog.vo-dlg[open]", { timeout: 8000 }).then(() => true, () => false), `${w}: otro día (sin votar), vuelve`);
    await p.evaluate(() => document.querySelector("[data-vo-luego]").click()); await espera(300);
  } else {
    await p.evaluate(() => document.querySelector("[data-vo-ya]").click());
    await p.waitForFunction(() => location.hash === "#/operadores" && document.querySelector(".ops-voto:not([hidden])"), { timeout: 8000 }).catch(() => {});
    await espera(800);
    dv = await p.evaluate(() => { const c = document.querySelector(".ops-voto"); return { h: location.hash, top: c && Math.round(c.getBoundingClientRect().top), dlg: !!document.querySelector("dialog.vo-dlg[open]") }; });
    ok(dv.h === "#/operadores" && !dv.dlg && dv.top != null && dv.top < 400, `${w}: «Votar ahora» lleva a Gente, a la votación`, JSON.stringify(dv));
  }
  await p.evaluate(() => { location.hash = "#/operadores"; });
  await p.waitForSelector(".ops-voto:not([hidden]) .vo-cand", { timeout: 10000 });
  let v = await p.evaluate(() => ({ cands: [...document.querySelectorAll(".vo-cand")].map((b) => b.textContent.trim()), tit: document.querySelector(".ops-voto h2").textContent,
    nota: document.querySelector(".vo-nota").textContent, cuenta: document.querySelector(".vo-cuenta").textContent, chip: document.querySelector("[data-ir-voto]")?.hidden, ancho: document.documentElement.scrollWidth }));
  ok(v.cands.length === 2 && v.cands.some((t) => /Otoño Uno/.test(t)) && v.cands.some((t) => /Otoño Dos/.test(t)), `${w}: en Gente, para votar lo del otoño en Visto y Viendo (no lo pendiente)`, JSON.stringify(v.cands));
  ok(/Abierta/.test(v.tit) && /hasta el 31 de diciembre/.test(v.nota) && /1 ticket/.test(v.nota), `${w}: abierta hasta el 31, con el ticket`, v.nota);
  ok(/0 votos hasta ahora · el resultado, el 1 de enero/.test(v.cuenta), `${w}: cuántos van y cuándo sale`, v.cuenta);
  ok(v.chip === false && v.ancho <= w, `${w}: en el índice, «Temporada», y no desborda`, JSON.stringify(v));
  // 21-12 (Eric: «más compacto»): los candidatos en una sola fila que se desliza
  await p.evaluate(() => document.querySelector("[data-ir-voto]").click()); await espera(200);   // 22-12: en el móvil es una pestaña
  const fila = await p.evaluate(() => { const l = [...document.querySelectorAll(".vo-cand")]; return { tops: new Set(l.map((b) => Math.round(b.getBoundingClientRect().top))).size, alto: Math.round(document.querySelector(".vo-lista").getBoundingClientRect().height) }; });
  ok(fila.tops === 1 && fila.alto > 0 && fila.alto < 200, `${w}: los candidatos, en una fila baja`, JSON.stringify(fila));
  await p.evaluate(() => document.querySelector(".ops-voto").scrollIntoView({ block: "start" })); await espera(200);
  await p.evaluate(() => document.querySelector('[data-vo-vota="9001"]').click());
  await p.waitForSelector('.vo-cand.on[data-vo-vota="9001"]', { timeout: 5000 });
  let db = await p.evaluate(() => window.__fakeDb());
  ok(db.votos_temporada.length === 1 && db.votos_temporada[0].media_id === 9001 && db.gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111")?.extra_tickets === 1, `${w}: votar: el voto y 1 ticket`, JSON.stringify(db.votos_temporada));
  ok(/Votado\. \+1 ticket/.test(await avisos(p)), `${w}: lo dice`);
  await p.screenshot({ path: `${S}/votacion-${w}.png` });
  await p.evaluate(() => document.querySelector('[data-vo-vota="9002"]').click());
  await p.waitForSelector('.vo-cand.on[data-vo-vota="9002"]', { timeout: 5000 });
  db = await p.evaluate(() => window.__fakeDb());
  ok(db.votos_temporada.length === 1 && db.votos_temporada[0].media_id === 9002 && db.gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111").extra_tickets === 1, `${w}: cambiarlo: sin otro ticket`);
  ok(/1 voto hasta ahora/.test(await p.evaluate(() => document.querySelector(".vo-cuenta").textContent)) && !/1 ticket/.test(await p.evaluate(() => document.querySelector(".vo-nota").textContent)), `${w}: «1 voto»; ya no promete el ticket`);
  // El ticket se ve en el Gacha
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".tickets, [data-tickets], .gacha", { timeout: 10000 }); await espera(600);
  ok(await p.evaluate(() => /Votaciones y aniversarios\s*\+1/.test(document.body.textContent)), `${w}: en el Gacha, «Votaciones y aniversarios +1»`);
  // Recargar: el aviso no vuelve
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(300);
  await p.evaluate(async () => (await import("/js/almacen.js")).guardado(8000));   // (con algo en la cola, recargar pregunta «¿salir?»)
  await p.reload(); await p.waitForSelector(".hoy"); await espera(3500);
  ok(!(await p.$("dialog.vo-dlg[open]")), `${w}: ya votado, la ventana no vuelve`);
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}

// Sin nada de la temporada, y una cuenta de después de abrirse
{
  const db = base(); db.entradas.filter((x) => x.usuario === ERIC).forEach((e) => { if (e.media?.season) e.media.season = "SUMMER"; });
  let tt = await abre({ votoAviso: true, db, ls, fecha: "2026-12-20T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(2500);
  ok(!(await p.$("dialog.vo-dlg[open]")), "sin nada del otoño, no avisa");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-voto:not([hidden]) .vo-aviso", { timeout: 10000 });
  ok(/No tienes nada del otoño 2026 en Visto o Viendo/.test(await p.evaluate(() => document.querySelector(".vo-aviso").textContent)), "y en Gente lo explica");
  await tt.cierra();
  tt = await abre({ votoAviso: true, db: base({ creado: "2026-12-19T10:00:00Z" }), ls, fecha: "2026-12-20T12:00:00+01:00" }); ({ p } = tt);
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-voto:not([hidden]) .vo-aviso", { timeout: 10000 });
  ok(/después de abrirse/.test(await p.evaluate(() => document.querySelector(".vo-aviso").textContent)) && !(await p.evaluate(() => document.querySelector(".vo-cand"))), "una cuenta nueva no vota (lo dice)");
  await tt.cierra();
}

// ── Cerrada (2-1-2027): podio y la próxima ──
{
  const db = base();
  const ficha = (t, id) => ({ title: { romaji: t }, coverImage: { large: `https://s4.anilist.co/file/x/${id}.jpg` } });
  db.votos_temporada = [[ERIC, 9001], [KAI, 9001], ["33333333-3333-4333-8333-333333333333", 9002], ["44444444-4444-4444-8444-444444444444", 9001]]
    .map(([usuario, media_id]) => ({ temporada: "FALL-2026", usuario, media_id, ficha: ficha(media_id === 9001 ? "Otoño Uno" : "Otoño Dos", media_id), creado: "2026-12-20T10:00:00Z", editado: "2026-12-20T10:00:00Z" }));
  db.votos_temporada.push(...[ERIC, KAI, "33333333-3333-4333-8333-333333333333"].map((usuario) => ({ temporada: "SUMMER-2026", usuario, media_id: 777, ficha: ficha("El del verano", 777), creado: "2026-09-20T10:00:00Z", editado: "2026-09-20T10:00:00Z" })));
  for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
    const tt = await abre({ votoAviso: true, db, w, h, movil, ls, fecha: "2027-01-02T12:00:00+01:00" }), { p } = tt;
    await p.waitForSelector(".hoy");
    await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-voto:not([hidden]) .vo-podio", { timeout: 10000 });
    const v = await p.evaluate(() => ({ nota: document.querySelector(".vo-nota").textContent, podio: [...document.querySelectorAll(".vo-podio li")].map((l) => l.textContent.replace(/\s+/g, " ").trim()),
      cuenta: document.querySelector(".vo-cuenta").textContent, antes: document.querySelector(".vo-antes")?.textContent.replace(/\s+/g, " "), cands: document.querySelectorAll(".vo-cand").length }));
    ok(/El anime del otoño 2026, con 4 votos/.test(v.nota) && /^1 .*Otoño Uno\s*3 votos de 4/.test(v.podio[0]) && /^2 .*Otoño Dos\s*1 voto de 4/.test(v.podio[1]), `${w}: cerrada: el ganador y el podio`, JSON.stringify(v.podio));
    ok(/La votación del invierno 2027 abre el 18 de marzo/.test(v.cuenta) && !v.cands, `${w}: y cuándo abre la próxima (sin votar)`, v.cuenta);
    ok(/Las de antes \(1\)/.test(v.antes || "") && /verano 2026.*El del verano.*3 de 3/.test(v.antes), `${w}: las de antes: el verano`, v.antes);
    await p.evaluate(() => { document.querySelector(".vo-antes").open = true; document.querySelector(".ops-voto").scrollIntoView({ block: "start" }); }); await espera(200);
    await p.screenshot({ path: `${S}/votacion-cerrada-${w}.png` });
    ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
    await tt.cierra();
  }
  // Con 2 votos: sin ganador
  db.votos_temporada = db.votos_temporada.filter((x) => x.temporada === "FALL-2026").slice(0, 2);
  const tt = await abre({ votoAviso: true, db, ls, fecha: "2027-01-02T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-voto:not([hidden]) .vo-nota", { timeout: 10000 });
  ok(/no hubo ganador: 2 votos \(hacen falta 3\)/.test(await p.evaluate(() => document.querySelector(".vo-nota").textContent)) && !(await p.evaluate(() => document.querySelector(".vo-podio"))), "con 2 votos, sin ganador (hacen falta 3)");
  await tt.cierra();
}

// ── Aniversario (20-12-2026, cuenta del 20-12-2025) ──
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = base({ creado: "2025-12-20T10:00:00Z" });
  db.entradas.filter((x) => x.usuario === ERIC).forEach((e, i) => { e.creado = i < 5 ? "2025-06-01T10:00:00Z" : "2026-03-01T10:00:00Z"; });
  const delAnio = db.entradas.filter((x) => x.usuario === ERIC && x.creado.startsWith("2026")).length;
  const tt = await abre({ votoAviso: true, db, w, h, movil, ls, fecha: "2026-12-20T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.waitForSelector("dialog.aniv-dlg[open]", { timeout: 10000 });
  const d = await p.evaluate(() => ({ t: document.querySelector(".aniv-dlg h2").textContent, cifras: [...document.querySelectorAll(".aniv-cifras div")].map((x) => x.textContent.replace(/\s+/g, " ").trim()),
    regalo: document.querySelector(".aniv-regalo")?.textContent, ancho: document.querySelector(".aniv-dlg").getBoundingClientRect().width }));
  ok(d.t === "Un año en KIROKU" && /\+5 tickets/.test(d.regalo), `${w}: al cumplir un año: el aviso y 5 tickets`, JSON.stringify(d));
  ok(d.cifras[0].replace(/\s/g, "") === `Títulos${delAnio}` && delAnio < 30, `${w}: los títulos de ese año (${delAnio}, no los de antes)`, JSON.stringify(d.cifras));
  ok(d.ancho <= w, `${w}: cabe`, d.ancho);
  await p.screenshot({ path: `${S}/aniversario-${w}.png` });
  ok((await p.evaluate(() => window.__fakeDb().gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111")?.extra_tickets)) === 5, `${w}: los tickets, en la base`);
  await p.evaluate(() => document.querySelector(".aniv-dlg [data-ok]").click()); await espera(300);
  ok(await p.evaluate(() => /1年/.test(document.querySelector("#op .op-nombre")?.textContent || "") || /1年/.test(document.querySelector(".op-nombre")?.textContent || "")), `${w}: la insignia de los años en la cabecera`);
  await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".id-nombre", { timeout: 8000 });
  ok(await p.evaluate(() => /1年/.test(document.querySelector(".id-nombre").parentElement.textContent)), `${w}: y en el perfil`);
  await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(300);
  await p.evaluate(async () => (await import("/js/almacen.js")).guardado(8000));   // (con algo en la cola, recargar pregunta «¿salir?»)
  await p.reload(); await p.waitForSelector(".hoy"); await espera(4000);
  ok(!(await p.evaluate(() => document.querySelector("dialog.aniv-dlg"))) && (await p.evaluate(() => window.__fakeDb().gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111")?.extra_tickets)) === 5, `${w}: al recargar, ni aviso ni más tickets`);
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}
// Otro dispositivo (ya cobrado allí): sale el aviso, sin tickets; a los 31 días, nada
{
  const db = base({ creado: "2025-12-20T10:00:00Z" }); db.aniversarios = [{ usuario: ERIC, anios: 1, cuando: "2026-12-20T09:00:00Z" }];
  let tt = await abre({ votoAviso: true, db, ls, fecha: "2026-12-22T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector("dialog.aniv-dlg[open]", { timeout: 10000 });
  ok(!(await p.evaluate(() => document.querySelector(".aniv-regalo"))), "en otro dispositivo: el aviso, sin volver a dar tickets");
  await tt.cierra();
  tt = await abre({ votoAviso: true, db: base({ creado: "2025-11-19T10:00:00Z" }), ls, fecha: "2026-12-20T12:00:00+01:00" }); ({ p } = tt);
  await p.waitForSelector(".hoy"); await espera(4000);
  ok(!(await p.evaluate(() => document.querySelector("dialog.aniv-dlg"))), "a los 31 días ya no sale");
  ok(await p.evaluate(() => /1年/.test(document.querySelector(".op-nombre")?.textContent || "")), "…pero la insignia sí");
  await tt.cierra();
}
// Sin la migración: nada, sin errores
{
  const tt = await abre({ votoAviso: true, db: base({ creado: "2025-12-20T10:00:00Z" }), ls: { ...ls, "fake-sintemporada": "1" }, fecha: "2026-12-20T12:00:00+01:00" }), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(3500);
  ok(!(await p.evaluate(() => document.querySelector("dialog.aniv-dlg"))) && !(await p.$("dialog.vo-dlg[open]")), "sin la migración: ni aviso ni votación al entrar");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-lista", { timeout: 10000 }); await espera(800);
  ok(await p.evaluate(() => document.querySelector(".ops-voto").hidden), "…ni panel en Gente");
  await p.evaluate(() => { location.hash = "#/gacha"; }); await espera(1500);
  ok(!tt.errores.length, "sin la migración, sin errores (también el Gacha)", tt.errores.join("|"));
  await tt.cierra();
}
fin();
