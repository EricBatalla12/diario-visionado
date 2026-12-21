// 1.0 (Eric, 20-12): en las sagas, las OVA y los especiales salen pero no cuentan
// para darla por vista; las pelis y las ONA sí; la peli y la serie que cuentan lo
// mismo (versiones alternativas) valen como una. Y se ve qué es cada cosa: en la
// cabecera de la ficha y en su lista de temporadas.
// Una saga como la de Kimetsu: T1 (TV, 2019) → OVA (2020) → peli (2020) y su
// versión en serie (2021), alternativas entre sí → T2 (TV, 2021).
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";

const DEF = {
  700: { f: "TV", y: 2019, m: 4, t: "Temporada 1", rel: [["SEQUEL", 703], ["SEQUEL", 701], ["SEQUEL", 702]] },
  703: { f: "OVA", y: 2020, m: 2, t: "La OVA", rel: [["PREQUEL", 700]] },
  701: { f: "MOVIE", y: 2020, m: 10, t: "La peli", rel: [["PREQUEL", 700], ["ALTERNATIVE", 702], ["SEQUEL", 704]] },
  702: { f: "TV", y: 2021, m: 10, t: "La peli en serie", rel: [["PREQUEL", 700], ["ALTERNATIVE", 701], ["SEQUEL", 704]] },
  704: { f: "TV", y: 2021, m: 12, t: "Temporada 2", rel: [["PREQUEL", 701], ["PREQUEL", 702]] },
};
const nodo = (id, prof = 1) => { const d = DEF[id]; return { id, type: "ANIME", format: d.f, status: "FINISHED", episodes: d.f === "MOVIE" || d.f === "OVA" ? 1 : 12, duration: 24,
  season: "SPRING", seasonYear: d.y, startDate: { year: d.y, month: d.m, day: 1 }, title: { romaji: d.t, english: d.t }, coverImage: { large: "https://s4.anilist.co/x.jpg" }, genres: ["Action"], studios: { nodes: [] },
  relations: { edges: d.rel.map(([relationType, k]) => ({ relationType, node: prof === 0 ? { id: k, type: "ANIME", format: DEF[k].f } : nodo(k, prof - 1) })) } }; };
const anilist = async (q) => {
  if (q.variables?.ids) return { Page: { media: q.variables.ids.filter((x) => DEF[x]).map((x) => nodo(x, 1)) } };
  if (q.variables?.id && DEF[q.variables.id]) return { Media: { ...nodo(q.variables.id, 0), description: "", tags: [], externalLinks: [], characters: { edges: [] } } };
  return {};
};
const entrada = (id, estado) => ({ id: `cafe0000-0000-4000-8000-000000000${id}`, usuario: ERIC, media_id: id, media: { ...nodo(id, 0), relations: undefined, studio: null, saga: { id: 700, n: [700, 703, 701, 702, 704].indexOf(id) + 1, de: 5, t: "Temporada 1" } },   // como se guardaba antes de la 1.0
  titulo: DEF[id].t, tipo: DEF[id].f === "MOVIE" ? "peli" : "anime", estado, nota: estado === "visto" ? 8 : null, comentario: "", progreso: estado === "visto" ? (DEF[id].f === "TV" ? 12 : 1) : 0,
  anio: 2025, mes: 3, generos: [], creado: "2025-01-01T00:00:00Z", editado: "2025-03-01T00:00:00Z" });

// Lo tuyo: T1, la peli y T2 vistas; la OVA pendiente; la versión en serie, no la tienes
const db = dbBase(20);
db.entradas.push(entrada(700, "visto"), entrada(703, "pendiente"), entrada(701, "visto"), entrada(704, "visto"));
const t = await abre({ db, w: 1300, h: 900, anilist }), { p } = t;
await p.waitForSelector(".hoy");

// 1. La regla, sin pantalla
const r = await p.evaluate(async () => {
  const st = await import("/js/stats.js"), al = await import("/js/anilist.js");
  const s = (await al.sagas([700, 701, 702, 703, 704])).get(700);
  const pp = al.papeles(s.cadena);
  const m = (id, estado) => ({ mediaId: id, estado, media: { format: s.cadena.find((n) => n.id === id).format, saga: al.marcaSaga({ ...s, n: s.cadena.findIndex((n) => n.id === id) + 1 }) } });
  return {
    orden: s.cadena.map((n) => n.id).join(),
    papeles: s.cadena.map((n) => `${n.id}:${pp.get(n.id).p}${pp.get(n.id).a ? ">" + pp.get(n.id).a : ""}`).join(" "),
    de: al.marcaSaga({ ...s, n: 1 }).de,
    vista: st.estadoSaga([m(700, "visto"), m(701, "visto"), m(703, "pendiente"), m(704, "visto")]),
    conLaSerie: st.estadoSaga([m(700, "visto"), m(702, "visto"), m(704, "visto")]),
    falta: st.estadoSaga([m(700, "visto"), m(701, "visto"), m(704, "pendiente")]),
    soloOva: st.estadoSaga([m(703, "viendo")]),
    viejo: st.estadoSaga([{ estado: "visto", media: { format: "TV", saga: { id: 1, n: 1, de: 3 } } }, { estado: "pendiente", media: { format: "OVA", saga: { id: 1, n: 2, de: 3 } } }]),
  };
});
ok(r.orden === "700,703,701,702,704", "la saga en orden de estreno", r.orden);
ok(r.papeles === "700:c 703:e 701:c 702:a>701 704:c", "T1 canon, la OVA especial, la peli canon, su versión en serie alternativa de la peli, T2 canon", r.papeles);
ok(r.de === 3, "la saga tiene 3 que cuentan (de 5)", r.de);
ok(r.vista === "visto", "T1, la peli y T2 vistas y la OVA pendiente: la saga está Vista (antes, Pendiente)", r.vista);
ok(r.conLaSerie === "visto", "con la versión en serie en vez de la peli, también", r.conLaSerie);
ok(r.falta === "pendiente", "si falta T2, Pendiente", r.falta);
ok(r.soloOva === "viendo", "si solo tienes la OVA, va con lo suyo", r.soloOva);
ok(r.viejo === "visto", "lo guardado antes de la 1.0 (sin «p»): la OVA se reconoce por el formato", r.viejo);

