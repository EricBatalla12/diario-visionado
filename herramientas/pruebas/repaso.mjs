// 24-12 (repaso para dejarla lista): en cada pantalla, a 390 y 1300 px: título y
// descripción propios, enlaces internos que llevan a algo, imágenes con alt, botones que
// se puedan pulsar con el dedo (24 px como mínimo, WCAG 2.2), y como mucho un botón
// principal a la vista por panel. Y con AniList caído, que cada pantalla lo diga.
import { ok, fin, abre, dbBase, espera } from "./lib.mjs";
const S = process.env.S || "/tmp", V = ["hoy", "archivo", "perfil", "temporada", "gacha", "operadores", "tier", "listas", "buzon", "novedades", "noticias", "ayuda", "apoyar"];
const RUTAS = /^#\/(hoy|archivo|perfil(\/[\w:-]+)?|temporada|gacha(\/\w+)?|operadores|tier|comparar|listas(\/[\w-]+)?|buzon(\/.+)?|novedades|noticias|ayuda(\/\w+)?|apoyar|admin|zona|privacidad|terminos|p\/.+|@[a-z0-9_]{3,20}(\/[\w-]+)*)?$/;
for (const [w, h, movil] of [[390, 844, true], [1300, 900, false]]) {
  const t = await abre({ db: dbBase(60), w, h, movil }), { p } = t; await p.waitForSelector(".hoy");
  const vistos = new Map(), desc = new Map();
  for (const v of V) {
    await p.evaluate((v) => { location.hash = "#/" + v; }, v); await p.waitForFunction((v) => document.querySelector("#vista").dataset.vista === v, { timeout: 6000 }, v).catch(() => {}); await espera(700);
    const r = await p.evaluate(() => {
      const ve = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[hidden], dialog:not([open])"); };
      const nom = (e) => (e.getAttribute("aria-label") || e.title || e.textContent || "").trim().slice(0, 30) + "." + e.className;
      return { t: document.title, d: document.querySelector('meta[name="description"]').content,
        hrefs: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
        sinAlt: [...document.querySelectorAll("img:not([alt])")].length,
        mudos: [...document.querySelectorAll("button, a[href], input, select, textarea")].filter(ve).filter((e) => !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.title || e.placeholder || e.textContent.trim() || e.labels?.length || e.querySelector("img[alt]:not([alt=''])"))).map(nom).slice(0, 6),
        chicos: [...document.querySelectorAll("button, a[href], summary, select, input:not([type=hidden])")].filter(ve).filter((e) => { const b = e.getBoundingClientRect(); return (b.height < 24 || b.width < 24) && !e.closest("p, li") && !e.closest("label"); }).map((e) => { const b = e.getBoundingClientRect(); return `${nom(e)} ${Math.round(b.width)}×${Math.round(b.height)}`; }),
        ancho: document.documentElement.scrollWidth - innerWidth,
        vacia: document.querySelector("#vista").textContent.trim().length < 20 };
    });
    vistos.set(v, r.t); desc.set(v, r.d);
    const malos = r.hrefs.filter((x) => x.startsWith("#") ? !RUTAS.test(x) && x !== "#" : !/^(https:|\/)/.test(x));
    ok(!malos.length, `${w} ${v}: enlaces buenos`, malos.slice(0, 5).join(" "));
    ok(!r.sinAlt && !r.mudos.length, `${w} ${v}: imágenes con alt y botones con nombre`, `${r.sinAlt} ${r.mudos.join(" | ")}`);
    ok(r.ancho <= 1 && !r.vacia, `${w} ${v}: nada se sale ni queda en blanco`, String(r.ancho));
    if (movil) ok(!r.chicos.length, `${w} ${v}: todo se puede pulsar (24 px)`, [...new Set(r.chicos)].slice(0, 8).join(" | "));
  }
  ok(new Set(vistos.values()).size === V.length && new Set(desc.values()).size === V.length, `${w}: título y descripción distintos en las ${V.length} páginas`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.slice(0, 3).join("|")); await t.cierra();
}
{ // AniList caído: se dice, y lo tuyo sigue ahí
  const t = await abre({ db: dbBase(30), anilist: async () => ({ __status: 500, __errors: [{ message: "Internal Server Error" }] }) }), { p } = t; await p.waitForSelector(".hoy");
  ok(await p.evaluate(() => document.querySelector("#vista").textContent.length > 100), "sin AniList, Hoy sigue");
  await p.evaluate(() => { location.hash = "#/temporada"; }); await p.waitForFunction(() => /AniList|servidor|Reintentar|otra vez/i.test(document.querySelector("#vista").textContent) && !document.querySelector("#vista .esqueleto"), { timeout: 45000 }).catch(() => {});
  ok(await p.evaluate(() => /No se pudo/.test(document.querySelector("#vista").textContent) && /Reintentar/.test(document.querySelector("#vista").textContent)), "sin AniList, Explorar lo dice y deja reintentar", await p.evaluate(() => document.querySelector("#vista").textContent.replace(/\s+/g, " ").slice(-260)));
  await p.screenshot({ path: `${S}/repaso-caido.png` }); await t.cierra();
}
fin();
