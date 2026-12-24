// 1.0.3: los errores de la web llegan a Admin → Errores: limpios (sin correos, alias,
// direcciones ni ids), sin ruido (red, extensiones…), y el admin los ve y los quita.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const bd = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("fake-sb-db")).fallos_web);
const db = dbBase(20); db.admins = [{ usuario: ERIC }];
const t = await abre({ db, ses: undefined, w: 1300, h: 900 }), { p } = t;
await p.waitForSelector(".pestana"); await espera(800);
const lanza = (m, pila) => p.evaluate(([m, pila]) => { const e = new Error(m); e.stack = pila ? pila.replaceAll("@@", location.origin) : e.stack; dispatchEvent(new ErrorEvent("error", { error: e, message: m })); }, [m, pila]);
const NUESTRA = "Error\n    at f (@@/js/ficha.js?x=1:361:12)\n    at @@/js/app.js:9:1";
await lanza("Cannot read properties of null (reading 'nota') de eric@correo.com, @kai_01 en https://x.com/a?b=1 y 123456", NUESTRA);
await lanza("Cannot read properties of null (reading 'nota') de eric@correo.com, @kai_01 en https://x.com/a?b=1 y 123456", NUESTRA);
await espera(400);
let l = await bd(p);
ok(l.length === 1 && l[0].veces === 1, "uno repetido en la misma visita, una vez", JSON.stringify(l).slice(0, 200));
ok(l[0]?.mensaje === "Cannot read properties of null (reading 'nota') de (correo), @… en (dirección) y N", "limpio de datos", l[0]?.mensaje);
ok(l[0]?.donde === "ficha.js:361" && l[0]?.vista === "hoy" && /Chrome · ordenador/.test(l[0]?.navegador) && l[0]?.version, "dónde, pantalla, versión y navegador", JSON.stringify(l[0]));
ok(!JSON.stringify(l).includes(ERIC), "sin decir de quién");
await lanza("Failed to fetch", NUESTRA); await lanza("ResizeObserver loop", NUESTRA); await lanza("algo de una extensión", "Error\n at chrome-extension://abc/x.js:1:1");
await p.evaluate((o) => { const e = new Error("promesa rota"); e.stack = `Error\n at ${location.origin}/js/hoy.js:7:1`; dispatchEvent(new PromiseRejectionEvent("unhandledrejection", { promise: Promise.resolve(), reason: e })); });
for (let i = 0; i < 8; i++) await lanza("otro " + "abcdefgh"[i], NUESTRA);
await espera(700); l = await bd(p);
ok(l.length === 5 && l.some((f) => f.mensaje === "promesa rota") && !l.some((f) => /fetch|Resize|extensi/.test(f.mensaje)), "ni red ni extensiones, y 5 por visita", l.map((f) => f.mensaje).join(" / "));
// El admin: el número en el menú, la lista y quitar
await p.reload(); await p.waitForSelector(".pestana");
await p.waitForFunction(() => document.querySelector("#menu .menu-admin")?.hidden === false, { timeout: 8000 }).catch(() => {});
ok(await p.evaluate(() => document.querySelector("#menu .menu-admin")?.textContent) === "5", "el número en el menú del admin");
await p.evaluate(() => { location.hash = "#/admin/errores"; }); await p.waitForSelector(".err-lista li"); await espera(400);
ok(await p.evaluate(() => document.querySelectorAll(".err-lista li").length === 5 && document.querySelectorAll(".err-lista b").length === 5), "los 5, marcados como nuevos");
await p.screenshot({ path: `${S}/errores.png` });
ok(await p.evaluate(() => document.querySelector("#menu .menu-admin").hidden), "al mirarlos, el número se va");
await p.evaluate(() => document.querySelector("[data-err]").click()); await espera(500); ok((await bd(p)).length === 4, "quitar uno");
await p.evaluate(() => document.querySelector("[data-err-todos]").click()); await espera(500); ok((await bd(p)).length === 0 && /Ningún error/.test(await p.evaluate(() => document.querySelector("#adm").textContent)), "quitar todos");
ok(!t.errores.filter((e) => !/otro|promesa|Cannot read|extensi|Resize|fetch/.test(e)).length, "sin errores de verdad", t.errores.join(" | ").slice(0, 300)); await t.cierra();
{ const m = await abre({ db: (() => { const d = dbBase(20); d.admins = [{ usuario: ERIC }]; return d; })(), w: 390, h: 844, movil: true, ls: { "fake-sin106": "1" } }); await m.p.evaluate(() => { location.hash = "#/admin/errores"; }); await m.p.waitForSelector("#adm .vacio").catch(() => {}); 
  ok(/2027-01-06/.test(await m.p.evaluate(() => document.querySelector("#adm")?.textContent || "")) && !m.errores.length, "sin la migración, lo dice", m.errores.join(" | ").slice(0, 200)); await m.cierra(); }
fin();
