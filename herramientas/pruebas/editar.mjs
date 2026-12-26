// Editar perfil más a mano (21-12, Eric: «alinear los botones del perfil», «que el
// escaparate se vea arriba, y que los cuadrados del escaparate tengan un lapiz
// para editarlos, esto también desde el perfil», «juntar cuenta y privacidad»)
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const base = () => {
  const db = dbBase(121);
  db.cartas = ms.slice(0, 7).map((m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "r", "n"][i % 4], media: m, numero: i + 1, veces: 1, brillante: false, creado: "2026-12-01T00:00:00Z" }));
  db.perfiles[0].escaparate = { w: ["favoritos", "cartas", "viendo", "resena", "personajes", "fotos"], favoritos: ms.slice(0, 4).map((m) => m.id) };
  return db;
};
const ve = async (p, h, sel) => { await p.evaluate((h) => { location.hash = h; }, h); await p.waitForSelector(sel, { timeout: 9000 }); await espera(600); };
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w);
  const t = await abre({ db: base(), w, h, movil }), { p } = t; await p.waitForSelector(".hoy");
  // Lápiz en tu perfil, uno por recuadro, y lleva a su fila
  await ve(p, "#/perfil", ".wgs");
  const n = await p.evaluate(() => [document.querySelectorAll(".wg").length, document.querySelectorAll(".wg > h3 > .wg-lapiz").length]);
  ok(n[0] > 2 && n[0] === n[1], "cada recuadro de tu perfil lleva su lápiz", n.join());
  await p.screenshot({ path: `${S}/editar-perfil-${w}.png` });
  await p.evaluate(() => document.querySelector('.wg-lapiz[data-wg-lapiz="viendo"]').click()); await p.waitForSelector(".ed-wgs"); await espera(900);
  ok(await p.evaluate(() => location.hash === "#/perfil/editar-escaparate" && document.querySelector(".ed-destaca [data-pone]")?.dataset.pone === "viendo"), "el lápiz lleva a su fila, marcada (y la dirección queda limpia)",
    await p.evaluate(() => location.hash + " " + document.querySelector(".ed-destaca [data-pone]")?.dataset.pone));
  // El escaparate, arriba; y la lista con sus botones en la misma vertical
  ok(await p.evaluate(() => { const e = document.querySelector("#vista .escaparate"), l = document.querySelector("#ajustes-escaparate"); return !!e && !!l && e.getBoundingClientRect().top < l.getBoundingClientRect().top; }), "el escaparate va encima de la lista");
  const x = await p.evaluate(() => {
    const der = (s) => [...new Set([...document.querySelectorAll(s)].map((y) => Math.round(y.getBoundingClientRect().right)))];
    const izq = (s) => [...new Set([...document.querySelectorAll(s)].map((y) => Math.round(y.getBoundingClientRect().left)))];
    return { sube: izq('.ed-wgs [data-a="-1"]'), baja: izq('.ed-wgs [data-a="1"]'), dsp: der(".ed-pie .dsp-btn"), dspI: izq(".ed-pie .dsp-btn"), elige: izq(".ed-pie :is([data-elige], [data-pj])") };
  });
  ok(x.sube.length === 1 && x.baja.length === 1 && x.dsp.length === 1, "▲, ▼ y los desplegables, alineados en todas las filas", JSON.stringify(x));
  if (!movil) ok(x.dspI.length === 1 && x.elige.length === 1, "en el ordenador, también por la izquierda (y «N de 5»)", JSON.stringify(x));
  await p.evaluate(() => document.querySelector("#ajustes-escaparate").scrollIntoView()); await espera(300);
  await p.screenshot({ path: `${S}/editar-lista-${w}.png` });
  // La vista previa cambia al momento
  await p.evaluate(() => document.querySelector('[data-pone="viendo"]').click()); await espera(500);
  ok(await p.evaluate(() => !document.querySelector('.escaparate [data-wg="viendo"]') && !!document.querySelector('.escaparate [data-wg="favoritos"]')), "quitar uno lo quita ya de la vista previa");
  await p.evaluate(() => document.querySelector('[data-pone="ultimos"]').click()); await espera(500);
  ok(await p.evaluate(() => !!document.querySelector('.escaparate [data-wg="ultimos"] .wg-lapiz')), "y ponerlo lo pone, con su lápiz");
  await espera(800);
  ok(await p.evaluate(() => window.__fakeDb().perfiles[0].escaparate.w.join()) === "favoritos,cartas,resena,personajes,fotos,ultimos", "y se guarda", await p.evaluate(() => window.__fakeDb().perfiles[0].escaparate.w.join()));
  // «elige abajo» baja a la lista
  await p.evaluate(() => scrollTo(0, 0)); await p.evaluate(() => document.querySelector("[data-ed-ir]").click()); await espera(900);
  ok(await p.evaluate(() => document.querySelector("#ajustes-escaparate").getBoundingClientRect().top < innerHeight / 2), "«elige abajo» baja a la lista");
  // Un lápiz que abre su diálogo (favoritos)
  await ve(p, "#/perfil/editar-escaparate:favoritos", ".ed-wgs"); await espera(400);
  ok(await p.evaluate(() => [...document.querySelectorAll("dialog")].some((d) => d.open)), "el lápiz de Favoritos abre su elección");
  // 26-12 (Eric): al dar a «Listo» se volvía a abrir, en bucle. Vitrina y Favoritos, y otra vez con el lápiz
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  for (const k of ["cartas", "favoritos"]) {
    const abiertos = () => p.evaluate(() => document.querySelectorAll("dialog[open].importar").length), v = [];
    for (let i = 0; i < 2; i++) {
      await p.evaluate((k) => { location.hash = "#/perfil/editar-escaparate:" + k; }, k); await espera(900); v.push(await abiertos());
      await p.evaluate(() => { const d = document.querySelector("dialog[open].importar"); d?.querySelector(".ep-elige [data-id]")?.click(); d?.querySelector("[data-guarda]").click(); }); await espera(1500); v.push(await abiertos());
    }
    ok(v.join() === "1,0,1,0", `«Listo» cierra la elección de ${k} y no se vuelve a abrir`, v.join());
  }
  await p.keyboard.press("Escape"); await espera(300);
  // Privacidad y Cuenta, juntas
  await ve(p, "#/perfil/editar-privacidad", "#privacidad");
  const pest = await p.evaluate(() => [[...document.querySelectorAll(".ed-pest")].map((y) => y.getAttribute("href").split("-").pop()).join(), [...document.querySelectorAll(".ed-panel")].map((y) => y.id).join(), document.querySelectorAll(".ed-indice [data-ed-ir]").length]);
  ok(pest[0] === "aspecto,escaparate,fotos,privacidad" && pest[1] === "privacidad,ajustes-publico,ajustes-cuenta,ajustes-calendario" && pest[2] === 4, "Privacidad y cuenta, en una pestaña con su índice", pest.join(" | "));
  await p.screenshot({ path: `${S}/editar-privacidad-${w}.png` });
  await p.evaluate(() => [...document.querySelectorAll(".ed-indice [data-ed-ir]")].find((b) => b.dataset.edIr === "ajustes-calendario").click()); await espera(900);
  ok(await p.evaluate(() => { const r = document.querySelector("#ajustes-calendario").getBoundingClientRect(); return r.top >= 0 && (r.top < innerHeight / 2 || scrollY + innerHeight >= document.documentElement.scrollHeight - 4); }), "el índice lleva a cada apartado",
    await p.evaluate(() => [Math.round(document.querySelector("#ajustes-calendario").getBoundingClientRect().top), scrollY, innerHeight, document.documentElement.scrollHeight].join()));
  await ve(p, "#/perfil/editar-cuenta", "#ajustes-cuenta .cu-prov");
  // Al segundo y medio la página se repinta entera y se vuelve a colocar: medir justo ahí
  // la pillaba a medias (fallaba a ratos desde la fase 3)
  await espera(2200);
  ok(await p.evaluate(() => document.querySelector(".ed-pest.on").getAttribute("href").endsWith("privacidad") && (document.querySelector("#ajustes-cuenta").getBoundingClientRect().top < innerHeight / 3 || scrollY + innerHeight >= document.documentElement.scrollHeight - 4) && document.querySelector("#ajustes-cuenta").getBoundingClientRect().top > 0), "la dirección de antes (Cuenta) lleva a su apartado",
    await p.evaluate(() => [Math.round(document.querySelector("#ajustes-cuenta").getBoundingClientRect().top), scrollY, innerHeight, document.documentElement.scrollHeight].join()));
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nada se sale por los lados");
  ok(!t.errores.length, "sin errores", t.errores.join("|"));
  await t.cierra();
}
// En el perfil de otro, sin lápices
{ const db = base(); const t = await abre({ db, ses: KAI, w: 1200, h: 900 }), { p } = t; await p.waitForSelector(".hoy");
  await ve(p, "#/@eric/perfil", ".wgs");
  ok(await p.evaluate(() => document.querySelectorAll(".wg").length > 0 && !document.querySelector(".wg-lapiz")), "en el perfil de otro no hay lápices");
  await t.cierra(); }
fin();
