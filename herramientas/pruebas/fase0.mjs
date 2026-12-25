// Fase 0 (25-12): los nueve fallos que pasó Eric, en la cuenta de ejemplo (/visita/).
// Portadas nítidas, AniList que no contesta en 10 s, buscador y rutas, calendario del
// Gacha, filtros del Archivo, recuentos, ONE PIECE y nombres accesibles.
import { sirve, WEB, puppeteer, CHROME, espera, ok, fin, semilla } from "./lib.mjs";
import { mkdtempSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os";
const S = process.env.S || "/tmp";
const srv = await sirve(WEB);
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: mkdtempSync(join(tmpdir(), "kf-")), args: ["--no-sandbox", "--hide-scrollbars"] });
const PIX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const ms = semilla.filter((e) => e.media).map((e) => e.media), CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
const l50 = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 900000 + i, studios: { nodes: [] }, averageScore: 70 + i % 25 }));
function responde(q) {
  const out = { Page: { media: /search|sort: \$o/.test(q) ? l50.slice(0, 24) : [], airingSchedules: [], pageInfo: { hasNextPage: false } }, Media: /Media\(id: \$id/.test(q) ? { ...ms[0], description: "Una sinopsis." } : null };
  for (const m of q.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media: l50 };
  for (const m of q.matchAll(/(s\d+): (Page|Studio)/g)) out[m[1]] = m[2] === "Page" ? { media: l50.slice(0, 12) } : { media: { nodes: l50.slice(0, 12).map((x) => ({ ...x, type: "ANIME", format: "MOVIE" })) } };
  return out;
}
async function pagina(w, h, dpr = 1, movil = false) {
  const c = await b.createBrowserContext(), p = await c.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: movil, hasTouch: movil });
  await p.setRequestInterception(true);
  p.api = "bien"; p.rotas = null; p.errores = [];
  p.on("pageerror", (e) => p.errores.push(e.message));
  p.on("request", (r) => {
    const u = r.url();
    if (u.startsWith(srv.url) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    if (/graphql\.anilist/.test(u)) {
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: CORS });
      if (p.api === "cuelga") return;   // no contesta nunca
      return r.respond({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ data: responde(JSON.parse(r.postData()).query) }) });
    }
    if (r.resourceType() === "image") return p.rotas?.test(u) ? r.respond({ status: 404 }) : r.respond({ status: 200, contentType: "image/png", headers: CORS, body: PIX });
    r.abort();
  });
  await p.evaluateOnNewDocument(() => { try { sessionStorage.setItem("kiroku:arrancado", "1"); } catch {} });
  await p.goto(srv.url + "/visita/#/hoy", { waitUntil: "load" });
  await p.waitForSelector(".hoy"); await espera(2500);
  await limpia(p);
  return p;
}
const limpia = (p) => p.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); document.querySelector(".tuto")?.remove(); });
const ve = async (p, r, sel, ms = 500) => { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForSelector(sel, { timeout: 8000 }); await espera(ms); await limpia(p); };
const texto = (p, s) => p.$eval(s, (x) => x.innerText.replace(/\s+/g, " ").trim()).catch(() => null);

