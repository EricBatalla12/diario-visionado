// 1.0 (B): el estado «En pausa». En el raíl de la ficha, fuera de Viendo y
// plegado en Hoy («Retomar»), filtro del Archivo, sumar un episodio lo retoma,
// la saga con una en pausa está en pausa, y se arrastra a su caja.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(40);
  const mias = db.entradas.filter((e) => e.usuario === ERIC && e.media && e.tipo === "anime");
  const v = mias.find((e) => e.estado === "viendo") || mias[0];
  v.estado = "viendo"; v.progreso = 2; if (v.media) v.media.episodes = 12;
  const t = await abre({ db, w, h, movil }), { p } = t; await p.waitForSelector(".hoy"); await espera(500);
  const D = () => p.evaluate(() => window.__fakeDb());
  const est = async () => (await D()).entradas.find((e) => e.id === v.id).estado;
  // Ficha: el raíl tiene 6 estados y «En pausa» lo guarda
  await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), v.id); await espera(800);
  ok(await p.evaluate(() => document.querySelectorAll(".reg-estados [data-estado]").length === 6 && !!document.querySelector('.reg-estados [data-estado="pausa"]')), `${w}: el raíl de la ficha tiene «En pausa»`);
  await p.evaluate(() => document.querySelector('.reg-estados [data-estado="pausa"]').click()); await espera(700);
  ok(await est() === "pausa", `${w}: se guarda en pausa`);
  // 22-12: en el móvil no hay luz que se desliza (dos filas de tres): el elegido va relleno de su color
  const luz = await p.evaluate(() => { const l = document.querySelector(".reg-luz"), b = document.querySelector('.reg-estados [data-estado="pausa"]');
    if (!l.getClientRects().length) return b.classList.contains("on") && getComputedStyle(b).backgroundImage !== "none";
    const r = l.getBoundingClientRect(), q = b.getBoundingClientRect(); return Math.abs(r.left - q.left) < 3 && Math.abs(r.width - q.width) < 3; });
  ok(luz, `${w}: la luz del raíl (o en el móvil, el relleno) se pone sobre «En pausa»`);
  await p.screenshot({ path: `${S}/pausa-ficha-${w}.png` });
  await p.evaluate(async () => (await import("/js/ficha.js")).cierra()); await espera(500);
  // Hoy: fuera de Viendo, en «En pausa» plegado; Retomar
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(400); await p.evaluate(() => { location.hash = "#/hoy"; }); await espera(900);
  ok(await p.evaluate((id) => !document.querySelector(`.hoy-viendo [data-uid="${id}"]`) && !!document.querySelector(".hoy-pausa") && !document.querySelector(".hoy-pausa").open, v.id), `${w}: en Hoy sale de Viendo y va a «En pausa», plegado`);
  await p.evaluate(() => { document.querySelector(".hoy-pausa summary").click(); }); await espera(300);
  await p.screenshot({ path: `${S}/pausa-hoy-${w}.png` });
  await p.evaluate((id) => document.querySelector(`.hoy-pausa [data-retoma="${id}"]`).click(), v.id); await espera(700);
  ok(await est() === "viendo" && await p.evaluate((id) => !!document.querySelector(`.hoy-viendo [data-uid="${id}"]`), v.id), `${w}: «Retomar» lo devuelve a Viendo`);
  // Sumar un episodio a algo en pausa lo retoma
  await p.evaluate(async (id) => { const A = await import("/js/almacen.js"); A.actualiza(id, { estado: "pausa" }); }, v.id); await espera(400);
  const c = await p.evaluate(async (id) => { const P = await import("/js/progreso.js"), A = await import("/js/almacen.js"); return P.cambiosProgreso(A.entrada(id), 3); }, v.id);
  ok(c.cambios.estado === "viendo" && c.cambios.progreso === 3, `${w}: sumar un episodio a algo en pausa lo retoma`, JSON.stringify(c));
  // Archivo: chip «En pausa»
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(900);
  await p.evaluate(() => document.querySelector('.chip[data-f="estado"][data-v="pausa"]').click()); await espera(600);
  ok(await p.evaluate((id) => { const l = [...document.querySelectorAll("#coleccion [data-uid]")]; return l.length >= 1 && l.some((x) => x.dataset.uid === id); }, v.id), `${w}: el Archivo filtra «En pausa»`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: nada se sale a lo ancho`);
  // La saga: con una temporada en pausa (y ninguna en Viendo), en pausa
  ok(await p.evaluate(async () => (await import("/js/stats.js")).estadoSaga([{ estado: "visto" }, { estado: "pausa" }, { estado: "pendiente" }]) === "pausa"), `${w}: una saga con una en pausa está en pausa`);
  // Arrastrar: hay caja para «En pausa»
  ok(await p.evaluate(async () => { const s = await fetch("/js/arrastre.js").then((r) => r.text()); return /Object\.entries\(ESTADOS\)/.test(s); }), `${w}: el panel de arrastrar sale de ESTADOS (lleva «En pausa»)`);
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join("|")); await t.cierra();
}
fin();
