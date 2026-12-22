// Buscador (0.9.3, B8): tu archivo al momento, AniList con 2 letras y tras
// medio segundo, caché, los que mejor coinciden primero y, entre ellos, por nota.
import { abre, dbBase, espera, ok, fin, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", base = semilla.find((e) => e.media).media;
const M = (id, en, nota, tipo = "ANIME") => ({ ...base, id, type: tipo, title: { english: en, romaji: en, native: null }, averageScore: nota, studios: { nodes: [] } });
const RES = [M(9001, "One Piece Film: Red", 74), M(9002, "One Piece: Stampede", 77), M(9003, "One Piece", 88), M(9004, "Piece of Mind", 90), M(9005, "One Piece Film: Gold", 70), M(9006, "Wan Pisu (One Piece)", 65)];
let pedidas = [];
const anilist = async (q) => { if (/sort: SEARCH_MATCH/.test(q.query)) { pedidas.push(`${q.variables.t}:${q.variables.q}`); return { Page: { media: q.variables.t === "MANGA" ? [M(9100, "One Piece", 92, "MANGA")] : RES } }; } return {}; };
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
ok(pedidas.length === 1 && pedidas[0] === "ANIME:one piece", "luego, una petición", pedidas.join());
const orden = await p.evaluate(() => [...document.querySelectorAll("#pa-res .pa-f:not(.pa-manual)")].filter((f) => !f.closest("h4")).map((f) => f.querySelector("b").textContent).filter((x) => !/^Añadir/.test(x)));
const api = orden.slice(-6);
ok(api[0] === "One Piece" && api[1] === "One Piece: Stampede" && api[2] === "One Piece Film: Red" && api[3] === "One Piece Film: Gold", "primero el que coincide; luego, por nota", api.join(" | "));
ok(api.indexOf("Piece of Mind") > api.indexOf("Wan Pisu (One Piece)"), "lo que coincide peor va detrás aunque tenga más nota", api.join(" | "));
// Teclado: ↓ y Tab (manga)
await p.keyboard.press("ArrowDown"); ok(await p.evaluate(() => +document.querySelector(".pa-f.on").dataset.i) === 1, "↓ baja");
await p.keyboard.press("Tab"); await espera(800); ok(pedidas.at(-1) === "MANGA:one piece" && /^Manga$/.test(await p.evaluate(() => document.querySelector("#pa-tipo").textContent)), "Tab cambia a manga", pedidas.at(-1));
await p.keyboard.press("Tab"); await espera(800);
ok(pedidas.filter((x) => x === "ANIME:one piece").length === 1, "volver a anime sale de la caché, sin pedirlo otra vez", pedidas.join());
await p.keyboard.press("Escape"); await espera(200);
// Al recargar, sigue en la caché del navegador
await p.reload(); await p.waitForSelector(".hoy"); await espera(300); pedidas = [];
await p.keyboard.press("/"); await p.waitForSelector("#pa-q"); await p.type("#pa-q", "One  Piece"); await espera(900);
ok(!pedidas.length && /Stampede/.test(await p.evaluate(() => document.querySelector("#pa-res").textContent)), "tras recargar, de la caché (y da igual mayúsculas y espacios)", pedidas.join());
await p.screenshot({ path: `${S}/buscador.png` });
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
