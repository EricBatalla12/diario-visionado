// Escaparate 0.9.2: carrusel 3D que gira solo (y se para), vitrinas nuevas,
// estilos de favoritos y de personajes, la ficha del personaje con los datos
// de AniList y los desplegables del editor. Con IMG=1 las portadas son las de
// verdad (para las capturas).
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", IMG = process.env.IMG === "1";
const ms = semilla.filter((e) => e.media && (e.estado === "visto" || e.estado === "revisto")).map((e) => e.media);
const OP = { ...ms[0], id: 21, title: { english: "One Piece", romaji: "One Piece" } };
const PJS = [[40, "Luffy Monkey", "b40-MNypXsxSRb1R.png", "モンキー・D・ルフィ", "17-", 5, 5, 36163], [62, "Zoro Roronoa", "b62-S7oAeA9WInjV.png", "ロロノア・ゾロ", "19-", 11, 11, 28967], [61, "Robin Nico", "b61-ywXUyyocEEqt.png", "ニコ・ロビン", "28-", 2, 6, 14956], [305, "Sanji", "b305-6lisPmHtCnLT.png", "サンジ", "19-", 3, 2, 15399], [309, "Chopper Tony Tony", "b309-H64NhbJ2ywIQ.jpg", "トニートニー・チョッパー", "15-", 12, 24, 8797]];
let pidePj = 0;
const anilist = async (q) => {
  if (/characters\(id_in/.test(q.query)) { pidePj++; return { Page: { characters: PJS.filter((x) => q.variables.ids.includes(x[0])).map(([id, n, , nat, age, month, day, favourites]) => ({ id, name: { full: n, native: nat }, age, dateOfBirth: { month, day }, favourites })) } }; }
  return {};
};
const cartas = ms.slice(0, 5).map((m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "sr", "r", "n"][i], media: m, numero: i + 1, veces: 1, brillante: i === 0, eclipse: false, despierta: "x", creado: "2026-11-28T10:00:00Z" }));
cartas.push({ usuario: ERIC, media_id: 21, pozo: "anime", rareza: "ssr", media: OP, numero: 6, veces: 1, brillante: false, eclipse: false, despierta: "x", creado: "2026-11-28T10:00:00Z" });
const base = (esc) => { const db = dbBase(121); db.cartas = cartas; db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0 }];
  db.perfiles[0] = { ...db.perfiles[0], escaparate: { w: ["favoritos", "cartas", "personajes"], pj: PJS.map(([id, n, f]) => [f, n, id, 21, id === 40 || id === 62 ? "M" : "S"]), ...esc } }; return db; };
const ir = async (p) => { await p.waitForSelector(".vh, .hoy"); await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".escaparate"); await espera(700); };
const foto = async (p, nombre, sel = ".escaparate") => { await p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), sel); await espera(IMG ? 1500 : 300); const e = await p.$(sel); if (e) await e.screenshot({ path: `${S}/esc-${nombre}.png` }); };
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

