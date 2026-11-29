import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
// Cerrar la pestaña con cambios sin enviar, y con otros en camino
const db = dbBase(60); const t = await abre({ db }); const { p } = t; p.on("dialog", (d) => d.accept()); await p.waitForSelector(".hoy"); await espera(600);
const us = db.entradas.filter((e) => e.usuario === ERIC && e.media_id).slice(0, 4).map((e) => e.id);
const fila = (u) => p.evaluate((u) => JSON.parse(localStorage.getItem("fake-sb-db")).entradas.find((e) => e.id === u), u);
const nota = async (u, n) => p.evaluate(async (u, n) => { const A = await import("/js/almacen.js"); A.actualiza(u, { nota: n }); }, u, n);
// 1. La red se cae, se cambia y se cierra
await p.evaluate(() => { window.__fallaRed = true; }); await nota(us[0], 1.1); await nota(us[1], 2.2); await espera(900);
await p.reload(); await p.waitForSelector(".hoy"); await espera(1500); ok((await fila(us[0])).nota === 1.1 && (await fila(us[1])).nota === 2.2, "lo no enviado por fallo de red llega al volver"); console.log("   aviso:", await p.evaluate(() => document.querySelector("#avisos").textContent));
// 2. Uno ha llegado (la base de datos lo tiene) pero la pestaña no vio la respuesta, y detrás había otro cambio
await p.evaluate(async (u) => { const C = await import("/js/copia.js"), A = await import("/js/almacen.js"); const e = A.entrada(u); const d = JSON.parse(localStorage.getItem("fake-sb-db")); const f = d.entradas.find((x) => x.id === u); const base = Date.parse(f.editado); Object.assign(f, { nota: 5, editado: new Date().toISOString() }); localStorage.setItem("fake-sb-db", JSON.stringify(d)); const MISMO = ["titulo", "tipo", "estado", "nota", "comentario", "progreso", "anio", "mes"]; const env = Object.fromEntries(MISMO.map((k) => [k, f[k]])); await C.guardaCola("11111111-1111-4111-8111-111111111111", [{ uid: u, op: "guarda", e: { ...e, nota: 6 }, base, env }]); }, us[2]);
await p.reload(); await p.waitForSelector(".hoy"); await espera(1500); ok((await fila(us[2])).nota === 6, "lo último no se descarta si lo de allí era nuestro", (await fila(us[2])).nota);
// 3. Sin env y con la base cambiada por otro: se descarta
await p.evaluate(async (u) => { const C = await import("/js/copia.js"), A = await import("/js/almacen.js"); const e = A.entrada(u); const d = JSON.parse(localStorage.getItem("fake-sb-db")); const f = d.entradas.find((x) => x.id === u); const base = Date.parse(f.editado); Object.assign(f, { nota: 5, editado: new Date().toISOString() }); localStorage.setItem("fake-sb-db", JSON.stringify(d)); await C.guardaCola("11111111-1111-4111-8111-111111111111", [{ uid: u, op: "guarda", e: { ...e, nota: 6 }, base, env: null }]); }, us[3]);
await p.reload(); await p.waitForSelector(".hoy"); await espera(1500); ok((await fila(us[3])).nota === 5, "lo de otro dispositivo manda"); ok(/descarta/.test(await p.evaluate(() => document.querySelector("#avisos").textContent)), "y lo dice");
// 4. Uso normal: no queda nada apuntado ni se repite
await nota(us[0], 8); await espera(2000); await p.reload(); await p.waitForSelector(".hoy"); await espera(1000); ok(!/sin enviar/.test(await p.evaluate(() => document.querySelector("#avisos").textContent)), "en uso normal no sale ningún aviso");
// 5. Deshacer tras guardar, y volver a guardar
await p.evaluate(async (u) => { const A = await import("/js/almacen.js"); A.actualiza(u, { nota: 9 }); }, us[0]); await espera(1200); await p.evaluate(async () => { (await import("/js/almacen.js")).deshaz(); }); await espera(1200); ok((await fila(us[0])).nota === 8, "deshacer tras guardar");
await p.evaluate(async (u) => { const A = await import("/js/almacen.js"); A.borra(u); }, us[1]); await espera(1200); ok(!(await fila(us[1])), "borrado"); await p.evaluate(async () => { (await import("/js/almacen.js")).deshaz(); }); await espera(1200); ok((await fila(us[1]))?.nota === 2.2, "recuperado");
// Exportar no lleva campos internos
ok(await p.evaluate(async () => { const A = await import("/js/almacen.js"); let t = ""; const o = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((x) => (t = x)); return o(b); }; A.exporta(); await new Promise((r) => setTimeout(r, 300)); return !/"base"/.test(t) && /"entradas"/.test(t); }), "la exportación no lleva campos internos");
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
