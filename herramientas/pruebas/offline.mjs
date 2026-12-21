import { abre, dbBase, espera, ok, fin, ERIC, WEB } from "./lib.mjs";
import { execSync } from "node:child_process"; import { cpSync, writeFileSync, readFileSync, rmSync, appendFileSync } from "node:fs";
const S = process.env.S, D = S + "/off"; rmSync(D, { recursive: true, force: true }); cpSync(WEB, D, { recursive: true });
// La portada es la de pruebas; su carpeta se mueve para que el service worker no la trate como de pruebas
let html = readFileSync(D + "/_prueba/index.html", "utf8"); cpSync(D + "/_prueba", D + "/falso", { recursive: true });
cpSync(D + "/visita/fake-sb.js", D + "/falso/fake-sb.js");   // la de _prueba solo reexporta la de /visita/, que no entra en la copia sin conexión
html = html.replaceAll("/_prueba/", "/falso/");
const { createHash } = await import("node:crypto"); const mapa = /<script type="importmap">(.*?)<\/script>/s.exec(html)[1];
html = html.replace(/'sha256-[^']+'/, `'sha256-${createHash("sha256").update(mapa).digest("base64")}'`); writeFileSync(D + "/index.html", html);
const version = () => execSync(`python3 /home/eric/Proyectos/diario-visionado/herramientas/version.py ${D}`).toString();
version();
const db = dbBase(121, (e, i) => e);
const t = await abre({ dir: D, db, w: 1200, h: 800, ruta: "/" }); const { p, b } = t;
const ses = new Map();
const red = async (no) => { await p.setOfflineMode(no); for (const w of b.targets().filter((x) => x.type() === "service_worker")) { try { const c = (ses.get(w) || ses.set(w, await w.createCDPSession()).get(w)); await c.send("Network.enable"); await c.send("Network.emulateNetworkConditions", { offline: no, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); } catch (e) { console.log("sw offline:", e.message); } } };
await p.waitForSelector(".hoy"); await espera(9500);
const est = await p.evaluate(async () => ({ sw: !!(await navigator.serviceWorker.getRegistration())?.active, caches: await caches.keys() }));
ok(est.sw && est.caches.some((c) => c.startsWith("kiroku-copia-")) && est.caches.includes("kiroku-meta"), "service worker activo y copia hecha", est.caches.join());
const n = await p.evaluate(async () => (await (await caches.open((await caches.keys()).find((c) => c.startsWith("kiroku-copia-")))).keys()).length);
ok(n === Object.keys(JSON.parse(readFileSync(D + "/version.json")).archivos).length, "copia entera", n + " archivos");
const uid = db.entradas.find((e) => e.usuario === ERIC && e.estado === "viendo").id, uid2 = db.entradas.find((e) => e.usuario === ERIC && e.estado === "visto").id, uid3 = db.entradas.filter((e) => e.usuario === ERIC && e.estado === "visto")[1].id;
const fila = (u) => p.evaluate((u) => JSON.parse(localStorage.getItem("fake-sb-db")).entradas.find((e) => e.id === u), u);
const p0 = (await fila(uid)).progreso;
// 1. Sin conexión: se abre desde la copia
await red(true); t.srv.cierra();
await p.reload({ waitUntil: "load" }).catch((e) => console.log("recarga:", e.message));
await p.waitForSelector(".hoy", { timeout: 15000 }); await espera(500);
ok(await p.evaluate(() => /Sin conexión/.test(document.querySelector("#sin-red")?.textContent || "")), "abre sin conexión y lo dice", await p.evaluate(() => document.querySelector("#sin-red")?.textContent));
await p.screenshot({ path: S + "/offline.png" });
await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(500); ok(await p.evaluate(() => document.querySelectorAll("#coleccion .carta").length) > 20, "se ve el archivo");
for (const v of ["perfil", "tier", "temporada", "gacha", "operadores", "hoy"]) { await p.evaluate((v) => { location.hash = "#/" + v; }, v); await espera(350); }
// 2. Cambios sin conexión
await p.evaluate((u) => document.querySelector(`[data-mas="${u}"]`).click(), uid); await espera(200);
await p.evaluate(async (u, u3) => { const A = await import("/js/almacen.js"); A.actualiza(u, { nota: 3.3 }); A.borra(u3); A.anade({ titulo: "Hecho sin red", estado: "visto" }); }, uid2, uid3); await espera(600);
ok((await fila(uid)).progreso === p0, "aún no está en la base de datos");
// 3. Cerrar y volver a abrir sin conexión: siguen ahí
await p.reload({ waitUntil: "load" }).catch(() => {}); await p.waitForSelector(".hoy", { timeout: 15000 }); await espera(500);
const l = await p.evaluate(async (u, u2, u3) => { const A = await import("/js/almacen.js"); return [A.entrada(u).progreso, A.entrada(u2).nota, A.entrada(u3) === undefined, A.propias().some((e) => e.titulo === "Hecho sin red")]; }, uid, uid2, uid3);
ok(l[0] === p0 + 1 && l[1] === 3.3 && l[2] && l[3], "los cambios sobreviven a recargar sin conexión", JSON.stringify(l));
// Entretanto, en «otro dispositivo» se cambia uid2
await p.evaluate((u) => { const d = JSON.parse(localStorage.getItem("fake-sb-db")); Object.assign(d.entradas.find((e) => e.id === u), { nota: 9.9, editado: new Date().toISOString() }); localStorage.setItem("fake-sb-db", JSON.stringify(d)); }, uid2);
// 4. Vuelve la red
const { sirve } = await import("./lib.mjs"); const srv2 = await sirve(D, +new URL(t.srv.url).port); await red(false); 
await p.reload({ waitUntil: "load" }); await p.waitForSelector(".hoy"); await espera(2500);
ok(!await p.evaluate(() => document.querySelector("#sin-red")), "con red ya no sale la franja"); console.log("   aviso:", await p.evaluate(() => document.querySelector("#avisos").textContent));
ok((await fila(uid)).progreso === p0 + 1, "el +1 ha llegado"); ok((await fila(uid2)).nota === 9.9, "lo cambiado en otro dispositivo manda"); ok(!(await fila(uid3)), "lo borrado se ha borrado"); ok(await p.evaluate(() => JSON.parse(localStorage.getItem("fake-sb-db")).entradas.some((e) => e.titulo === "Hecho sin red")), "lo añadido ha llegado");
await espera(800); ok(await p.evaluate(async () => (await (await import("/js/copia.js")).leeCola("11111111-1111-4111-8111-111111111111")).length) === 0, "no queda nada por enviar");
// 5. Despliegue a medias: version.json que no cuadra → la copia sigue siendo la vieja
await espera(5500); const antes = await p.evaluate(async () => (await caches.keys()).filter((c) => c.startsWith("kiroku-copia-")));
appendFileSync(D + "/js/ui.js", "\n// nueva\n"); version(); appendFileSync(D + "/js/ui.js", "\n// otra vez, sin rehacer\n");
await p.reload(); await p.waitForSelector(".hoy"); await espera(9000);
ok(JSON.stringify(await p.evaluate(async () => (await caches.keys()).filter((c) => c.startsWith("kiroku-copia-")))) === JSON.stringify(antes), "con un archivo que no cuadra, se queda la copia anterior");
version(); await p.reload(); await p.waitForSelector(".hoy"); await espera(9000);
const despues = await p.evaluate(async () => (await caches.keys()).filter((c) => c.startsWith("kiroku-copia-"))); ok(despues.length === 1 && despues[0] !== antes[0], "rehecha, se cambia entera y se borra la vieja", antes + " → " + despues);
// 6. Reconexión en caliente
await red(true); srv2.cierra(); await p.reload({ waitUntil: "load" }).catch(() => {}); await p.waitForSelector("#sin-red"); await espera(400);
await p.evaluate((u) => document.querySelector(`[data-mas="${u}"]`).click(), uid); await espera(400);
const srv3 = await sirve(D, +new URL(t.srv.url).port); await red(false); await p.evaluate(() => dispatchEvent(new Event("online"))); await espera(2500);
ok(!await p.evaluate(() => document.querySelector("#sin-red")), "reconecta sin recargar"); ok((await fila(uid)).progreso === p0 + 2, "y envía lo pendiente");
// 7. Cerrar sesión borra la copia
await p.evaluate(() => document.querySelector('[data-acc="sal"]').click()); await espera(1500);
ok(await p.evaluate(async () => [localStorage.getItem("kiroku:ultimo"), await (await import("/js/copia.js")).leeArchivo("11111111-1111-4111-8111-111111111111")].every((x) => x == null)), "cerrar sesión borra la copia local");
console.log(t.errores.filter((e) => !/Failed to fetch|ERR_/.test(e))); await b.close(); srv3.cierra(); fin(); process.exit();
