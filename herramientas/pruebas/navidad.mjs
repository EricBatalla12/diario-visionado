// 0.9.10: evento de Navidad. Adviento en Hoy y en el Gacha (fechas fingidas:
// antes, durante, el 25, el 6 abierto días después y el 7), set Invierno, marco
// Nieve, insignia, nieve en la cabecera y la base sin migrar.
import { abre, dbBase, espera, ok, fin, ERIC, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media).map((e) => e.media);
const media = Array.from({ length: 50 }, (_, i) => ({ ...ms[i % ms.length], id: 9000 + i, type: "ANIME", studios: { nodes: [] }, averageScore: 70 + i % 25 }));
const anilist = async (q) => { await espera(150); const out = {}; for (const m of q.query.matchAll(/(p\d+): Page/g)) out[m[1]] = { pageInfo: { hasNextPage: true }, media }; for (const m of q.query.matchAll(/(s\d+): Page\(perPage: (\d+)\)/g)) out[m[1]] = { media: media.slice(0, +m[2]) }; return out; };
// El Recuerdo y el calendario, ya recogidos: «Recoger todo» y la exclamación son solo del adviento
const GACHA = { usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 1, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, invitaciones: 0 };
const base = (g = {}, mas = {}) => { const db = dbBase(120); db.gacha = [{ ...GACHA, adviento: [], adviento_tickets: 0, ...g }]; Object.assign(db, mas); return db; };
const MADRID = (d) => `${d}T12:00:00+01:00`;
const listo = async (p) => { await p.waitForSelector("#vista > *"); await espera(900); };
const ve = (p, s) => p.evaluate((s) => !!document.querySelector(s), s);
const gachaDb = (p) => p.evaluate(() => window.__fakeDb().gacha.find((g) => g.usuario === "11111111-1111-4111-8111-111111111111"));
// 25-12 (fase 1): una sola exclamación, en la pestaña del Gacha
const abreDia = (o) => { const g = o.db.gacha[0]; g.diaria = g.cal_dia = o.fecha.slice(0, 10); return abre(o); };
const exclama = (p) => p.evaluate(() => !!document.querySelector('.nav a[href="#/gacha"] .exclama') && !document.querySelector('.nav a[href="#/hoy"] .exclama'));

{ // Antes del evento (18-12): nada
  const t = await abreDia({ db: base(), fecha: MADRID("2026-12-18"), anilist }); const { p } = t; await listo(p);
  ok(!(await ve(p, ".hoy-adv")), "18-12: sin adviento en Hoy");
  ok(!(await ve(p, "html[data-navidad]")) && !(await ve(p, ".nieve")), "18-12: sin nieve ni gorro");
  ok(!(await exclama(p)), "18-12: sin exclamación");
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(400);
  ok(!(await ve(p, '[data-banner="invierno"]')), "18-12: el set Invierno no está en el banner");
  ok(!(await ve(p, ".adv-gacha")), "18-12: sin adviento en el Gacha");
  ok(!t.errores.length, "18-12: sin errores", t.errores.join("|")); await t.cierra();
}

