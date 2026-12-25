// Fase 2 (25-12): sistema visual y navegación. Contraste de 4,5:1, zonas de 44 px, una
// sola letra, colores de nota y de estado sin choques, brillo solo en EX y cartas raras,
// líneas detrás de todo, cabecera en una fila (1024+) y la barra de abajo hasta 1023.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
import { mide } from "./mide.mjs";
const S = process.env.S || "/tmp";
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1024, 768, false], [1440, 900, false]];
const RUTAS = [["#/hoy", ".hoy"], ["#/archivo", "#coleccion .carta"], ["#/perfil/logros", ".p-logros"], ["#/perfil/escaparate", ".escaparate, .pf-pest"], ["#/temporada", "#vista"], ["#/gacha", ".altar, #vista .btn"], ["#/operadores", ".op-tarjeta, .op-carta, #vista"], ["#/tier", ".tier"], ["#/buzon", "#vista"], ["#/ayuda", "#vista"]];
const firma = (p) => p.evaluate((u) => { const d = window.__fakeDb(); return JSON.stringify([d.entradas.filter((e) => e.usuario === u).map((e) => [e.id, e.estado, e.nota, e.progreso, e.anio, e.mes]), (d.cartas || []).length, (d.gacha || []).map((g) => [g.gastados, g.fragmentos])]); }, ERIC);
const ve = async (p, r, sel) => { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(500); await p.evaluate(() => document.querySelector("#avisos")?.replaceChildren()); };
const css = (p, sel, ...pr) => p.evaluate((s, l) => { const n = document.querySelector(s); if (!n) return null; const c = getComputedStyle(n); return l.map((x) => c[x]); }, sel, pr);

for (const [w, h, movil] of ANCHOS) {
  console.log(`\n${w}`);
  const t = await abre({ db: dbBase(60), w, h, movil, fecha: "2026-12-25T12:00:00+01:00" }), { p } = t, dedo = w < 1024;
  await p.waitForSelector(".hoy"); await espera(2000);
  const antes = await firma(p);
  // Navegación
  const nav = await p.evaluate(() => { const c = document.querySelector(".cab").getBoundingClientRect(), n = document.querySelector("#nav").getBoundingClientRect(), ps = [...document.querySelectorAll("#nav .pestana")].map((x) => [x.getBoundingClientRect(), x.querySelector(".pe-t").getBoundingClientRect(), !!x.querySelector("svg")?.checkVisibility()]);
    const q = [...document.querySelectorAll(".logo, .nav > *, .cab-der > *")].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()).filter((r) => r.width > 2);
    return { cab: [c.top, c.height], nav: [n.top, n.bottom], n: ps.length, alt: [...new Set(ps.map(([, r]) => Math.round(r.top)))], corta: ps.filter(([r]) => r.left < 0 || r.right > innerWidth + 1).length, svg: ps.filter((x) => x[2]).length, solapa: q.some((a, i) => q.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)), alto: innerHeight }; });
  ok(nav.n === 6 && nav.corta === 0 && !nav.solapa, "las seis pestañas enteras y sin pisarse con el logo ni los botones", JSON.stringify(nav));
  ok(nav.alt.length === 1, "todas las etiquetas a la misma altura", nav.alt.join());
  if (dedo) ok(Math.abs(nav.nav[1] - nav.alto) < 2 && nav.svg === 6, "barra abajo, y la elegida conserva su dibujo", nav.svg);
  else ok(nav.nav[0] === nav.cab[0] && nav.cab[1] <= 64, "cabecera y menú en una fila de 64 px", nav.cab.join());
  const tit = parseFloat((await css(p, ".vista-tit span", "fontSize"))[0]); ok(tit <= 44, "título de 44 px como mucho", tit);
  ok(+(await css(p, ".amb-crt", "zIndex"))[0] < 0, "las líneas, detrás de todo");
  // Todas las pantallas
  for (const [r, sel] of RUTAS) {
    await ve(p, r, sel); const m = await p.evaluate(mide);
    ok(m.ancho <= 0, `${r}: sin scroll horizontal`, m.ancho);
    ok(!m.poco.length, `${r}: texto a 4,5:1 o más`, m.poco.slice(0, 4).join(" | "));
    if (dedo) ok(!m.chico.length, `${r}: lo que se pulsa, 44 × 44`, m.chico.slice(0, 5).join(" | "));
    ok(m.letras.every((x) => /Chakra Petch|Shippori|Dela Gothic|Zen Kaku|system-ui/.test(x)), `${r}: una sans, la serif y los kanji`, m.letras.join());
  }
  // Colores: Pendiente es un contorno; el brillo, solo en EX
  await ve(p, "#/archivo", "#coleccion .carta");
  const pe = await css(p, '#coleccion .carta-estado[style*="--e-pendiente"]', "color", "backgroundColor", "boxShadow");
  ok(!pe || (pe[0] === "rgb(233, 223, 201)" && /rgba\(6, 6, 9/.test(pe[1]) && /inset/.test(pe[2])), "Pendiente, contorno crema sin relleno", pe?.join(" "));
  const br = await p.$$eval("#coleccion .carta", (l) => l.filter((c) => !c.classList.contains("r-ex") && [c, ...c.querySelectorAll("*")].some((x) => [getComputedStyle(x).boxShadow, getComputedStyle(x).textShadow].some((v) => v.split(/, (?=rgb|color)/).some((y) => /\) 0px 0px [1-9]/.test(y) && !/^rgba?\(0, 0, 0/.test(y))))).map((c) => c.className));
  ok(!br.length, "sin nota EX, la carta no brilla", br.slice(0, 2).join(" | "));
  // Ficha
  await p.evaluate(() => document.querySelector("#coleccion .carta").click()); await p.waitForSelector("dialog[open] .reg-estados", { timeout: 9000 }); await espera(1200);
  const f = await p.evaluate(mide); ok(!f.poco.length, "ficha: contraste", f.poco.slice(0, 4).join(" | "));
  if (dedo) ok(!f.chico.length, "ficha: 44 × 44 (estados, − y ＋, «Quitar nota»)", f.chico.slice(0, 6).join(" | "));
  await p.screenshot({ path: `${S}/fase2-ficha-${w}.png` });
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  // Teclado: el foco se ve en el menú
  await ve(p, "#/hoy", ".hoy"); await p.evaluate(() => document.querySelector("#nav .pestana").focus()); await p.keyboard.press("Tab");
  const fo = await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return [a.className, s.outlineStyle, s.outlineWidth]; });
  ok(/pestana/.test(fo[0]) && fo[1] !== "none" && parseFloat(fo[2]) >= 1, "con el tabulador se ve dónde estás", fo.join(" "));
  // Menú ⋮ abierto por encima de la barra
  await p.click("#btn-menu"); await espera(400);
  ok(await p.evaluate(() => { const r = document.querySelector(".menu").getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return !!x?.closest(".menu") && r.right <= innerWidth; }), "el menú ⋮ sale por encima de todo");
  await p.keyboard.press("Escape");
  // Visitando a otro, la elegida se lee
  await ve(p, "#/@kai/archivo", "#coleccion"); const v = await css(p, ".visita-pest a.on", "color", "backgroundColor");
  ok(v?.[0] === "rgb(57, 216, 255)" && /, 0\)$|transparent/.test(v[1]), "en el perfil de otro, la elegida se lee (cian sobre negro)", v?.join(" "));
  ok(await firma(p) === antes, "notas, estados, cartas y tickets, intactos");
  ok(!t.errores?.length, "sin errores", t.errores?.slice(0, 2).join(" | ") ?? "");
  await t.cierra();
}
fin();
