// Arranque rápido (1.0, Q): al crear la cuenta, «¿Qué has visto ya?» con los
// más populares de AniList; lo que tocas entra como Visto, sin año (∞
// Atemporal) y con los episodios completos. Luego, el tutorial. También desde
// el archivo vacío.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
// 48 populares de mentira (dos tandas de 24), anime y manga
const pop = (tipo, page) => Array.from({ length: 24 }, (_, i) => {
  const n = (page - 1) * 24 + i, id = (tipo === "MANGA" ? 900000 : 800000) + n;
  return { id, idMal: null, type: tipo, format: tipo === "MANGA" ? "MANGA" : n % 7 ? "TV" : "MOVIE", status: "FINISHED", episodes: tipo === "MANGA" ? null : 12 + (n % 3), chapters: tipo === "MANGA" ? 100 + n : null, duration: 24,
    season: null, seasonYear: 2020, genres: ["Action"], averageScore: 80, popularity: 999999 - n, title: { romaji: `${tipo === "MANGA" ? "Manga" : "Anime"} popular ${n + 1}`, english: null, native: null },
    coverImage: { extraLarge: null, large: null, color: null }, bannerImage: null, siteUrl: "", nextAiringEpisode: null, studios: { nodes: [] } };
});
const anilist = async (q) => {
  const v = q.variables || {};
  if (/Page\(page: \$p, perPage: 24\)/.test(q.query) && v.o?.[0] === "POPULARITY_DESC") return { Page: { media: pop(v.t, v.p), pageInfo: { hasNextPage: true } } };
  return null;
};
const mias = (p) => p.evaluate((id) => window.__fakeDb().entradas.filter((e) => e.usuario === id), ERIC);

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  // 1. Cuenta nueva: registro → la ventana → el tutorial
  const t = await abre({ db: { ...dbBase(0), perfiles: [], entradas: [] }, w, h, movil, anilist, ls: { "kiroku:tutorial": "" } }), { p } = t;
  await p.evaluate(() => localStorage.removeItem("kiroku:tutorial"));
  await p.waitForSelector(".ac-form"); await p.evaluate(() => document.querySelector(".ac-form").requestSubmit());
  await p.waitForSelector(".qa-dlg[open]", { timeout: 9000 }).catch(() => {});
  await p.waitForSelector(".qa-c", { timeout: 6000 }).catch(() => {});
  const v = await p.evaluate(() => ({ abierta: !!document.querySelector(".qa-dlg[open]"), n: document.querySelectorAll(".qa-c").length, tuto: !!document.querySelector(".tuto:not(.fuera)"), si: document.querySelector("[data-qa-si]")?.disabled }));
  ok(v.abierta && !v.tuto, `${w}: al crear la cuenta sale «¿Qué has visto ya?» (antes que el tutorial)`, JSON.stringify(v));
  ok(v.n === 48, `${w}: los 48 más populares`, v.n);
  ok(v.si === true, `${w}: «Apuntar» empieza apagado`);
  // Caben los botones del pie y la rejilla se desplaza por dentro
  const caja = await p.evaluate(() => { const d = document.querySelector(".qa-dlg").getBoundingClientRect(), pie = document.querySelector(".qa-pie").getBoundingClientRect(); return { d: d.bottom, pie: pie.bottom, alto: innerHeight, ancho: document.documentElement.scrollWidth }; });
  ok(caja.pie <= caja.alto && caja.d <= caja.alto && caja.ancho <= w, `${w}: la ventana y sus botones caben`, JSON.stringify(caja));
  // Tocar tres (y desmarcar uno)
  for (const i of [0, 3, 7, 3]) await p.evaluate((i) => document.querySelectorAll(".qa-c")[i].click(), i);
  const txt = await p.$eval("[data-qa-si]", (b) => b.textContent);
  ok(/Apuntar 2 como vistos/.test(txt), `${w}: cuenta lo marcado`, txt);
  // Manga: otra lista, y lo marcado se queda
  await p.evaluate(() => document.querySelector('[data-qa-tipo="MANGA"]').click()); await p.waitForFunction(() => /Manga popular/.test(document.querySelector(".qa-c")?.textContent || ""), { timeout: 5000 }).catch(() => {});
  await p.evaluate(() => document.querySelectorAll(".qa-c")[1].click());
  ok(/Apuntar 3 como vistos/.test(await p.$eval("[data-qa-si]", (b) => b.textContent)), `${w}: con el manga, 3`);
  if (w === 390) await p.screenshot({ path: `${S}/rapido-390.png` }); else await p.screenshot({ path: `${S}/rapido-1300.png` });
  await p.evaluate(() => document.querySelector("[data-qa-si]").click()); await espera(1200);
  const e = await mias(p);
  ok(e.length === 3 && e.every((x) => x.estado === "visto" && x.anio == null && x.mes == null), `${w}: 3 entradas Vistas y sin año (∞ Atemporal)`, JSON.stringify(e.map((x) => [x.titulo, x.estado, x.anio, x.progreso])));
  ok(e.find((x) => x.titulo === "Anime popular 1")?.progreso === 12 && e.find((x) => x.tipo === "manga")?.progreso === 101, `${w}: con los episodios o capítulos completos`);
  await p.waitForSelector(".tuto:not(.fuera)", { timeout: 5000 }).catch(() => {});
  ok(!!(await p.$(".tuto:not(.fuera)")), `${w}: después, el tutorial`);
  ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("kiroku:arranque-rapido:"))), `${w}: queda apuntado que ya salió`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}

