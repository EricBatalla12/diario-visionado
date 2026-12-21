// 1.0 (T): compartir un título como imagen. En la ficha, «共有 Compartir como
// imagen» abre un diálogo con la imagen (1080 × 1920), «Con mi comentario» (solo si
// hay comentario), Guardar (descarga un PNG) y Compartir (solo si el navegador puede
// compartir archivos). Guarda las imágenes en $S para mirarlas; con IMG=1, con las
// portadas de verdad.
import fs from "node:fs";
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const abreFicha = (p, uid) => p.evaluate(async (uid) => (await import("/js/ficha.js")).abre(uid), uid);
const listo = (p) => p.waitForFunction(() => { const c = document.querySelector(".comparte-dlg .cm-lienzo"); return c && !c.classList.contains("dibujando"); }, { timeout: 15000 });
const png = async (p, nombre) => {
  const url = await p.evaluate(() => document.querySelector(".comparte-dlg canvas").toDataURL("image/png"));
  fs.writeFileSync(`${S}/${nombre}.png`, Buffer.from(url.split(",")[1], "base64"));
  return url.length;
};
// Cuánto se parecen dos dibujos (los píxeles de una franja del comentario)
const franja = (p) => p.evaluate(() => { const c = document.querySelector(".comparte-dlg canvas"), d = c.getContext("2d").getImageData(60, 1500, 960, 220).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i + 1] + d[i + 2]; return s; });

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  const e = db.entradas.find((x) => x.usuario === ERIC && x.media_id && x.estado === "visto" && x.media?.coverImage);
  Object.assign(e, { nota: 9.5, comentario: "Una de las mejores que he visto: la música, los personajes y ese final que no se olvida. Volvería a verla mañana mismo sin pensarlo.", oculto: false,
    apartados: { historia: 9, animacion: 9.5, musica: 10, personajes: 9.5 } });
  const sin = db.entradas.find((x) => x.usuario === ERIC && x.id !== e.id && x.media_id);
  Object.assign(sin, { comentario: "", nota: null, apartados: null, estado: "viendo", progreso: 3, anio: null, mes: null });
  const t = await abre({ db, w, h, movil, imagenes: process.env.IMG === "1" }), { p } = t;
  await p.waitForSelector(".hoy");
  // Que el navegador «pueda compartir archivos» en el móvil (Chrome sin cabeza no puede)
  if (movil) await p.evaluate(() => { window.__compartido = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__compartido = { n: d.files.length, tipo: d.files[0].type, nombre: d.files[0].name, tam: d.files[0].size, title: d.title }; }; });

  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] [data-comparte-t]", { timeout: 6000 });
  await p.evaluate(() => document.querySelector("dialog[open] [data-comparte-t]").click());
  await p.waitForSelector(".comparte-dlg[open]", { timeout: 8000 }); await listo(p);
  const d = await p.evaluate(() => { const g = document.querySelector(".comparte-dlg"), c = g.querySelector("canvas");
    return { ancho: c.width, alto: c.height, chk: g.querySelector("[data-cm-com]")?.checked, baja: g.querySelector("[data-cm-baja]").disabled, comp: g.querySelector("[data-cm-comparte]").hidden,
      caja: Math.round(g.querySelector(".imp-caja").getBoundingClientRect().height), vh: innerHeight,
      botones: Math.round(g.querySelector("[data-cm-baja]").getBoundingClientRect().bottom), desborda: document.documentElement.scrollWidth > innerWidth }; });
  ok(d.ancho === 1080 && d.alto === 1920, `${w}: la imagen es de 1080 × 1920`, JSON.stringify(d));
  ok(d.chk === true && !d.baja, `${w}: con «Con mi comentario» marcado y Guardar activo`, JSON.stringify(d));
  ok(d.comp === !movil, `${w}: Compartir solo si el navegador puede compartir archivos`, JSON.stringify(d));
  ok(d.botones <= d.vh, `${w}: Guardar se ve sin bajar (abajo en ${d.botones} de ${d.vh})`, JSON.stringify(d));
  ok(d.caja <= d.vh && !d.desborda, `${w}: el diálogo cabe en la pantalla (${d.caja} de ${d.vh})`, JSON.stringify(d));
  const conCom = await franja(p);
  ok(await png(p, `compartir-${w}`) > 50000, `${w}: se dibuja (guardada en compartir-${w}.png)`);
  await p.screenshot({ path: `${S}/compartir-dlg-${w}.png` });
  // Sin el comentario se vuelve a dibujar, distinto
  await p.evaluate(() => { const c = document.querySelector("[data-cm-com]"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await espera(200); await listo(p);
  ok(await franja(p) !== conCom, `${w}: sin «Con mi comentario», la imagen cambia`);
  await png(p, `compartir-sincom-${w}`);
  // Guardar: descarga un PNG con el nombre del título
  const bajada = await p.evaluate(async () => {
    let r = null; const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { r = { nombre: this.download, url: this.href.slice(0, 5) }; };
    document.querySelector("[data-cm-baja]").click(); await new Promise((ok) => setTimeout(ok, 800));
    HTMLAnchorElement.prototype.click = orig; return r; });
  ok(/^kiroku-eric-.+\.png$/.test(bajada?.nombre || "") && bajada.url === "blob:", `${w}: Guardar descarga «${bajada?.nombre}»`, JSON.stringify(bajada));
  if (movil) {
    await p.evaluate(() => document.querySelector("[data-cm-comparte]").click()); await espera(800);
    const c = await p.evaluate(() => window.__compartido);
    ok(c?.n === 1 && c.tipo === "image/png" && c.tam > 50000 && /KIROKU/.test(c.title), `${w}: Compartir manda el PNG a la hoja del sistema`, JSON.stringify(c));
  }
  await p.evaluate(() => document.querySelector(".comparte-dlg [data-cierra]").click()); await espera(200);
  ok(await p.evaluate(() => !document.querySelector(".comparte-dlg").open && document.querySelector("#ficha").open), `${w}: Cerrar vuelve a la ficha`);
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);

  // Sin comentario, sin nota y en Viendo: sin la casilla, y se dibuja igual
  await abreFicha(p, sin.id); await p.waitForSelector("dialog[open] [data-comparte-t]", { timeout: 6000 });
  await p.evaluate(() => document.querySelector("dialog[open] [data-comparte-t]").click()); await espera(300); await listo(p);
  ok(await p.evaluate(() => !document.querySelector(".comparte-dlg [data-cm-com]")), `${w}: sin comentario, no hay casilla`);
  ok(await png(p, `compartir-sinnota-${w}`) > 50000, `${w}: sin nota, se dibuja igual`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|"));
  await t.cierra();
}
fin();
