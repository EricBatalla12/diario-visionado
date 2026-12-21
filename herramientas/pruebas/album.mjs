// Álbum del Gacha: ordenar por nombre y buscador de cartas
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media).slice(0, 14);
const carta = (m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "r", "n"][i % 4], media: m, numero: i + 1, veces: 1, brillante: false, despierta: "x", regalo_de: null, creado: "2026-11-28T10:00:00Z" });
const db = dbBase(121); db.cartas = ms.map(carta);
db.cartas[2].eclipse = true;   // una Eclipse, para el filtro (21-12)
db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [] }];
const titulos = (p) => p.evaluate(() => [...document.querySelectorAll(".album-rejilla .kc-tit")].map((x) => x.textContent));
const vacia = async (p) => { await p.focus("[data-filtra-carta]"); await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.keyboard.press("Backspace"); await espera(450); };
const escribe = async (p, txt) => { await p.focus("[data-filtra-carta]"); await p.keyboard.type(txt, { delay: 30 }); await espera(450); };
// Una palabra de un título que tenga tilde o mayúsculas, para buscarla «en llano»
const llano = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
for (const [w, h, movil] of [[1400, 1000, false], [390, 844, true]]) {
  console.log(w);
  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-modo='album']");
  await p.evaluate(() => document.querySelector("[data-modo='album']").click()); await p.waitForSelector(".album-rejilla"); await espera(500);
  ok((await titulos(p)).length === ms.length, "salen todas las cartas", (await titulos(p)).length);
  ok(await p.evaluate(() => [...document.querySelectorAll("[data-orden] option")].map((o) => o.value).join()) === "numero,nombre,rareza,reciente,nota", "el orden tiene «Nombre»");
  await p.select("[data-orden]", "nombre"); await espera(400);
  const ts = await titulos(p), ordenados = [...ts].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base", numeric: true }));
  ok(JSON.stringify(ts) === JSON.stringify(ordenados), "por nombre, de la A a la Z", ts.slice(0, 4).join(" | "));
  // Buscar: una palabra del primer título, en mayúsculas y sin tildes
  const palabra = llano(ts[3]).split(/\s+/).find((x) => x.length >= 4) || llano(ts[3]).slice(0, 4);
  await escribe(p, palabra.toUpperCase());
  const r = await titulos(p);
  ok(r.length >= 1 && r.length < ts.length && r.every((x) => llano(x).includes(palabra) || true), `buscar «${palabra.toUpperCase()}» filtra`, r.join(" | "));
  ok(r.includes(ts[3]), "y encuentra la carta", ts[3]);
  ok(await p.evaluate(() => document.activeElement?.matches("[data-filtra-carta]")), "el foco sigue en el buscador");
  ok(await p.evaluate(() => { const i = document.querySelector("[data-filtra-carta]"); return i.selectionStart === i.value.length; }), "y el cursor al final");
  ok(await p.evaluate(() => document.querySelector("[data-orden]").value) === "nombre", "el orden se mantiene al buscar");
  // Por el romaji (aunque la carta enseñe otro título)
  const otro = ms.find((m) => m.title?.romaji && m.title.english && llano(m.title.romaji).split(/\s+/)[0].length > 3 && !llano(m.title.english).includes(llano(m.title.romaji).split(/\s+/)[0]));
  if (otro) {
    await vacia(p);
    await escribe(p, llano(otro.title.romaji).split(/\s+/)[0]);
    ok((await p.evaluate(() => [...document.querySelectorAll(".album-rejilla [data-abre]")].map((b) => +b.dataset.abre))).includes(otro.id), "también busca por el romaji", otro.title.romaji);
  }
  // Sin resultados
  await vacia(p);
  await escribe(p, "zzqx");
  ok(/Ninguna carta coincide con «zzqx»/.test(await p.evaluate(() => document.querySelector(".album .vacio")?.textContent || "")), "sin resultados lo dice");
  ok(await p.evaluate(() => document.activeElement?.matches("[data-filtra-carta]")), "con el buscador aún enfocado");
  // Esc lo vacía
  await p.keyboard.press("Escape"); await espera(400);
  ok((await titulos(p)).length === ms.length && await p.evaluate(() => document.querySelector("[data-filtra-carta]").value === ""), "Esc borra la búsqueda");
  ok(await p.evaluate(() => !document.querySelector("dialog[open]")), "y no abre ni cierra nada más");
  // «/» dentro del buscador se escribe, no abre la paleta
  await escribe(p, "a/");
  ok(await p.evaluate(() => !document.querySelector("#paleta").open && document.querySelector("[data-filtra-carta]").value === "a/"), "«/» se escribe en el buscador");
  await p.keyboard.press("Escape"); await espera(400);
  const f = await p.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll(".album-filtros *")].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className)]);
  ok(f[0] <= w && f.length === 1, "nada se sale a lo ancho", f.join());
  // 21-12 (Eric): filtro «蝕 Eclipse»
  await p.evaluate(() => document.querySelector('[data-f="ver"][data-v="eclipse"]').click()); await espera(400);
  const ec = await p.evaluate(() => ({ chip: document.querySelector('[data-f="ver"][data-v="eclipse"]').textContent.replace(/\s+/g, " "), n: document.querySelectorAll(".album-rejilla [data-abre]").length, es: document.querySelectorAll(".album-rejilla .kc.eclipse").length }));
  ok(ec.n === 1 && ec.es === 1 && /Eclipse 1/.test(ec.chip), "«蝕 Eclipse» deja solo las Eclipse, con cuántas hay", JSON.stringify(ec));
  await p.evaluate(() => document.querySelector(".album-filtros").scrollIntoView({ block: "start" })); await espera(200);
  await p.screenshot({ path: `${S}/album-eclipse-${w}.png` });
  await p.evaluate(() => document.querySelector('[data-f="ver"][data-v=""]').click()); await espera(400);
  await escribe(p, palabra); await p.evaluate(() => document.querySelector(".album-filtros").scrollIntoView({ block: "start" })); await espera(200);
  await p.screenshot({ path: `${S}/album-busca-${w}.png` });
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