// 1. Portadas: la elegida da para lo que ocupa, en cada densidad
for (const [w, dpr, mov] of [[390, 3, true], [360, 2, true], [1440, 1, false], [1440, 2, false]]) {
  const p = await pagina(w, 844, dpr, mov);
  for (const [r, sel] of [["#/hoy", ".vh-img img"], ["#/tier", ".tier-c img"], ["#/gacha", ".kc-arte img"], ["#/archivo", "#coleccion .carta-img img"], ["#/temporada", ".temp .carta-img img"]]) {
    if (r === "#/gacha") { await ve(p, r, "[data-modo='album']"); await p.evaluate(() => document.querySelector("[data-modo='album']").click()); await p.waitForSelector(".album-rejilla"); }
    await ve(p, r, sel, 700);
    const x = await p.evaluate((sel, dpr) => { const l = [...document.querySelectorAll(sel)].filter((i) => i.currentSrc && i.complete);
      return { n: l.length, mal: l.filter((i) => { const px = i.getBoundingClientRect().width * dpr, da = /\/cover\/large\//.test(i.currentSrc) ? 460 : 230; return da < px * .8 || (da === 460 && px < 200); }).length, px: Math.round(l[0]?.getBoundingClientRect().width * dpr), src: l[0]?.currentSrc.match(/cover\/(\w+)/)?.[1], chafa: l.filter((i) => i.getBoundingClientRect().height < 20).length, lazy: l.every((i) => i.loading === "lazy") }; }, sel, dpr);
    ok(x.n && !x.mal && !x.chafa && x.lazy, `${w}px ×${dpr} ${r}: portadas con resolución de sobra`, JSON.stringify(x));
  }
  await p.browserContext().close();
}
// Una portada que no carga enseña el título; si solo falla la grande, la normal
{ const p = await pagina(390, 844, 3, true);
  p.rotas = /\/cover\//; await ve(p, "#/archivo", "#coleccion .carta-img .cartel-gen", 900);
  ok((await texto(p, "#coleccion .carta-img .cg-t"))?.length > 1 && await p.$$eval("#coleccion .cartel-gen .cg-tipo", (l) => l.every((x) => /sin portada/i.test(x.textContent))), "portada que no carga: sale el título", await texto(p, "#coleccion .carta-img .cg-t"));
  await p.screenshot({ path: `${S}/fase0-rotas.png` });
  await p.browserContext().close();
  const q = await pagina(390, 844, 3, true); q.rotas = /\/cover\/large\//; await ve(q, "#/archivo", "#coleccion .carta-img img", 1200);
  ok(await q.evaluate(() => { const i = document.querySelector("#coleccion .carta-img img"); return /cover\/medium/.test(i.currentSrc) && i.complete && !document.querySelector("#coleccion .cartel-gen"); }), "si solo falla la grande, sale la normal");
  await q.browserContext().close();
}

// 2. AniList sin contestar: a los 10 s, error y «Reintentar»
{ const p = await pagina(390, 844, 2, true); p.api = "cuelga";
  const t0 = Date.now();
  await ve(p, "#/temporada", ".esqueleto, .cargando", 100);
  await p.waitForSelector("#catalogo [data-reintenta]", { timeout: 13000 }).catch(() => {});
  ok(await p.$("#catalogo [data-reintenta]") && Date.now() - t0 < 12500, "Explorar: error y Reintentar a los 10 s", `${Date.now() - t0} ms · ${await texto(p, "#catalogo")}`);
  await p.screenshot({ path: `${S}/fase0-explorar-error.png` });
  p.api = "bien"; await p.evaluate(() => document.querySelector("#catalogo [data-reintenta]").click());
  ok(await p.waitForSelector(".temp .t-carta", { timeout: 3000 }).then(() => true, () => false), "y Reintentar lo carga, sin esperas");

  p.api = "cuelga"; await ve(p, "#/archivo", "#coleccion .carta");
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("kiroku:c:")) localStorage.removeItem(k); document.querySelector("#coleccion .carta").click(); });
  const f = await p.waitForSelector("#ficha .fi-error [data-reintenta]", { timeout: 13000 }).then(() => true, () => false);
  ok(f && await p.evaluate(() => !document.querySelector("#fi-donde")?.offsetHeight), "ficha: error y Reintentar, sin «Buscando dónde verlo…» para siempre", await texto(p, "#ficha .fi-error"));
  await p.evaluate(() => document.querySelector("#ficha .fi-error").scrollIntoView({ block: "center" })); await espera(300); await p.screenshot({ path: `${S}/fase0-ficha-error.png` });
  p.api = "bien"; await p.evaluate(() => document.querySelector("#ficha .fi-error [data-reintenta]").click());
  ok(await p.waitForSelector("#ficha .fi-sinopsis", { timeout: 3000 }).then(() => true, () => false), "y Reintentar la completa");
  await limpia(p);

  p.api = "cuelga"; await ve(p, "#/gacha", "[data-invoca]");
  const saldo = () => p.evaluate(async () => { const A = await import("/js/almacen.js"), c = A.coleccionPropia(); return { gastados: c.gacha.gastados || 0, cartas: c.cartas.reduce((a, x) => a + (x.veces || 1), 0) }; });
  const s0 = await saldo();
  await p.evaluate(() => document.querySelector('[data-invoca="1"]').click());
  await p.waitForSelector(".altar-fallo", { timeout: 13000 }).catch(() => {});
  ok(/No se ha gastado ningún ticket/.test(await texto(p, ".altar-fallo")) && JSON.stringify(await saldo()) === JSON.stringify(s0), "invocar sin AniList: no gasta y lo dice", await texto(p, ".altar-fallo"));
  await p.screenshot({ path: `${S}/fase0-gacha-error.png` });
  p.api = "bien"; await p.evaluate(() => document.querySelector("[data-fallo='otra']").click()); await espera(4500);
  const s1 = await saldo();
  ok(s1.gastados === s0.gastados + 1 && s1.cartas === s0.cartas + 1 && !await p.$(".altar-fallo"), "Reintentar invoca y gasta uno", JSON.stringify([s0, s1]));
  // La base de datos tarda más de 10 s pero la hace: se dice, y no se cobra dos veces
  await p.evaluate(() => { window.__latencia = 12000; document.querySelector('[data-invoca="1"]').click(); setTimeout(() => { window.__latencia = 0; }, 2000); });
  await p.waitForSelector(".altar-fallo", { timeout: 14000 }); await espera(4000);
  const s2 = await saldo();
  ok(/sí se llegó a hacer/.test(await texto(p, ".altar-fallo")) && s2.gastados === s1.gastados + 1, "respuesta que llega tarde: avisa de que sí se hizo", `${await texto(p, ".altar-fallo")} ${JSON.stringify(s2)}`);
  // Sin red: no se promete nada; al volver, se comprueba
  await p.evaluate(() => { window.__latencia = 0; window.__fallaRed = true; document.querySelector('[data-invoca="1"]').click(); });
  await p.waitForFunction(() => /No se ha podido comprobar/.test(document.querySelector(".altar-fallo")?.innerText), { timeout: 16000 }).catch(() => {});
  ok(await p.$("[data-fallo='mira']") && !await p.$("[data-fallo='otra']"), "sin red: no promete nada ni deja repetir sin mirar", await texto(p, ".altar-fallo"));
  await p.evaluate(() => { window.__fallaRed = false; document.querySelector("[data-fallo='mira']").click(); }); await espera(1500);
  ok(/No se ha gastado ningún ticket/.test(await texto(p, ".altar-fallo")) && (await saldo()).gastados === s2.gastados, "y al volver la red lo comprueba", await texto(p, ".altar-fallo"));

  // Álbum: los sets
  p.api = "cuelga"; await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^kiroku:c:gst/.test(k)) localStorage.removeItem(k); document.querySelector("[data-modo='album']").click(); });
  const cartas = await p.waitForSelector(".album-rejilla .kc").then(() => true, () => false); await p.evaluate(() => document.querySelector("[data-seccion='sets']").click());
  const st = await p.waitForSelector("[data-reintenta-sets]", { timeout: 17000 }).then(() => true, () => false);
  ok(st && cartas, "Álbum: error en los sets, con las cartas a la vista", await texto(p, ".sets-fallo"));
  p.api = "bien"; await p.evaluate(() => document.querySelector("[data-reintenta-sets]")?.click()); await espera(1500);
  ok(!await p.$(".sets-fallo") && !/…/.test(await texto(p, ".sets")), "y Reintentar los carga");
  ok(!p.errores.length, "sin errores", p.errores.join("|")); await p.browserContext().close();
}

