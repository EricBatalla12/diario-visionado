// 1.0 (AD): en la ficha, «Otros operadores» trae su comentario (lo que la
// privacidad deja ver; la vista entradas_ver lo da vacío si no), con me gusta y
// ⚑ Spoiler; tapado si tú no lo has terminado. Sin la 0.9.4, como antes.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, perfil } from "./lib.mjs";
const S = process.env.S || "/tmp";
const base = () => {
  const db = dbBase(60);
  // Kai y Mio comentan los dos primeros títulos de Eric; el primero Eric lo ha visto, el segundo no
  const [a, b] = db.entradas.filter((e) => e.usuario === ERIC && e.media).slice(0, 2);
  a.estado = "visto"; b.estado = "pendiente";
  db.entradas = db.entradas.filter((e) => e.usuario === ERIC);
  const de = (u, e, i, com) => ({ ...e, id: `${u.slice(0, 8)}-1111-4000-8000-${String(i).padStart(12, "0")}`, usuario: u, estado: "visto", nota: 8, comentario: com, oculto: false });
  db.entradas.push(de(KAI, a, 1, "Kai: me encantó el final."), de(MIO, a, 2, "Mio: la banda sonora, brutal."), de(KAI, b, 3, "Kai: el giro del episodio 9 es enorme."));
  db.megusta = [{ entrada: `${MIO.slice(0, 8)}-1111-4000-8000-000000000002`, usuario: KAI, dueno: MIO, creado: "2026-12-01T00:00:00Z" }];
  return { db, a, b };
};
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const { db, a, b } = base();
  const t = await abre({ db, w, h, movil }); const { p } = t; await p.waitForSelector(".hoy");
  p.on("dialog", (d) => d.accept());
  const ficha = async (e) => { await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.cierra(); f.abre(u); }, e.id); await espera(1300); };
  await ficha(a);
  const r = await p.evaluate(() => [...document.querySelectorAll(".fi-otros li")].map((li) => ({ t: li.querySelector(".fo-texto")?.textContent || "", tapado: !!li.querySelector(".fo-tapa"), mg: li.querySelector(".mg-boton span")?.textContent || "" })));
  ok(r.length === 2 && r.every((x) => x.t && !x.tapado), `${w}: los comentarios de los dos, a la vista (lo has visto)`, JSON.stringify(r));
  ok(/Mio/.test(r[0].t) && r[0].mg === "1", `${w}: primero el que tiene más me gusta`, JSON.stringify(r[0]));
  ok(await p.evaluate(() => /2 comentarios/.test(document.querySelector("#fi-otros .p-tit small").textContent)), `${w}: dice cuántos comentarios hay`);
  await p.evaluate(() => document.querySelector("#fi-otros .fi-otros li:nth-child(2) .mg-boton").click()); await espera(600);
  ok(await p.evaluate(() => window.__fakeDb().megusta.some((x) => x.usuario === "11111111-1111-4111-8111-111111111111" && x.dueno === "22222222-2222-4222-8222-222222222222")) && await p.evaluate(() => document.querySelector("#fi-otros li:nth-child(2) .mg-boton").classList.contains("on")), `${w}: me gusta`);
  await p.evaluate(() => document.querySelector("#fi-otros li:nth-child(2) [data-reporta-otro]").click()); await espera(700);
  ok(await p.evaluate(() => window.__fakeDb().reportes.length === 1 && /Reportado/.test(document.querySelector("#fi-otros li:nth-child(2)").textContent)), `${w}: ⚑ Spoiler lo reporta`);
  await p.evaluate(() => document.querySelector("#fi-otros").scrollIntoView()); await p.screenshot({ path: `${S}/comentarios-${w}.png` });
  ok(await p.evaluate(() => document.querySelector("#ficha").scrollWidth <= document.querySelector("#ficha").clientWidth), `${w}: nada se sale a lo ancho`);
  // Lo que aún no has terminado: tapado hasta tocar
  await ficha(b);
  ok(await p.evaluate(() => { const li = document.querySelector(".fi-otros li"); return !!li.querySelector(".fo-tapa") && li.querySelector(".fo-texto").hidden; }), `${w}: sin terminarlo, el comentario sale tapado`);
  await p.evaluate(() => document.querySelector(".fo-tapa").click()); await espera(200);
  ok(await p.evaluate(() => !document.querySelector(".fo-tapa") && !document.querySelector(".fo-texto").hidden && /giro/.test(document.querySelector(".fo-texto").textContent)), `${w}: tocar lo destapa`);
  // Privacidad: Mio con los comentarios en «nadie», y el de Kai ocultado por el admin
  await p.evaluate(() => { const d = window.__fakeDb(); d.perfiles.find((x) => x.alias === "mio").ve_comentarios = "nadie"; d.entradas.find((x) => x.id === "22222222-1111-4000-8000-000000000001").oculto = true; window.__fakeReset(d); });
  await ficha(a);
  ok(await p.evaluate(() => document.querySelectorAll(".fi-otros li").length === 2 && !document.querySelector(".fo-texto") && !/encantó|brutal/.test(document.querySelector("#fi-otros").textContent)), `${w}: el que no te dejan ver y el ocultado no salen (las notas sí)`, await p.evaluate(() => document.querySelector("#fi-otros")?.textContent.replace(/\s+/g, " ").slice(0, 300)));
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
{ // Sin la 0.9.4, como antes: sin comentarios
  const { db, a } = base();
  const t = await abre({ db, ls: { "fake-sin094": "1" } }); const { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), a.id); await espera(1300);
  ok(await p.evaluate(() => document.querySelectorAll(".fi-otros li").length === 2 && !document.querySelector(".fo-com")), "sin la 0.9.4: los operadores, sin comentarios");
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, "sin la 0.9.4: sin errores", t.errores.join("|")); await t.cierra();
}
fin();
