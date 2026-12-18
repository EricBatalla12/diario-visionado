// El edit de la Eclipse (13-12, edit.js): la vitrina aparte, la animación, el
// reproductor (TikTok y YouTube de imitación, que contestan por postMessage
// como los de verdad), el campo del admin, el editor del escaparate, la base
// sin migrar y el /api/tiktok del Worker.
//   node herramientas/pruebas/edit.mjs     (S=carpeta para las capturas; IMG=1, portadas de verdad)
import { abre, dbBase, espera, ok, fin, ERIC, KAI, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", IMG = process.env.IMG === "1";
const ms = semilla.filter((e) => e.media?.type === "ANIME" && e.media.coverImage).map((e) => e.media);
const TT = "6718335390845095173", TT_MAL = "1111111111", YT = "dQw4w9WgXcQ";
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: "anime", rareza: ["ssr", "sr", "r", "n"][i % 4], media: m, numero: i + 1, veces: 1, brillante: false, eclipse: false, despierta: "x", regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const G = (u) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, busca: [] });
// Eric con la Eclipse (la primera carta) y, si se pide, su edit; Kai, con otra Eclipse
// Hasta la 1.0 solo lo ve el admin: por defecto, Eric lo es
const base = ({ edit = null, kaiEdit = null, eclipse = true, admin = true, esc = null } = {}) => {
  const db = dbBase(60);
  db.perfiles[1].ve_archivo = "todos";
  db.cartas = [...ms.slice(0, 6).map((m, i) => carta(ERIC, m, i, { eclipse: eclipse && i === 0 })), ...ms.slice(6, 9).map((m, i) => carta(KAI, m, i, { eclipse: i === 0 }))];
  db.gacha = [G(ERIC), G(KAI)];
  db.edits = [...(edit ? [{ usuario: ERIC, red: edit[0], video: edit[1], puesto: "2026-12-13T10:00:00Z", por: ERIC }] : []), ...(kaiEdit ? [{ usuario: KAI, red: kaiEdit[0], video: kaiEdit[1], puesto: "2026-12-13T10:00:00Z", por: ERIC }] : [])];
  db.admins = admin ? [{ usuario: ERIC }] : [];
  if (esc) db.perfiles[0].escaparate = esc;
  return db;
};
const ECL = ms[0].id;

// Los reproductores de imitación: apuntan lo que les mandan (window.__cmds) y
// contestan como los de verdad (TikTok: objetos; YouTube: texto JSON)
const TIKTOK = (id) => `<!doctype html><body style="margin:0;background:#123"><script>
  window.__cmds = [];
  const di = (type, value) => parent.postMessage({ type, value, "x-tiktok-player": true }, "*");
  addEventListener("message", (e) => { if (!e.data?.["x-tiktok-player"]) return; __cmds.push(e.data.type); if (e.data.type === "play") di("onStateChange", 1); });
  setTimeout(() => ${id === TT_MAL ? `di("onPlayerError", { errorCode: 2005, message: "TOO_MANY_REQUESTS" })` : `di("onPlayerReady")`}, 250);
</script></body>`;
const YOUTUBE = `<!doctype html><body style="margin:0;background:#311"><script>
  window.__cmds = [];
  const di = (o) => parent.postMessage(JSON.stringify(o), "*");
  addEventListener("message", (e) => { let d; try { d = JSON.parse(e.data); } catch { return; }
    if (d.event === "listening") { __cmds.push("listening"); di({ event: "initialDelivery", info: {} }); di({ event: "onReady" }); }
    if (d.event === "command") { __cmds.push(d.func); if (d.func === "playVideo") di({ event: "infoDelivery", info: { playerState: 1 } }); } });
</script></body>`;
const reproductores = (r) => {
  const u = r.url();
  let m = u.match(/^https:\/\/www\.tiktok\.com\/player\/v1\/(\d+)/);
  if (m) return { status: 200, contentType: "text/html", body: TIKTOK(m[1]) };
  if (/^https:\/\/www\.youtube-nocookie\.com\/embed\//.test(u)) return { status: 200, contentType: "text/html", body: YOUTUBE };
  return null;
};
const abreCon = (o) => abre({ w: 1400, h: 900, imagenes: IMG, otras: reproductores, ...o });
const aPerfil = async (p, hash = "#/perfil") => { await p.waitForSelector(".hoy"); await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForSelector(".escaparate"); await espera(900); };
const cmds = async (p) => { for (const f of p.frames()) { const c = await f.evaluate(() => window.__cmds).catch(() => null); if (c) return c; } return []; };
const clases = (p) => p.evaluate(() => document.querySelector("dialog.ecp")?.className || "");
// En el móvil, la barra de abajo tapa lo que queda al borde: al centro antes de pulsar
const pulsa = async (p, sel) => { await p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "center" }), sel); await espera(150); await p.click(sel); };
const sinDesborde = (p, w) => p.evaluate((w) => document.documentElement.scrollWidth <= w, w);

