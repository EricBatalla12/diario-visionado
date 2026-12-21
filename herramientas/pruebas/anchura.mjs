// 0.9.9 (B18, Eric 12-12): en el móvil, ninguna página puede ser más ancha que
// la pantalla (si lo es, se puede alejar el zoom o desplazar de lado). Recorre
// todas las vistas y pestañas a 390 y 360 px, con datos que estiran (alias y
// títulos largos, «La busco» llena con «Quién las tiene»), y falla si la página
// se desplaza de lado o si algo se sale sin estar dentro de algo que se desliza.
//   node herramientas/pruebas/anchura.mjs     (S=carpeta para las capturas)
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, semilla, perfil } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ms = semilla.filter((e) => e.media?.type === "ANIME" && e.media.coverImage).map((e) => e.media);
const LARGO = "supercalifragilisticoespialidoso_";
const G = (u, mas = {}) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, ...mas });
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: "anime", rareza: "sr", media: m, numero: i + 1, veces: 2, brillante: false, eclipse: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const base = () => {
  const db = dbBase(121);
  db.perfiles[1] = perfil(KAI, "kai_con_un_alias_larg", "Kai Nombre Bastante Largo", { ve_archivo: "todos" });
  db.perfiles.push(perfil("44444444-4444-4444-8444-444444444444", "x" + LARGO.slice(0, 19), "Otro Nombre Larguísimo Aquí", { ve_archivo: "todos" }));
  db.admins = [{ usuario: ERIC }];
  db.amistades = [{ de: ERIC, para: KAI, creado: "2026-12-01T10:00:00Z", aceptada: "2026-12-01T11:00:00Z" }];
  // «La busco» llena, con títulos larguísimos, y Kai y Mio las tienen (Quién las tiene)
  const busca = ms.slice(0, 12).map((m, i) => ({ id: m.id, t: `${LARGO}${LARGO}${i}`, c: m.coverImage.large, r: "sr" }));
  db.gacha = [G(ERIC, { busca }), G(KAI), G(MIO)];
  db.cartas = [...ms.slice(0, 12).map((m, i) => carta(KAI, m, i)), ...ms.slice(0, 6).map((m, i) => carta(MIO, m, i)), ...ms.slice(20, 26).map((m, i) => carta(ERIC, m, i))];
  db.funciones = [{ usuario: ERIC, funcion: "adulto", creado: "2026-12-12T10:00:00Z", por: ERIC }];
  db.adulto_ajustes = [{ usuario: ERIC, edad: "2026-12-12T10:00:00Z", velo: true, creado: "2026-12-12T10:00:00Z" }];
  db.adulto_entradas = ms.slice(0, 5).map((m, i) => ({ id: `aaaaaaaa-0000-4000-8000-00000000000${i}`, usuario: ERIC, media_id: m.id, media: m, titulo: i ? m.title.romaji : LARGO + LARGO, tipo: "anime", estado: "visto", nota: 8, comentario: "", progreso: 1, anio: 2026, mes: 1, generos: [], creado: "2026-12-12T10:00:00Z", editado: "2026-12-12T10:00:00Z" }));
  db.adulto_permisos = [{ dueno: ERIC, invitado: KAI, creado: "2026-12-12T10:00:00Z" }];
  return db;
};
// Lo que se sale: la página o un elemento visible que no esté dentro de algo
// que se desliza o recorta a lo ancho
const fuera = (p) => p.evaluate(() => {
  const W = document.documentElement.clientWidth, malos = [];
  if (document.documentElement.scrollWidth > W + 1) malos.push(`página ${document.documentElement.scrollWidth}px`);
  const recorta = (x) => { for (let a = x.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o !== "visible") return true; if (getComputedStyle(a).position === "fixed") return false; } return false; };
  for (const x of document.querySelectorAll("body *")) {
    if (!x.getClientRects().length || x.closest("svg, .amb-kanji, .zn-kanji, .ec-corona, .amb-crt, .amb-rejilla, .avisos")) continue;   // los avisos son fijos y no desplazan la página
    const r = x.getBoundingClientRect(), cs = getComputedStyle(x);
    if (!r.width || cs.visibility === "hidden" || (cs.position === "fixed" && r.right <= W + 1)) continue;
    if (r.right > W + 1 && !recorta(x)) malos.push(`${x.tagName.toLowerCase()}.${String(x.className).split(" ").filter(Boolean).slice(0, 2).join(".")} ${Math.round(r.right)}`);
  }
  return [...new Set(malos)].slice(0, 6);
});
const anilist = async (q) => /media\(search/.test(q.query) ? { Page: { media: ms.slice(0, 5) } } : null;
const RUTAS = ["#/hoy", "#/archivo", "#/perfil", "#/perfil/editar-aspecto", "#/perfil/editar-escaparate", "#/perfil/editar-privacidad", "#/perfil/editar-fotos", "#/perfil/editar-cuenta",
  "#/tier", "#/temporada", "#/gacha", "#/gacha/album", "#/operadores", "#/buzon", "#/buzon/enviadas", "#/buzon/amigos", "#/buzon/cambios", "#/novedades", "#/ayuda", "#/apoyar", "#/listas",
  "#/admin", "#/admin/usuarios", "#/admin/uso", "#/admin/opiniones", "#/@kai_con_un_alias_larg/perfil", "#/@kai_con_un_alias_larg/archivo", "#/@kai_con_un_alias_larg/gacha", "#/@kai_con_un_alias_larg/comparar", "#/zona"];
if (process.env.DEPURA) {
  const t = await abre({ db: base(), w: +(process.env.W || 390), h: 800, movil: true, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1200);
  if (process.env.SIN_RED) await p.addStyleTag({ content: ".vista { overflow-x: visible !important }" });
  await p.evaluate((w) => { document.documentElement.dataset.w = w; }, process.env.W || 390);
  await p.evaluate(() => { location.hash = "#/gacha"; }); await espera(1500);
  if (process.env.DEPURA === "album") { await p.evaluate(() => document.querySelector("[data-modo='album']")?.click()); await espera(1800); } else { await p.evaluate((h) => { location.hash = h; }, process.env.DEPURA); await espera(1800); }
  if (process.env.HTML) console.log(await p.evaluate(() => [...document.querySelectorAll("#vista *")].filter((x) => x.getBoundingClientRect().right > +document.documentElement.dataset.w + 1).slice(0, 3).map((x) => x.outerHTML.slice(0, 400) + " | padre: " + x.parentElement.className + " | " + getComputedStyle(x.parentElement).display + " " + getComputedStyle(x.parentElement).gridTemplateColumns)));
  console.log(await p.evaluate(() => [...document.querySelectorAll("#vista *")].map((x) => [x.tagName + "." + String(x.className).slice(0, 40), Math.round(x.getBoundingClientRect().right)]).filter(([, r]) => r > (+document.documentElement.dataset.w || innerWidth) + 1).slice(0, 14)), await fuera(p));
  await t.cierra(); process.exit(0);
}
// 1.0 (X): con la letra del móvil agrandada. En Chrome para Android agrandar el texto
// hace zoom a toda la página: un móvil de 390 px con la letra a 1,3× o 1,6× es como una
// pantalla de 300 o 244 px. ANCHOS=390,360 para pasar solo las de siempre.
const ANCHOS = (process.env.ANCHOS || "390,360,300,244").split(",").map(Number);
for (const w of ANCHOS) {
  const t = await abre({ db: base(), w, h: 800, movil: true, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1200);
  // Sin la red de seguridad (overflow-x: clip en .vista): así sale lo que de verdad se sale
  await p.addStyleTag({ content: ".vista { overflow-x: visible !important }" });
  const malas = [];
  for (const r of RUTAS) {
    await p.evaluate((r) => { location.hash = r; }, r); await espera(1600);
    if (r === "#/gacha") await p.evaluate(() => document.querySelector("[data-modo='album']")?.click()).then(() => espera(1000));
    if (r === "#/gacha/album") { await p.evaluate(() => { location.hash = "#/gacha"; }); await espera(800); await p.evaluate(() => document.querySelector("[data-modo='album']")?.click()); await espera(1800); }
    const f = await fuera(p);
    ok(!f.length, `${w}: ${r} cabe a lo ancho`, f.join(", "));
    if (f.length) { malas.push(r); await p.screenshot({ path: `${S}/ancho-${w}-${r.replace(/[^a-z0-9]+/gi, "_")}.png` }); }
  }
  // La ficha, el buscador y el menú
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(1500);
  await p.evaluate(() => document.querySelector("#coleccion [data-uid]")?.click()); await espera(1500);
  let f = await fuera(p); ok(!f.length, `${w}: la ficha cabe`, f.join(", "));
  await p.evaluate(() => document.querySelector("#ficha")?.close()); await espera(400);
  await p.evaluate(() => document.querySelector("#btn-menu").click()); await espera(500);
  f = await fuera(p); ok(!f.length, `${w}: el menú ⋮ cabe`, f.join(", "));
  // 1.0 (L): también con la letra grande del móvil (1,6×), centrado y sin salirse
  await p.evaluate(() => { const s = document.createElement("style"); s.id = "letra-grande"; s.textContent = ".menu button, .menu a, .menu summary { font-size: 21px !important; }"; document.head.append(s); }); await espera(200);
  const mg = await p.evaluate(() => { const r = document.querySelector("#menu").getBoundingClientRect(); return { izq: Math.round(r.left), der: Math.round(innerWidth - r.right), abajo: Math.round(r.bottom), alto: innerHeight }; });
  ok(mg.izq >= 0 && mg.der >= 0 && Math.abs(mg.izq - mg.der) <= 2 && mg.abajo <= mg.alto, `${w}: con letra grande, el menú ⋮ cabe y va centrado`, JSON.stringify(mg));
  await p.evaluate(() => document.querySelector("#letra-grande").remove());
  await p.evaluate(() => document.querySelector("#btn-menu").click()); await espera(300);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}
fin();