for (const [w, movil, nom] of [[1400, false, "pc"], [390, true, "movil"]]) {
  // 1 · Carruseles: vitrina, favoritos y personajes
  {
    const t = await abre({ db: base({ vt: "carrusel", fs: "carrusel", ps: "carrusel" }), w, h: 1000, movil, anilist, imagenes: IMG }), { p } = t; await ir(p);
    const n = await p.evaluate(() => document.querySelectorAll("[data-c3]").length);
    ok(n === 3, `${nom}: tres carruseles`, n);
    // Solo los que están a la vista
    const ks = () => p.evaluate(() => [...document.querySelectorAll("[data-c3]")].map((c) => { const r = c.getBoundingClientRect(); return [+c.style.getPropertyValue("--k"), r.bottom > 0 && r.top < innerHeight]; }));
    const k0 = await ks(); await espera(3700); const k1 = await ks();
    ok(k1.every(([k, vis], i) => k === k0[i][0] + (vis ? 1 : 0)) && k1.some(([, v]) => v), `${nom}: giran solos los que se ven`, JSON.stringify([k0, k1]));
    // La de delante, delante de verdad: su centro, en el centro del carrusel
    const centro = await p.evaluate(() => { const c = document.querySelector(".wg-cartas [data-c3]"); const r = c.getBoundingClientRect(), d = c.querySelector(".c3-cara.delante").getBoundingClientRect(); return Math.abs((d.left + d.width / 2) - (r.left + r.width / 2)); });
    ok(centro < 4, `${nom}: la de delante, centrada`, centro.toFixed(1) + " px");
    await foto(p, `${nom}-carrusel-vitrina`, ".wg-cartas"); await foto(p, `${nom}-carrusel-favoritos`, ".wg-favoritos"); await foto(p, `${nom}-carrusel-personajes`, ".wg-personajes");
    // Ratón encima: quieto
    if (!movil) {
      await p.evaluate(() => document.querySelector(".wg-cartas").scrollIntoView({ block: "center" })); await espera(200);
      const box = await (await p.$(".wg-cartas [data-c3]")).boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + 30);
      const a = await p.evaluate(() => document.querySelector(".wg-cartas [data-c3]").style.getPropertyValue("--k")); await espera(3800);
      ok(await p.evaluate(() => document.querySelector(".wg-cartas [data-c3]").style.getPropertyValue("--k")) === a, `${nom}: con el ratón encima no gira`);
      await p.mouse.move(5, 5);
      // Flecha y tocar una de atrás: gira, no abre la ficha
      const k = +a; await p.evaluate(() => document.querySelector(".wg-cartas [data-c3-paso='1']").click()); await espera(100);
      ok(+await p.evaluate(() => document.querySelector(".wg-cartas [data-c3]").style.getPropertyValue("--k")) === k + 1, `${nom}: la flecha gira`);
      await p.evaluate(() => document.querySelector(".wg-cartas .c3-cara:not(.delante) button").click()); await espera(300);
      ok(await p.evaluate(() => !document.querySelector("dialog.ficha[open], #ficha[open]")), `${nom}: tocar una de atrás no abre la ficha`);
      await p.evaluate(() => document.querySelector(".wg-cartas .c3-cara.delante button").click()); await espera(600);
      ok(await p.evaluate(() => !!document.querySelector("dialog[open]")), `${nom}: la de delante sí la abre`);
      await p.keyboard.press("Escape"); await espera(300);
    }
    ok(await sinDesborde(p), `${nom}: sin desbordar a lo ancho`);
    ok(!t.errores.length, `${nom}: sin errores`, t.errores.join("|")); await t.cierra();
  }
  // 2 · Con las animaciones quitadas, quietos
  {
    const t = await abre({ db: base({ vt: "carrusel" }), w, h: 1000, movil, anilist, ls: { "kiroku:animaciones": "nunca" } }), { p } = t; await ir(p);
    await espera(3800);
    ok(await p.evaluate(() => document.querySelector("[data-c3]").style.getPropertyValue("--k")) === "0", `${nom}: sin animaciones no gira solo`);
    ok(!t.errores.length, `${nom}: sin errores`, t.errores.join("|")); await t.cierra();
  }
  // 3 · Vitrinas nuevas, favoritos y personajes en cada estilo
  const combos = [["podio", "estanteria", "ficha"], ["mesa", "ranking", "galeria"], ["escalera", "podio", "medallas"], ["cascada", "estanteria", "ficha"]];
  for (const [vt, fs, ps] of combos) {
    const t = await abre({ db: base({ vt, fs, ps }), w, h: 1000, movil, anilist, imagenes: IMG }), { p } = t; await ir(p);
    const sel = { podio: ".vt-podio", mesa: ".vt-mesa", escalera: ".vt-escalera", cascada: ".vt-cascada" }[vt], sf = { estanteria: ".fv-balda", ranking: ".fv-ranking", podio: ".fv" }[fs], sp = { ficha: ".pj-ficha", galeria: ".pj-galeria", medallas: ".wg-pj" }[ps];
    ok(await p.evaluate((a, b, c) => !!document.querySelector(a) && !!document.querySelector(b) && !!document.querySelector(c), sel, sf, sp), `${nom}: ${vt} + ${fs} + ${ps}`);
    ok(await p.evaluate((a) => document.querySelectorAll(`${a} .vt-c`).length === 5, sel), `${nom}: ${vt} con 5 cartas`);
    // Nada se sale del widget
    const sale = await p.evaluate(() => [".wg-cartas", ".wg-favoritos", ".wg-personajes"].map((s) => { const w = document.querySelector(s), r = w.getBoundingClientRect(); return [...w.querySelectorAll("button, figure")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < r.left - 2 || b.right > r.right + 2); }).length; }));
    ok(sale.every((x) => !x) || vt === "mesa", `${nom}: ${vt}/${fs}/${ps} caben en su widget`, sale.join(","));
    await foto(p, `${nom}-vitrina-${vt}`, ".wg-cartas"); await foto(p, `${nom}-fav-${fs}`, ".wg-favoritos"); await foto(p, `${nom}-pj-${ps}`, ".wg-personajes");
    if (ps === "ficha" && vt === "podio") {
      await espera(500);
      const d = await p.evaluate(() => document.querySelector(".pj-uno").innerText);
      ok(/Luffy Monkey/.test(d) && /Protagonista/i.test(d) && /One Piece/.test(d) && /\b17\b/.test(d) && !/17-/.test(d) && /5 de mayo/.test(d) && /36\.163/.test(d), `${nom}: ficha con papel, título, edad, cumpleaños y ♥`, d.replace(/\n/g, " | "));
      await p.evaluate(() => document.querySelector("[data-pj-i='2']").click()); await espera(200);
      ok(await p.evaluate(() => /Robin Nico/.test(document.querySelector(".pj-uno").innerText) && /6 de febrero/.test(document.querySelector(".pj-uno").innerText) && document.querySelector("[data-pj-i='2']").getAttribute("aria-pressed") === "true"), `${nom}: cambiar de personaje`);
      await foto(p, `${nom}-pj-ficha-robin`, ".wg-personajes");
    }
    ok(await sinDesborde(p), `${nom}: sin desbordar a lo ancho`);
    ok(!t.errores.length, `${nom}: sin errores`, t.errores.join("|")); await t.cierra();
  }
}
ok(pidePj > 0, "los datos de los personajes se piden a AniList", pidePj + " veces");