// 2. El Archivo: la carta de la saga, ya recalculada (las de antes no llevan «p»)
await p.waitForFunction(() => window.__fakeDb().entradas.filter((e) => e.media_id >= 700 && e.media_id <= 704 && e.media?.saga?.p).length === 4, { timeout: 15000 }).catch(() => {});
const marcas = await p.evaluate(() => window.__fakeDb().entradas.filter((e) => e.media_id >= 700 && e.media_id <= 704).map((e) => `${e.media_id}:${e.media.saga?.p}/${e.media.saga?.de}`).sort().join(" "));
ok(marcas === "700:c/3 701:c/3 703:e/3 704:c/3", "al arrancar, lo de antes se recalcula y se guarda con su papel", marcas);
await p.evaluate(() => { localStorage.setItem("kiroku:filtros", JSON.stringify({ ...JSON.parse(localStorage.getItem("kiroku:filtros") || "{}"), agrupa: true })); location.hash = "#/archivo"; });
await p.reload(); await p.waitForSelector(".hoy, .archivo, .vista"); await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(1500);
const carta = await p.evaluate(() => { const c = [...document.querySelectorAll(".carta-saga")].find((x) => /Temporada 1/.test(x.textContent)); return c && { pie: c.querySelector(".carta-pie p").textContent, estado: c.querySelector(".carta-estado").textContent }; });
ok(carta && /3 de 3 · 3 vistas · \+1 especial/.test(carta.pie) && /Visto/i.test(carta.estado), "en el Archivo: «Saga · 3 de 3 · 3 vistas · +1 especial», Vista", JSON.stringify(carta));

// 3. La ficha: qué es esta y qué es cada una de la saga
const abreF = async (mid) => { await p.evaluate(async (mid) => { const f = await import("/js/ficha.js"), a = await import("/js/almacen.js"); const e = a.porMedia(mid); e ? f.abre(e.uid) : f.abrePrevia({ id: mid, type: "ANIME", format: "TV", title: { romaji: "x" } }); }, mid);
  await p.waitForSelector("dialog[open] .sg-item", { timeout: 8000 }).catch(() => {}); await espera(400);
  return p.evaluate(() => ({ chip: document.querySelector("dialog[open] [data-papel]")?.textContent || "", cab: document.querySelector("dialog[open] .fi-saga .p-tit small")?.textContent || "",
    lista: [...document.querySelectorAll("dialog[open] .sg-item")].map((li) => li.querySelector(".sg-papel")?.textContent).join(","), aviso: document.querySelector("dialog[open] #fi-saga-aviso")?.textContent.trim() || "" })); };
let f = await abreF(704);
ok(f.chip === "Canon · temporada 3 de 3", "en T2: «Canon · temporada 3 de 3»", f.chip);
ok(f.lista === "Canon,Especial,Canon,Alternativa,Canon", "su lista de temporadas dice qué es cada una", f.lista);
ok(/3 de 3 en tu archivo · 1 especial aparte/.test(f.cab), "«3 de 3 en tu archivo · 1 especial aparte»", f.cab);
ok(!/Añadir la saga/.test(f.aviso), "no te pide añadir la saga: te falta solo la versión alternativa", f.aviso);
await p.evaluate(() => document.querySelector("dialog[open] .fi-saga").scrollIntoView({ block: "center" })); await espera(200);
await p.screenshot({ path: `${S}/canon-ficha.png` });
await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);
f = await abreF(703);
ok(f.chip === "Especial · no cuenta para la saga", "en la OVA: «Especial · no cuenta para la saga»", f.chip);
await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);
f = await abreF(702);
ok(f.chip === "Versión alternativa de «La peli»", "en la versión en serie: «Versión alternativa de «La peli»»", f.chip);
await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(300);
ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra();

// En el móvil, la ficha de T2 (para la captura)
{
  const t2 = await abre({ db, w: 390, h: 844, movil: true, anilist }), { p: q } = t2; await q.waitForSelector(".hoy"); await espera(1500);
  await q.evaluate(async () => { const f = await import("/js/ficha.js"), a = await import("/js/almacen.js"); f.abre(a.porMedia(704).uid); });
  await q.waitForSelector("dialog[open] .sg-item", { timeout: 8000 }).catch(() => {}); await espera(500);
  await q.screenshot({ path: `${S}/canon-movil-cab.png` });
  await q.evaluate(() => document.querySelector("dialog[open] .fi-saga").scrollIntoView({ block: "start" })); await espera(300);
  await q.screenshot({ path: `${S}/canon-movil-lista.png` });
  ok(await q.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth <= d.clientWidth + 1; }), "móvil: nada se sale a lo ancho");
  ok(!t2.errores.length, "móvil: sin errores", t2.errores.join("|")); await t2.cierra();
}
fin();
