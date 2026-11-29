// El parche nuevo: aviso a quien ya había entrado, marca en el menú y la vista
import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  const t = await abre({ db: dbBase(60), w, h, movil, ls: { "kiroku:parche-visto": "anterior" } }), { p } = t; await p.waitForSelector(".hoy"); await espera(2600);
  const x = await p.evaluate(async () => { const P = await import("/js/parches.js"); return { u: P.ultimo(), n: P.PARCHES.map((x) => x.id), av: document.querySelector("#avisos").textContent, menu: document.querySelector("#btn-menu").classList.contains("con-nuevo") }; });
  ok(x.av.includes(x.u.titulo) && x.menu, "aviso y marca a quien ya había entrado", x.av); ok(new Set(x.n).size === x.n.length, "ids sin repetir", x.n.slice(0, 3).join());
  await p.evaluate(() => { location.hash = "#/novedades"; }); await p.waitForSelector(".parche"); await espera(500); ok(await p.evaluate((t, n) => document.querySelector(".parche.ultimo h2").textContent === t && document.querySelectorAll(".parche.ultimo .pc-sec").length === n && document.documentElement.scrollWidth <= innerWidth, x.u.titulo, x.u.secciones.length), "se ve el primero y cabe"); ok(!await p.evaluate(() => document.querySelector("#btn-menu").classList.contains("con-nuevo")), "y la marca se va"); await p.screenshot({ path: `${S}/parche-${w}.png`, fullPage: false }); ok(!t.errores.length, "sin errores", t.errores.join()); await t.cierra();
}
fin();
