// Operadores: tarjetas iguales, el banner de quien lo lleva puesto y el metal de los tres primeros.
import { abre, dbBase, espera, ok, fin, KAI, MIO, perfil, entradas } from "./lib.mjs";
const ID = (k) => `${`${k}`.repeat(8)}-${`${k}`.repeat(4)}-4${`${k}`.repeat(3)}-8${`${k}`.repeat(3)}-${`${k}`.repeat(12)}`;
const BAN = "https://s4.anilist.co/file/anilistcdn/media/anime/banner/1-abc.jpg";
const db = dbBase(121); db.entradas.push(...entradas(MIO, 90), ...entradas(ID(4), 30), ...entradas(ID(6), 121));
// Kai lleva banner; Mio, uno que no es de AniList; Nagi lo tiene guardado pero lleva otro fondo; Rei es privado
Object.assign(db.perfiles[1], { fondo: "banner", banner: BAN }); Object.assign(db.perfiles[2], { nombre: "Mioooooooooooooooooooooo", titulo: "<b>Títulooooooooooooooo</b>", fondo: "banner", banner: "https://malo.example/x.jpg" });
for (const e of db.entradas) if (e.usuario === MIO && e.media) e.media = { ...e.media, coverImage: { large: "https://malo.example/p.jpg" } };
db.perfiles.push(perfil(ID(4), "nagi", "Nagi", { fondo: "noche", banner: BAN }), perfil(ID(5), "nuevo", "Nuevo"), perfil(ID(6), "rei", "Rei", { privado: true, fondo: "banner", banner: BAN }));
for (const [w, h, movil] of [[1400, 1000, false], [1110, 900, false], [860, 900, false], [740, 900, false], [390, 844, true], [360, 700, true]]) {
  const t = await abre({ db, w, h, movil }), { p } = t; console.log(w); await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/operadores"; }); await p.waitForSelector(".op-tarjeta"); await espera(1000);
  const m = await p.evaluate(() => ({ l: [...document.querySelectorAll(".op-tarjeta")].map((a) => { const r = a.getBoundingClientRect(); return { n: a.querySelector("h3").textContent.trim().split(" ")[0], y: Math.round(r.y), h: Math.round(r.height), an: Math.round(r.width), puesto: a.querySelector(".opt-puesto")?.textContent || "", metal: (a.className.match(/metal-\d/) || [""])[0], b: a.querySelector(".opt-banner img")?.src || "", bo: getComputedStyle(a).borderTopColor, des: [...a.querySelectorAll(".opt-resto")].some((x) => x.scrollWidth > x.clientWidth + 1) }; }),
    ancho: document.documentElement.scrollWidth, html: document.querySelectorAll(".opt-titulo b").length, fuera: [...document.querySelectorAll("#op-cuerpo *")].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className) }));
  ok(m.l.map((x) => x.metal).join() === "metal-1,metal-2,metal-3,,,", "metal solo en los tres primeros", m.l.map((x) => x.n + x.puesto).join());
  ok(m.l[0].bo === "rgb(255, 210, 63)", "el oro manda sobre el borde de «tú»"); ok(m.l[5].n === "Rei" && !m.l[5].puesto && !m.l[5].b, "el privado, al final y sin banner");
  const filas = Object.values(Object.groupBy(m.l, (x) => x.y)); ok(new Set(m.l.map((x) => x.an)).size === 1 && filas.every((f) => new Set(f.map((x) => x.h)).size === 1), "todas al mismo nivel", `${filas.length} filas`);
  const de = (n) => m.l.find((x) => x.n.startsWith(n)).b; ok(de("Kai") === BAN, "el banner del perfil"); ok(!de("Eric") && !de("Nuevo") && !de("Nagi"), "quien no lo lleva puesto, nada"); ok(!de("Mio"), "ni imágenes de otro sitio"); // En el móvil, la que lleva banner lo enseña entero arriba (Eric, 3-12) y por eso es más alta; las demás, alargadas
  ok(m.l.every((x) => (movil && x.b) || x.an / x.h > (movil ? 2 : 2.6)), "alargadas", m.l.map((x) => `${x.an}×${x.h}`).join());
  if (movil) { const bn = await p.evaluate(() => [...document.querySelectorAll(".op-tarjeta.con-banner .opt-banner")].map((b) => { const r = b.getBoundingClientRect(), c = b.closest(".op-tarjeta").getBoundingClientRect(); return { k: r.width / r.height, dentro: r.top >= c.top - 1 && r.bottom <= c.bottom + 1 }; }));
    ok(bn.length && bn.every((x) => Math.abs(x.k - 1900 / 400) < .1 && x.dentro), "móvil: el banner entero, con su proporción", JSON.stringify(bn)); }
  ok(filas.length === (w > 820 ? 3 : 6), w > 820 ? "dos por fila" : "una por fila"); ok(m.ancho <= w + 1 && !m.fuera.length && m.l.every((x) => !x.des), "nada se sale", [m.ancho, ...m.fuera].join()); ok(!m.html, "el título se escapa");
  ok(!t.pet.some((u) => /malo\.example/.test(u)), "no se pide nada fuera de AniList");
  ok(!t.errores.filter((e) => !/falso/.test(e)).length, "sin errores", t.errores.join("|")); await t.cierra();
}
fin();