{ // Primer día (20-12)
  const t = await abreDia({ db: base(), fecha: MADRID("2026-12-20"), anilist }); const { p } = t; await listo(p);
  ok(await ve(p, ".hoy-adv .adviento"), "20-12: el adviento sale en Hoy");
  ok(await p.evaluate(() => document.querySelectorAll(".hoy-adv .adv-dias li").length) === 18, "18 casillas (del 20-12 al 6-1)");
  ok(await p.evaluate(() => document.querySelector(".hoy-adv .adv-dias li").classList.contains("a-hoy")), "la primera es la de hoy");
  ok(await p.evaluate(() => document.querySelector(".hoy-adv").compareDocumentPosition(document.querySelector(".hoy")) & 4), "va arriba, antes de Viendo");
  ok(await exclama(p), "exclamación en la pestaña Gacha");
  ok(await ve(p, "html[data-navidad]") && await ve(p, ".cab .nieve"), "nieve en la cabecera");
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".logo"), "::before").backgroundImage.startsWith("url(")), "gorro en el logo");
  await p.screenshot({ path: `${S}/navidad-hoy-1280.png` });
  await p.click("[data-recoge-ir]"); await p.waitForFunction(() => /Recogido/.test(document.querySelector("#avisos").textContent), { timeout: 9000 }).catch(() => {});
  const g = await gachaDb(p);
  ok(JSON.stringify(g.adviento) === '["2026-12-20"]' && g.adviento_tickets === 2, "abrir la de hoy: +2 tickets", JSON.stringify([g.adviento, g.adviento_tickets]));
  ok(await p.evaluate(() => /Recogido: 2 tickets\./.test(document.querySelector(".avisos")?.textContent || "")), "lo avisa");
  await p.evaluate(() => { location.hash = "#/hoy"; }); await p.waitForSelector(".hoy-adv"); await espera(400);
  ok(await p.evaluate(() => document.querySelector(".hoy-adv .adv-dias li").classList.contains("a-abierta") && !document.querySelector("[data-recoge-ir]")), "la casilla queda abierta y el botón se va");
  ok(!(await exclama(p)), "sin exclamación tras abrirla");
  const otra = await p.evaluate(async () => { const N = await import("/js/nube.js"); try { await N.adviento("2026-12-20"); return "coló"; } catch (e) { return e.message; } });
  ok(/ya está abierta/.test(otra), "dos veces, no", otra);
  const manana = await p.evaluate(async () => { const N = await import("/js/nube.js"); try { await N.adviento("2026-12-21"); return "coló"; } catch (e) { return e.message; } });
  ok(/no es la de hoy/.test(manana), "la de mañana, no", manana);
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(500);
  ok(await p.evaluate(() => document.querySelector(".banners [data-banner]:nth-child(2)")?.dataset.banner === "invierno"), "el set Invierno es el primer banner");
  ok(await p.evaluate(() => [...document.querySelectorAll(".gch-tk-det dt")].some((x) => /Adviento/.test(x.textContent))), "los tickets del adviento, en el desglose");
  ok(await ve(p, ".adv-gacha") && !(await ve(p, "[data-recoge]")), "el adviento sale también en el Gacha, ya abierto");
  await p.screenshot({ path: `${S}/navidad-gacha-1280.png` });
  ok(!t.errores.length, "20-12: sin errores", t.errores.join("|")); await t.cierra();
}