// 4 · Personajes de antes (solo archivo y nombre): ficha sin datos y sin pedir nada
{
  pidePj = 0;
  const db = base({}); db.perfiles[0].escaparate.pj = [["b40-MNypXsxSRb1R.png", "Luffy"]];
  const t = await abre({ db, w: 1300, h: 900, anilist }), { p } = t; await ir(p); await espera(400);
  ok(await p.evaluate(() => /Luffy/.test(document.querySelector(".pj-uno").innerText) && !document.querySelector(".pj-datos")), "personaje de la 0.9.2: sale, sin datos");
  ok(pidePj === 0, "y no se pide nada a AniList");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}

// 5 · Editor: los tres desplegables guardan, y lo de serie no ocupa sitio
{
  // Un perfil de la página de pruebas de antes de las recomendaciones (sin recibe_recos ni recos_max): se guarda igual
  const viejo = base({}); delete viejo.perfiles[0].recibe_recos; delete viejo.perfiles[0].recos_max;
  const t = await abre({ db: viejo, w: 1300, h: 900, anilist }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await p.waitForSelector("[data-estilo]"); await espera(300);
  const cuales = await p.evaluate(() => [...document.querySelectorAll("[data-estilo]")].map((s) => s.dataset.estilo).sort().join());
  ok(cuales === "fs,ps,vt", "desplegables de vitrina, favoritos y personajes", cuales);
  for (const [c, v] of [["vt", "mesa"], ["fs", "ranking"], ["ps", "galeria"]]) { await p.evaluate((c, v) => { const s = document.querySelector(`[data-estilo="${c}"]`); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, c, v); await espera(100); }
  await espera(900);
  let e = (await p.evaluate(() => window.__fakeDb())).perfiles[0].escaparate;
  ok(e.vt === "mesa" && e.fs === "ranking" && e.ps === "galeria", "se guardan", JSON.stringify([e.vt, e.fs, e.ps]));
  await p.evaluate(() => { for (const [c, v] of [["vt", "abanico"], ["fs", "podio"], ["ps", "ficha"]]) { const s = document.querySelector(`[data-estilo="${c}"]`); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await espera(900);
  e = (await p.evaluate(() => window.__fakeDb())).perfiles[0].escaparate;
  ok(!("vt" in e) && !("fs" in e) && !("ps" in e), "lo de serie no se guarda", JSON.stringify(Object.keys(e)));
  // Lo que más ocupa cabe en los 1000 bytes: 6 personajes con nombres largos, 5 + 5, todos los widgets
  const largo = { w: ["favoritos", "cartas", "busco", "viendo", "ultimos", "resena", "album", "logros", "lista", "personajes"], favoritos: [176496, 169755, 163146, 163623, 141391], cartas: [176496, 169755, 163146, 163623, 141391], resena: 176496, lista: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", vt: "escalera", fs: "estanteria", ps: "medallas",
    pj: Array.from({ length: 6 }, (_, i) => [`b1234${i}-AbCdEfGhIjKl.jpeg`, "Ñandú Ñoño Áéíóú Pérez ab".slice(0, 24), 123456 + i, 176496, "S"]) };
  const bytes = Buffer.byteLength(JSON.stringify(largo));
  ok(bytes < 900, "el escaparate más lleno cabe (JSON)", bytes + " bytes");
  ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
