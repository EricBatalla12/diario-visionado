// 1.0 (F y H): reacciones y bloquear.
// Reacciones: la fila en la actividad de Gente (poner, cambiar, quitar), en la
// ficha de lo que terminó otro, quién en la de lo tuyo, y el aviso al entrar.
// Bloquear: ⋮ → Bloquear en su perfil, desaparece de Gente (y tú de la suya),
// se rompe la amistad, sale en Privacidad y se deshace. Sin la migración, nada.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO } from "./lib.mjs";
const S = process.env.S || "/tmp";

function prepara() {
  const db = dbBase(30);
  const ahora = Date.now(), iso = (min) => new Date(ahora - min * 60e3).toISOString();
  // Lo de Kai que terminó hace nada (arriba en la actividad) y lo de Eric terminado con reacciones
  const k = db.entradas.find((e) => e.usuario === KAI && e.media_id);
  Object.assign(k, { estado: "visto", editado: iso(1), comentario: "" });
  const mio = db.entradas.find((e) => e.usuario === ERIC && e.media_id && e.id !== k.id);
  Object.assign(mio, { estado: "visto", anio: 2026, mes: 12 });
  db.amistades = [{ de: ERIC, para: KAI, aceptada: iso(5000), creado: iso(6000) }];
  db.reacciones = [
    { entrada: k.id, usuario: MIO, dueno: KAI, emoji: "llora", creado: iso(30) },
    { entrada: mio.id, usuario: KAI, dueno: ERIC, emoji: "fuego", creado: iso(20) },
    { entrada: mio.id, usuario: MIO, dueno: ERIC, emoji: "amor", creado: iso(10) },
  ];
  return { db, k, mio };
}
const D = (p) => p.evaluate(() => window.__fakeDb());
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso")].map((a) => a.textContent));

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const { db, k, mio } = prepara();
  const t = await abre({ db, w, h, movil }), { p } = t;
  p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".hoy");
  // El aviso al entrar (a los 5 s)
  await p.waitForFunction(() => [...document.querySelectorAll(".aviso")].some((a) => /reacciones/.test(a.textContent)), { timeout: 9000 }).catch(() => {});
  const av = (await avisos(p)).find((x) => /reacciones/.test(x)) || "";
  ok(new RegExp(`2 reacciones .* a que terminaras «${mio.titulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}»`).test(av), `${w}: al entrar, «2 reacciones … a que terminaras…»`, av);
  await p.evaluate(() => [...document.querySelectorAll(".aviso")].find((a) => /reacciones/.test(a.textContent))?.querySelector("button")?.click());
  await p.waitForSelector("dialog[open] .rx-ficha", { timeout: 6000 }).catch(() => {});
  const quien = await p.evaluate(() => [...document.querySelectorAll("dialog[open] .rx-quien li")].map((l) => l.textContent.trim()));
  ok(quien.length === 2 && quien.some((x) => /Kai/.test(x)) && quien.some((x) => /Mio/.test(x)), `${w}: «Ver» abre tu ficha con quién ha reaccionado`, JSON.stringify(quien));
  await espera(900);
  ok(await p.evaluate(() => { const r = document.querySelector("dialog[open] .rx-ficha").getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), `${w}: y la abre ya en las reacciones`);
  await p.screenshot({ path: `${S}/reac-ficha-${w}.png` });
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);
  // Al volver a entrar, ya no avisa
  await p.reload(); await p.waitForSelector(".hoy"); await espera(6500);
  ok(!(await avisos(p)).some((x) => /reacciones/.test(x)), `${w}: lo ya avisado no vuelve a salir`);

  // Gente: la fila de lo que terminó Kai, con el 😭 de Mio
  await p.evaluate(() => { location.hash = "#/operadores"; });
  await p.waitForSelector(`.ops-feed [data-rx="${k.id}"] .rx-mas`, { timeout: 8000 }).catch(() => {});
  const fila = () => p.evaluate((id) => { const h = document.querySelector(`.ops-feed [data-rx="${id}"]`); return h && [...h.querySelectorAll(".rx-e")].map((b) => b.textContent.replace(/\s+/g, "") + (b.classList.contains("on") ? "*" : "")).join(" "); }, k.id);
  ok(/😭1/.test(await fila() || ""), `${w}: en la actividad, lo de Kai con «😭 1»`, await fila());
  await p.evaluate((id) => document.querySelector(`[data-rx="${id}"] [data-rx-abre]`).click(), k.id); await espera(150);
  await p.evaluate((id) => document.querySelector(`[data-rx="${id}"] [data-emoji="fuego"]`).click(), k.id); await espera(500);
  let r = (await D(p)).reacciones.find((x) => x.usuario === ERIC && x.entrada === k.id);
  ok(r?.emoji === "fuego" && /🔥1[^ ]*\*/.test(await fila()), `${w}: pones 🔥`, await fila());
  await p.evaluate((id) => document.querySelector(`[data-rx="${id}"] [data-rx-abre]`).click(), k.id); await espera(150);
  await p.evaluate((id) => document.querySelector(`[data-rx="${id}"] [data-emoji="risa"]`).click(), k.id); await espera(500);
  r = (await D(p)).reacciones.filter((x) => x.usuario === ERIC);
  ok(r.length === 1 && r[0].emoji === "risa" && !/🔥/.test(await fila()), `${w}: la cambias a 😂 (sigue siendo una)`, await fila());
  await p.screenshot({ path: `${S}/reac-gente-${w}.png` });
  await p.evaluate((id) => document.querySelector(`[data-rx="${id}"] [data-emoji="risa"]`).click(), k.id); await espera(500);
  ok(!(await D(p)).reacciones.some((x) => x.usuario === ERIC), `${w}: tocarla otra vez la quita`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho en Gente`);

  // La ficha de lo que terminó Kai, visitándolo
  await p.evaluate(() => { location.hash = "#/@kai/archivo"; }); await espera(1500);
  await p.evaluate(async (id) => (await import("/js/ficha.js")).abre(id), k.id);
  await p.waitForSelector(".fi-reac-ajeno .rx-mas", { timeout: 6000 }).catch(() => {});
  ok(await p.evaluate(() => /😭/.test(document.querySelector(".fi-reac-ajeno")?.textContent || "")), `${w}: en su ficha, la fila para reaccionar`);
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);

  // Bloquear desde su perfil: ⋮ → Bloquear a @kai
  await p.evaluate(() => { location.hash = "#/@kai"; }); await espera(1200);
  await p.click("#btn-menu"); await espera(200);
  const boton = await p.evaluate(() => { const b = document.querySelector('#menu [data-acc="bloquea"]'); return b && !b.hidden ? b.textContent.trim() : ""; });
  ok(/Bloquear a @kai/.test(boton), `${w}: en su perfil, ⋮ → «Bloquear a @kai»`, boton);
  await p.screenshot({ path: `${S}/bloq-menu-${w}.png` });
  await p.evaluate(() => document.querySelector('#menu [data-acc="bloquea"]').click()); await espera(1500);
  const d1 = await D(p);
  ok(d1.bloqueos.some((x) => x.quien === ERIC && x.a_quien === KAI), `${w}: queda bloqueado`);
  ok(!d1.amistades.some((x) => [x.de, x.para].includes(KAI)) && !d1.reacciones.some((x) => x.usuario === KAI && x.dueno === ERIC), `${w}: se rompe la amistad y se va su 🔥 a lo tuyo`);
  await p.waitForSelector(".ops-lista", { timeout: 6000 }).catch(() => {}); await espera(800);
  const gente = () => p.evaluate(() => document.querySelector(".ops-lista")?.textContent || "");
  ok(/operadores/.test(await p.evaluate(() => location.hash)) && !/@kai/.test(await gente()) && /@mio/.test(await gente()), `${w}: te lleva a Gente, sin Kai (Mio sigue)`);
  ok(!/kai/i.test(await p.evaluate(() => document.querySelector(".ops-feed")?.textContent || "")), `${w}: ni en la actividad`);
  await p.evaluate(() => { location.hash = "#/@kai"; }); await espera(1500);
  ok(await p.evaluate((id) => !document.querySelector(`[data-amistad="${id}"]`), KAI), `${w}: su perfil ya no se abre`, await p.evaluate(() => location.hash));

  // Privacidad: sale en Bloqueados y se deshace
  await p.evaluate(() => { location.hash = "#/perfil/editar-privacidad"; });
  await p.waitForSelector("[data-desbloquea]", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => /@kai/.test(document.querySelector(".bq")?.textContent || "")), `${w}: en Privacidad, Kai en «Bloqueados»`);
  await p.evaluate(() => document.querySelector(".bq").scrollIntoView({ block: "center" })); await espera(200);
  await p.screenshot({ path: `${S}/bloq-privacidad-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-desbloquea]").click()); await espera(800);
  ok(!(await D(p)).bloqueos.length && await p.evaluate(() => /No has bloqueado a nadie/.test(document.querySelector(".bq")?.textContent || "")), `${w}: «Desbloquear» lo quita`);
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-lista"); await espera(800);
  ok(/@kai/.test(await gente()), `${w}: y Kai vuelve a Gente`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// Desde el otro lado: Kai, bloqueado por Eric, no ve a Eric
{
  const { db } = prepara();
  db.bloqueos = [{ quien: ERIC, a_quien: KAI, creado: new Date().toISOString() }];
  const t = await abre({ db, ses: KAI }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-lista"); await espera(800);
  const g = await p.evaluate(() => document.querySelector(".ops-lista").textContent + document.querySelector(".ops-feed").textContent);
  ok(!/@eric/.test(g) && /@mio/.test(g), "Kai, bloqueado por Eric, no le ve en Gente");
  const lista = await p.evaluate(async () => (await import("/js/nube.js")).bloqueados());
  ok(Array.isArray(lista) && !lista.length, "…ni sabe que le han bloqueado (su lista está vacía)");
  ok(!t.errores.length, "sin errores (Kai)", t.errores.join("|")); await t.cierra();
}

// Sin la migración: ni filas ni aviso, y bloquear dice que no está
{
  const { db, k } = prepara();
  const t = await abre({ db, ls: { "fake-sinbloqueos": "1" } }), { p } = t; await p.waitForSelector(".hoy");
  p.on("dialog", (d) => d.accept());
  await espera(6000);
  ok(!(await avisos(p)).some((x) => /reacciones/.test(x)), "sin la migración, no hay aviso");
  await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".ops-lista"); await espera(1200);
  ok(await p.evaluate((id) => !document.querySelector(`[data-rx="${id}"] button`), k.id), "ni filas de reacciones");
  ok(!t.errores.length, "sin errores (sin la migración)", t.errores.join("|")); await t.cierra();
}
fin();
