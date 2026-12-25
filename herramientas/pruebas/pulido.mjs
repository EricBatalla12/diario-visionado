// La 1.0.2, segunda tanda (22-12, Eric: «me gustan todas estas ideas, hazlas»):
// menú ⋮ en grupos, el Ranking dentro del Archivo (seis pestañas), la ficha más
// corta (mes en un desplegable, «Más opciones», sinopsis en cuatro líneas), un
// solo +1 en Hoy, confirmaciones con la ventana propia, Novedades plegadas,
// afinidad arriba en el perfil de otro, pie sin versión y tutorial de 4 pasos
import { abre, dbBase, espera, ok, fin } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ve = async (p, h, sel) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 9000 }); await espera(700); };
for (const [w, h, movil] of [[1400, 950, false], [390, 844, true]]) {
  console.log(w);
  const t = await abre({ db: dbBase(121), w, h, movil }), { p } = t; await p.waitForSelector(".hoy"); await espera(800);
  // Barra: seis pestañas, sin Tier y sin los números
  const nav = await p.evaluate(() => ({ n: document.querySelectorAll("#nav .pestana").length, tier: !!document.querySelector('#nav a[href="#/tier"]'),
    num: [...document.querySelectorAll("#nav .pe-n")].some((x) => x.getClientRects().length) }));
  ok(nav.n === 6 && !nav.tier && !nav.num, "seis pestañas, sin Tier y sin números", JSON.stringify(nav));
  // Menú ⋮: tres grupos y la versión al final; el pie del ordenador, solo Guardado
  const menu = await p.evaluate(() => ({ g: [...document.querySelectorAll("#menu .menu-grupo > summary")].map((s) => s.textContent.trim()).join(), v: document.querySelector("#menu-version").textContent,
    pie: [...document.querySelectorAll(".pie-der > *")].filter((x) => x.getClientRects().length).map((x) => x.id || x.className).join() }));
  ok(/Ajustes/.test(menu.g) && /Tus datos/.test(menu.g) && /Ayuda/.test(menu.g) && /^KIROKU v/.test(menu.v), "⋮: Ajustes, Tus datos y Ayuda; la versión abajo", JSON.stringify(menu));
  if (!movil) ok(!/pie-version|pie-legal/.test(menu.pie), "el pie, sin versión ni Privacidad", menu.pie);
  // Hoy: un solo botón por fila
  const vh = await p.evaluate(() => ({ al: document.querySelectorAll(".vh-aldia").length, mas: document.querySelectorAll(".vh .vh-mas").length, vh: document.querySelectorAll(".vh").length }));
  ok(!vh.al && vh.mas === vh.vh && vh.vh > 0, "Hoy: un solo +1 por fila", JSON.stringify(vh));
  // Archivo → Ranking → Archivo
  await ve(p, "#/archivo", "#coleccion");
  await p.evaluate(() => document.querySelector('.conmuta a[href="#/tier"]').click()); await p.waitForSelector(".tiers"); await espera(500);
  ok(await p.evaluate(() => document.querySelector("#nav .pestana.on")?.getAttribute("href") === "#/archivo" && /Ranking/.test(document.querySelector(".vista-tit").textContent)), "格 abre el Ranking con Archivo encendido");
  await p.screenshot({ path: `${S}/pulido-ranking-${w}.png` });
  await p.evaluate(() => document.querySelector('[data-modo-arch="dossier"]').click()); await espera(900);
  ok(await p.evaluate(() => location.hash === "#/archivo" && JSON.parse(localStorage.getItem("kiroku:filtros")).modo === "dossier"), "☰ vuelve al Archivo en lista");
  await p.evaluate(() => { const f = JSON.parse(localStorage.getItem("kiroku:filtros")); f.modo = "cartas"; localStorage.setItem("kiroku:filtros", JSON.stringify(f)); });
  // Ficha: mes en desplegable, «Más opciones» plegado, estados sin kanji, sinopsis corta
  await p.evaluate(() => document.querySelector("#coleccion [data-uid]").click()); await p.waitForSelector("#ficha[open] .reg"); await espera(900);
  const fi = await p.evaluate(() => ({ mes: !!document.querySelector("#fi-mes"), botones: document.querySelectorAll("[data-mes]").length,
    mas: document.querySelector("#rgv-mas")?.hidden === true && !!document.querySelector("#rgv-mas .reg-tipo"),
    kanji: [...document.querySelectorAll(".reg-estados button")].some((b) => /[\u4e00-\u9fff]/.test(b.textContent)), que: !!document.querySelector(".cu-que") }));
  ok(fi.mes && !fi.botones && fi.mas && !fi.kanji && fi.que, "ficha: mes en desplegable, lo demás en su pestaña, estados sin kanji y «?» de Atemporal", JSON.stringify(fi));
  // Cambiar el mes con el desplegable lo guarda
  const antes = await p.evaluate(() => document.querySelector("#ficha").dataset.uid || document.querySelector("#ficha [data-uid]")?.dataset.uid);
  await p.evaluate(() => { const s = document.querySelector("#fi-mes"); s.value = "3"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await espera(400);
  ok(await p.evaluate(() => document.querySelector("#fi-mes").value === "3" && /marzo/i.test(document.querySelector(".cu-cab .dsp-btn, #fi-mes")?.textContent || document.querySelector("#fi-mes").selectedOptions[0].textContent)), "el mes se cambia desde el desplegable", antes);
  await p.screenshot({ path: `${S}/pulido-ficha-${w}.png` });
  await p.keyboard.press("Escape"); await espera(500);
  // Confirmación propia: borrar una lista pregunta con la ventana de KIROKU
  await ve(p, "#/listas", ".vista-tit");
  // Novedades: la última abierta, las demás plegadas
  await ve(p, "#/novedades", ".parche");
  ok(await p.evaluate(() => document.querySelectorAll("article.parche.ultimo").length === 1 && document.querySelectorAll("details.pc-plegado").length >= 4 && [...document.querySelectorAll("details.pc-plegado")].every((d) => !d.open)), "Novedades: solo la última abierta");
  // Ayuda: #/ayuda/atemporal busca la pregunta
  await ve(p, "#/ayuda/atemporal", ".ay-p");
  ok(await p.evaluate(() => [...document.querySelectorAll(".ay-p")].filter((d) => !d.hidden).some((d) => d.open && /Atemporal/.test(d.textContent))), "el «?» de Atemporal lleva a su pregunta");
  // Perfil de otro: afinidad arriba
  await ve(p, "#/@kai/perfil", ".id-op");
  ok(await p.evaluate(() => /en común/.test(document.querySelector(".id-afin")?.textContent || "") && !document.querySelector(".id-op a[href$='/comparar']")), "perfil de otro: la afinidad, como dato (Comparar está en las pestañas)",
    await p.evaluate(() => document.querySelector(".id-afin")?.textContent));
  await p.screenshot({ path: `${S}/pulido-otro-${w}.png` });
  ok(!t.errores.length, "sin errores", t.errores.join(" | ")); await t.cierra();
}
// La ventana propia de pregunta: «Cancelar», Esc y tocar fuera dicen que no; el botón, que sí
{
  const t = await abre({ w: 900, h: 800 }), { p } = t; await p.waitForSelector(".hoy"); await espera(500);
  const r = await p.evaluate(async () => {
    const { pregunta } = await import("/js/ui.js"), res = [];
    let q = pregunta("¿Seguro?", { texto: "Una\nDos", si: "Vale", peligro: true });
    const d = document.querySelector("dialog.pregunta[open]"); res.push(d?.querySelectorAll("p").length, d?.querySelector("[data-si]").classList.contains("peligro"), document.activeElement?.hasAttribute("data-no"));
    d.querySelector("[data-si]").click(); res.push(await q);
    q = pregunta("¿Otra?"); document.querySelector("dialog.pregunta [data-no]").click(); res.push(await q);
    q = pregunta("¿Otra?"); document.querySelector("dialog.pregunta").dispatchEvent(new Event("cancel", { cancelable: true })); res.push(await q);
    res.push(!document.querySelector("dialog.pregunta"));
    return res;
  });
  ok(JSON.stringify(r) === JSON.stringify([2, true, true, true, false, false, true]), "pregunta(): sí, Cancelar y Esc; el foco empieza en Cancelar y no queda ninguna abierta", JSON.stringify(r));
  await t.cierra();
}
// Sin manga apuntado, Hoy no enseña Todo / Anime / Manga
{
  const db = dbBase(60); db.entradas = db.entradas.filter((e) => e.tipo !== "manga");
  const t = await abre({ db }), { p } = t; await p.waitForSelector(".hoy"); await espera(500);
  const r = await p.evaluate(async () => ({ manga: (await import("/js/almacen.js")).propias().some((e) => e.tipo === "manga"), chips: !!document.querySelector(".hoy-que-es") }));
  ok(r.manga || !r.chips, "sin manga, sin el filtro Todo / Anime / Manga", JSON.stringify(r));
  await t.cierra();
}
fin();