{ // El 25: el regalo se abre en el Gacha, desde Hoy
  const brillan = media.slice(0, 8).map((m, i) => ({ usuario: ERIC, media_id: m.id, pozo: "anime", rareza: "r", media: m, numero: i + 1, veces: 1, brillante: true, eclipse: false, despierta: null, regalo_de: null, creado: "2026-12-01T00:00:00Z", editado: "2026-12-01T00:00:00Z" }));
  const t = await abreDia({ db: base({ adviento: ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"], adviento_tickets: 10 }, { cartas: brillan }), fecha: MADRID("2026-12-25"), anilist }); const { p } = t; await listo(p);
  ok(await ve(p, "[data-recoge-ir]"), "25-12: en Hoy, «Recoger todo en el Gacha»");
  ok(await exclama(p), "25-12: exclamación en Gacha");
  await p.click("[data-recoge-ir]");
  await p.waitForFunction(() => /Regalo de Navidad/.test(document.querySelector(".gc-etqs")?.textContent || ""), { timeout: 15000 }).catch(() => {});
  const r = await p.evaluate(() => ({ etq: document.querySelector(".gc-etqs")?.textContent || "", hash: location.hash }));
  ok(r.hash === "#/gacha" && /Regalo de Navidad/.test(r.etq) && /Brillante/.test(r.etq), "va al Gacha y sale la carta, brillante", JSON.stringify(r));
  const g = await gachaDb(p), nuevas = await p.evaluate(() => window.__fakeDb().cartas.filter((c) => c.usuario === "11111111-1111-4111-8111-111111111111"));
  ok(g.adviento.includes("2026-12-25") && g.adviento_tickets === 10, "apunta el 25 sin tickets");
  ok(nuevas.length === 9 && nuevas.every((c) => c.brillante), "una carta más, brillante, y no una de las que ya brillaban", nuevas.length);
  await espera(3500); await p.screenshot({ path: `${S}/navidad-regalo-1280.png` });
  ok(!t.errores.length, "25-12: sin errores", t.errores.join("|")); await t.cierra();
}

{ // El 6-1, con el 25 sin abrir y 9 abiertas: dos regalos; al abrir uno, la insignia
  const nueve = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-27", "2026-12-28", "2026-12-30", "2027-01-02"];
  const t = await abreDia({ db: base({ adviento: nueve, adviento_tickets: 18 }), fecha: MADRID("2027-01-06"), anilist, w: 390, h: 844, movil: true }); const { p } = t; await listo(p);
  ok(await ve(p, "[data-recoge-ir]"), "6-1: en Hoy, «Recoger todo»");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "390 px: Hoy no se sale de lado", await p.evaluate(() => document.documentElement.scrollWidth));
  ok(await p.evaluate(() => { const l = document.querySelector(".hoy-adv .adv-dias"); return l.scrollWidth > l.clientWidth; }), "390 px: la tira se desliza");
  ok(await p.evaluate(() => { const l = document.querySelector(".hoy-adv .adv-dias"), r = l.getBoundingClientRect(), h = l.querySelector(".a-hoy").getBoundingClientRect(); return h.left >= r.left && h.right <= r.right; }), "390 px: la casilla de hoy (la última) se ve sin deslizar");
  await p.screenshot({ path: `${S}/navidad-hoy-390.png` });
  ok(!(await ve(p, ".insignia-nav")), "con 9, sin insignia");
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-recoge]"); await espera(400);
  ok(await p.evaluate(() => /2 cartas/.test(document.querySelector("[data-recoge]").textContent)), "en el Gacha, los dos regalos: el del 25 (sigue abierto) y el del 6");
  await p.screenshot({ path: `${S}/navidad-gacha-390.png` });
  await p.evaluate(() => document.querySelector("[data-recoge]").click());
  await p.waitForFunction(() => /Recogido/.test(document.querySelector("#avisos").textContent), { timeout: 15000 }).catch(() => {});
  ok(/Navidad 2026/.test(await p.$eval("#avisos", (x) => x.textContent)), "el aviso cuenta la insignia");
  ok((await gachaDb(p)).adviento.length === 11 && (await p.evaluate(() => window.__fakeDb().cartas.filter((c) => c.usuario === "11111111-1111-4111-8111-111111111111" && c.brillante).length)) === 2, "11 abiertas y dos cartas brillantes");
  ok(await ve(p, ".op-nombre .insignia-nav"), "la insignia, junto a tu nombre en la cabecera");
  await p.evaluate(() => { location.hash = "#/perfil"; }); await espera(1200);
  ok(await ve(p, ".id-cab .insignia-nav"), "y en el perfil");
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector("[data-recoge]")), "no queda nada por recoger");
  ok(!t.errores.length, "6-1: sin errores", t.errores.join("|")); await t.cierra();
}

