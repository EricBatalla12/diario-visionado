// «Echar un vistazo» (1.0, AA): /visita/ abre KIROKU con datos de ejemplo y
// sin cuenta. Lo importante: que no toque nada de la web de verdad (ni
// localStorage, ni IndexedDB, ni el service worker, ni Supabase) y que lo que
// se toque se quede en la pestaña.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { abre, sirve, puppeteer, CHROME, WEB, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || tmpdir();
const PIX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

// 0. La página está al día con web/index.html
let alDia = true;
try { execFileSync("python3", [join(WEB, "../herramientas/visita.py"), "--mira"]); } catch { alDia = false; }
ok(alDia, "web/visita/index.html está al día (visita.py --mira)");

// 1. La entrada de la web lleva el botón
{
  const t = await abre({ ses: null }), { p } = t;
  await p.waitForSelector(".ac-visita", { timeout: 8000 }).catch(() => {});
  const a = await p.$eval(".ac-visita", (x) => x.getAttribute("href")).catch(() => null);
  ok(a === "/visita/#/hoy", "«Probar sin cuenta» en la pantalla de entrada", a);
  await t.cierra();
}

const srv = await sirve(WEB);
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: mkdtempSync(join(tmpdir(), "kv-")), args: ["--no-sandbox", "--hide-scrollbars"] });
const pet = [], errores = [];
async function pagina(w = 1300, h = 900, movil = false) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h, isMobile: movil, hasTouch: movil, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => errores.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errores.push("console: " + m.text()); });
  p.on("dialog", (d) => d.accept());
  // 22-12: «Empezar de nuevo» pregunta con la ventana propia (pregunta en ui.js): sí
  await p.evaluateOnNewDocument(() => new MutationObserver(() => setTimeout(() => document.querySelector("dialog.pregunta[open] [data-si]")?.click(), 0)).observe(document, { childList: true, subtree: true }));
  await p.setRequestInterception(true);
  p.on("request", (r) => {
    const u = r.url(); pet.push(u);
    if (u.startsWith(srv.url) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    if (/graphql\.anilist/.test(u)) {
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" } });
      return r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ data: { Page: { media: [], airingSchedules: [], pageInfo: { hasNextPage: false } }, Media: null } }) });
    }
    if (r.resourceType() === "image") return r.respond({ status: 200, contentType: "image/png", body: PIX });
    return r.abort();
  });
  return p;
}
// Nada tapa la franja (avisos de una vez, la animación de entrada)
const libre = (p) => p.evaluate(() => [...document.querySelectorAll(".vis-acc button")].every((x) => { const r = x.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === x; }));
const lista = async (p) => { await p.waitForSelector(".vis-franja", { timeout: 15000 }); await p.waitForSelector(".nav .pestana", { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector(".arranque"), { timeout: 15000 }).catch(() => {}); await espera(600); };
const contar = (p) => p.evaluate(() => window.__fakeDb().mensajes.length);

// 2. Lo de la web de verdad, antes de la visita
const real = await pagina();
await real.goto(srv.url + "/version.json");
await real.evaluate(() => { localStorage.setItem("kiroku:centinela", "1"); localStorage.setItem("sb-ihxokfwwoxzrynhfoips-auth-token", "de-verdad"); });

// 3. La visita
const p = await pagina();
await p.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" });
await lista(p);
const v = await p.evaluate(() => ({
  aislado: localStorage === sessionStorage, idb: typeof indexedDB, nombre: document.querySelector(".cab")?.textContent || "",
  sal: document.querySelector('[data-acc="sal"]')?.textContent, franja: document.querySelector(".vis-franja")?.textContent.replace(/\s+/g, " ").trim(),
  titulo: document.title, entradas: window.__fakeDb().entradas.filter((e) => e.usuario.startsWith("1111")).length,
  ultimo: Math.max(...window.__fakeDb().mensajes.map((m) => Date.parse(m.creado))),
}));
ok(v.aislado && v.idb === "undefined", "localStorage es el de la pestaña y no hay IndexedDB", JSON.stringify([v.aislado, v.idb]));
ok(/Visitante/i.test(v.nombre), "entra como Visitante");
ok(/Estás de visita/.test(v.franja) && /Crear mi cuenta/.test(v.franja), "la franja de arriba", v.franja.slice(0, 80));
ok(await libre(p), "nada tapa la franja (sin avisos de normas, ranking ni novedades)");
ok(/Salir de la visita/.test(v.sal || ""), "⋮ dice «Salir de la visita»", v.sal);
ok(v.entradas > 80, "con un archivo de ejemplo", v.entradas);
ok(Math.abs(Date.now() - v.ultimo) < 3600e3, "las fechas se mueven a hoy (el último mensaje, de hace minutos)", Math.round((Date.now() - v.ultimo) / 60e3) + " min");
await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(1500);
ok(await p.$$eval(".carta, .kc, [data-id]", (x) => x.length) > 20, "el Archivo tiene cartas");
await p.screenshot({ path: `${S}/visita-archivo-1300.png` });

// Lo que no tiene sentido sin cuenta, escondido
const oculto = await p.evaluate(() => ({ borra: document.querySelector('[data-acc="borra-cuenta"]').hidden, instalar: document.querySelector('[data-acc="instalar"]').hidden }));
ok(oculto.borra && oculto.instalar, "⋮ sin «Borrar cuenta» ni «Instalar»", JSON.stringify(oculto));
await p.evaluate(() => { location.hash = "#/perfil/editar-cuenta"; }); await p.waitForSelector("#ajustes-visita", { timeout: 8000 }).catch(() => {});
const cu = await p.evaluate(() => ({ visita: !!document.querySelector("#ajustes-visita [data-vis-crea]"), cuenta: !!document.querySelector("#ajustes-cuenta"), cal: !!document.querySelector("#ajustes-calendario") }));
ok(cu.visita && !cu.cuenta && !cu.cal, "Editar perfil → Cuenta: solo «Crear mi cuenta» (sin enlazar ni calendario)", JSON.stringify(cu));
await p.evaluate(() => { location.hash = "#/perfil/editar-privacidad"; }); await p.waitForSelector("#privacidad", { timeout: 8000 }).catch(() => {});
ok(!(await p.$("#ajustes-publico")), "Privacidad, sin el enlace público");
await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector("[data-copia]", { timeout: 8000 }).catch(() => {}); await espera(800);
ok(await p.evaluate(() => document.querySelector("[data-copia]")?.hidden !== false && !document.querySelector(".inv")), "Gente, sin invitar");

// Escribir a Kai: se queda en la pestaña
const antes = await contar(p);
await p.evaluate(() => { location.hash = "#/buzon/mensajes/kai"; }); await p.waitForSelector(".msj-m", { timeout: 10000 }).catch(() => {}); await espera(500);
await p.evaluate(() => { const f = document.querySelector(".msj-form"); f.t.value = "Hola desde la visita"; f.t.dispatchEvent(new Event("input", { bubbles: true })); f.requestSubmit(); }); await espera(1000);
if (await contar(p) !== antes + 1) { await p.screenshot({ path: `${S}/visita-msj-falla.png` }); console.log(await p.evaluate(() => document.querySelector("#buzon-lista, .msj-chat")?.textContent.replace(/\s+/g, " ").slice(0, 300))); }
ok(await contar(p) === antes + 1, "se puede escribir (en la imitación)");
await p.reload({ waitUntil: "load" }); await lista(p);
ok(await contar(p) === antes + 1, "al recargar sigue ahí");

// 4. Nada de la web de verdad ha cambiado
await real.reload();
const r = await real.evaluate(async () => ({ claves: Object.keys(localStorage).sort(), bds: (await indexedDB.databases()).map((x) => x.name), sw: (await navigator.serviceWorker.getRegistrations()).length }));
ok(JSON.stringify(r.claves) === JSON.stringify(["kiroku:centinela", "sb-ihxokfwwoxzrynhfoips-auth-token"]), "el localStorage de la web no se ha tocado", r.claves.join(", "));
ok(!r.bds.includes("kiroku"), "sin copia en IndexedDB", r.bds.join(","));
ok(r.sw === 0, "sin service worker");
ok(!pet.some((u) => /supabase\.co/.test(u)), "ni una petición a Supabase");
const bloqueado = await p.evaluate(() => fetch("https://ihxokfwwoxzrynhfoips.supabase.co/rest/v1/").then(() => "pasó", (e) => "bloqueado"));
ok(bloqueado === "bloqueado" && !pet.some((u) => /supabase\.co/.test(u)), "la CSP no deja hablar con Supabase", bloqueado);

// 5. Otra pestaña empieza de cero; «Empezar de nuevo» también
const p2 = await pagina();
await p2.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" }); await lista(p2);
ok(await contar(p2) === antes, "otra pestaña empieza con los datos de ejemplo");
await p2.close();
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.evaluate(() => document.querySelector('#menu [data-vis="otra"]').click())]); await lista(p);
ok(await contar(p) === antes, "«Empezar de nuevo» vuelve a los datos de ejemplo");

