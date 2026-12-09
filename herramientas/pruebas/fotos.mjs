// Fotos de eventos (0.9.3, punto 29): subir (reducida y sin EXIF), pie, tope de
// 3, quién las ve, quitar, ficheros huérfanos, widget del escaparate y la base
// de datos sin la migración. Storage es la imitación de fake-sb.js (sb.cajon).
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const soy = async (p, u, hash) => { await p.evaluate((u, h) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash); await espera(2600); };
// Una foto de 3200×2400 en JPEG con un bloque EXIF que lleva «GPS-SECRETO»
const sube = (p) => p.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 3200; c.height = 2400;
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 3200, 2400); g.addColorStop(0, "#ff6b1a"); g.addColorStop(1, "#39d8ff"); x.fillStyle = g; x.fillRect(0, 0, 3200, 2400);
  for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i % 360} 70% 50%)`; x.fillRect((i * 97) % 3200, (i * 61) % 2400, 30, 30); }
  const jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/jpeg", 0.95))).arrayBuffer());
  const marca = new TextEncoder().encode("Exif\0\0GPS-SECRETO-40.4168N-3.7038W");
  const app1 = new Uint8Array([0xff, 0xe1, (marca.length + 2) >> 8, (marca.length + 2) & 255, ...marca]);
  const conExif = new Uint8Array([...jpg.slice(0, 2), ...app1, ...jpg.slice(2)]);
  const f = new File([conExif], "salon-del-manga.jpg", { type: "image/jpeg" });
  const dt = new DataTransfer(); dt.items.add(f);
  const i = document.querySelector("[data-sube]"); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true }));
  return f.size;
});
const D = (p) => p.evaluate(() => window.__fakeDb());
const cajon = (p) => p.evaluate(() => window.__fakeCajon());

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30); db.perfiles[0] = { ...db.perfiles[0], privado: true, escaparate: { w: ["favoritos", "cartas"] } };
  db.permisos = [{ dueno: ERIC, invitado: KAI, creado: "2026-12-01T00:00:00Z" }];
  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => localStorage.removeItem("fake-sb-cajon"));
  await p.evaluate(() => { location.hash = "#/perfil/editar-fotos"; }); await p.waitForSelector("[data-sube]"); await espera(300);
  // 0.9.4: «como tu archivo» (privado) pasa a «amigos»; el permiso de Kai, a una solicitud que mantiene el acceso
  ok(await p.evaluate(() => document.querySelector('[data-fve="amigos"]')?.getAttribute("aria-checked") === "true"), `${w}: lo de antes («como tu archivo», privado) queda en «amigos»`);
  // Subir
  const antes = await sube(p); await p.waitForFunction(() => document.querySelectorAll(".ft-item").length === 1, { timeout: 15000 }); await espera(800);
  let d = await D(p), cj = await cajon(p);
  const ruta = d.fotos[0]?.ruta, dato = cj[ruta] || "";
  const bytes = Buffer.from(dato.split(",")[1] || "", "base64");
  ok(d.fotos.length === 1 && ruta.startsWith(ERIC + "/") && /\.(webp|jpg)$/.test(ruta), `${w}: sube a tu carpeta y pone la fila`, ruta);
  ok(bytes.length > 0 && bytes.length <= 580 * 1024 && bytes.length < antes, `${w}: reducida`, `${Math.round(antes / 1024)} KB → ${Math.round(bytes.length / 1024)} KB`);
  ok(Math.max(d.fotos[0].ancho, d.fotos[0].alto) === 1600, `${w}: a 1600 px de lado`, `${d.fotos[0].ancho}×${d.fotos[0].alto}`);
  ok(!bytes.includes(Buffer.from("GPS-SECRETO")), `${w}: sin los datos EXIF (ni el GPS)`);
  ok(d.perfiles[0].escaparate.w.includes("fotos"), `${w}: el widget se pone solo en el escaparate`, d.perfiles[0].escaparate.w.join());
  // Pie
  await p.evaluate(() => { const i = document.querySelector("[data-pie]"); i.value = "Salón del Manga 2026"; i.dispatchEvent(new Event("change", { bubbles: true })); }); await espera(400);
  ok((await D(p)).fotos[0].pie === "Salón del Manga 2026", `${w}: el pie se guarda`);
  // Hasta 3
  await sube(p); await p.waitForFunction(() => document.querySelectorAll(".ft-item").length === 2, { timeout: 15000 }); await espera(300);
  await sube(p); await p.waitForFunction(() => document.querySelectorAll(".ft-item").length === 3, { timeout: 15000 }); await espera(300);
  ok(await p.evaluate(() => !document.querySelector("[data-sube]")), `${w}: con 3, no hay hueco para otra`);
  const cuarta = await p.evaluate(async (yo) => { const n = await import("/js/nube.js"); const b = new Blob([new Uint8Array(100)], { type: "image/webp" }); try { await n.subeFoto(yo, { blob: b, ext: "webp", ancho: 10, alto: 10 }); return "subió"; } catch (e) { return e.message; } }, ERIC);
  ok(/Como mucho 3/.test(cuarta) && Object.keys(await cajon(p)).length === 3, `${w}: la cuarta, ni a mano`, cuarta);
  await p.screenshot({ path: `${S}/fotos-editar-${w}.png`, fullPage: false });
  // En el perfil: polaroids y en grande
  await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".ft-pola", { timeout: 8000 }); await espera(400);
  ok(await p.evaluate(() => document.querySelectorAll(".ft-pola").length === 3 && /Salón del Manga/.test(document.querySelector(".wg-fotos").textContent)), `${w}: el widget, con las 3 y el pie`);
  await p.evaluate(() => document.querySelector(".wg-fotos").scrollIntoView({ block: "center" })); await espera(300);
  await (await p.$(".wg-fotos")).screenshot({ path: `${S}/fotos-widget-${w}.png` });
  await p.evaluate(() => document.querySelector(".ft-pola").click()); await espera(300);
  ok(await p.evaluate(() => document.querySelector("dialog.ft-caja[open] img")?.naturalWidth > 0), `${w}: al tocarla, en grande`);
  await p.keyboard.press("ArrowRight"); await espera(100); ok(await p.evaluate(() => !/Salón/.test(document.querySelector("dialog.ft-caja").textContent)), `${w}: → pasa a la siguiente`);
  await p.keyboard.press("Escape"); await espera(200);
  // Kai tiene permiso para ver el archivo (privado) de Eric: con «como tu archivo», las ve
  await soy(p, KAI, "#/@eric/perfil"); await p.waitForSelector(".escaparate", { timeout: 8000 }); await espera(1200);
  ok(await p.evaluate(() => document.querySelectorAll(".ft-pola").length) === 3, `${w}: Kai (con permiso) las ve`);
  // Eric pone «solo yo»: Kai ya no las ve y el widget no sale
  await soy(p, ERIC, "#/perfil/editar-fotos"); await p.waitForSelector('[data-fve="nadie"]'); await p.evaluate(() => document.querySelector('[data-fve="nadie"]').click()); await espera(500);
  ok((await D(p)).perfiles[0].fotos_ve === "nadie", `${w}: «solo yo» se guarda`);
  await soy(p, KAI, "#/@eric/perfil"); await p.waitForSelector(".escaparate", { timeout: 8000 }); await espera(1200);
  ok(await p.evaluate(() => !document.querySelector(".wg-fotos")), `${w}: con «solo yo», Kai no ve el widget`);
  // Quitar (dos pulsaciones) y huérfanos
  await soy(p, ERIC, "#/perfil/editar-fotos"); await p.waitForSelector("[data-quita]"); await espera(300);
  await p.evaluate(() => document.querySelector("[data-quita]").click()); await espera(100); await p.evaluate(() => document.querySelector("[data-quita]").click()); await espera(800);
  d = await D(p); cj = await cajon(p);
  ok(d.fotos.length === 2 && Object.keys(cj).length === 2 && !cj[ruta], `${w}: quitar borra la fila y el fichero`);
  await p.evaluate((yo) => { const f = JSON.parse(localStorage.getItem("fake-sb-cajon")); f[`${yo}/00000000-0000-4000-8000-000000000999.webp`] = "data:image/webp;base64,AA=="; localStorage.setItem("fake-sb-cajon", JSON.stringify(f)); }, ERIC);
  await p.evaluate(() => { location.hash = "#/perfil"; }); await espera(400); await p.evaluate(() => { location.hash = "#/perfil/editar-fotos"; }); await espera(1500);
  ok(Object.keys(await cajon(p)).length === 2, `${w}: el fichero sin fila se limpia solo`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  // Al borrar la cuenta, los ficheros también
  await p.evaluate(async (yo) => { const n = await import("/js/nube.js"); await n.borraTodasFotos(yo); }, ERIC);
  ok(Object.keys(await cajon(p)).length === 0, `${w}: borrar la cuenta borra los ficheros`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}

// Sin la migración: la pestaña lo dice, el widget no sale y nada falla
{
  const db = dbBase(20); db.perfiles[0] = { ...db.perfiles[0], escaparate: { w: ["fotos", "favoritos"] } };
  const t = await abre({ db, w: 1300, h: 900, ls: { "fake-sinfotos": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".escaparate"); await espera(1000);
  ok(await p.evaluate(() => !document.querySelector(".ft-pola")), "sin migración: no salen fotos");
  await p.evaluate(() => { location.hash = "#/perfil/editar-fotos"; }); await espera(1200);
  ok(/aún no están disponibles/.test(await p.evaluate(() => document.querySelector("#ajustes-fotos").textContent)), "y la pestaña lo explica");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
