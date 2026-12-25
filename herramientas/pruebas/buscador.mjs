// Buscador (0.9.3, B8): tu archivo al momento, AniList con 2 letras y tras
// medio segundo, caché, los que mejor coinciden primero y, entre ellos, por nota.
// Fase 3 (25-12): anime y manga a la vez, en una petición, y cada uno con su etiqueta.
import { abre, dbBase, espera, ok, fin, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media).media;
const M = (id, en, nota, tipo = "ANIME") => ({ ...base, id, type: tipo, title: { english: en, romaji: en, native: null }, averageScore: nota, studios: { nodes: [] } });
const RES = [M(9001, "One Piece Film: Red", 74), M(9002, "One Piece: Stampede", 77), M(9003, "One Piece", 88), M(9004, "Piece of Mind", 90), M(9005, "One Piece Film: Gold", 70), M(9006, "Wan Pisu (One Piece)", 65)];
let pedidas = [];
const anilist = async (q) => { if (/sort: SEARCH_MATCH/.test(q.query)) { pedidas.push(q.variables.q); return { anime: { media: RES }, manga: { media: [M(9100, "One Piece", 92, "MANGA")] } }; } return {}; };
const t = await abre({ db: dbBase(40), w: 1300, h: 900, anilist }), { p } = t;
await p.waitForSelector(".hoy"); await espera(300);
await p.keyboard.press("/"); await p.waitForSelector("#pa-q");
// Una letra: solo tu archivo, nada a AniList
await p.type("#pa-q", "§"); await espera(800);
ok(!pedidas.length && /una letra más/.test(await p.evaluate(() => document.querySelector("#pa-res").textContent)), "con una letra no se pide nada a AniList");
const n0 = await p.evaluate(() => window.__fakeDb().entradas.length);
await p.keyboard.press("Enter"); await espera(300); ok(await p.evaluate(() => document.querySelector("#paleta").open) && await p.evaluate(() => window.__fakeDb().entradas.length) === n0, "e Intro no añade «§» sin AniList");
// Más letras: espera medio segundo desde la última
await p.evaluate(() => { const q = document.querySelector("#pa-q"); q.value = ""; }); await p.type("#pa-q", "one piece", { delay: 60 }); await espera(350);
ok(!pedidas.length, "mientras escribes, nada (espera ½ s)");
await espera(600);
ok(pedidas.length === 1 && pedidas[0] === "one piece", "luego, una petición", pedidas.join());
const orden = await p.evaluate(() => [...document.querySelectorAll("#pa-res .pa-f:not(.pa-manual)")].map((f) => `${f.querySelector(".pa-et")?.textContent}:${f.querySelector("b").textContent}`));
const api = orden.slice(-7);
ok(orden.every((x) => /^(Anime|Manga|Película):/.test(x)), "cada resultado dice si es anime, manga o película", orden.join(" | "));
ok(api[0] === "Manga:One Piece" && api[1] === "Anime:One Piece" && api[2] === "Anime:One Piece: Stampede" && api[3] === "Anime:One Piece Film: Red" && api[4] === "Anime:One Piece Film: Gold", "primero los que coinciden, anime y manga juntos; luego, por nota", api.join(" | "));
ok(api.indexOf("Anime:Piece of Mind") > api.indexOf("Anime:Wan Pisu (One Piece)"), "lo que coincide peor va detrás aunque tenga más nota", api.join(" | "));
// Teclado: ↓ baja, y Tab ya no cambia de tipo (sigue su camino normal)
await p.keyboard.press("ArrowDown"); ok(await p.evaluate(() => +document.querySelector(".pa-f.on").dataset.i) === 1, "↓ baja");
await p.keyboard.press("Tab"); await espera(800); ok(pedidas.length === 1 && await p.evaluate(() => !document.querySelector("#pa-tipo") && document.querySelector("#paleta").contains(document.activeElement)), "no hay que elegir tipo: Tab no pide nada", pedidas.join());
await p.keyboard.press("Escape"); await espera(200);
// Al recargar, sigue en la caché del navegador
await p.reload(); await p.waitForSelector(".hoy"); await espera(300); pedidas = [];
await p.keyboard.press("/"); await p.waitForSelector("#pa-q"); await p.type("#pa-q", "One  Piece"); await espera(900);
ok(!pedidas.length && /Stampede/.test(await p.evaluate(() => document.querySelector("#pa-res").textContent)), "tras recargar, de la caché (y da igual mayúsculas y espacios)", pedidas.join());
await p.screenshot({ path: `${S}/buscador.png` });
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
