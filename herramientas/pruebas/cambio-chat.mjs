// 24-12 (Eric): contestar a un intercambio por mensaje, viendo el intercambio en el
// chat; y el botón «Ranking» en el perfil de otro. Reglas, en pg_notas_cambios.sql.
import { ok, fin, abre, dbBase, espera, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const T = "20000000-0000-4000-8000-0000000000f1", hace = (m) => new Date(Date.now() - m * 60e3).toISOString();
const base = (amigos = true) => {
  const db = dbBase(20);
  db.amistades = amigos ? [{ de: KAI, para: ERIC, creado: hace(9000), aceptada: hace(8000) }] : [];
  const carta = (u, m, n) => ({ usuario: u, media_id: m.id, numero: n, pozo: "anime", rareza: "sr", brillante: false, veces: 2, media: m, obtenida: hace(900) });
  db.cartas = [carta(ERIC, ms[1], 1), carta(KAI, ms[0], 1)];
  db.intercambios = [{ id: T, de: KAI, para: ERIC, da: ms[0].id, pide: ms[1].id, rareza: "sr", da_media: ms[0], pide_media: ms[1], da_brilla: false, pide_brilla: false, hecho: null, creado: hace(30) }];
  db.mensajes = [];
  return db;
};
const D = (p) => p.evaluate(() => window.__fakeDb());
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true], [320, 640, true]]) {
  const t = await abre({ db: base(), w, h, movil, imagenes: Boolean(process.env.IMG) }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/buzon/cambios"; }); await p.waitForSelector("[data-responde-trato]", { timeout: 6000 }).catch(() => {}); await espera(300);
  await p.screenshot({ path: `${S}/ctrato-buzon-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-responde-trato]").click()); await p.waitForSelector(".msj-trato", { timeout: 6000 }).catch(() => {}); await espera(500);
  ok(await p.evaluate(() => document.querySelectorAll(".msj-trato .cm-mini-l").length === 2 && !document.querySelector(".msj-cita").hidden), `${w}: «Responder» abre el chat con el intercambio arriba y citado`);
  ok(await p.evaluate(() => /Das/.test(document.querySelector(".msj-trato .cm-mini-l").textContent)) && await p.evaluate((tit) => document.querySelector(".msj-trato .cm-mini-l b").textContent === tit, await p.evaluate(async (m) => (await import("/js/ui.js")).tituloApi(m), ms[1])), `${w}: «Das» es la tuya (la propuso Kai)`);
  await p.evaluate(() => { const f = document.querySelector(".msj-form"); f.t.value = "¿Y si me das otra?"; f.requestSubmit(); }); await espera(700);
  ok((await D(p)).mensajes[0]?.cambio?.id === T && await p.evaluate(() => !!document.querySelector(".msj-m.mio .msj-cambio .cm-mini") && document.querySelector(".msj-cita").hidden), `${w}: el mensaje lleva el intercambio dentro`);
  await p.screenshot({ path: `${S}/ctrato-chat-${w}.png` });
  ok(await p.evaluate(() => { const c = document.querySelector(".msj-chat"), b = document.querySelector(".msj-hilo"); return document.documentElement.scrollWidth <= innerWidth + 1 && c.scrollWidth <= c.clientWidth + 1 && b.clientHeight >= 90; }), `${w}: nada se sale y se ve la conversación`, String(await p.evaluate(() => document.querySelector(".msj-hilo").clientHeight)));
  await p.evaluate(() => document.querySelector("[data-si]").click()); await espera(900);
  const d = await D(p);
  ok(d.intercambios[0].hecho && await p.evaluate(() => document.querySelector(".msj-tratos").hidden && !!document.querySelector(".msj-m .msj-cambio")), `${w}: se acepta desde el chat, y en el mensaje se sigue viendo`);
  await p.evaluate(() => { location.hash = "#/@kai"; }); await p.waitForSelector(".id-acc", { timeout: 6000 }).catch(() => {}); await espera(400);
  ok(await p.evaluate(() => !document.querySelector('.id-acc a[href$="/tier"]')), `${w}: el perfil de otro, sin botón de Ranking (está en su Archivo)`);
  await p.screenshot({ path: `${S}/ctrato-perfil-${w}.png` });
  await p.evaluate(() => [...document.querySelectorAll(".visita-pest a")].find((a) => a.textContent.trim() === "Archivo").click()); await p.waitForSelector('[data-modo="tier"], a[href$="/tier"]'); await p.evaluate(() => document.querySelector('[data-modo="tier"], a[href$="/tier"]').click()); await espera(900);
  ok(await p.evaluate(() => /Ranking/.test(document.querySelector(".vista-tit")?.textContent || "")), `${w}: y desde su Archivo se llega`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
// Sin ser amigos, no hay «Responder»; sin la migración, el mensaje va sin el intercambio
{ const t = await abre({ db: base(false) }), { p } = t; await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/buzon/cambios"; }); await p.waitForSelector(".cm-trato"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector("[data-responde-trato]")), "sin ser amigos, sin «Responder»"); await t.cierra(); }
{ const t = await abre({ db: base(), ls: { "fake-sinpuntua": "1" } }), { p } = t; await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/buzon/cambios"; }); await p.waitForSelector("[data-responde-trato]"); await espera(300);
  await p.evaluate(() => document.querySelector("[data-responde-trato]").click()); await p.waitForSelector(".msj-trato"); await espera(300);
  await p.evaluate(() => { const f = document.querySelector(".msj-form"); f.t.value = "hola"; f.requestSubmit(); }); await espera(700);
  ok((await D(p)).mensajes[0]?.texto === "hola" && !(await D(p)).mensajes[0].cambio, "sin la migración nueva, el mensaje sale igual"); await t.cierra(); }
fin();
