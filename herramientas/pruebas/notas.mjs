// 1.0 (A): notas por episodio. En la ficha: las que puedes leer (hasta donde
// vas), las de más adelante cerradas, escribir, contestar, borrar y el punto en
// la fila de episodios. En Hoy: al llegar a un episodio con notas, el aviso y
// «Leer» abre la ficha en ellas. Sin la migración, nada.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";

function prepara() {
  const db = dbBase(40);
  const deKai = new Set(db.entradas.filter((e) => e.usuario === KAI && e.media_id).map((e) => e.media_id));
  const v = db.entradas.find((e) => e.usuario === ERIC && e.tipo === "anime" && deKai.has(e.media_id));
  Object.assign(v, { estado: "viendo", progreso: 4, anio: null, mes: null, media: { ...v.media, episodes: 12, status: "FINISHED" } });
  const ahora = Date.now(), iso = (h) => new Date(ahora - h * 3600e3).toISOString();
  db.notas_ep = [
    { id: "n-3", autor: KAI, media_id: v.media_id, episodio: 3, texto: "El final del 3 me ha dejado loco", responde_a: null, creado: iso(30) },
    { id: "n-7", autor: KAI, media_id: v.media_id, episodio: 7, texto: "SPOILER del 7: no me lo esperaba", responde_a: null, creado: iso(20) },
  ];
  return { db, v };
}
const D = (p) => p.evaluate(() => window.__fakeDb());

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const { db, v } = prepara();
  const t = await abre({ db, w, h, movil }), { p } = t; await p.waitForSelector(".hoy"); await espera(400);
  const ficha = async () => { await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), v.id); await p.waitForSelector("#fi-notas .nt", { timeout: 6000 }).catch(() => {}); await espera(300); };
  const lee = () => p.evaluate(() => { const s = document.querySelector("#fi-notas .nt"); return s && { textos: [...s.querySelectorAll(".nt-t")].map((x) => x.textContent), bloq: s.querySelector(".nt-bloq")?.textContent || "", resp: s.querySelectorAll(".nt-r").length, max: s.querySelector("[name=ep]")?.max, segs: [...document.querySelectorAll(".reg-segs .nt-con")].map((x) => +x.dataset.seg) }; });
  await ficha();
  let r = await lee();
  ok(r && r.textos.join("|") === "El final del 3 me ha dejado loco", `${w}: lees la del 3 (vas por el 4), no la del 7`, JSON.stringify(r));
  ok(/1 nota más adelante \(ep\. 7\)/.test(r?.bloq || ""), `${w}: la del 7, cerrada y avisada`, r?.bloq);
  ok(r?.max === "4", `${w}: solo puedes escribir hasta el 4`, r?.max);
  ok(r?.segs.join() === "3", `${w}: el 3 lleva el punto en la fila de episodios`, r?.segs.join());
  // 25-12: el formulario, plegado hasta pulsar «Dejar nota»; Cancelar lo cierra
  const pl = () => p.evaluate(() => [document.querySelector("[data-nt-form]").getClientRects().length > 0, document.querySelector("[data-nt-abre]").getClientRects().length > 0]);
  const a0 = await pl(); await p.evaluate(() => document.querySelector("[data-nt-abre]").click()); const a1 = await pl(); await p.evaluate(() => document.querySelector("[data-nt-cierra]").click()); const a2 = await pl();
  ok(JSON.stringify([a0, a1, a2]) === "[[false,true],[true,false],[false,true]]", `${w}: el formulario sale al pulsar «Dejar nota» y Cancelar lo cierra`, JSON.stringify([a0, a1, a2]));
  // Escribir en el 4
  await p.evaluate(() => { const f = document.querySelector("[data-nt-form]"); f.ep.value = "4"; f.texto.value = "El 4, qué bonito"; f.requestSubmit(); }); await espera(700);
  r = await lee();
  ok(r?.textos.includes("El 4, qué bonito") && (await D(p)).notas_ep.some((n) => n.autor === ERIC && n.episodio === 4), `${w}: dejas una nota en el 4`, JSON.stringify(r?.textos));
  // 24-12: editarla y puntuarla (opcional, con coma); solo la tuya
  ok(await p.evaluate(() => document.querySelectorAll("[data-edita-nota]").length === 1 && document.querySelector(".nt-form .nt-cuenta").hidden), `${w}: «Editar» solo en la tuya, y sin «0/500»`);
  await p.evaluate(() => document.querySelector("[data-edita-nota]").click()); await espera(150);
  await p.evaluate(() => { const f = document.querySelector(".nt-edita"); f.nota.value = "12"; f.requestSubmit(); }); await espera(300);
  ok(await p.evaluate(() => !!document.querySelector(".nt-edita")), `${w}: un 12 no vale`);
  await p.evaluate(() => { const f = document.querySelector(".nt-edita"); f.nota.value = "8,5"; f.querySelector("textarea").value = "El 4, precioso"; f.requestSubmit(); }); await espera(600);
  const mi4 = (await D(p)).notas_ep.find((n) => n.autor === ERIC && n.episodio === 4);
  ok(mi4.nota === 8.5 && mi4.texto === "El 4, precioso" && await p.evaluate(() => document.querySelector(".nt-mia .nt-pts")?.textContent === "8,5" && /editada/.test(document.querySelector(".nt-mia .nt-cab").textContent)), `${w}: la editas y le pones un 8,5`, JSON.stringify(mi4));
  await p.evaluate(() => { const f = document.querySelector("[data-nt-form]"); f.ep.value = "2"; f.nota.value = "7"; f.requestSubmit(); }); await espera(600);
  ok((await D(p)).notas_ep.some((n) => n.autor === ERIC && n.episodio === 2 && n.nota === 7 && n.texto === ""), `${w}: puntuar el 2 sin escribir nada`);
  // La base de datos no deja escribir más adelante
  const err = await p.evaluate(async (m) => { try { await (await import("/js/nube.js")).escribeNota(m, 9, "trampa"); return "entró"; } catch (e) { return e.message; } }, v.media_id);
  ok(/ya has llegado/.test(err), `${w}: en el 9, no`, err);
  // Contestar a la de Kai
  await p.evaluate(() => document.querySelector('[data-contesta="n-3"]').click()); await espera(200);
  await p.evaluate(() => { const f = document.querySelector(".nt-resp-form"); f.querySelector("textarea").value = "¡A mí también!"; f.requestSubmit(); }); await espera(700);
  r = await lee();
  ok(r?.resp === 1 && r.textos.includes("¡A mí también!"), `${w}: contestas, y la respuesta va debajo`, JSON.stringify(r));
  await p.evaluate(() => document.querySelector("#fi-notas").scrollIntoView({ block: "start" })); await espera(300);
  await p.screenshot({ path: `${S}/notas-ficha-${w}.png` });
  ok(await p.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth <= d.clientWidth + 1; }), `${w}: nada se sale a lo ancho en la ficha`);
  // Borrar la tuya: dos toques
  const mia = (await D(p)).notas_ep.find((n) => n.autor === ERIC && n.episodio === 4).id;
  await p.evaluate((id) => document.querySelector(`[data-borra-nota="${id}"]`).click(), mia); await espera(200);
  ok((await D(p)).notas_ep.some((n) => n.id === mia), `${w}: el primer toque solo pregunta`);
  await p.evaluate((id) => document.querySelector(`[data-borra-nota="${id}"]`).click(), mia); await espera(700);
  ok(!(await D(p)).notas_ep.some((n) => n.id === mia) && !(await lee()).textos.includes("El 4, precioso"), `${w}: el segundo la borra`);
  ok(!(await p.evaluate(() => !!document.querySelector('[data-borra-nota="n-3"]'))), `${w}: la de Kai no la puedes borrar`);
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(400);
  // Hoy: sumar hasta el 7 avisa de la nota de Kai
  await p.evaluate(async (id) => { const P = await import("/js/progreso.js"); P.suma(id); P.suma(id); P.suma(id); }, v.id);
  await p.waitForFunction(() => [...document.querySelectorAll(".aviso")].some((a) => /dejó una nota/.test(a.textContent)), { timeout: 8000 }).catch(() => {});
  const av = await p.evaluate(() => [...document.querySelectorAll(".aviso")].map((a) => a.textContent).find((x) => /dejó una nota/.test(x)) || "");
  ok(/Kai dejó una nota en el episodio 7/.test(av), `${w}: al llegar al 7, «Kai dejó una nota en el episodio 7»`, av);
  await p.screenshot({ path: `${S}/notas-aviso-${w}.png` });
  await p.evaluate(() => [...document.querySelectorAll(".aviso")].find((a) => /dejó una nota/.test(a.textContent)).querySelector("button").click());
  await p.waitForFunction(() => /SPOILER del 7/.test(document.querySelector("#fi-notas")?.textContent || ""), { timeout: 6000 }).catch(() => {});
  ok(await p.evaluate(() => /SPOILER del 7/.test(document.querySelector("#fi-notas")?.textContent || "") && !document.querySelector("#fi-notas .nt-bloq")), `${w}: «Leer» abre la ficha con la del 7 ya abierta`);
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(400);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// Sin la migración del 24-12: como antes, sin puntuar ni editar
{
  const { db, v } = prepara();
  const t = await abre({ db, ls: { "fake-sinpuntua": "1" } }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), v.id); await p.waitForSelector("#fi-notas .nt"); await espera(200);
  await p.evaluate(() => { const f = document.querySelector("[data-nt-form]"); f.ep.value = "4"; f.texto.value = "de antes"; f.requestSubmit(); }); await espera(600);
  ok(await p.evaluate(() => !document.querySelector(".nt [name=nota], [data-edita-nota]") && /de antes/.test(document.querySelector(".nt-lista").textContent)), "sin la migración nueva: se escribe, sin puntuar ni editar");
  ok(!t.errores.length, "sin errores (sin la migración nueva)", t.errores.join("|")); await t.cierra();
}

// Sin la migración: ni sección ni avisos, y la ficha sigue
{
  const { db, v } = prepara();
  const t = await abre({ db, ls: { "fake-sinnotas": "1" } }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), v.id); await espera(1500);
  ok(await p.evaluate(() => !document.querySelector("#fi-notas .nt") && !!document.querySelector(".fi-reg")), "sin la migración, la ficha va sin notas");
  ok(!t.errores.length, "sin errores (sin la migración)", t.errores.join("|")); await t.cierra();
}
fin();