for (const [w, h, movil] of [[1400, 900, false], [390, 844, true]]) {
  console.log(`── ${w}`);
  // 1. El dueño, con edit de TikTok: vitrina aparte, la animación y el vídeo
  let t = await abreCon({ db: base({ edit: ["tt", TT] }), w, h, movil }), { p } = t;
  await aPerfil(p);
  const orden = await p.evaluate(() => [...document.querySelectorAll(".escaparate .wg")].map((x) => x.dataset.wg));
  ok(orden[0] === "eclipse", "la Eclipse sale la primera del escaparate (sin haberla puesto)", orden.join());
  ok(await p.evaluate((id) => !document.querySelector(`.wg-cartas [data-carta-ep="${id}"]`) && !document.querySelector(".wg-cartas .vt-pedestal") && Boolean(document.querySelector(`.wg-eclipse [data-carta-ep="${id}"]`)), ECL), "la carta va en su vitrina, no también en la de cartas");
  ok(await p.evaluate(() => /Tu Eclipse/.test(document.querySelector(".ecv-tit").textContent)), "«Tu Eclipse» y el título de la carta");
  await p.waitForSelector(".ecv-play");
  ok(await sinDesborde(p, w), "sin desbordes");
  await p.evaluate(() => document.querySelector(".wg-eclipse").scrollIntoView({ block: "center" })); await espera(IMG ? 1200 : 300);
  await (await p.$(".wg-eclipse")).screenshot({ path: `${S}/edit-vitrina-${w}.png` });
  await pulsa(p, ".ecv-play");
  await p.waitForSelector("dialog.ecp[open]");
  await espera(900);
  ok(!/abierto/.test(await clases(p)), "al principio, la animación (aún sin vídeo)");
  ok(await p.evaluate(() => document.activeElement?.matches(".ecp-cierra")), "el foco, en cerrar");
  await espera(1100); await p.screenshot({ path: `${S}/edit-anim-${w}.png` });
  await p.waitForFunction(() => /abierto/.test(document.querySelector("dialog.ecp")?.className), { timeout: 6000 });
  await espera(700);
  const c1 = await clases(p);
  ok(/listo/.test(c1) && /sonando/.test(c1), "al abrirse la pantalla, el vídeo empieza solo", c1);
  const k1 = await cmds(p);
  ok(k1.includes("unMute") && k1.includes("play") && k1.indexOf("unMute") < k1.indexOf("play"), "a TikTok se le manda unMute y play", k1.join());
  ok(await p.evaluate((w) => { const r = document.querySelector(".ecp-luna").getBoundingClientRect(); return r.width > 150 && r.right <= w + 1 && Math.abs(r.height / r.width - 16 / 9) < 0.02; }, w), "la pantalla, 9:16 y dentro de la ventana");
  ok(await p.evaluate(() => /Ver en TikTok/.test(document.querySelector(".ecp-pie a")?.textContent) && document.querySelector(".ecp-pie a").href.includes("6718335390845095173")), "con el enlace para verlo en TikTok");
  await p.screenshot({ path: `${S}/edit-video-${w}.png` });
  await p.keyboard.press("Escape"); await espera(600);
  ok(await p.evaluate(() => !document.querySelector("dialog.ecp") && document.activeElement?.matches(".ecv-play")), "Esc lo cierra y el foco vuelve al botón");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));

  // 2. Tocar la animación la salta
  await pulsa(p, ".ecv-play"); await p.waitForSelector("dialog.ecp[open]"); await espera(400);
  await p.click(".ecp-salta"); await espera(500);
  ok(/ya/.test(await clases(p)) && /abierto/.test(await clases(p)) && /sonando/.test(await clases(p)), "«Toca para saltar»: directo al vídeo", await clases(p));
  await p.click(".ecp-cierra"); await espera(500);
  ok(await p.evaluate(() => !document.querySelector("dialog.ecp")), "✕ lo cierra");
  await t.cierra();

  // 3. YouTube
  t = await abreCon({ db: base({ edit: ["yt", YT] }), w, h, movil }); ({ p } = t);
  await aPerfil(p); await p.waitForSelector(".ecv-play");
  ok(await p.evaluate(() => /YouTube/.test(document.querySelector(".ecv-fila").textContent)), "dice que es de YouTube");
  await pulsa(p, ".ecv-play");
  await p.waitForFunction(() => /sonando/.test(document.querySelector("dialog.ecp")?.className), { timeout: 7000 }).catch(() => {});
  const k2 = await cmds(p);
  ok(/sonando/.test(await clases(p)) && k2[0] === "listening" && k2.includes("unMute") && k2.includes("playVideo"), "YouTube: escucha, unMute y playVideo", k2.join());
  ok(await p.evaluate(() => document.querySelector(".ecp-luna iframe").src.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1")), "con youtube-nocookie");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra();

  // 4. TikTok no deja (el cupo del 13-12): se dice al abrirse, no dentro de la luna
  t = await abreCon({ db: base({ edit: ["tt", TT_MAL] }), w, h, movil }); ({ p } = t);
  await aPerfil(p); await p.waitForSelector(".ecv-play");
  await pulsa(p, ".ecv-play"); await espera(1500);
  ok(await p.evaluate(() => !document.querySelector(".ecp-aviso")), "el fallo no sale durante la animación");
  await p.waitForSelector(".ecp-aviso", { timeout: 6000 }).catch(() => {});
  ok(await p.evaluate(() => /no deja verlo aquí ahora mismo/.test(document.querySelector(".ecp-aviso")?.textContent) && !document.querySelector(".ecp-luna iframe") && /tiktok\.com/.test(document.querySelector(".ecp-aviso a")?.href)), "al abrirse: «TikTok no deja verlo aquí» y el enlace");
  await p.screenshot({ path: `${S}/edit-fallo-${w}.png` });
  await t.cierra();
}

// 5. Sin edit: el dueño lo sabe; quien visita solo ve la carta
{ const t = await abreCon({ db: base() }), { p } = t;
  await aPerfil(p); await espera(400);
  ok(await p.evaluate(() => /aún no tiene edit/.test(document.querySelector(".ecv-sin")?.textContent) && !document.querySelector(".ecv-play")), "el dueño sin edit: «Tu Eclipse aún no tiene edit»");
  await p.evaluate(() => { location.hash = "#/@kai"; }); await p.waitForSelector(".wg-eclipse"); await espera(700);
  ok(await p.evaluate(() => /La Eclipse de Kai/.test(document.querySelector(".ecv-tit").textContent) && !document.querySelector(".ecv-play") && !document.querySelector(".ecv-sin")), "la de Kai sin edit: su carta, sin botón ni texto");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra(); }
{ const t = await abreCon({ db: base({ kaiEdit: ["tt", TT] }) }), { p } = t;
  await aPerfil(p, "#/@kai"); await p.waitForSelector(".ecv-play");
  ok(await p.evaluate(() => /de Kai/.test(document.querySelector(".ecv-play").getAttribute("aria-label"))), "la de Kai con edit: el botón");
  await pulsa(p, ".ecv-play"); await p.waitForSelector("dialog.ecp[open]");
  ok(await p.evaluate(() => /El edit de Kai/.test(document.querySelector(".ecp-texto").textContent)), "«El edit de Kai» en la animación");
  await t.cierra(); }

// 5b. Hasta la 1.0, quien no es admin no lo ve: la Eclipse en el pedestal, como antes
{ const t = await abreCon({ db: base({ edit: ["tt", TT], kaiEdit: ["tt", TT], admin: false }) }), { p } = t;
  await aPerfil(p); await espera(400);
  ok(await p.evaluate((id) => !document.querySelector(".wg-eclipse") && !document.querySelector(".ecv-play") && Boolean(document.querySelector(`.wg-cartas .vt-pedestal [data-carta-ep="${id}"]`)), ECL), "sin ser admin: sin vitrina aparte ni botón; la Eclipse en su pedestal");
  await p.evaluate(() => { location.hash = "#/@kai"; }); await p.waitForSelector(".escaparate"); await espera(700);
  ok(await p.evaluate(() => !document.querySelector(".wg-eclipse") && !document.querySelector(".ecv-play")), "ni en el perfil de otro con edit");
  await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await p.waitForSelector(".ed-wgs"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector('[data-pone="eclipse"]')), "ni en el editor");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra(); }