// 2. Saltarlo, y abrirlo desde el archivo vacío (sin lo que ya tienes)
{
  const t = await abre({ db: { ...dbBase(0), perfiles: [], entradas: [] }, anilist }), { p } = t;
  await p.waitForSelector(".ac-form"); await p.evaluate(() => document.querySelector(".ac-form").requestSubmit());
  await p.waitForSelector(".qa-dlg[open]", { timeout: 9000 }).catch(() => {});
  await p.evaluate(() => document.querySelector("[data-qa-no]").click()); await espera(600);
  ok(!(await p.$(".qa-dlg")) && (await mias(p)).length === 0, "«Ahora no» cierra sin apuntar nada");
  await p.reload({ waitUntil: "load" }); await p.waitForSelector(".vacio-nuevo", { timeout: 9000 }).catch(() => {}); await espera(2500);
  ok(!(await p.$(".qa-dlg[open]")), "al volver a entrar no sale sola");
  await p.evaluate(() => document.querySelector("[data-arranque-rapido]").click()); await p.waitForSelector(".qa-c", { timeout: 6000 }).catch(() => {});
  await p.evaluate(() => document.querySelectorAll(".qa-c")[0].click()); await p.evaluate(() => document.querySelector("[data-qa-si]").click()); await espera(1000);
  ok((await mias(p)).length === 1, "desde el archivo vacío: «Marcar los populares que ya has visto»");
  // Deshacer
  await p.evaluate(() => [...document.querySelectorAll(".aviso button, .avisos button")].find((b) => /Deshacer/.test(b.textContent))?.click()); await espera(800);
  ok((await mias(p)).length === 0, "Deshacer lo quita todo de una vez");
  // Con algo ya en el archivo, no sale
  await p.evaluate(() => document.querySelector("[data-arranque-rapido]")?.click()); await p.waitForSelector(".qa-c", { timeout: 6000 }).catch(() => {});
  await p.evaluate(() => document.querySelectorAll(".qa-c")[5].click()); await p.evaluate(() => document.querySelector("[data-qa-si]").click()); await espera(800);
  await p.evaluate(() => { import("/js/arranque-rapido.js").then((m) => m.abre()); });   // abre() acaba al cerrarse: no esperarla await p.waitForSelector(".qa-c", { timeout: 6000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelectorAll(".qa-c").length) === 47, "lo que ya tienes no sale en la lista");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}

// 3. AniList no contesta: lo dice y se puede cerrar
{
  const t = await abre({ db: { ...dbBase(0), entradas: [] }, anilist: async () => ({ __status: 500, __errors: [{ message: "caído" }] }) }), { p } = t;
  await p.waitForSelector(".vacio-nuevo", { timeout: 9000 }).catch(() => {});
  await p.evaluate(() => document.querySelector("[data-arranque-rapido]").click()); await p.waitForSelector(".qa-rejilla .ac-error", { timeout: 15000 }).catch(() => {});
  ok(!!(await p.$(".qa-rejilla .ac-error")), "sin AniList, un aviso en vez de la lista");
  await p.evaluate(() => document.querySelector("[data-qa-no]").click()); await espera(400);
  ok(!(await p.$(".qa-dlg")), "y se cierra");
  await t.cierra();
}
fin();
