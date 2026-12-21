// «Ya terminados» de Explorar (Eric, 21-12): «✕» quita uno y «Quitar todos», los
// dos con Deshacer; siguen en Pendiente y no vuelven al recargar.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const hace = (d) => { const f = new Date(Date.now() - d * 864e5); return { year: f.getFullYear(), month: f.getMonth() + 1, day: f.getDate() }; };
const base = () => {
  const db = dbBase(40);
  const mias = db.entradas.filter((e) => e.usuario === ERIC && e.media).slice(0, 3);
  mias.forEach((e, i) => { e.estado = "pendiente"; e.creado = Date.now() - 200 * 864e5; e.media = { ...e.media, status: "FINISHED", endDate: hace(i + 1), episodes: 12 }; });
  return { db, mias };
};
const estado = (p) => p.evaluate(() => ({ items: [...document.querySelectorAll(".tm-item .em-t b")].map((b) => b.textContent), n: document.querySelector(".terminados .p-tit small")?.textContent,
  todos: !!document.querySelector("[data-tm-quita-todos]"), ancho: document.documentElement.scrollWidth,
  pisa: [...document.querySelectorAll(".tm-item")].some((it) => { const a = it.querySelector(".tm-quita").getBoundingClientRect(), b = it.querySelector(".tm-empieza").getBoundingClientRect(); return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); }) }));
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const { db, mias } = base();
  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForSelector(".tm-item", { timeout: 9000 }); await espera(400);
  let v = await estado(p);
  ok(v.items.length === 3 && v.n === "3" && v.todos, `${w}: tres en «Ya terminados», con «Quitar todos»`, JSON.stringify(v));
  ok(!v.pisa && v.ancho <= w, `${w}: el ✕ no pisa «Empezar» y no se sale`, JSON.stringify(v));
  await p.evaluate(() => document.querySelector(".terminados").scrollIntoView({ block: "start" })); await espera(200);
  await p.screenshot({ path: `${S}/terminados-${w}.png` });
  await p.evaluate(() => document.querySelector("[data-tm-quita]").click()); await espera(400);
  v = await estado(p);
  ok(v.items.length === 2 && v.n === "2", `${w}: ✕ quita uno`, JSON.stringify(v));
  ok(await p.evaluate((id) => window.__fakeDb().entradas.find((e) => e.id === id).estado === "pendiente", mias[0].id), `${w}: sigue en Pendiente`);
  await p.evaluate(() => [...document.querySelectorAll(".aviso button")].find((x) => /Deshacer/.test(x.textContent))?.click()); await espera(400);
  ok((await estado(p)).items.length === 3, `${w}: Deshacer lo devuelve`);
  await p.evaluate(() => document.querySelector("[data-tm-quita-todos]").click()); await espera(400);
  ok(!(await p.$(".terminados")), `${w}: «Quitar todos» quita el panel`);
  await p.reload(); await p.waitForSelector(".vista-tit", { timeout: 9000 }); await espera(800);
  ok(!(await p.$(".terminados")), `${w}: al recargar no vuelven`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}
fin();
