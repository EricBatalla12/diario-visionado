// Las capturas de la pantalla de entrada (fase 5): el Archivo y tres cartas del
// Gacha, tal como salen en la visita (/visita/, con las portadas de verdad).
//
//     node herramientas/capturas-acceso.mjs
//
// Deja web/img/acceso-*.webp. Repetirlo si cambia mucho cómo se ven esas dos.
import { join } from "node:path";
import { sirve, puppeteer, CHROME, WEB, espera } from "./pruebas/lib.mjs";
const IMG = process.env.IMG_DIR || join(WEB, "img");
const CARTAS = ["Cowboy Bebop", "BLEACH", "Sound! Euphonium"];
const srv = await sirve(WEB), b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
// Ni la franja de visita, ni la Navidad, ni avisos, ni el año: la captura vale todo el año
const LIMPIA = `.rotulo-n, .vis-franja, .nieve, .avisos, .buzon-n, .pe-ex, .a-arriba, .amb-crt { display: none !important } .logo::before, .logo::after, .logo-kanji::before, .logo-kanji::after { display: none !important } .pestana :is(.exc, .exclama) { display: none !important }`;
async function abre(w, h, k) {
  const p = await (await b.createBrowserContext()).newPage();
  await p.setViewport({ width: w, height: h, isMobile: w < 720, hasTouch: w < 720, deviceScaleFactor: k });
  await p.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" });
  await p.waitForSelector(".nav .pestana", { timeout: 20000 }); await espera(5000);
  await p.addStyleTag({ content: LIMPIA });
  await p.evaluate(() => { delete document.documentElement.dataset.navidad; });
  return p;
}
const listas = (p) => p.waitForFunction(() => [...document.querySelectorAll("#vista img")].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete && i.naturalWidth), { timeout: 20000 });
const ir = async (p, v) => { await p.evaluate((x) => { location.hash = "#/" + x; }, v); await espera(2500); await listas(p); await espera(600); };

{ const p = await abre(1180, 860, 1.5); await ir(p, "archivo");
  await p.screenshot({ path: join(IMG, "acceso-archivo.webp"), type: "webp", quality: 80 }); }
{ const p = await abre(390, 844, 2); await ir(p, "archivo");
  const y = await p.evaluate(() => { return Math.round(document.querySelector("#coleccion .rotulo-m").getBoundingClientRect().top) - 4; });
  await p.screenshot({ path: join(IMG, "acceso-archivo-movil.webp"), type: "webp", quality: 78, clip: { x: 0, y, width: 390, height: 330 } }); }
{ const p = await abre(1180, 1000, 2); await ir(p, "gacha"); await p.evaluate(() => document.querySelector("[data-modo='album']").click()); await espera(2500); await listas(p);
  // La carta sola, sin nada detrás (esquinas transparentes)
  await p.addStyleTag({ content: `html, body { background: transparent !important } body > :not(#suelta) { display: none !important } #suelta { position: fixed; left: 40px; top: 40px; width: 230px } #suelta .kc { width: 230px; animation: none !important; transform: none !important }` });
  for (const [i, t] of CARTAS.entries()) {
    const ok = await p.evaluate((t) => { const kc = [...document.querySelectorAll("#vista .kc")].find((x) => x.querySelector(".kc-tit").textContent.startsWith(t)); if (!kc) return false;
      document.querySelector("#suelta")?.remove(); const d = document.createElement("div"); d.id = "suelta"; d.append(kc.cloneNode(true)); d.querySelectorAll("img").forEach((i) => { i.loading = "eager"; i.sizes = "460px"; }); document.body.append(d); return true; }, t);
    if (!ok) throw new Error("No está la carta de " + t);
    await espera(1800);
    const r = await p.evaluate(() => { const r = document.querySelector("#suelta .kc").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    await p.screenshot({ path: join(IMG, `acceso-carta-${i + 1}.webp`), type: "webp", quality: 82, omitBackground: true, clip: r });
    console.log(t, Math.round(r.width), Math.round(r.height));
  } }
await b.close(); srv.cierra(); process.exit();
