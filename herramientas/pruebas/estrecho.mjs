// Móvil (Eric, 21-12): la cabecera del Archivo, compacta (estados en una fila que
// se desliza, herramientas en otra) y, en Editar perfil → Cuenta, un correo largo
// no saca «Desenlazar» de la pantalla.
import { ok, fin, abre, espera } from "./lib.mjs";
const S = process.env.S || "/tmp";
for (const [w, letra] of [[390, 1], [390, 1.3], [300, 1]]) {
  const q = `${w}px${letra > 1 ? " letra grande" : ""}`;
  const tt = await abre({ w, h: 844, movil: true }), { p } = tt;
  if (letra > 1) await p.evaluateOnNewDocument((l) => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = `${16 * l}px`; document.documentElement.style.zoom = l; }); }, letra);
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/archivo"; }); await p.waitForSelector("#coleccion .carta, #coleccion .rejilla", { timeout: 9000 }); await espera(500);
  let v = await p.evaluate(() => {
    const ch = document.querySelector(".filtros > .chips"), fila = document.querySelector(".filtros-fila");
    // 22-12: por debajo de 360 px el buscador va en su propia fila (con ⊞ ya no cabía): se miran las herramientas
    const cs = [...fila.children].filter((x) => x.offsetParent && !(innerWidth <= 360 && x.classList.contains("campo-busca"))).map((x) => { const r = x.getBoundingClientRect(); return (r.top + r.bottom) / 2; }), filas = Math.max(...cs) - Math.min(...cs) < 8 ? 1 : 2;
    const col = document.querySelector("#coleccion").getBoundingClientRect().top, hud = document.querySelector(".hud-cifras").getBoundingClientRect().top;
    return { chipsUnaFila: new Set([...ch.children].map((x) => Math.round(x.getBoundingClientRect().top))).size === 1, desliza: ch.scrollWidth > ch.clientWidth ? getComputedStyle(ch).overflowX : "cabe",
      filas, alto: Math.round(col - hud), ancho: document.documentElement.scrollWidth, partido: [...ch.children].some((x) => x.getBoundingClientRect().height > 44) };
  });
  ok(v.chipsUnaFila && v.desliza !== "visible" && !v.partido, `${q}: los estados en una fila que se desliza`, JSON.stringify(v));
  ok(v.filas === 1, `${q}: las herramientas en una fila`, JSON.stringify(v));
  ok(v.alto <= 260 && v.ancho <= w, `${q}: la cabecera ocupa poco (${v.alto} px) y no se sale`, JSON.stringify(v));
  await p.screenshot({ path: `${S}/estrecho-archivo-${w}${letra > 1 ? "-grande" : ""}.png` });
  // Vista en un botón: se ve el de la otra vista, y al tocarlo cambia
  await p.evaluate(() => [...document.querySelectorAll(".conmuta button")].find((b) => b.offsetParent).click()); await espera(400);
  ok(await p.evaluate(() => !!document.querySelector(".dossier, .ds-fila, #coleccion table, #coleccion .lista") || document.querySelector('.conmuta [data-v="dossier"]').classList.contains("on")), `${q}: el botón de la vista cambia a la lista`);
  await p.evaluate(() => [...document.querySelectorAll(".conmuta button")].find((b) => b.offsetParent).click()); await espera(300);
  // Cuenta con dos formas de entrar y correos largos
  await p.evaluate(() => { location.hash = "#/perfil/editar-cuenta"; }); await p.waitForSelector(".cu-prov", { timeout: 9000 }); await espera(400);
  await p.evaluate(() => document.querySelectorAll(".cu-prov .cu-d small").forEach((s) => { s.textContent = "Enlazada · ericbatalla17correolargo@gmail.com"; }));
  await p.evaluate(() => { const li = document.querySelector(".cu-prov"); if (!li.querySelector(".btn")) li.insertAdjacentHTML("beforeend", '<button class="btn">Desenlazar</button>'); });
  v = await p.evaluate(() => { const vw = document.documentElement.clientWidth; return { fuera: [...document.querySelectorAll(".cu-prov, .cu-prov .btn")].map((x) => Math.round(x.getBoundingClientRect().right)).filter((r) => r > vw), vw }; });
  ok(!v.fuera.length, `${q}: en Cuenta nada se sale con un correo largo`, JSON.stringify(v));
  await p.evaluate(() => document.querySelector(".cu-lista").scrollIntoView({ block: "center" }));
  await p.screenshot({ path: `${S}/estrecho-cuenta-${w}${letra > 1 ? "-grande" : ""}.png` });
  ok(!tt.errores.length, `${q}: sin errores`, tt.errores.join(" | "));
  await tt.cierra();
}
fin();