// 3, 5, 8. Buscador, filtros y direcciones que no existen
{ const p = await pagina(390, 844, 2, true);
  await ve(p, "#/archivo", "#coleccion .carta"); await p.evaluate(() => document.querySelector("#btn-busca").click()); await espera(200);
  const antes = await p.evaluate(() => document.querySelector("#paleta").open); await p.goBack(); await espera(600);
  ok(antes && !await p.evaluate(() => document.querySelector("#paleta").open), "el botón atrás cierra el buscador", await p.evaluate(() => location.hash));
  await ve(p, "#/archivo", "[data-f='estado'][data-v='pausa']");
  const n0 = (await p.$$("#coleccion .carta")).length;
  await p.evaluate(() => document.querySelector("[data-f='estado'][data-v='pausa']").click()); await espera(300);
  await p.evaluate(() => { const s = document.querySelector("select[data-sel='orden']"); s.value = "titulo"; s.dispatchEvent(new Event("change")); }); await espera(300);
  await ve(p, "#/tier", ".tiers"); await ve(p, "#/archivo", "#coleccion");
  const dentro = await p.evaluate(() => document.querySelector("[data-f='estado'].on").dataset.v);
  await ve(p, "#/hoy", ".hoy"); await ve(p, "#/archivo", "#coleccion .carta");
  const x = await p.evaluate(() => ({ estado: document.querySelector("[data-f='estado'].on").dataset.v, orden: document.querySelector("select[data-sel='orden']").value, n: document.querySelectorAll("#coleccion .carta").length }));
  ok(dentro === "pausa" && x.estado === "todos" && x.orden === "titulo" && x.n >= n0, "al salir del Archivo se quitan los filtros (el Ranking no es salir; el orden se queda)", JSON.stringify({ dentro, ...x, n0 }));
  for (const [r, re] of [["#/loquesea", /No encontrado.*Ir a Hoy/], ["#/constructor", /No encontrado/], ["#/@nadie_existe", /No hay nadie con el alias @nadie_existe.*Ir a Hoy/], ["#/@kai/loquesea", /No encontrado/], ["#/listas/no-existe", /no existe o es privada.*Ir a Hoy/]]) {
    await p.evaluate((x) => { location.hash = x; }, r); await espera(1100); const t = await texto(p, "#vista"); ok(re.test(t), `${r}: página No encontrado`, t.slice(0, 120)); if (r === "#/loquesea") await p.screenshot({ path: `${S}/fase0-nada.png` });
  }
  await p.evaluate(() => { location.hash = "#/loquesea"; }); await p.waitForSelector(".perdido"); await espera(300);
  ok(/No encontrado/.test(await p.title()) && !await p.$(".pestana.on"), "con su título y sin pestaña encendida"); await p.evaluate(() => document.querySelector(".perdido a").click()); await espera(600);
  ok(await p.$(".hoy"), "y el enlace lleva a Hoy"); ok(!p.errores.length, "sin errores", p.errores.join("|")); await p.browserContext().close();
}

