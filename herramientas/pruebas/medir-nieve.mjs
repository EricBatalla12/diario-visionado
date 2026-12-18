// 0.9.10: CPU en reposo en Hoy (móvil, CPU ×4) sin el evento y con él (nieve,
// gorro, adviento con la casilla de hoy latiendo). Mide 3 veces cada caso.
import { abre, dbBase, espera, ERIC } from "./lib.mjs";
const db = dbBase(120); db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: "2099-01-01", racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, invitaciones: 0, adviento: [], adviento_tickets: 0 }];
for (const [nombre, fecha, abierta] of [["sin evento (18-12)", "2026-12-18T12:00:00+01:00"], ["con nieve y la casilla por abrir (20-12)", "2026-12-20T12:00:00+01:00"], ["con nieve y la casilla ya abierta (20-12)", "2026-12-20T12:00:00+01:00", true]]) {
  db.gacha[0].adviento = abierta ? ["2026-12-20"] : [];
  const l = [];
  for (let i = 0; i < 3; i++) {
    const t = await abre({ db, w: 390, h: 844, movil: true, fecha }); const c = await t.p.createCDPSession();
    await c.send("Performance.enable"); await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await t.p.waitForSelector("#vista > *"); await espera(4000);
    const g = async () => Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value])).TaskDuration;
    const a = await g(); await espera(4000); l.push(((await g() - a) / 4 * 100).toFixed(1));
    await t.cierra();
  }
  console.log(`  reposo en Hoy, ${nombre}: ${l.join(" / ")} %`);
}
