// 1.0 (N): ordenar el Archivo por episodios (capítulos en el manga): siempre el total
// del título (sin total, lo que llevas); con «⧉ Sagas», la saga suma sus temporadas.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const base = semilla.find((e) => e.media?.type === "ANIME").media;
const db = dbBase(0); db.entradas = db.entradas.filter((e) => e.usuario !== ERIC);
const E = (i, titulo, eps, extra = {}) => ({ id: `11111111-2222-4000-8000-${String(i).padStart(12, "0")}`, usuario: ERIC, media_id: 7000 + i, titulo, tipo: "anime", estado: "visto", nota: 7, comentario: "", progreso: eps, anio: 2025, mes: 1, generos: [],
  media: { ...base, id: 7000 + i, episodes: eps, saga: null }, recomendado_por: null, creado: "2026-01-01T00:00:00Z", editado: "2026-01-01T00:00:00Z", ...extra });
db.entradas.push(E(1, "Corto", 12), E(2, "Largo", 100), E(3, "Medio", 50),
  E(4, "Viendo", 500, { estado: "viendo", progreso: 3 }),                             // cuenta el total (500), no lo que llevas
  E(7, "En emisión", 0, { estado: "viendo", progreso: 5, media: { ...base, id: 7007, episodes: null, saga: null } }),   // sin total: lo que llevas (5)
  E(5, "Saga T1", 40, { media: { ...base, id: 7005, episodes: 40, saga: { id: 7005, n: 1, de: 2 } } }),
  E(6, "Saga T2", 40, { media: { ...base, id: 7006, episodes: 40, saga: { id: 7005, n: 2, de: 2 } } }));   // juntas, 80
const orden = (p) => p.evaluate(() => [...document.querySelectorAll("#coleccion > * .carta, #coleccion .carta")].filter((c, i, l) => l.indexOf(c) === i).map((c) => c.dataset.saga ? "saga" : c.querySelector("h3")?.textContent.trim()));
for (const agrupa of [false, true]) {
  const t = await abre({ db, ls: { "kiroku:filtros": JSON.stringify({ agrupa, modo: "cartas", orden: "episodios" }) } }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta"); await espera(600);
  const l = await orden(p);
  if (!agrupa) ok(JSON.stringify(l) === JSON.stringify(["Viendo", "Largo", "Medio", "Saga T1", "Saga T2", "Corto", "En emisión"]), "por episodios: siempre el total del título (sin total, lo que llevas)", JSON.stringify(l));
  else ok(JSON.stringify(l) === JSON.stringify(["Viendo", "Largo", "saga", "Medio", "Corto", "En emisión"]), "con ⧉ Sagas, la saga suma sus temporadas (80)", JSON.stringify(l));
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-f="orden"] option, select option')].some((o) => o.value === "episodios")), `${agrupa ? "sagas" : "suelto"}: «Episodios» está en el orden`);
  ok(!t.errores.length, `${agrupa ? "sagas" : "suelto"}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
