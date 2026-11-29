// La barra de episodios de la ficha: segmentos (hasta 60) y continua (más)
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp"; const casos = [["visto", 74, 74], ["viendo", 37, 74], ["viendo", 1, 1200], ["pendiente", 0, 74], ["visto", 60, 60], ["viendo", 5, 12]];
const db = dbBase(121); const l = db.entradas.filter((e) => e.usuario === ERIC && e.media && e.tipo === "anime").slice(0, casos.length); l.forEach((e, i) => Object.assign(e, { estado: casos[i][0], progreso: casos[i][1], media: { ...e.media, episodes: casos[i][2], status: "FINISHED", nextAiringEpisode: null } }));
for (const [w, h, movil] of [[1200, 1000, false], [411, 850, true]]) {
  const t = await abre({ db, w, h, movil }); const { p } = t; await p.waitForSelector("#vista > *"); await espera(500);
  for (const [i, e] of l.entries()) {
    await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), e.id); await espera(450);
    const m = await p.evaluate(() => { const s = document.querySelector("[data-segs]"), f = s.querySelector(".reg-lleno"), ce = getComputedStyle(document.querySelector(".reg")).getPropertyValue("--ce").trim(); const q = document.createElement("i"); q.style.color = `var(--ce)`; s.append(q); const color = getComputedStyle(q).color; q.remove(); const el = f || s.querySelector(".on"); return { cont: !!f, n: s.querySelectorAll(".on").length, k: f ? Math.round(f.getBoundingClientRect().width / s.getBoundingClientRect().width * 1000) / 10 : null, bien: el ? getComputedStyle(el).backgroundColor === color : true, giro: f ? getComputedStyle(f).transform : null, alto: Math.round(s.getBoundingClientRect().height), ce }; });
    const [est, pr, tot] = casos[i]; if (tot > 60) ok(m.cont && m.bien && m.giro === "none" && Math.abs(m.k - pr / tot * 100) < 1.5, `${w}px ${est} ${pr}/${tot}: barra del color del estado y a su medida`, JSON.stringify(m)); else ok(!m.cont && m.n === pr && m.bien, `${w}px ${est} ${pr}/${tot}: ${pr} segmentos encendidos`, JSON.stringify(m));
    if (i === 0) { const r = await p.$(".reg-prog"); await r.screenshot({ path: `${S}/eps-${w}.png` }); }
  }
  // Pulsar en la barra larga, y subir y bajar
  await p.evaluate(async (u) => (await import("/js/ficha.js")).abre(u), l[1].id); await espera(400); await p.evaluate(() => { const s = document.querySelector("[data-segs]"), r = s.getBoundingClientRect(); s.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + r.width * .25, clientY: r.top + 4 })); }); await espera(500);
  const v = await p.evaluate(() => [+document.querySelector("#fi-prog").value, parseFloat(document.querySelector(".reg-lleno").style.width)]); ok(Math.abs(v[0] - 18) <= 1 && Math.abs(v[1] - v[0] / 74 * 100) < .1, "pulsar a un cuarto marca hasta ahí", v.join()); await p.evaluate(() => document.querySelector('[data-ep="1"]').click()); await espera(200); ok(await p.evaluate(() => +document.querySelector("#fi-prog").value) === v[0] + 1, "＋ suma uno");
  await p.hover(".reg-lleno").catch(() => {}); await espera(250); ok(await p.evaluate(() => { const f = document.querySelector(".reg-lleno"), q = document.createElement("i"); q.style.color = "var(--ce)"; f.parentElement.append(q); const c = getComputedStyle(q).color; q.remove(); return getComputedStyle(f).backgroundColor === c; }), "al pasar el ratón no cambia de color");
  ok(!t.errores.length, "sin errores", t.errores.join()); await t.cierra();
}
fin();