// 4. El calendario del Gacha, con su número y su ticket dentro de la casilla
{ const p = await pagina(1440, 900); await ve(p, "#/gacha", ".cal-dias");
  for (const w of [360, 390, 768, 1320, 1321, 1440]) {
    await p.setViewport({ width: w, height: 900 }); await espera(250);
    const x = await p.evaluate(() => { const c = document.querySelector(".cal-dias .cal-hoy"), r = c.getBoundingClientRect(); return { ancho: Math.round(r.width), fuera: [...c.children].some((h) => { const q = h.getBoundingClientRect(); return !q.width || q.left < r.left - 1 || q.right > r.right + 1; }), t: c.innerText.replace(/\s+/g, " ") }; });
    ok(!x.fuera && x.ancho > 20, `${w}px: la casilla de hoy, entera`, JSON.stringify(x));
  }
  await p.evaluate(() => document.querySelector(".calendario").scrollIntoView({ block: "center" })); await espera(200); await (await p.$(".calendario")).screenshot({ path: `${S}/fase0-calendario.png` });

  // 6. Recuentos y coma
  await ve(p, "#/hoy", ".hoy-que"); ok(/para ver ya/.test(await texto(p, ".hoy-que .p-tit")), "¿Qué veo hoy? dice lo que cuenta", await texto(p, ".hoy-que .p-tit"));
  const tele = await p.evaluate(() => document.querySelector("#teletipo").textContent.match(/PENDIENTES ▸ (\d+)/)[1]); await ve(p, "#/archivo", "#coleccion .carta");
  const arch = (await texto(p, "[data-f='estado'][data-v='pendiente']")).match(/\d+/)[0]; ok(tele === arch, "pendientes: igual arriba y en el Archivo", `${tele} / ${arch}`);
  await ve(p, "#/operadores", "#vista dt", 1500);
  const gente = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#vista dt")].filter((d) => d.textContent === "Logros").map((d) => [(d.closest("article, li, .op-tarjeta")?.textContent.match(/@([a-z_]+)/) || [])[1], parseInt(d.nextElementSibling.textContent)])));
  for (const a of ["visitante", "kai", "mio"]) { await ve(p, a === "visitante" ? "#/perfil/logros" : `#/@${a}/perfil/logros`, ".pf-pest", 700); const n = +(await texto(p, ".pf-pest")).match(/Logros\s*(\d+)/)?.[1]; ok(n > 0 && n === gente[a], `logros de @${a}: igual en Gente y en su perfil`, `${gente[a]} / ${n}`); }
  await ve(p, "#/hoy", ".hoy"); await p.evaluate(() => document.querySelector("#btn-busca").click()); await p.type("#pa-q", "a"); await espera(300);
  const notas = await p.$$eval("#pa-res .pa-t small", (l) => l.map((x) => x.textContent)); ok(notas.some((x) => /\d,\d/.test(x)) && !notas.some((x) => /\d\.\d/.test(x)), "el buscador, con coma", notas.find((x) => /,/.test(x)));

  // 7. ONE PIECE
  await p.evaluate(() => { const q = document.querySelector("#pa-q"); q.value = "one piece"; q.dispatchEvent(new Event("input")); }); await espera(300);
  const op = await p.$$eval("#pa-res .pa-t b", (l) => l.map((x) => x.textContent).filter((x) => /one piece/i.test(x) && !/Añadir/.test(x))); ok(op.length >= 2 && new Set(op).size === op.length, "las dos de ONE PIECE se distinguen", op.join(" | ")); await limpia(p);

  // 9. Nombres accesibles
  for (const [r, sel] of [["#/tier", ".tier-c"], ["#/perfil/escaparate", ".wg-portadas button"], ["#/gacha", ".album-rejilla .album-hueco"], ["#/@kai/gacha", ".kc-busca, .kc-cambia"]]) {
    if (r === "#/gacha") { await ve(p, r, "[data-modo='album']"); await p.evaluate(() => document.querySelector("[data-modo='album']").click()); }
    await ve(p, r, sel, 700);
    const l = await p.$$eval(sel, (l) => l.map((x) => x.getAttribute("aria-label") || "")); ok(l.length && l.every((x) => /[a-zñ]{3}/i.test(x.replace(/, (nota|sin nota).*/, "")) || x.length > 3), `${sel}: el título en el nombre`, `${l.length}: ${l[0]}`);
  }
  ok(!p.errores.length, "sin errores", p.errores.join("|")); await p.browserContext().close();
}

