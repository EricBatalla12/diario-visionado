// Abrir desde la copia guardada (22-12): con la misma versión publicada, una
// sola pregunta (version.json) y todo lo demás sale de la copia; con una nueva,
// todo de la red y al momento; si version.json no contesta, la red.
import { abre, dbBase, espera, ok, fin, WEB } from "./lib.mjs";
import { execSync } from "node:child_process"; import { cpSync, writeFileSync, readFileSync, rmSync, appendFileSync } from "node:fs"; import { createHash } from "node:crypto";
const D = (process.env.S || "/tmp") + "/copia"; rmSync(D, { recursive: true, force: true }); cpSync(WEB, D, { recursive: true });
let html = readFileSync(D + "/_prueba/index.html", "utf8"); cpSync(D + "/_prueba", D + "/falso", { recursive: true });
cpSync(D + "/visita/fake-sb.js", D + "/falso/fake-sb.js"); html = html.replaceAll("/_prueba/", "/falso/");
const mapa = /<script type="importmap">(.*?)<\/script>/s.exec(html)[1];
writeFileSync(D + "/index.html", html.replace(/'sha256-[^']+'/, `'sha256-${createHash("sha256").update(mapa).digest("base64")}'`));
// En local no se usa: aquí se finge que no lo es
const sw = readFileSync(D + "/sw.js", "utf8"); ok(/const LOCAL = .*;/.test(sw), "en local, siempre de la red");
writeFileSync(D + "/sw.js", sw.replace(/const LOCAL = .*;/, "const LOCAL = false;"));
const version = () => execSync(`python3 ${WEB}/../herramientas/version.py ${D}`).toString();
version();
const t = await abre({ dir: D, db: dbBase(60), w: 390, h: 844, movil: true, ruta: "/" }), { p } = t;
// Lo que de verdad llega al servidor
const pedidas = []; t.srv.alPedir((u) => pedidas.push(u));
await p.waitForSelector(".hoy"); await espera(9500);
ok(await p.evaluate(async () => (await caches.keys()).some((c) => c.startsWith("kiroku-copia-"))), "copia hecha");
const abreOtra = async () => { pedidas.length = 0; const t0 = Date.now(); await p.reload(); await p.waitForSelector(".hoy"); const ms = Date.now() - t0; await espera(1200); return { ms, propias: pedidas.filter((u) => !u.startsWith("/falso/") && u !== "/sw.js"), js: pedidas.filter((u) => /^\/(js|css)\//.test(u)).length }; };
let r = await abreOtra();
ok(r.js === 0 && r.propias.includes("/version.json"), "misma versión: nada de js ni css a la red, solo version.json", JSON.stringify(r));
// Las vistas que se cargan al entrar, también de la copia
await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector(".btn-invocar"); ok(!pedidas.some((u) => /gacha/.test(u)), "una vista nueva, también de la copia");
// De vuelta a Hoy, que es lo que espera abreOtra (antes valía, por casualidad, la casilla «.hoy» del calendario del Gacha)
await p.evaluate(() => { location.hash = "#/hoy"; }); await p.waitForSelector(".hoy");
// Versión nueva publicada: se ve a la primera
appendFileSync(D + "/js/ui.js", "\nwindow.__nueva = 1;\n"); version(); r = await abreOtra();
ok(await p.evaluate(() => window.__nueva === 1) && r.js > 30, "versión nueva: a la primera y entera de la red", r.js + " archivos");
await espera(9000); r = await abreOtra();
ok(await p.evaluate(() => window.__nueva === 1) && r.js === 0, "y a la siguiente, de la copia nueva", JSON.stringify(r));
// version.json roto o que falta: la red
writeFileSync(D + "/version.json", "no es json"); r = await abreOtra(); ok(r.js > 30, "version.json roto: todo de la red", r.js + " archivos");
ok(!t.errores.length, "sin errores", t.errores.join(" | "));
await t.cierra(); fin();
