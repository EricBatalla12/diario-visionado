// Fase 2 (25-12): sistema visual y navegación. Contraste de 4,5:1, zonas de 44 px, una
// sola letra, colores de nota y de estado sin choques, brillo solo en EX y cartas raras,
// líneas detrás de todo, cabecera en una fila (1024+) y la barra de abajo hasta 1023.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
import { mide } from "./mide.mjs";
const S = process.env.S || "/tmp";
const ANCHOS = [[360, 740, true], [390, 844, true], [768, 1024, false], [1024, 768, false], [1440, 900, false]];
const RUTAS = [["#/hoy", ".hoy"], ["#/archivo", "#coleccion .carta"], ["#/perfil/logros", ".p-logros"], ["#/perfil/escaparate", ".escaparate, .pf-pest"], ["#/temporada", "#vista"], ["#/gacha", ".altar, #vista .btn"], ["#/operadores", ".op-tarjeta, .op-carta, #vista"], ["#/tier", ".tier"], ["#/buzon", "#vista"], ["#/ayuda", "#vista"]];
const firma = (p) => p.evaluate((u) => { const d = window.__fakeDb(); return JSON.stringify([d.entradas.filter((e) => e.usuario === u).map((e) => [e.id, e.estado, e.nota, e.progreso, e.anio, e.mes]), (d.cartas || []).length, (d.gacha || []).map((g) => [g.gastados, g.fragmentos])]); }, ERIC);
// Mientras dura la transición entre pestañas (PC) la página no recibe clics: en GitHub, más lento, el del ⋮ caía dentro (26-12)
const quieta = (p) => p.waitForFunction(() => !document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition")), { timeout: 9000 });
const ve = async (p, r, sel) => { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForSelector(sel, { timeout: 9000 }); await espera(500); await quieta(p); await p.evaluate(() => document.querySelector("#avisos")?.replaceChildren()); };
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
  // 26-12: la cabecera del ordenador no se pisa a ningún ancho, ni con un nombre largo
  if (w === 1440) { const mal = [];
    await p.evaluate(() => { const n = document.querySelector(".op-nombre"); n.dataset.t = n.firstChild.textContent; n.firstChild.textContent = "Maximiliano Fernández"; });
    for (const a of [1024, 1139, 1140, 1280, 1366, 1439, 1440, 1536]) { await p.setViewport({ width: a, height: h }); await espera(120);
      const x = await p.evaluate(() => { const v = (s) => [...document.querySelectorAll(s)].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()), P = v(".nav .pestana"), D = v(".cab-der > *"); return [P[0].left - v(".logo")[0].right, D[0].left - P.at(-1).right, innerWidth - D.at(-1).right].map(Math.round); });
      if (x.some((k) => k < 12)) mal.push(`${a}: ${x}`); }
    await p.evaluate(() => { const n = document.querySelector(".op-nombre"); n.firstChild.textContent = n.dataset.t; }); await p.setViewport({ width: w, height: h }); await espera(200);
    ok(!mal.length, "la cabecera no se pisa de 1024 a 1536 px, tampoco con un nombre largo", mal.join(" | ")); }
  // 26-12: tres tamaños de botón, y lo de cada caja de la cabecera, dentro de ella
  const fuera = await p.evaluate(() => [...document.querySelectorAll(".cab-der > *, .cab-der .menu-caja > button")].filter((c) => c.checkVisibility()).flatMap((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll("*")].filter((x) => !x.closest(".buzon-n, .menu, svg") && x.checkVisibility()).filter((x) => { const q = x.getBoundingClientRect(); return q.height && (q.top < r.top - 1 || q.bottom > r.bottom + 1 || q.right > r.right + 1); }).map((x) => x.className); }));
  ok(!fuera.length, "nada se sale de las cajas de la cabecera", fuera.join(" "));
  // 26-12 (Eric): el número del Buzón no pisa el ⋮
  const bz = await p.evaluate(() => { const b = document.querySelector("#btn-buzon"), n = b.querySelector(".buzon-n"), c = b.classList.contains("con"); b.classList.add("con"); const t0 = n.textContent; n.textContent = "12"; const r = n.getBoundingClientRect(), m = [...document.querySelectorAll(".cab-der > *")].filter((x) => x.checkVisibility() && !x.contains(b)).map((x) => x.getBoundingClientRect()); n.textContent = t0; b.classList.toggle("con", c); return { n: [r.left, r.right, r.top], pisa: m.some((a) => a.left < r.right && r.left < a.right) }; });
  ok(!bz.pisa && bz.n[2] >= 0, "el número del Buzón no pisa los botones de al lado", JSON.stringify(bz));
  const tit = parseFloat((await css(p, ".vista-tit span", "fontSize"))[0]); ok(tit <= (dedo ? 44 : 54), "título de 54 px como mucho (44 con la barra abajo)", tit);
  // 26-12 (Eric): las rayitas, encima otra vez, sin tapar los toques y suaves (negro al 15 % como mucho)
  const cr = await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".amb-crt")), a = [...c.backgroundImage.matchAll(/rgba\(0, 0, 0, ([\d.]+)\)/g)].map((x) => +x[1]); return [c.zIndex, c.pointerEvents, Math.max(...a), /radial/.test(c.backgroundImage)]; });
  ok(+cr[0] === 900 && cr[1] === "none" && cr[2] > 0 && cr[2] <= .15 && !cr[3], "las rayitas, encima y suaves", JSON.stringify(cr));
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
  ok(!pe || (pe[0] === "rgb(255, 107, 26)" && /rgba\(6, 6, 9/.test(pe[1]) && /inset/.test(pe[2])), "Pendiente, en la portada, contorno naranja sin relleno", pe?.join(" "));
  // 1.2.1: un color por nota, ninguno igual a otro ni a un estado; kanji y nivel, naranjas
  const cl = await p.evaluate(() => { const s = getComputedStyle(document.documentElement), v = (l) => l.map((x) => { const d = document.body.appendChild(document.createElement("i")); d.style.color = `var(${x})`; const c = getComputedStyle(d).color; d.remove(); return c; }); return { r: v(["ex", "sp", "s", "a", "b", "c", "d", "f"].map((x) => "--rk-" + x)), e: v(["visto", "viendo", "pausa", "pendiente", "revisto", "abandonado"].map((x) => "--e-" + x)) }; });
  ok(new Set(cl.r).size === 8 && !cl.r.some((x) => cl.e.includes(x)), "ocho notas, ocho colores, distintos de los de estado", JSON.stringify(cl));
  const kj = await css(p, ".vista-tit i", "color"); ok(kj?.[0] === "rgb(255, 107, 26)", "el kanji del título, naranja", kj?.join());
  const br = await p.$$eval("#coleccion .carta", (l) => l.filter((c) => !c.classList.contains("r-ex") && [c, ...c.querySelectorAll("*")].some((x) => [getComputedStyle(x).boxShadow, getComputedStyle(x).textShadow].some((v) => v.split(/, (?=rgb|color)/).some((y) => /\) 0px 0px [1-9]/.test(y) && !/^rgba?\(0, 0, 0/.test(y))))).map((c) => c.className));
  ok(!br.length, "sin nota EX, la carta no brilla", br.slice(0, 2).join(" | "));
  // Ficha
  await p.evaluate(() => document.querySelector("#coleccion .carta").click()); await p.waitForSelector("dialog[open] .reg-estados", { timeout: 9000 }); await espera(1200);
  const f = await p.evaluate(mide); ok(!f.poco.length, "ficha: contraste", f.poco.slice(0, 4).join(" | "));
  if (dedo) ok(!f.chico.length, "ficha: 44 × 44 (estados, − y ＋, «Quitar nota»)", f.chico.slice(0, 6).join(" | "));
  await p.screenshot({ path: `${S}/fase2-ficha-${w}.png` });
  // 1.2.1 (Eric): el contador de episodios, centrado de verdad entre − y ＋, también al cambiar el número
  const centro = () => p.evaluate(() => { const [a, b] = [...document.querySelectorAll("dialog[open] .reg-paso button")].map((x) => x.getBoundingClientRect()), i = document.querySelector("#fi-prog"), n = i.parentElement.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.querySelector("dialog[open] .reg-paso em")); const e = r.getBoundingClientRect(), g = document.querySelector("dialog[open] .reg-prog").getBoundingClientRect(), c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(i).font;
    return { v: i.value, izq: n.left - a.right, der: b.left - e.right, c: (n.left + e.right) / 2 - (g.left + g.right) / 2, ancho: n.width - c.measureText(i.value).width }; });
  const bien = (x) => Math.abs(x.izq - x.der) < 1 && Math.abs(x.c) < 1 && Math.abs(x.ancho) < 1.5;
  const c1 = await centro(); await p.evaluate(() => { const i = document.querySelector("#fi-prog"); i.value = "7"; i.dispatchEvent(new Event("input", { bubbles: true })); }); const c2 = await centro();
  await p.evaluate(() => { const i = document.querySelector("#fi-prog"); i.value = "1188"; i.dispatchEvent(new Event("input", { bubbles: true })); }); const c3 = await centro();
  ok([c1, c2, c3].every(bien), "ficha: los episodios, centrados entre − y ＋ (con una, dos o cuatro cifras)", JSON.stringify([c1, c2, c3]));
  await p.evaluate((v) => { const i = document.querySelector("#fi-prog"); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, c1.v);
  // y el ✕, al bajar, en una tira con el título: no tapa los estados
  const ti = await p.evaluate(async () => { const d = document.querySelector("dialog[open]"), r = (s) => d.querySelector(s).getBoundingClientRect(); const arriba = d.classList.contains("baja"); d.scrollTo(0, 0); await new Promise((q) => setTimeout(q, 200)); const cero = d.classList.contains("baja");
    d.querySelector(".reg-estados").scrollIntoView({ block: "start" }); await new Promise((q) => setTimeout(q, 300)); const x = r(".fi-cierra"), e = r(".reg-estados"), b = getComputedStyle(d.querySelector(".fi-cierra"), "::before"); return { cero, baja: d.classList.contains("baja"), libre: e.top - x.bottom, tit: b.content.length > 4, w: parseFloat(b.width) - d.clientWidth, sobra: d.scrollWidth - d.clientWidth }; });
  ok(!ti.cero && (!ti.baja || (ti.libre >= 0 && ti.tit && Math.abs(ti.w) < 2)) && ti.sobra <= 0, "ficha: el ✕ no tapa «En pausa» al bajar", JSON.stringify(ti));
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
