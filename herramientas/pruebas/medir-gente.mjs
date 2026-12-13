// Medir Gente (0.9.9, Eric 12-12: «que cargue más rápido»). 10 personas con
// 400 registros y 300 cartas cada una (más no cabe en localStorage); la imitación tarda 40 ms por petición
// (+ LATENCIA extra si se pide). Cuenta las peticiones, las tandas que van una
// tras otra y lo que tarda en salir la lista, con la CPU ×4 (móvil).
//   node herramientas/pruebas/medir-gente.mjs      (LATENCIA=150 para una red lenta)
import { abre, dbBase, espera, entradas, perfil, ERIC, semilla } from "./lib.mjs";
const N = +(process.env.N || 10), ms = semilla.filter((e) => e.media).map((e) => e.media);
// Fichas recortadas a lo que lee Gente (si no, la imitación no cabe en localStorage)
const ligera = (e) => ({ ...e, comentario: "", media: e.media && { id: e.media.id, episodes: e.media.episodes, duration: e.media.duration, genres: e.media.genres, coverImage: { large: e.media.coverImage?.large } } });
const db = dbBase(400, ligera);
db.entradas = db.entradas.map(ligera);
for (let i = 0; i < N; i++) {
  const id = `9${String(i).padStart(7, "0")}-0000-4000-8000-000000000000`;
  db.perfiles.push(perfil(id, `gente${i}`, `Gente ${i}`, { ve_archivo: "todos", creado: "2026-10-01T10:00:00Z" }));
  db.entradas.push(...entradas(id, 400, ligera));
}
db.cartas = db.perfiles.flatMap((p) => Array.from({ length: 300 }, (_, i) => ({ usuario: p.id, media_id: 1000 + i, pozo: "anime", rareza: "n", media: { id: 1000 + i }, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z" })));
db.gacha = []; db.amistades = []; db.logros = [];
console.error("tamaño de la base:", Math.round(JSON.stringify(db).length / 1024), "KB");
const veces = [];
for (let v = 0; v < 3; v++) {
  const t = await abre({ db, w: 390, h: 844, movil: true }), { p } = t;
  await p.waitForSelector(".hoy", { timeout: 60000 }).catch(async (e) => { console.error(t.errores, await p.evaluate(() => document.body.innerText.slice(0, 300))); throw e; }); await espera(2500);
  if (process.env.LATENCIA) await p.evaluate((l) => { window.__latencia = +l; }, process.env.LATENCIA);
  const cdp = await p.target().createCDPSession(); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const r = await p.evaluate(async () => {
    window.__peticiones.length = 0;
    const t0 = performance.now(); location.hash = "#/operadores";
    while (!document.querySelector(".ops-lista .op-tarjeta")) await new Promise((r) => setTimeout(r, 10));
    const primera = Math.round(performance.now() - t0), pet = window.__peticiones.length;
    // Segunda visita (con lo ya leído): solo pintar
    location.hash = "#/hoy"; await new Promise((r) => setTimeout(r, 1500));
    const t1 = performance.now(); location.hash = "#/operadores";
    while (!document.querySelector(".ops-lista .op-tarjeta")) await new Promise((r) => setTimeout(r, 5));
    return { ms: primera, pet, otraVez: Math.round(performance.now() - t1), tarjetas: document.querySelectorAll(".op-tarjeta").length };
  });
  veces.push(r); await t.cierra();
}
console.log(JSON.stringify(veces));