// 6. «Crear mi cuenta» sale a la entrada y borra la pestaña
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.click('[data-vis="crea"]')]);
await espera(400);
const fuera = await p.evaluate(() => ({ ruta: location.pathname, db: sessionStorage.getItem("fake-sb-db") }));
ok(fuera.ruta === "/" && !fuera.db, "«Crear mi cuenta» lleva a la entrada y borra la visita", JSON.stringify({ ruta: fuera.ruta, db: !!fuera.db }));

// 7. En el móvil
const m = await pagina(390, 844, true);
await m.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" }); await lista(m);
const mv = await m.evaluate(() => ({ ancho: document.documentElement.scrollWidth, fr: document.querySelector(".vis-franja").getBoundingClientRect().height, btn: [...document.querySelectorAll(".vis-acc button")].map((x) => x.getBoundingClientRect().height) }));
ok(mv.ancho <= 390, "en el móvil no se sale de lado", mv.ancho);
ok(mv.fr < 140 && mv.btn.every((h) => h >= 34), "la franja cabe y los botones se pueden tocar", JSON.stringify(mv));
await m.screenshot({ path: `${S}/visita-hoy-390.png` });
await p.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" }).catch(() => {});
await lista(p).catch(() => {}); await p.screenshot({ path: `${S}/visita-hoy-1300.png` });

// Los avisos de la CSP de la prueba de arriba (el fetch a Supabase a propósito) no cuentan
const malos = errores.filter((e) => !/supabase\.co.*(Content Security Policy|violates)|Content Security Policy.*supabase|cannot load https:\/\/ihxokfwwoxzrynhfoips/.test(e));
ok(!malos.length, "sin errores", malos.slice(0, 3).join(" | "));
await b.close(); srv.cierra();
fin();