{ // El 7-1: todo apagado, lo conseguido se queda
  const t = await abreDia({ db: base({ adviento: ["2026-12-20"], adviento_tickets: 2 }), fecha: MADRID("2027-01-07"), anilist }); const { p } = t; await listo(p);
  ok(!(await ve(p, ".hoy-adv")) && !(await ve(p, ".nieve")) && !(await ve(p, "html[data-navidad]")), "7-1: sin adviento ni nieve");
  ok(!(await exclama(p)), "7-1: sin exclamación");
  const r = await p.evaluate(async () => { const N = await import("/js/nube.js"); try { await N.adviento("2027-01-06", { media_id: 1, pozo: "anime", rareza: "n", media: {} }); return "coló"; } catch (e) { return e.message; } });
  ok(/no está abierto/.test(r), "7-1: el regalo del 6 ya no se abre", r);
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(400);
  ok(!(await ve(p, '[data-banner="invierno"]')), "7-1: Invierno sale del banner");
  ok(await p.evaluate(() => [...document.querySelectorAll(".gch-tk-det dt")].some((x) => /Adviento/.test(x.textContent))), "7-1: los tickets ganados se quedan");
  await p.evaluate(() => document.querySelector('[data-modo="album"]').click()); await espera(300); await p.evaluate(() => document.querySelector('[data-seccion="sets"]').click()); await espera(800);
  ok(await p.evaluate(() => /Invierno/.test(document.querySelector("#vista").textContent)), "7-1: el set Invierno sigue en el álbum");
  ok(!t.errores.length, "7-1: sin errores", t.errores.join("|")); await t.cierra();
}

{ // Marco Nieve: pide el set Invierno, no una brillante
  for (const conSet of [false, true]) {
    const t = await abreDia({ db: base({ premios: conSet ? ["invierno"] : [] }), fecha: MADRID("2026-12-26"), anilist }); const { p } = t; await listo(p);
    await p.evaluate(() => { location.hash = "#/perfil/editar-aspecto"; }); await p.waitForSelector('[data-k="marco"][data-v="nieve"]', { timeout: 8000 }).catch(() => {});
    const est = await p.evaluate(() => ({ nieve: document.querySelector('[data-k="marco"][data-v="nieve"]')?.disabled, oro: document.querySelector('[data-k="marco"][data-v="oro"]')?.disabled }));
    if (!conSet) ok(est.nieve === true && est.oro === true, "sin el set ni brillantes: Nieve cerrado", JSON.stringify(est));
    else {
      ok(est.nieve === false && est.oro === true, "con el set y sin brillantes: Nieve abierto, los demás no", JSON.stringify(est));
      await p.evaluate(() => document.querySelector('[data-k="marco"][data-v="nieve"]').click()); await espera(700);
      ok(await p.evaluate(() => window.__fakeDb().perfiles.find((x) => x.alias === "eric").marco === "nieve" && !!document.querySelector(".op-nv.marco-nieve")), "se pone el marco Nieve");
      await p.screenshot({ path: `${S}/navidad-marco.png` });
    }
    ok(!t.errores.length, `marco (${conSet ? "con" : "sin"} set): sin errores`, t.errores.join("|")); await t.cierra();
  }
}

{ // Sin la migración: nada del evento y todo lo demás igual
  const t = await abreDia({ db: base(), fecha: MADRID("2026-12-20"), anilist, ls: { "fake-sinnavidad": "1" } }); const { p } = t; await listo(p);
  ok(!(await ve(p, ".hoy-adv")) && !(await exclama(p)), "sin migrar: sin adviento ni exclamación");
  await p.evaluate(() => { location.hash = "#/gacha"; }); await p.waitForSelector("[data-invoca]"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector(".adv-gacha") && !!document.querySelector(".gch-tk")), "sin migrar: el Gacha funciona, sin adviento");
  await p.evaluate(() => { location.hash = "#/perfil/editar-aspecto"; }); await espera(1500);
  ok(!(await ve(p, '[data-v="nieve"]')), "sin migrar: no se ofrece el marco Nieve");
  ok(!t.errores.length, "sin migrar: sin errores", t.errores.join("|")); await t.cierra();
}

{ // Rayitas apagadas: sin nieve; animaciones «nunca»: quieta
  const t = await abreDia({ db: base(), fecha: MADRID("2026-12-20"), anilist, ls: { "kiroku:rayas": "no", "kiroku:animaciones": "nunca" } }); const { p } = t; await listo(p);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".nieve")).display === "none"), "sin rayitas, sin nieve");
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".nieve"), "::before").animationName === "none"), "sin animaciones, la nieve no cae");
  await t.cierra();
}
fin();
