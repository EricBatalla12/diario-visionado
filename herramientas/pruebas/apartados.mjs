// 1.0 (H): nota por apartados. En Tu registro, «› Por apartados» plegado; cada
// apartado se guarda al soltar la barra, la nota sigue a la media mientras no la
// cambies a mano, «Ponerla como nota» y ✕ para quitar uno. En lo de otro, en solo
// lectura; en Comparar, «Os encanta a los dos». Sin la migración, no sale y se
// guarda igual. Las reglas de la base de datos, en pg_apartados.sql.
import { abre, dbBase, espera, ok, fin, ERIC, KAI } from "./lib.mjs";
const S = process.env.S || "/tmp";
const D = (p) => p.evaluate(() => window.__fakeDb());
const abreFicha = (p, uid) => p.evaluate(async (uid) => (await import("/js/ficha.js")).abre(uid), uid);
const cierraFicha = (p) => p.evaluate(async () => (await import("/js/ficha.js")).cierra());
// Mover la barra de un apartado y soltarla
const mueve = (p, k, v) => p.evaluate((k, v) => {
  const r = document.querySelector(`dialog[open] [data-ap="${k}"] input`);
  r.value = v; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true }));
}, k, v);
const fila = (p) => p.evaluate(() => ({
  nota: document.querySelector("dialog[open] #fn-num")?.value, media: document.querySelector("dialog[open] [data-ap-media]")?.textContent,
  poner: !document.querySelector("dialog[open] [data-ap-nota]")?.hidden, resumen: document.querySelector("dialog[open] [data-ap-resumen]")?.textContent,
  vacias: [...document.querySelectorAll("dialog[open] .ap-fila.vacia")].map((f) => f.dataset.ap),
}));
const enBase = async (p, id) => { const e = (await D(p)).entradas.find((x) => x.id === id); return { nota: e?.nota, apartados: e?.apartados }; };

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  Object.assign(db.perfiles.find((x) => x.id === ERIC), { ve_archivo: "todos", publico: true });
  Object.assign(db.perfiles.find((x) => x.id === KAI), { ve_archivo: "todos", publico: true });
  const e = db.entradas.find((x) => x.usuario === ERIC && x.media_id && x.estado === "visto");
  Object.assign(e, { nota: null, apartados: null });
  // Kai tiene el mismo título, con apartados
  const k = db.entradas.find((x) => x.usuario === KAI && x.media_id === e.media_id) || db.entradas.find((x) => x.usuario === KAI && x.media_id);
  Object.assign(k, { media_id: e.media_id, media: e.media, titulo: e.titulo, estado: "visto", nota: 9, apartados: { historia: 9.5, musica: 9, animacion: 6 } });

  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy");
  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] [data-apart]", { timeout: 6000 }).catch(() => {});
  const ini = await p.evaluate(() => ({ hay: Boolean(document.querySelector("dialog[open] [data-apart]")), abierto: document.querySelector("dialog[open] [data-apart]")?.open,
    filas: [...document.querySelectorAll("dialog[open] [data-ap]")].map((f) => f.querySelector("span").textContent) }));
  ok(ini.hay && ini.abierto === false, `${w}: en Tu registro, «Por apartados» plegado`, JSON.stringify(ini));
  ok(ini.filas.join() === "Historia,Animación,Música,Personajes", `${w}: los cuatro de serie (sin Disfrute)`, ini.filas.join());
  await p.evaluate(() => document.querySelector("dialog[open] [data-apart] > summary").click()); await espera(200);
  ok((await fila(p)).vacias.length === 4, `${w}: al abrirlo, los cuatro vacíos`);

  // La nota sigue a la media
  await mueve(p, "historia", 9); await espera(150);
  let f = await fila(p);
  ok(f.nota === "9.0" || f.nota === "9", `${w}: sin nota, poner Historia 9 pone la nota a 9`, JSON.stringify(f));
  await mueve(p, "musica", 10); await espera(150);
  f = await fila(p);
  ok(/9[.,]5/.test(f.nota) && f.media === "9,5" && !f.poner, `${w}: con Música 10, la nota sigue a la media (9,5)`, JSON.stringify(f));
  ok(/話9/.test(f.resumen) && /音10/.test(f.resumen), `${w}: arriba, en pequeño, lo puntuado`, f.resumen);
  await p.waitForFunction((id) => window.__fakeDb().entradas.find((x) => x.id === id)?.apartados?.musica === 10, { timeout: 8000 }, e.id).catch(() => {});
  let b = await enBase(p, e.id);
  ok(b.apartados?.historia === 9 && b.apartados?.musica === 10 && b.nota === 9.5, `${w}: se guarda en la base de datos`, JSON.stringify(b));

  // A mano manda la tuya
  await p.evaluate(() => { const n = document.querySelector("dialog[open] #fn-num"); n.focus(); n.value = "7"; n.dispatchEvent(new Event("input", { bubbles: true })); n.blur(); }); await espera(150);
  await mueve(p, "animacion", 8); await espera(150);
  f = await fila(p);
  ok(f.nota === "7.0" || f.nota === "7", `${w}: con la nota puesta a mano (7), cambiar un apartado no la toca`, JSON.stringify(f));
  ok(f.poner && f.media === "9", `${w}: y sale «Ponerla como nota» con la media (9)`, JSON.stringify(f));
  await p.evaluate(() => { document.querySelector("dialog[open] [data-apart]").scrollIntoView({ block: "center" }); }); await espera(200);
  await p.screenshot({ path: `${S}/apartados-ficha-${w}.png` });
  await p.evaluate(() => document.querySelector("dialog[open] [data-ap-nota]").click()); await espera(150);
  f = await fila(p);
  ok((f.nota === "9.0" || f.nota === "9") && !f.poner, `${w}: al pulsarlo, la nota es la media`, JSON.stringify(f));
  // Quitar uno
  await p.evaluate(() => document.querySelector('dialog[open] [data-ap="animacion"] [data-ap-quita]').click()); await espera(150);
  f = await fila(p);
  ok(f.vacias.includes("animacion") && f.media === "9,5" && /9[.,]5/.test(f.nota), `${w}: ✕ quita Animación y la nota vuelve a seguir la media`, JSON.stringify(f));
  await p.waitForFunction((id) => { const a = window.__fakeDb().entradas.find((x) => x.id === id)?.apartados; return a && !("animacion" in a); }, { timeout: 8000 }, e.id).catch(() => {});
  b = await enBase(p, e.id);
  ok(JSON.stringify(b.apartados) === '{"historia":9,"musica":10}', `${w}: y se guarda sin él`, JSON.stringify(b));

  // Uno propio (21-12): «＋ Añadir», con su nombre
  const anade = (n) => p.evaluate((n) => { const f = document.querySelector("dialog[open] [data-ap-nuevo]"); f.querySelector("input").value = n; f.requestSubmit(); }, n);
  await anade("  construcción   de mundo "); await espera(150);
  const K = "x:Construcción de mundo";
  let pr = await p.evaluate((K) => ({ fila: !!document.querySelector(`dialog[open] [data-ap="${K}"]`), nombre: document.querySelector(`dialog[open] [data-ap="${K}"] span`)?.textContent,
    vacia: document.querySelector(`dialog[open] [data-ap="${K}"]`)?.classList.contains("vacia"), ideas: [...document.querySelectorAll("dialog[open] #ap-ideas option")].map((o) => o.value) }), K);
  ok(pr.fila && pr.nombre === "Construcción de mundo" && pr.vacia, `${w}: «＋ Añadir» saca la fila con el nombre arreglado, aún sin nota`, JSON.stringify(pr));
  ok(pr.ideas.includes("Relaciones"), `${w}: con ideas para añadir`, pr.ideas.join());
  await anade("Construcción de mundo"); await espera(150);
  ok(await p.evaluate((K) => document.querySelectorAll(`dialog[open] [data-ap="${K}"]`).length === 1, K), `${w}: añadirlo otra vez no lo repite`);
  await anade("música"); await espera(150);
  ok(await p.evaluate(() => document.querySelectorAll('dialog[open] [data-ap="musica"]').length === 1 && !document.querySelector('dialog[open] [data-ap="x:Música"]')), `${w}: «música» es el de serie, no uno nuevo`);
  await mueve(p, K, 8); await espera(150);
  f = await fila(p);
  ok(/◇8/.test(f.resumen) && f.media === "9", `${w}: puntuado, cuenta en la media (9, 10 y 8 → 9)`, JSON.stringify(f));
  await p.waitForFunction((id, K) => window.__fakeDb().entradas.find((x) => x.id === id)?.apartados?.[K] === 8, { timeout: 8000 }, e.id, K).catch(() => {});
  b = await enBase(p, e.id);
  ok(b.apartados?.[K] === 8, `${w}: se guarda con su nombre`, JSON.stringify(b));
  // Uno añadido y sin tocar se va al repintar
  await anade("Relaciones"); await espera(150);
  await mueve(p, "historia", 9.5); await espera(150);
  ok(await p.evaluate(() => !!document.querySelector('dialog[open] [data-ap="x:Relaciones"].vacia')), `${w}: uno añadido sin nota sigue ahí mientras la ficha está abierta`);
  ok(!("x:Relaciones" in ((await enBase(p, e.id)).apartados || {})), `${w}: …pero sin nota no se guarda`);
  await p.evaluate(() => document.querySelector('dialog[open] [data-ap="x:Relaciones"] [data-ap-quita]').click()); await espera(150);
  ok(await p.evaluate(() => !document.querySelector('dialog[open] [data-ap="x:Relaciones"]')), `${w}: ✕ quita uno añadido sin nota`);
  await p.evaluate(() => { document.querySelector("dialog[open] [data-apart]").scrollIntoView({ block: "center" }); }); await espera(200);
  await p.screenshot({ path: `${S}/apartados-propio-${w}.png` });
  await p.evaluate((K) => document.querySelector(`dialog[open] [data-ap="${K}"] [data-ap-quita]`).click(), K); await espera(150);
  ok(await p.evaluate((K) => !document.querySelector(`dialog[open] [data-ap="${K}"]`), K), `${w}: ✕ lo quita`);
  await mueve(p, "historia", 9); await espera(150);
  await p.waitForFunction((id) => { const a = window.__fakeDb().entradas.find((x) => x.id === id)?.apartados; return a && Object.keys(a).length === 2 && a.historia === 9; }, { timeout: 8000 }, e.id).catch(() => {});
  b = await enBase(p, e.id);
  ok(JSON.stringify(b.apartados) === '{"historia":9,"musica":10}', `${w}: y vuelve a como estaba`, JSON.stringify(b));
  await cierraFicha(p); await espera(300);

  // Al recargar, siguen
  await p.evaluate(async () => (await import("/js/almacen.js")).guardado(8000));   // (con algo en la cola, recargar pregunta «¿salir?»)
  await p.evaluate(() => { location.hash = "#/hoy"; location.reload(); }); await espera(800); await p.waitForSelector(".hoy", { timeout: 15000 });
  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] [data-apart]", { timeout: 6000 }).catch(() => {});
  ok(/話9/.test((await fila(p)).resumen || ""), `${w}: al recargar, siguen ahí`);
  await cierraFicha(p); await espera(300);

  // Comparar con Kai: a los dos os encantó la historia (9 y 9,5); la música, a Kai 9 y a ti 10
  await p.evaluate(() => { location.hash = "#/@kai/comparar"; }); await p.waitForSelector(".cp-cab", { timeout: 8000 }); await espera(500);
  const cp = await p.evaluate((t) => { const s = [...document.querySelectorAll(".cp-panel")].find((x) => /Os encanta a los dos/.test(x.textContent));
    const li = s && [...s.querySelectorAll("li")].find((l) => l.textContent.includes(t));
    return { hay: Boolean(s), txt: li?.querySelector("small")?.textContent, kanji: li?.querySelector(".cp-ap")?.textContent, ancho: document.documentElement.scrollWidth }; }, e.titulo);
  ok(cp.hay && /historia y la música/.test(cp.txt || "") && cp.kanji === "話音", `${w}: en Comparar, «Os encantó la historia y la música»`, JSON.stringify(cp));
  ok(cp.ancho <= w, `${w}: Comparar no desborda`, cp.ancho);
  await p.evaluate(() => [...document.querySelectorAll(".cp-panel")].find((x) => /Os encanta a los dos/.test(x.textContent))?.scrollIntoView({ block: "center" })); await espera(200);
  await p.screenshot({ path: `${S}/apartados-comparar-${w}.png` });
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|"));
  const dbDespues = await D(p);
  await t.cierra();

  // Desde Kai, la ficha de Eric en solo lectura
  const t2 = await abre({ db: dbDespues, ses: KAI, w, h, movil }), { p: q } = t2;
  await q.waitForSelector(".hoy");
  await q.evaluate(() => { location.hash = "#/@eric/archivo"; }); await q.waitForSelector("#coleccion .carta", { timeout: 8000 }).catch(() => {}); await espera(500);
  await abreFicha(q, e.id); await q.waitForSelector("dialog[open] .fi-ajeno", { timeout: 6000 }).catch(() => {});
  const aj = await q.evaluate(() => ({ filas: [...document.querySelectorAll("dialog[open] .fa-ap")].map((f) => f.textContent.replace(/\s+/g, "")), editable: Boolean(document.querySelector("dialog[open] [data-apart]")) }));
  ok(aj.filas.join("|") === "話Historia9|音Música10" && !aj.editable, `${w}: Kai ve los apartados de Eric, sin poder tocarlos`, JSON.stringify(aj));
  ok(!t2.errores.length, `${w}: Kai, sin errores`, t2.errores.join("|"));
  await t2.cierra();
}

// Sin la migración: no sale y se guarda igual
{
  const db = dbBase(30);
  const e = db.entradas.find((x) => x.usuario === ERIC && x.media_id);
  const t = await abre({ db, ls: { "fake-sinapartados": "1" } }), { p } = t;
  await p.waitForSelector(".hoy");
  await abreFicha(p, e.id); await p.waitForSelector("dialog[open] .fi-reg", { timeout: 6000 }); await espera(300);
  ok(await p.evaluate(() => !document.querySelector("dialog[open] [data-apart]")), "sin la migración, no sale «Por apartados»");
  await p.evaluate(() => { const n = document.querySelector("dialog[open] #fn-num"); n.focus(); n.value = "6.5"; n.dispatchEvent(new Event("input", { bubbles: true })); n.blur(); });
  await p.waitForFunction((id) => window.__fakeDb().entradas.find((x) => x.id === id)?.nota === 6.5, { timeout: 8000 }, e.id).catch(() => {});
  ok((await D(p)).entradas.find((x) => x.id === e.id)?.nota === 6.5, "y la nota se guarda igual");
  await cierraFicha(p);
  ok(!t.errores.length, "sin la migración, sin errores", t.errores.join("|"));
  await t.cierra();
}
fin();
