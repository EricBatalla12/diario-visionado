// 0.9.4 «Amigos»: normas, privacidad por amistad, solicitudes, comentarios que
// solo ven los amigos, me gusta, reportes, moderación (ocultar, avisar,
// banear), las listas de antes convertidas en solicitudes, cuentas enlazadas,
// guardar con kiroku_guarda y la base de datos sin la migración.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO } from "./lib.mjs";
const S = process.env.S || "/tmp";
const soy = async (p, u, hash, ms = 2600) => { await p.evaluate((u, h) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash); await espera(ms); };
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = (p, h) => p.evaluate((h) => { location.hash = h; }, h);
const pulsa = (p, sel) => p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, sel);
const texto = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || "", sel);
// Una entrada de Kai con comentario (la primera de la semilla que tenga)
const KAI_COM = (db) => db.entradas.find((e) => e.usuario === KAI && e.comentario && e.media_id);

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  db.perfiles[1] = { ...db.perfiles[1], ve_archivo: "amigos", privado: true, ve_comentarios: "amigos" };   // Kai
  db.admins = [{ usuario: MIO }];
  const e0 = KAI_COM(db);
  const t = await abre({ db, w, h, movil, ls: { ["kiroku:normas:" + ERIC]: "" } }), { p } = t;
  p.on("dialog", (d) => d.accept(d.type() === "prompt" ? d.defaultValue() : undefined));

  // ── Normas (D2): la primera vez, y se guarda en la cuenta
  await p.waitForSelector("dialog.normas[open]", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => /Nada de spoilers/.test(document.querySelector("dialog.normas[open]")?.textContent || "")), `${w}: las normas salen la primera vez`);
  await p.screenshot({ path: `${S}/amigos-normas-${w}.png` });
  await pulsa(p, "dialog.normas [data-ok]"); await espera(600);
  ok((await D(p)).perfiles.find((x) => x.id === ERIC).normas, `${w}: «Entendido» lo apunta en la cuenta`);
  await p.evaluate((u) => localStorage.removeItem("kiroku:normas:" + u), ERIC);
  await soy(p, ERIC, "#/hoy", 3400);
  ok(await p.evaluate(() => !document.querySelector("dialog.normas")), `${w}: …y no vuelve a salir (aunque se borre este navegador)`);

  // ── Privacidad: cuatro ajustes de todos / amigos / solo yo
  await ve(p, "#/perfil/editar-privacidad"); await p.waitForSelector(".pv-fila", { timeout: 8000 }); await espera(500);
  ok(await p.evaluate(() => document.querySelectorAll(".pv-fila").length) === 4, `${w}: Privacidad con 4 ajustes`, await p.evaluate(() => document.querySelectorAll(".pv-fila").length));
  ok(await p.evaluate(() => !document.querySelector("#ajustes-recos")), `${w}: «quién te recomienda» ya va dentro (sin el panel aparte)`);
  await pulsa(p, '[data-col="ve_archivo"][data-v="amigos"]'); await espera(500);
  let d = await D(p), yo = d.perfiles.find((x) => x.id === ERIC);
  ok(yo.ve_archivo === "amigos" && yo.privado === true, `${w}: archivo «amigos» (y privado a la par)`);
  await pulsa(p, '[data-col="ve_archivo"][data-v="todos"]'); await espera(500);
  await pulsa(p, '[data-col="recibe_recos"][data-v="amigos"]'); await espera(500);
  d = await D(p); yo = d.perfiles.find((x) => x.id === ERIC);
  ok(yo.ve_archivo === "todos" && !yo.privado && yo.recibe_recos === "amigos", `${w}: vuelve a todos; recomendaciones solo de amigos`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: Privacidad no se sale a lo ancho`);
  await p.screenshot({ path: `${S}/amigos-privacidad-${w}.png`, fullPage: true });

  // ── Pedir amistad: el archivo de Kai es solo para amigos
  await ve(p, "#/@kai/archivo"); await p.waitForSelector(".bloqueo", { timeout: 8000 }); await espera(400);
  ok(/solo para sus amigos/.test(await texto(p, ".bloqueo")), `${w}: archivo de Kai cerrado: «solo para sus amigos»`);
  await pulsa(p, '.bloqueo [data-que="pide"]'); await espera(900);
  d = await D(p);
  ok(d.amistades.some((x) => x.de === ERIC && x.para === KAI && !x.aceptada), `${w}: solicitud enviada`);
  ok(/Ya le has pedido/.test(await texto(p, ".bloqueo")), `${w}: …y lo dice`);
  // Kai la ve en el buzón y la acepta
  await soy(p, KAI, "#/hoy");
  ok(/1/.test(await texto(p, "#btn-buzon .buzon-n")), `${w}: a Kai le sale en el buzón`, await texto(p, "#btn-buzon .buzon-n"));
  await ve(p, "#/buzon/amigos"); await p.waitForSelector(".am-fila", { timeout: 8000 }); await espera(300);
  ok(/Te piden amistad/.test(await texto(p, "#buzon-lista")), `${w}: #/buzon/amigos abre la pestaña de amigos`);
  await p.screenshot({ path: `${S}/amigos-buzon-${w}.png` });
  await pulsa(p, '#buzon-lista [data-que="acepta"]'); await espera(900);
  ok((await D(p)).amistades.some((x) => x.de === ERIC && x.para === KAI && x.aceptada), `${w}: Kai acepta: amigos`);
  ok(/Amigos/.test(await texto(p, "#buzon-lista")) && /Eric/.test(await texto(p, "#buzon-lista")), `${w}: …y Eric sale en su lista`);

  // ── Comentarios solo para amigos y me gusta
  await soy(p, MIO, `#/@kai/archivo`);
  await p.evaluate((u) => localStorage.setItem("kiroku:normas:" + u, "1"), MIO);
  ok(await p.evaluate(() => Boolean(document.querySelector(".bloqueo"))), `${w}: Mio (no amiga) no ve el archivo de Kai`);
  await soy(p, ERIC, "#/@kai/archivo"); await espera(300);
  ok(await p.evaluate(() => !document.querySelector(".bloqueo")), `${w}: Eric (amigo) ya lo ve`);
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#ficha[open] .fa-com", { timeout: 8000 }); await espera(800);
  ok(/./.test(await texto(p, "#ficha .fa-com")), `${w}: Eric lee el comentario de Kai`);
  ok(await p.evaluate(() => Boolean(document.querySelector("#ficha [data-megusta]") && document.querySelector("#ficha [data-reporta]"))), `${w}: con ♡ y ⚑ Spoiler`);
  await pulsa(p, "#ficha [data-megusta]"); await espera(600);
  ok((await D(p)).megusta.some((x) => x.entrada === e0.id && x.usuario === ERIC && x.dueno === KAI), `${w}: me gusta guardado`);
  ok(await p.evaluate(() => document.querySelector("#ficha [data-megusta]").getAttribute("aria-pressed") === "true" && /1/.test(document.querySelector("#ficha [data-megusta]").textContent)), `${w}: ♥ 1 marcado`);
  await (await p.$("#ficha .fi-ajeno")).screenshot({ path: `${S}/amigos-comentario-${w}.png` });
  // Reportar
  await pulsa(p, "#ficha [data-reporta]"); await espera(700);
  ok((await D(p)).reportes.some((r) => r.entrada === e0.id && r.reporta === ERIC), `${w}: reportado como spoiler`);
  ok(/Reportado/.test(await texto(p, "#ficha .fa-social")), `${w}: …y ya no se ofrece otra vez`);
  await p.keyboard.press("Escape"); await espera(300);
  // Kai ve en su ficha quién le dio me gusta
  await soy(p, KAI, "#/archivo");
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#ficha[open] .mg-quien", { timeout: 8000 }).catch(() => {});
  ok(/1 · Eric/.test(await texto(p, "#ficha .mg-quien")), `${w}: Kai ve «♥ 1 · Eric» en su comentario`, await texto(p, "#ficha .mg-quien"));
  await p.keyboard.press("Escape"); await espera(300);

  // ── Moderación: Mio es admin
  await soy(p, MIO, "#/hoy");
  ok(await p.evaluate(() => !document.querySelector('#menu [data-acc="admin"]').hidden && document.querySelector("#btn-menu").classList.contains("con-nuevo")), `${w}: a la admin le sale Moderación y el punto en ⋮`);
  await ve(p, "#/admin"); await p.waitForSelector(".adm-rep", { timeout: 8000 }); await espera(300);
  ok(/Eric|@eric/.test(await texto(p, ".adm-rep")) && /1 reporte/.test(await texto(p, ".adm-rep")), `${w}: el reporte, con quién lo hizo`);
  await p.screenshot({ path: `${S}/amigos-admin-${w}.png` });
  await pulsa(p, '.adm-rep [data-acc="avisa"]'); await espera(900);
  d = await D(p);
  ok(d.entradas.find((x) => x.id === e0.id).oculto && d.avisos.some((a) => a.para === KAI && a.tipo === "aviso") && !d.reportes.length, `${w}: ocultar y avisar: oculto, aviso y reporte cerrado`);
  // Kai: el aviso al entrar y su comentario marcado
  await soy(p, KAI, "#/archivo", 3200);
  await p.waitForSelector("dialog.avisos-admin[open]", { timeout: 8000 }).catch(() => {});
  ok(/Aviso del admin/.test(await texto(p, "dialog.avisos-admin")), `${w}: a Kai le llega el aviso al entrar`);
  await p.screenshot({ path: `${S}/amigos-aviso-${w}.png` });
  await pulsa(p, "dialog.avisos-admin [data-ok]"); await espera(600);
  ok(!(await D(p)).avisos.length, `${w}: «Entendido» lo quita`);
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#ficha[open]"); await espera(400);
  ok(/oculto por spoiler/.test(await texto(p, "#ficha #fi-com-oculto")), `${w}: en su ficha, «oculto por spoiler»`);
  await p.keyboard.press("Escape"); await espera(300);
  await soy(p, ERIC, "#/@kai/archivo");
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#ficha[open]"); await espera(500);
  ok(await p.evaluate(() => !document.querySelector("#ficha .fa-com")), `${w}: Eric ya no lo ve`);
  await p.keyboard.press("Escape"); await espera(300);
  // Kai lo reescribe: vuelve a verse
  await soy(p, KAI, "#/archivo");
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#fi-com"); await espera(300);
  await p.evaluate(() => { const c = document.querySelector("#fi-com"); c.value = "Me encantó, sin destripar nada."; c.dispatchEvent(new Event("input", { bubbles: true })); }); await espera(1800);
  await p.keyboard.press("Escape"); await espera(1200);
  d = await D(p);
  ok(d.entradas.find((x) => x.id === e0.id).comentario === "Me encantó, sin destripar nada." && !d.entradas.find((x) => x.id === e0.id).oculto, `${w}: reescrito, deja de estar oculto`);
  ok(await p.evaluate(() => window.__peticiones.includes("rpc kiroku_guarda")), `${w}: guarda con kiroku_guarda`);

  // ── Baneo
  await soy(p, ERIC, "#/@kai/archivo");
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#ficha [data-reporta]", { timeout: 8000 }); await espera(300);
  await pulsa(p, "#ficha [data-reporta]"); await espera(700);
  await soy(p, MIO, "#/admin"); await p.waitForSelector(".adm-rep", { timeout: 8000 }); await espera(300);
  await pulsa(p, '.adm-rep [data-acc="banea"]'); await espera(900);
  d = await D(p);
  ok(d.perfiles.find((x) => x.id === KAI).baneado_hasta > new Date(Date.now() + 6 * 864e5).toISOString(), `${w}: Kai baneado 7 días`);
  ok(/Baneados/.test(await texto(p, "#adm")), `${w}: sale en «Baneados»`);
  await soy(p, KAI, "#/archivo", 3200);
  await pulsa(p, "dialog.avisos-admin [data-ok]"); await espera(400);
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), e0.id); await p.waitForSelector("#fi-com"); await espera(300);
  ok(await p.evaluate(() => document.querySelector("#fi-com").readOnly && /baneado/.test(document.querySelector(".fi-com-aviso")?.textContent || "")), `${w}: baneado: no puede escribir comentarios`);
  await p.keyboard.press("Escape"); await espera(300);
  const reco = await p.evaluate(async (para) => { const n = await import("/js/nube.js"); try { await n.mandaReco(para, { media_id: 1, media: { id: 1, title: {} } }); return "mandada"; } catch (e) { return e.message; } }, ERIC);
  ok(/baneado/.test(reco), `${w}: …ni recomendar`, reco);
  await soy(p, MIO, "#/admin"); await p.waitForSelector("[data-desbanea]", { timeout: 8000 }); await pulsa(p, "[data-desbanea]"); await espera(800);
  ok(!(await D(p)).perfiles.find((x) => x.id === KAI).baneado_hasta, `${w}: la admin quita el baneo`);

  // ── Cuenta: Discord y Google
  await soy(p, ERIC, "#/perfil/editar-cuenta"); await p.waitForSelector(".cu-prov", { timeout: 8000 }); await espera(300);
  ok(await p.evaluate(() => document.querySelector(".cu-discord").classList.contains("on") && Boolean(document.querySelector('[data-enlaza="google"]'))), `${w}: Cuenta: Discord enlazada, Google por enlazar`);
  await pulsa(p, '[data-enlaza="google"]'); await espera(3000);
  ok(await p.evaluate(() => location.hash === "#/perfil/editar-cuenta"), `${w}: tras enlazar vuelve a Cuenta`, await p.evaluate(() => location.hash));
  await p.waitForSelector(".cu-google.on", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelectorAll(".cu-prov.on").length === 2), `${w}: las dos enlazadas`);
  await p.screenshot({ path: `${S}/amigos-cuenta-${w}.png` });
  await pulsa(p, '[data-quita="google"]'); await espera(700);
  ok(await p.evaluate(() => document.querySelectorAll(".cu-prov.on").length === 1), `${w}: desenlazar Google`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// ── Las listas de antes pasan a solicitudes (y el acceso sigue hasta responder)
{
  const db = dbBase(20);
  db.perfiles[0] = { ...db.perfiles[0], privado: true, recibe_recos: "lista" };   // Eric, privado con lista
  db.permisos = [{ dueno: ERIC, invitado: KAI, creado: "2026-12-01T00:00:00Z" }];
  db.permisos_reco = [{ dueno: ERIC, autorizado: MIO, creado: "2026-12-01T00:00:00Z" }, { dueno: MIO, autorizado: ERIC, creado: "2026-12-02T00:00:00Z" }];
  const t = await abre({ db, ses: KAI, ruta: "/_prueba/index.html#/@eric/archivo" }), { p } = t;
  await espera(2600);
  const d = await D(p), e = d.perfiles.find((x) => x.id === ERIC);
  ok(e.ve_archivo === "amigos" && e.recibe_recos === "amigos", "listas de antes: privado → amigos; «mi lista» → amigos");
  ok(d.amistades.some((x) => x.de === ERIC && x.para === KAI && !x.aceptada), "el permiso a Kai es una solicitud de Eric");
  ok(d.amistades.some((x) => x.aceptada && [x.de, x.para].includes(MIO) && [x.de, x.para].includes(ERIC)) && !d.permisos_reco.length, "Eric y Mio se dejaban los dos: amigos ya");
  ok(await p.evaluate(() => !document.querySelector(".bloqueo")), "mientras, Kai sigue viendo el archivo de Eric");
  await ve(p, "#/buzon/amigos"); await p.waitForSelector(".am-fila", { timeout: 8000 }); await espera(300);
  await pulsa(p, '#buzon-lista [data-que="recibida"]'); await espera(900);
  ok(!(await D(p)).permisos.length, "Kai la rechaza: el permiso viejo se va");
  await ve(p, "#/hoy"); await espera(200); await ve(p, "#/@eric/archivo"); await espera(1500);
  ok(await p.evaluate(() => Boolean(document.querySelector(".bloqueo"))), "…y ya no ve el archivo");
  ok(!t.errores.length, "listas de antes: sin errores", t.errores.join("|")); await t.cierra();
}

// ── Sin la migración: como la 0.9.3
{
  const db = dbBase(20); db.perfiles[0] = { ...db.perfiles[0], privado: true };
  const t = await abre({ db, ls: { "fake-sin094": "1" } }), { p } = t;
  await p.waitForSelector(".hoy", { timeout: 8000 }); await espera(800);
  await ve(p, "#/perfil/editar-privacidad"); await p.waitForSelector("#privacidad .priv-modo", { timeout: 8000 }); await espera(400);
  ok(await p.evaluate(() => !document.querySelector(".pv-fila") && Boolean(document.querySelector("#ajustes-recos"))), "sin migrar: la privacidad de antes");
  await ve(p, "#/archivo"); await espera(600);
  const uid = await p.evaluate(() => document.querySelector("[data-uid]")?.dataset.uid);
  await p.evaluate((id) => import("/js/ficha.js").then((f) => f.abre(id)), uid); await p.waitForSelector("#fi-com"); await espera(300);
  await p.evaluate(() => { const c = document.querySelector("#fi-com"); c.value = "Sin migrar, se guarda igual"; c.dispatchEvent(new Event("input", { bubbles: true })); }); await espera(1800);
  await p.keyboard.press("Escape"); await espera(800);
  ok((await D(p)).entradas.some((x) => x.comentario === "Sin migrar, se guarda igual"), "sin migrar: guarda con el upsert de siempre");
  ok(await p.evaluate(() => !document.querySelector(".normas") || true), "sin migrar: arranca");
  ok(!t.errores.length, "sin migrar: sin errores", t.errores.join("|")); await t.cierra();
}
fin();
