// Recarga sola con una versión nueva (version.js, Eric 13-12). Se imita una
// versión nueva cambiando lo que contesta /version.json y «volviendo» a la
// pestaña con un visibilitychange.
import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
const LS = { "kiroku:prueba-version": "1" };
// Hace que /version.json conteste otro id y marca la página (la marca se va al recargar)
const nuevaVersion = (p, id) => p.evaluate((id) => {
  window.__marca = 1;
  const f = window.fetch;
  window.fetch = (u, ...r) => String(u).includes("/version.json") ? Promise.resolve(new Response(JSON.stringify({ id, archivos: {} }))) : f(u, ...r);
}, id);
const vuelve = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const sigue = (p) => p.evaluate(() => window.__marca === 1);
const listo = async (p) => { await p.waitForSelector(".hoy, .archivo, #coleccion"); await espera(900); };

for (const [w, movil] of [[1400, false], [390, true]]) {
  console.log(w);
  // 1. Tranquilo: al volver a la pestaña, recarga
  let t = await abre({ db: dbBase(30), w, h: 900, movil, ls: LS }), { p } = t;
  await listo(p);
  ok(await p.evaluate(async () => (await import("/js/version.js"))._estado().mia?.length === 16), "al arrancar sabe su versión");
  await nuevaVersion(p, "nueva00000000001");
  await vuelve(p); await espera(2500);
  ok(!(await sigue(p)), "versión nueva y nada a medias: recarga al volver");
  await listo(p); await espera(1500);
  ok(await p.evaluate(() => [...document.querySelectorAll("#avisos *")].some((e) => /puesto al día/.test(e.textContent))), "y avisa de que se ha puesto al día");
  // 2. Si la «nueva» vuelve a salir tras recargar (Cloudflare a medias), no insiste
  await nuevaVersion(p, "nueva00000000001");
  await vuelve(p); await espera(2500);
  ok(await sigue(p), "la misma versión otra vez: no recarga en bucle");
  await t.cierra();

  // 3. A medias (un diálogo abierto): no recarga al volver; sí al cambiar de pestaña
  t = await abre({ db: dbBase(30), w, h: 900, movil, ls: LS }); ({ p } = t);
  await listo(p);
  await nuevaVersion(p, "nueva00000000002");
  await p.evaluate(() => { const d = document.createElement("dialog"); d.id = "dlg-prueba"; d.textContent = "a medias"; document.body.append(d); d.showModal(); });
  await vuelve(p); await espera(2500);
  ok(await sigue(p) && await p.evaluate(async () => (await import("/js/version.js"))._estado().nueva === "nueva00000000002"), "con un diálogo abierto no recarga, pero se acuerda");
  await p.evaluate(() => document.querySelector("#dlg-prueba").close());
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(2500);
  ok(!(await sigue(p)) && await p.evaluate(() => location.hash) === "#/archivo", "al cambiar de pestaña, recarga y sale en esa pestaña");
  await t.cierra();

  // 4. Escribiendo en un campo: tampoco
  t = await abre({ db: dbBase(30), w, h: 900, movil, ls: LS }); ({ p } = t);
  await listo(p);
  await nuevaVersion(p, "nueva00000000003");
  await p.evaluate(() => { const i = document.createElement("input"); i.id = "inp-prueba"; document.body.append(i); i.focus(); });
  await vuelve(p); await espera(2500);
  ok(await sigue(p), "escribiendo en un campo: no recarga");
  // 5 (21-12). …pero sale la franja con «↻ Recargar», y al pulsarla recarga
  let fr = await p.evaluate(() => { const f = document.querySelector(".vn-franja"); if (!f) return null; const r = f.getBoundingClientRect();
    return { txt: f.textContent, dentro: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, tapa: !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(".vn-franja") }; });
  ok(fr && /versión nueva/.test(fr.txt) && /Recargar/.test(fr.txt) && fr.dentro && fr.tapa, "sale la franja «Hay una versión nueva» con «↻ Recargar», a la vista", JSON.stringify(fr));
  await p.screenshot({ path: `${process.env.S || "/tmp"}/version-franja-${w}.png` });
  await p.evaluate(() => { document.querySelector("#inp-prueba").blur(); document.querySelector("[data-vn-recarga]").click(); }); await espera(2500);
  ok(!(await sigue(p)), "«↻ Recargar» recarga");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// 5. En la página de pruebas sin pedirlo, ni mira version.json (no molesta a las demás pruebas)
{ const t = await abre({ db: dbBase(30), w: 1400, h: 900 }), { p } = t;
  await listo(p);
  await nuevaVersion(p, "nueva00000000004");
  await vuelve(p); await espera(2000);
  ok(await sigue(p) && await p.evaluate(async () => (await import("/js/version.js"))._estado().mia === null), "apagado en la página de pruebas salvo que se pida");
  await t.cierra(); }
fin();