// Sin desbordes a los cuatro anchos, y foco visible en lo nuevo
for (const [w, h, mov] of [[360, 740, true], [390, 844, true], [768, 1024, true], [1440, 900, false]]) {
  const p = await pagina(w, h, 1, mov), mal = [];
  for (const [r, sel] of [["#/hoy", ".hoy"], ["#/archivo", "#coleccion .carta"], ["#/tier", ".tiers"], ["#/temporada", ".temp .t-carta"], ["#/gacha", ".gacha, .album"], ["#/operadores", "#vista dt"], ["#/perfil", ".pf-pest"], ["#/loquesea", ".perdido"], ["#/@nadie_existe", ".perdido"]]) {
    await ve(p, r, sel, 500); const d = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (d > 0) mal.push(`${r} +${d}`);
  }
  ok(!mal.length, `${w}px: sin scroll horizontal`, mal.join(", "));
  await p.keyboard.press("Tab"); await p.evaluate(() => document.querySelector(".perdido a").focus()); await p.keyboard.press("Tab"); await p.keyboard.down("Shift"); await p.keyboard.press("Tab"); await p.keyboard.up("Shift");
  const foco = await p.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return `${a.textContent.trim()} · ${s.outlineStyle} ${s.outlineWidth}`; }); ok(/Hoy/.test(foco) && !/none|0px/.test(foco), `${w}px: el foco se ve en «Ir a Hoy»`, foco);
  await p.browserContext().close();
}
await b.close(); srv.cierra(); fin();