// 6. Sin animaciones: directo a la pantalla
{ const t = await abreCon({ db: base({ edit: ["tt", TT] }), ls: { "kiroku:animaciones": "nunca" } }), { p } = t;
  await aPerfil(p); await p.waitForSelector(".ecv-play");
  await pulsa(p, ".ecv-play"); await espera(700);
  ok(/ya/.test(await clases(p)) && /sonando/.test(await clases(p)), "con las animaciones quitadas, el vídeo al momento", await clases(p));
  await t.cierra(); }

// 7. El editor del escaparate: quitarla la devuelve a la vitrina; sin Eclipse no sale
{ const t = await abreCon({ db: base({ edit: ["tt", TT], esc: { w: ["favoritos", "cartas"] } }) }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await p.waitForSelector('[data-pone="eclipse"]'); await espera(400);
  ok(await p.evaluate(() => document.querySelector('[data-pone="eclipse"]').getAttribute("aria-pressed") === "true" && document.querySelector(".ed-wgs li")?.querySelector('[data-pone="eclipse"]')), "en el editor, la Eclipse puesta y la primera");
  await pulsa(p, '[data-pone="eclipse"]'); await espera(1000);
  const e = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-sb-db")).perfiles.find((x) => x.alias === "eric").escaparate);
  ok(e.ne === 1 && !e.w.includes("eclipse"), "quitarla se guarda (ne)", JSON.stringify(e));
  await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".escaparate"); await espera(800);
  ok(await p.evaluate((id) => !document.querySelector(".wg-eclipse") && Boolean(document.querySelector(`.wg-cartas .vt-pedestal [data-carta-ep="${id}"]`)), ECL), "sin ella, la Eclipse vuelve al pedestal de la vitrina");
  await t.cierra(); }
{ const t = await abreCon({ db: base({ eclipse: false }) }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/perfil/editar-escaparate"; }); await p.waitForSelector(".ed-wgs"); await espera(400);
  ok(await p.evaluate(() => !document.querySelector('[data-pone="eclipse"]')), "sin Eclipse, no sale en el editor");
  await p.evaluate(() => { location.hash = "#/perfil"; }); await p.waitForSelector(".escaparate"); await espera(500);
  ok(await p.evaluate(() => !document.querySelector(".wg-eclipse")), "ni en el perfil");
  await t.cierra(); }

// 8. El admin: filtro «Con Eclipse», poner (largo, YouTube, corto), errores y quitar
for (const [w, movil] of [[1400, false], [390, true]]) {
  const t = await abreCon({ db: base({ admin: true }), w, h: 900, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/admin/usuarios"; }); await p.waitForSelector(".adm-us"); await espera(600);
  ok(await p.evaluate(() => /Con Eclipse · 2/.test(document.querySelector("[data-adm-ecl]")?.textContent)), `${w}: el filtro «Con Eclipse · 2»`);
  ok(await p.evaluate(() => document.querySelectorAll("[data-edit-u]").length === 2), "el campo, solo a los que tienen Eclipse");
  await p.click("[data-adm-ecl]"); await espera(300);
  ok(await p.evaluate(() => document.querySelectorAll(".adm-u").length === 2), "con el filtro, solo ellos");
  const KF = `[data-edit-u="${KAI}"]`, edits = () => p.evaluate(() => JSON.parse(localStorage.getItem("fake-sb-db")).edits || []);
  const pega = async (url) => { await p.$eval(`${KF} input`, (i, u) => { i.value = u; }, url); await pulsa(p, `${KF} button[type=submit]`); await espera(700); };
  await pega("esto no es un enlace");
  ok(await p.evaluate((s) => /no es un enlace de vídeo/.test(document.querySelector(`${s} .adm-e-estado`).textContent), KF), "algo que no es un enlace: lo dice");
  await pega(`https://www.tiktok.com/@alguien/video/${TT}?is_from_webapp=1&sender_device=pc`);
  let e = await edits();
  ok(e.some((x) => x.usuario === KAI && x.red === "tt" && x.video === TT), "un enlace largo de TikTok: guardado (solo el id)", JSON.stringify(e));
  ok(await p.evaluate((s) => /uno de TikTok/.test(document.querySelector(s).textContent) && /Kai ya tiene su edit de TikTok/.test(document.querySelector(`${s} .adm-e-estado.bien`)?.textContent), KF), "y lo dice en el mismo formulario");
  await pega(`https://youtu.be/${YT}?si=abc`);
  e = await edits();
  ok(e.some((x) => x.usuario === KAI && x.red === "yt" && x.video === YT) && e.filter((x) => x.usuario === KAI).length === 1, "uno de YouTube lo cambia", JSON.stringify(e));
  await pega("https://vm.tiktok.com/ZMabc123/");
  ok(await p.evaluate((s) => /enlace corto/.test(document.querySelector(`${s} .adm-e-estado`).textContent), KF), "corto sin Worker (en local): lo dice");
  await p.evaluate((id) => { const f = window.fetch; window.fetch = (u, ...r) => String(u).startsWith("/api/tiktok?u=") ? Promise.resolve(new Response(JSON.stringify({ id }), { headers: { "content-type": "application/json" } })) : f(u, ...r); }, "7111111111111111111");
  await pega("https://vm.tiktok.com/ZMabc123/");
  e = await edits();
  ok(e.some((x) => x.usuario === KAI && x.red === "tt" && x.video === "7111111111111111111"), "corto con el Worker: guardado con el id que da", JSON.stringify(e));
  if (w === 1400) { await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center" }), KF); await espera(300); await (await p.$(`.adm-u:has(${KF})`)).screenshot({ path: `${S}/edit-admin-${w}.png` }); }
  await pulsa(p, `${KF} [data-edit-quita]`); await espera(700);
  ok(!(await edits()).some((x) => x.usuario === KAI), "Quitar lo quita");
  ok(await sinDesborde(p, w) && !t.errores.length, "sin desbordes ni errores", t.errores.join(" | "));
  if (w === 390) await p.screenshot({ path: `${S}/edit-admin-${w}.png` });
  await t.cierra();
}

// 9. Sin la migración: la Eclipse en su vitrina, sin botón; el admin, sin campo
{ const t = await abreCon({ db: base({ admin: true }), ls: { "fake-sinedit": "1" } }), { p } = t;
  await aPerfil(p); await espera(400);
  ok(await p.evaluate(() => Boolean(document.querySelector(".wg-eclipse")) && !document.querySelector(".ecv-play") && !document.querySelector(".ecv-sin")), "sin migración: la vitrina sin botón ni aviso");
  await p.evaluate(() => { location.hash = "#/admin/usuarios"; }); await p.waitForSelector(".adm-us"); await espera(600);
  ok(await p.evaluate(() => !document.querySelector("[data-edit-u]") && !document.querySelector("[data-adm-ecl]")), "y en el admin, ni campo ni filtro");
  ok(!t.errores.length, "sin errores", t.errores.join(" | "));
  await t.cierra(); }

// 10. El Worker: /api/tiktok
const W = await import("../../worker/index.js");
const pide = (q, mas = {}) => W.tiktok(new Request("https://k/api/tiktok?u=" + encodeURIComponent(q), mas.req || {}), mas.pide);
const saltos = (mapa) => async (u) => mapa[u] ? new Response(null, { status: 301, headers: { location: mapa[u] } }) : new Response("ok");
let r = await pide("https://vm.tiktok.com/ZMabc123/", { pide: saltos({ "https://vm.tiktok.com/ZMabc123/": `https://www.tiktok.com/@alguien/video/${TT}?_t=x&_r=1` }) });
ok(r.status === 200 && (await r.json()).id === TT, "Worker: sigue el corto y da el id");
r = await pide("https://vt.tiktok.com/ZSabc123/", { pide: saltos({ "https://vt.tiktok.com/ZSabc123/": "https://www.tiktok.com/t/ZTx/", "https://www.tiktok.com/t/ZTx/": `/@a/video/${TT}?x=1` }) });
ok(r.status === 200 && (await r.json()).id === TT, "Worker: con dos saltos y dirección relativa");
r = await pide("https://vm.tiktok.com/ZMabc123/", { pide: saltos({ "https://vm.tiktok.com/ZMabc123/": "https://www.tiktok.com/?_r=1" }) });
ok(r.status === 404, "Worker: si no lleva a un vídeo, 404");
r = await pide("https://vm.tiktok.com/ZMabc123/", { pide: saltos({ "https://vm.tiktok.com/ZMabc123/": "https://evil.example/@a/video/123456789" }) });
ok(r.status === 404, "Worker: no sigue fuera de tiktok.com");
let pedidas = 0;
r = await pide("https://evil.example/x", { pide: async () => { pedidas++; return new Response("x"); } });
ok(r.status === 400 && !pedidas, "Worker: otra dirección, 400 sin pedir nada");
r = await pide(`https://www.tiktok.com/@a/video/${TT}`, { pide: async () => { pedidas++; return new Response("x"); } });
ok(r.status === 400 && !pedidas, "Worker: un enlace largo no lo pide (eso lo hace la web)");
r = await pide("https://vm.tiktok.com/ZMabc123/", { req: { headers: { "sec-fetch-site": "cross-site" } }, pide: saltos({}) });
ok(r.status === 403, "Worker: desde otra web, 403");
r = await pide("https://vm.tiktok.com/ZMabc123/", { pide: async () => { throw new Error("red"); } });
ok(r.status === 502, "Worker: TikTok no responde, 502");
ok((await W.tiktok(new Request("https://k/api/tiktok", { method: "POST" }))).status === 405, "Worker: POST, 405");
ok((await W.default.fetch(new Request("https://k/api/tiktok?u=x"))).status === 400, "Worker: la ruta está conectada");
fin();
