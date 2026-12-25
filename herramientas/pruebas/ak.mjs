// 1.0 (AK): los retoques de lo visto al medir el test de usabilidad.
// 1. Visto desde el buscador → la ficha se abre en la nota y la señala.
// 3. El comentario dice «✓ Guardado» debajo. 4. Visitando a otro, «Estás viendo a…» con ✕.
// 5. «Recomendar a…» baja hasta el formulario. 6. Borrar es al momento, con Deshacer.
// (2, «Añadir la saga» más discreto, es solo CSS: se mira en la captura de sagas.)
import { abre, dbBase, espera, ok, fin, semilla, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media?.type === "ANIME").media;
const NUEVO = { ...base, id: 9901, title: { english: "Frieren de prueba", romaji: "Frieren de prueba", native: null }, studios: { nodes: [] } };
const anilist = async (q) => /sort: SEARCH_MATCH/.test(q.query) ? { anime: { media: [NUEVO] }, manga: { media: [] } } : {};
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: dbBase(40), w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(300);
  const db = () => p.evaluate(() => window.__fakeDb());
  // 1
  await p.evaluate(async () => (await import("/js/paleta.js")).abre?.());
  await p.waitForSelector("#pa-q", { timeout: 3000 }).catch(async () => { await p.keyboard.press("/"); await p.waitForSelector("#pa-q"); });
  await p.type("#pa-q", "frieren de prueba"); await espera(1300);
  await p.evaluate(() => document.querySelector('#pa-res [data-anade="visto"]').click()); await espera(1200);
  const r1 = await p.evaluate(() => { const n = document.querySelector("#ficha[open] .reg-dial"), r = n?.getBoundingClientRect(); return n && { pide: n.classList.contains("pide-nota"), visible: r.top >= 0 && r.bottom <= innerHeight, aviso: /Qué nota/.test(document.querySelector("#avisos").textContent) }; });
  ok(r1 && r1.pide && r1.visible && r1.aviso, `${w}: Visto desde el buscador abre la ficha en la nota y la señala`, JSON.stringify(r1));
  // 3
  await p.evaluate(() => { const c = document.querySelector("#fi-com"); c.scrollIntoView({ block: "center" }); c.focus(); });
  await p.keyboard.type("Muy bonita"); await espera(1500);
  ok(/Guardado/.test(await p.evaluate(() => document.querySelector("#fi-com-ok")?.textContent || "")) && (await db()).entradas.some((e) => e.media_id === 9901 && e.comentario === "Muy bonita"), `${w}: el comentario dice «✓ Guardado» debajo (y se ha guardado)`);
  // 5
  await p.evaluate(() => { document.querySelector("#ficha").scrollTop = 0; document.querySelector("[data-abre-reco]").click(); }); await espera(1200);
  ok(await p.evaluate(() => { const r = document.querySelector(".fi-reco.abierta")?.getBoundingClientRect(); return r && r.top < innerHeight && r.bottom > 0; }), `${w}: «Recomendar a…» baja hasta el formulario`);
  // 6
  await p.evaluate(() => document.querySelector("[data-borra]").click()); await espera(500);
  ok(!(await db()).entradas.some((e) => e.media_id === 9901) && await p.evaluate(() => !document.querySelector("#ficha").open && /borrado/.test(document.querySelector("#avisos").textContent)), `${w}: Borrar es al momento (sin «¿Seguro?»)`);
  await p.evaluate(() => [...document.querySelectorAll("#avisos button")].find((b) => /Deshacer/.test(b.textContent)).click()); await espera(600);
  ok((await db()).entradas.some((e) => e.media_id === 9901), `${w}: y Deshacer lo recupera`);
  // 4
  await p.evaluate(() => { location.hash = "#/@kai/archivo"; }); await espera(1800);
  const v = await p.evaluate(() => { const c = [...document.querySelectorAll(".visita")].find((x) => x.offsetParent); const a = c?.querySelector(".visita-sal"); return c && { texto: c.textContent, sal: a?.getAttribute("href") }; });
  ok(v && /Estás viendo a/.test(v.texto) && /Kai/.test(v.texto) && v.sal === "#/operadores", `${w}: visitando a otro, «Estás viendo a Kai» con ✕`, JSON.stringify(v));
  if (movil) {
    await p.evaluate(() => scrollTo(0, 1500)); await espera(300);
    ok(await p.evaluate(() => { const r = document.querySelector("#visita-franja").getBoundingClientRect(); return r.top >= 0 && r.top < 120; }), `${w}: la franja se queda arriba al bajar`);
  }
  await p.screenshot({ path: `${S}/ak-visita-${w}.png` });
  await p.evaluate(() => [...document.querySelectorAll(".visita-sal")].find((x) => x.offsetParent).click()); await espera(1200);
  ok(await p.evaluate(() => location.hash === "#/operadores" && !document.querySelector(".visita")), `${w}: ✕ vuelve a lo tuyo`);
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
// 1.0 (K): las normas, al apuntar tu primer título (antes salían nada más entrar)
{
  const db = dbBase(0); db.entradas = db.entradas.filter((e) => e.usuario !== ERIC);
  const t = await abre({ db, ls: { ["kiroku:normas:" + ERIC]: "" } }), { p } = t;
  await p.waitForSelector("#vista > *"); await espera(3500);
  ok(await p.evaluate(() => !document.querySelector("dialog.normas")), "K: con el archivo vacío, las normas no salen al entrar");
  await p.evaluate(async () => (await import("/js/almacen.js")).anade({ titulo: "Mi primer título", tipo: "anime", estado: "visto" })); await espera(2500);
  ok(await p.evaluate(() => /Nada de spoilers/.test(document.querySelector("dialog.normas[open]")?.textContent || "")), "K: al apuntar el primero, salen");
  ok(!t.errores.filter((x) => !/falso/.test(x)).length, "K: sin errores", t.errores.join("|")); await t.cierra();
}
fin();
