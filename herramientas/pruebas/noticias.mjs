// 1.0 (J): noticias de anime. El Worker (/api/noticias) lee cuatro RSS —aquí,
// inventados con la misma forma que los de verdad del 20-12: CDATA, entidades
// dobles en MyAnimeList, la foto como texto o como atributo, la coletilla de
// AnmoSugoi— y los junta; la web los enseña en Hoy y en #/noticias, con «De lo
// que sigues». Con REAL=1 lee también los RSS de verdad.
import { ok, fin, abre, dbBase, espera, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const W = await import("../../worker/index.js");
const hace = (h) => new Date(Date.now() - h * 3600e3).toUTCString();
const RSS = {
  ramen: `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Ramen</title>
    <item><title>El anime de Dungeon Meshi tendrá segunda parte en abril</title><link>https://ramenparados.com/dungeon-meshi-segunda/</link><pubDate>${hace(1)}</pubDate>
      <description><![CDATA[El estudio lo anunció con un tráiler y una imagen nueva.]]></description><dc:creator><![CDATA[Alguien]]></dc:creator></item>
    <item><title>Una noticia de otra web</title><link>https://otra-web.com/x/</link><pubDate>${hace(2)}</pubDate><description>x</description></item>
    <item><title>Sin enlace</title><pubDate>${hace(2)}</pubDate></item></channel></rss>`,
  sugoi: `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel>
    <item><title>Diez estrenos de invierno que no te puedes perder</title><link>https://anmosugoi.com/diez-estrenos-invierno/</link><pubDate>${hace(3)}</pubDate>
      <description><![CDATA[<p>Repasamos los estrenos de enero, con secuelas &#8220;grandes&#8221; y adaptaciones nuevas.</p> <p>La publicación <a href="https://anmosugoi.com/diez-estrenos-invierno/">Diez estrenos de invierno</a> apareció primero en <a href="https://anmosugoi.com">Anmo Sugoi</a>.</p>]]></description>
      <media:thumbnail url="https://img.anmosugoi.com/file/media-sugoi/2026/12/invierno.webp" /></item>
    <item><title>Foto de un sitio raro</title><link>https://anmosugoi.com/raro/</link><pubDate>${hace(30)}</pubDate><description>x</description><media:thumbnail url="https://malo.example/x.jpg" /></item></channel></rss>`,
  mal: `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel>
    <item><title>&#039;Frieren&#039; Season 3 Announced</title><link>https://myanimelist.net/news/1?_location=rss</link><pubDate>${hace(0.5)}</pubDate>
      <description> The studio&amp;rsquo;s official account confirmed &amp;quot;more&amp;quot; is coming.</description>
      <media:thumbnail>https://cdn.myanimelist.net/s/common/uploaded_files/1-abc.jpeg</media:thumbnail></item></channel></rss>`,
  ann: `<?xml version="1.0"?><rss><channel>
    <item><title>Winter 2027 Preview Guide</title><link>https://www.animenewsnetwork.com/preview-guide/2027/winter/.1</link><pubDate>${hace(5)}</pubDate>
      <description>Our staff look at every new series.</description><category>Anime</category></item></channel></rss>`,
};
const pide = (fallan = []) => async (url) => {
  const f = W.FUENTES.find((x) => x.url === url);
  if (!f) throw new Error("dirección inesperada " + url);
  if (fallan.includes(f.id)) return new Response("", { status: 503 });
  return new Response(RSS[f.id], { headers: { "content-type": "application/rss+xml" } });
};

// ── Leer cada RSS ──
const ramen = W.leeRss(RSS.ramen, W.FUENTES[0]);
ok(ramen.length === 1 && ramen[0].titulo.startsWith("El anime de Dungeon Meshi") && ramen[0].resumen === "El anime lo anunció con un tráiler y una imagen nueva.".replace("anime", "estudio"), "Ramen: titular y resumen, sin CDATA", JSON.stringify(ramen[0]));
ok(ramen.every((n) => new URL(n.enlace).hostname.endsWith("ramenparados.com")), "Ramen: fuera lo que enlaza a otra web y lo que no tiene enlace");
const sugoi = W.leeRss(RSS.sugoi, W.FUENTES[1]);
ok(sugoi[0].foto === "https://img.anmosugoi.com/file/media-sugoi/2026/12/invierno.webp", "AnmoSugoi: la foto del atributo", sugoi[0].foto);
ok(!/apareció primero/.test(sugoi[0].resumen) && /“grandes”/.test(sugoi[0].resumen) && !/<|&#/.test(sugoi[0].resumen), "AnmoSugoi: sin etiquetas, sin entidades y sin «apareció primero en»", sugoi[0].resumen);
ok(sugoi[1].foto === null, "una foto de un sitio que no es el suyo: fuera (la CSP no la dejaría ver)");
const mal = W.leeRss(RSS.mal, W.FUENTES[2]);
ok(mal[0].titulo === "'Frieren' Season 3 Announced" && /studio’s official account confirmed "more"/.test(mal[0].resumen), "MyAnimeList: entidades dobles bien", mal[0].resumen);
ok(mal[0].foto?.startsWith("https://cdn.myanimelist.net/") && mal[0].idioma === "en", "MyAnimeList: la foto del texto, y en inglés");
ok(W.leeRss("<rss><channel><item><title>x", W.FUENTES[0]).length === 0 && W.leeRss("", W.FUENTES[0]).length === 0, "un RSS roto o vacío no rompe");

// ── Juntarlos y servirlos ──
W._olvidaNoticias();
let r = await W.noticias(new Request("https://k.test/api/noticias"), {}, null, pide());
let d = await r.json();
ok(r.status === 200 && d.noticias.length === 5 && d.fuentes.every((f) => f.ok), "las cuatro juntas (5 noticias)", d.noticias.length);
ok(d.noticias.map((n) => n.fecha).join() === [...d.noticias.map((n) => n.fecha)].sort().reverse().join(), "de la más nueva a la más vieja");
ok(/max-age=600/.test(r.headers.get("cache-control")), "el navegador las guarda 10 min");
ok(d.noticias.every((n) => Object.keys(n).sort().join() === "enlace,fecha,foto,fuente,idioma,resumen,titulo"), "solo titular, resumen, fecha, foto y enlace (nunca el artículo)");
let llamadas = 0;
r = await W.noticias(new Request("https://k.test/api/noticias"), {}, null, async (...x) => { llamadas++; return pide()(...x); });
ok(r.status === 200 && llamadas === 0, "sin KV: la segunda vez, de la memoria (no pide los RSS)");
W._olvidaNoticias();
r = await W.noticias(new Request("https://k.test/api/noticias"), {}, null, pide(["ramen", "mal"]));
d = await r.json();
ok(r.status === 200 && d.noticias.length === 3 && d.fuentes.filter((f) => !f.ok).map((f) => f.id).join() === "ramen,mal", "si fallan dos, las otras dos", JSON.stringify(d.fuentes));
W._olvidaNoticias();
r = await W.noticias(new Request("https://k.test/api/noticias"), {}, null, pide(["ramen", "sugoi", "mal", "ann"]));
ok(r.status === 502, "si fallan todas: 502 (y la web no enseña nada)");
ok((await W.noticias(new Request("https://k.test/api/noticias", { method: "POST" }), {}, null, pide())).status === 405, "POST: 405");
// Con KV: se sirven de ahí; si son viejas, se renuevan por detrás
const kv = { datos: null, puts: 0, async get() { return this.datos; }, async put(k, v) { this.puts++; this.datos = JSON.parse(v); } };
const espera_ = []; const ctx = { waitUntil: (p) => espera_.push(p) };
r = await W.noticias(new Request("https://k.test/api/noticias"), { NOTICIAS: kv }, ctx, pide());
ok(r.status === 200 && kv.puts === 1, "con KV vacío: las pide y las guarda");
llamadas = 0;
r = await W.noticias(new Request("https://k.test/api/noticias"), { NOTICIAS: kv }, ctx, async (...x) => { llamadas++; return pide()(...x); });
ok(r.status === 200 && llamadas === 0, "con KV fresco: de ahí, sin pedir");
kv.datos.actualizado = new Date(Date.now() - 3 * 3600e3).toISOString();
r = await W.noticias(new Request("https://k.test/api/noticias"), { NOTICIAS: kv }, ctx, pide());
await Promise.all(espera_);
ok(r.status === 200 && kv.puts === 2, "con KV viejo: contesta y lo renueva");
await W.default.scheduled({}, { NOTICIAS: kv }, { waitUntil: (p) => espera_.push(p) });
ok(true, "el Cron no rompe");

if (process.env.REAL) {
  W._olvidaNoticias();
  const t0 = Date.now();
  r = await W.noticias(new Request("https://k.test/api/noticias"), {}, null);
  d = await r.json();
  ok(r.status === 200 && d.fuentes.every((f) => f.ok) && d.noticias.length > 30, `de verdad: las cuatro responden (${d.noticias.length} noticias, ${Date.now() - t0} ms)`, JSON.stringify(d.fuentes));
}

// ── La web ──
W._olvidaNoticias();
const DATOS = await (await W.noticias(new Request("https://k.test/api/noticias"), {}, null, pide())).text();
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  const mia = db.entradas.find((x) => x.usuario === ERIC);
  Object.assign(mia, { titulo: "Mi Frieren", estado: "viendo", media: { ...(mia.media || {}), title: { romaji: "Sousou no Frieren 2nd Season", english: "Frieren: Beyond Journey's End Season 2" } } });
  const tt = await abre({ db, w, h, movil, otras: () => null });
  const { p } = tt;
  // /api/noticias va al servidor de pruebas: se contesta aquí
  await p.evaluateOnNewDocument((datos) => { const f = window.fetch; window.__pidenNoticias = 0; window.fetch = (u, ...x) => String(u).endsWith("/api/noticias") ? (window.__pidenNoticias++, Promise.resolve(new Response(datos, { headers: { "content-type": "application/json" } }))) : f(u, ...x); }, DATOS);
  await p.reload(); await p.waitForSelector(".hoy");
  await p.waitForSelector("#hoy-noticias:not([hidden]) .nw-item", { timeout: 8000 });
  const hoy = await p.evaluate(() => { const c = document.querySelector("#hoy-noticias"); return { n: c.querySelectorAll(".nw-item").length, tit: c.querySelector("h2").textContent, en: c.querySelectorAll(".nw-en").length,
    sigue: [...c.querySelectorAll(".nw-tuyo")].map((x) => x.textContent), blank: [...c.querySelectorAll(".nw-t a")].every((a) => a.target === "_blank" && /noopener/.test(a.rel)), ancho: document.documentElement.scrollWidth }; });
  ok(hoy.n === 3 && hoy.en === 0 && !hoy.sigue.length, `${w}: en Hoy, las de español (3), ninguna de lo tuyo`, JSON.stringify(hoy));
  ok(hoy.blank, `${w}: cada una se abre en su web, en otra pestaña`);
  ok(hoy.ancho <= w, `${w}: no desborda`, hoy.ancho);
  await p.evaluate(() => document.querySelector("#hoy-noticias").scrollIntoView({ block: "center" })); await espera(200);
  await p.screenshot({ path: `${S}/noticias-hoy-${w}.png` });
  await p.evaluate(() => { location.hash = "#/noticias"; }); await p.waitForSelector("[data-nw-lista] .nw-item", { timeout: 8000 });
  let v = await p.evaluate(() => ({ n: document.querySelectorAll("[data-nw-lista] .nw-item").length, fotos: document.querySelectorAll("[data-nw-lista] .nw-foto").length, sigo: document.querySelector("[data-nw-f=sigues]").disabled }));
  ok(v.n === 3 && v.fotos === 1 && v.sigo, `${w}: #/noticias, 3 en español (una con foto); «De lo que sigues» apagado (nada tuyo en español)`, JSON.stringify(v));
  // 21-12: se eligen las webs que sigues (de entrada, las de español)
  const fu = await p.evaluate(() => [...document.querySelectorAll("[data-nw-fuente]")].map((b) => b.dataset.nwFuente + (b.classList.contains("on") ? "+" : "-")).join());
  ok(fu === "ramen+,sugoi+,mal-,ann-", `${w}: de entrada sigues las de español`, fu);
  await p.evaluate(() => document.querySelector('[data-nw-fuente="mal"]').click()); await espera(150);
  await p.evaluate(() => document.querySelector('[data-nw-fuente="ann"]').click()); await espera(150);
  v = await p.evaluate(() => ({ n: document.querySelectorAll("[data-nw-lista] .nw-item").length, sigues: [...document.querySelectorAll("[data-nw-lista] .nw-tuyo")].map((x) => x.textContent.replace(/\s+/g, " ")), dobles: [...document.querySelectorAll(".nw-filtros .chip")].some((b) => /◆/.test(b.textContent)) }));
  ok(v.n === 5, `${w}: siguiendo también MyAnimeList y ANN: las 5`, JSON.stringify(v));
  ok(v.sigues.length === 1 && /Lo tienes/.test(v.sigues[0]) && /Mi Frieren/.test(v.sigues[0]), `${w}: la de Frieren lleva tu portada, «◆ Lo tienes · Mi Frieren» (por el título de AniList, sin «Season 2»)`, JSON.stringify(v.sigues));
  ok(!v.dobles, `${w}: el filtro ya no lleva un rombo doble`);
  await p.evaluate(() => document.querySelector('[data-nw-fuente="ramen"]').click()); await espera(150);
  ok(await p.evaluate(() => document.querySelectorAll("[data-nw-lista] .nw-item").length) === 4 && await p.evaluate(() => JSON.parse(localStorage.getItem("kiroku:noticias-fuentes")).join()) === "sugoi,mal,ann", `${w}: dejar de seguir Ramen Para Dos quita las suyas, y se guarda`);
  await p.evaluate(() => document.querySelector('[data-nw-fuente="ramen"]').click()); await espera(150);
  await p.evaluate(() => document.querySelector("[data-nw-f=sigues]").click()); await espera(150);
  v = await p.evaluate(() => document.querySelectorAll("[data-nw-lista] .nw-item").length);
  ok(v === 1, `${w}: «De lo que sigues»: solo esa`, v);
  await p.evaluate(() => document.querySelector("[data-nw-f=todas]").click()); await espera(150);
  await p.screenshot({ path: `${S}/noticias-${w}.png` });
  // Tocar la portada de lo tuyo abre tu ficha
  await p.evaluate(() => document.querySelector("[data-nw-ficha]").click()); await espera(700);
  ok(await p.evaluate(() => document.querySelector("#ficha")?.open && /Frieren/.test(document.querySelector("#ficha").textContent)), `${w}: tocar la portada abre tu ficha`);
  await p.evaluate(() => document.querySelector("#ficha").close()); await espera(300);
  const pedidas = await p.evaluate(() => window.__pidenNoticias);
  ok(pedidas === 1, `${w}: una sola petición (Hoy y la vista comparten)`, pedidas);
  await p.evaluate(() => localStorage.removeItem("kiroku:noticias-fuentes"));
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}
// Sin Worker (en local, o si falla): en Hoy no sale nada y la vista lo dice
{
  const tt = await abre({}), { p } = tt;
  await p.waitForSelector(".hoy"); await espera(800);
  ok(await p.evaluate(() => document.querySelector("#hoy-noticias").hidden), "sin noticias, Hoy no enseña el panel");
  await p.evaluate(() => { location.hash = "#/noticias"; }); await p.waitForSelector("[data-reintenta]", { timeout: 8000 });
  ok(/No se pudieron leer/.test(await p.evaluate(() => document.querySelector("[data-reintenta]").closest(".vacio").textContent)), "y #/noticias lo dice, con «Reintentar»");
  ok(!tt.errores.length, "sin Worker, sin errores", tt.errores.join("|"));
  await tt.cierra();
}
fin();
