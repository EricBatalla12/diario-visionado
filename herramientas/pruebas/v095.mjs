// 0.9.5: avisos de intercambio (hecho / rechazado), límite de 3 en 7 días con
// quién y cuándo, intercambios hechos en el buzón, panel del admin (usuarios y
// uso de AniList), uso.js, Gente (amigos y @), «La busco» (quién la tiene y
// «Lo buscas») y el buscador de personajes. También la base sin la migración.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media);
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: "anime", rareza: "sr", media: m, numero: i + 1, veces: 1, brillante: false, despierta: "2026-11-30T10:00:00Z", regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const G = (u, mas = {}) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], ...mas });
const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
const trato = (id, de, para, da, pide, mas = {}) => ({ id, de, para, da: da.id, pide: pide.id, rareza: "sr", da_media: da, pide_media: pide, da_brilla: false, pide_brilla: false, hecho: null, creado: hace(0.1), ...mas });
const PJ = "https://s4.anilist.co/file/anilistcdn/character/large/";
const base = () => {
  const db = dbBase(40);
  db.perfiles.push({ id: "44444444-4444-4444-8444-444444444444", alias: "kaito", nombre: "Kaito", avatar_url: null, privado: false, recibe_recos: "todos", recos_max: 3, creado: "2026-12-01T10:00:00Z" });
  // Eric: ms[0] y ms[1] (despertadas), busca ms[80] y ms[81]. Kai tiene ms[80] ×2 y ms[82]; Mio, ms[80] y ms[81] (Eclipse única: no la puede dar)
  db.cartas = [carta(ERIC, ms[0], 0, { veces: 3 }), carta(ERIC, ms[1], 1, { veces: 2 }), carta(KAI, ms[80], 0, { veces: 2 }), carta(KAI, ms[82], 1, { veces: 2 }), carta(MIO, ms[80], 0), carta(MIO, ms[81], 1, { eclipse: true })];
  db.gacha = [G(ERIC, { busca: [{ id: ms[80].id, t: "Ochenta", c: ms[80].coverImage.large, r: "sr" }, { id: ms[81].id, t: "Ochenta y uno", c: ms[81].coverImage.large, r: "sr" }] }), G(KAI), G(MIO)];
  db.amistades = [{ id: crypto.randomUUID(), de: ERIC, para: MIO, creado: hace(5), aceptada: hace(4) }];
  db.admins = [{ usuario: ERIC }];
  db.intercambios = []; db.avisos_cambio = [];
  const hoy = new Date(), f = (d) => { const x = new Date(hoy); x.setDate(x.getDate() - d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  db.uso = [{ usuario: KAI, dia: f(0), anilist: 40, fallos: 4, cache: 60, version: "0.9.4", editado: hace(0.01) }, { usuario: KAI, dia: f(3), anilist: 10, fallos: 0, cache: 5, version: "0.9.4", editado: hace(3) },
    { usuario: MIO, dia: f(20), anilist: 99, fallos: 0, cache: 0, version: "0.9.3", editado: hace(20) }];
  return db;
};
const anilist = async (q) => {
  if (/characters\(search/.test(q.query)) return { Page: { characters: [
    { id: 1, name: { full: "Spike Spiegel" }, image: { large: PJ + "b1-x.png" }, media: { edges: [{ characterRole: "MAIN", node: { id: 999001 } }, { characterRole: "MAIN", node: { id: ms[0].id } }] } },
    { id: 2, name: { full: "Faye Valentine" }, image: { large: PJ + "b2-x.png" }, media: { edges: [{ characterRole: "MAIN", node: { id: 999002 } }] } },
    { id: 3, name: { full: "Jet Black" }, image: { large: PJ + "b3-x.png" }, media: { edges: [{ characterRole: "SUPPORTING", node: { id: ms[1].id } }] } },
    { id: 4, name: { full: "Malo" }, image: { large: "https://malo.example/x.png" }, media: { edges: [{ characterRole: "MAIN", node: { id: ms[0].id } }] } }] } };
  return {};
};
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = async (p, h, sel, ms_ = 500) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 8000 }).catch(() => {}); await espera(ms_); };
const pulsa = async (p, s, ms_ = 500) => { const si = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, s); await espera(ms_); return si; };
const avisos = (p) => p.evaluate(() => document.querySelector("#avisos").innerText);
const soy = async (p, u, hash, mas = {}) => { await p.evaluate((u, h, mas) => { for (const [k, v] of Object.entries(mas)) localStorage.setItem(k, v); localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash, mas); await espera(2800); };
const fuera = (p) => p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1, ...[...document.querySelectorAll("#vista *, dialog[open] *")].filter((x) => x.getClientRects().length && !x.closest(".cm-fila, .chips, .adm-barras, .adm-tabla-scroll, svg") && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className).slice(0, 4)].filter(Boolean));

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: base(), w, h, movil, anilist }), { p } = t;
  p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".hoy");

  // ── 1. Intercambio hecho y rechazado: a quien propuso le llega ──────────
  await p.evaluate(() => { const db = window.__fakeDb(); window.__fakeReset(db); });
  await p.evaluate((a, b) => { const db = window.__fakeDb(); db.intercambios.push(a, b); window.__fakeReset(db); }, trato("aaaaaaaa-0000-4000-8000-000000000001", ERIC, KAI, ms[0], ms[80]), trato("aaaaaaaa-0000-4000-8000-000000000002", ERIC, MIO, ms[0], ms[80]));
  await soy(p, KAI, "#/buzon/cambios");
  await p.waitForSelector("[data-acepta-trato]", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => /0 de 3/.test(document.querySelector(".cm-cupo")?.textContent || "")), `${w}: en el buzón, «0 de 3» en estos 7 días`);
  await pulsa(p, "[data-acepta-trato]", 1200);
  let d = await D(p);
  ok(d.intercambios.find((x) => x.de === ERIC && x.para === KAI)?.hecho && d.avisos_cambio.some((a) => a.para === ERIC && a.tipo === "hecho" && a.otro === KAI), `${w}: Kai acepta: hecho y aviso para Eric`);
  ok(await p.evaluate(() => /1 de 3/.test(document.querySelector(".cm-cupo")?.textContent || "") && /Hechos/.test(document.querySelector("#cm-hechos")?.textContent || "")), `${w}: «1 de 3» y aparece en «Hechos»`, await p.evaluate(() => document.querySelector(".cm-cupo")?.textContent + " | " + document.querySelector("#cm-hechos")?.textContent));
  await soy(p, MIO, "#/buzon/cambios");
  await p.waitForSelector("[data-retira]", { timeout: 8000 }).catch(() => {});
  await pulsa(p, "[data-retira]", 900);
  d = await D(p);
  ok(!d.intercambios.some((x) => x.para === MIO) && d.avisos_cambio.some((a) => a.para === ERIC && a.tipo === "rechazado" && a.otro === MIO), `${w}: Mio la rechaza: se va y aviso para Eric`);
  await soy(p, ERIC, "#/hoy");
  await espera(900);
  const av = await avisos(p);
  ok(/Intercambio hecho/i.test(av) && /Diste «.+» a Kai y te llegó «.+»/.test(av), `${w}: Eric ve «Intercambio hecho» con las dos cartas`, av.replace(/\n/g, " · "));
  ok(/Mio ha rechazado tu propuesta/.test(av), `${w}: …y que Mio la rechazó`);
  await p.screenshot({ path: `${S}/v095-avisos-${w}.png` });
  await espera(500);
  ok((await D(p)).avisos_cambio.length === 0, `${w}: los avisos se borran al verlos`);
  ok((await D(p)).cartas.find((c) => c.usuario === ERIC && c.media_id === ms[80].id), `${w}: la carta recibida ya está en el álbum de Eric`);
  await ve(p, "#/buzon/cambios", ".cm-cupo", 900);
  ok(await p.evaluate(() => /Con Kai/.test(document.querySelector("#cm-hechos")?.textContent || "") && /te llegó/.test(document.querySelector("#cm-hechos").textContent)), `${w}: Eric también lo ve en «Hechos»`);
  await p.screenshot({ path: `${S}/v095-buzon-${w}.png` });
  ok(!(await fuera(p)).length, `${w}: buzón: nada se sale`, (await fuera(p)).join());

  // ── 2. Límite: Kai lleva 3; su propuesta a Eric no se puede aceptar ─────
  await p.evaluate((ts) => { const db = window.__fakeDb(); db.intercambios.push(...ts); window.__fakeReset(db); },
    [trato("aaaaaaaa-0000-4000-8000-000000000003", KAI, MIO, ms[82], ms[80], { hecho: hace(1) }), trato("aaaaaaaa-0000-4000-8000-000000000004", KAI, MIO, ms[82], ms[80], { hecho: hace(6) }),
     trato("aaaaaaaa-0000-4000-8000-000000000005", KAI, ERIC, ms[82], ms[1])]);
  await soy(p, ERIC, "#/buzon/cambios");
  await p.waitForSelector(".cm-espera", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => /Kai ya ha hecho sus tres intercambios de estos 7 días: se libera uno mañana a las/.test(document.querySelector(".cm-espera")?.textContent || "") && document.querySelector("[data-acepta-trato]").disabled), `${w}: «Kai ya ha hecho sus tres… se libera uno mañana» y Aceptar apagado`, await p.evaluate(() => document.querySelector(".cm-espera")?.textContent));
  await p.screenshot({ path: `${S}/v095-limite-${w}.png` });
  // Si aun así llega a la base de datos (otra pestaña), el error dice de quién es
  const err = await p.evaluate(async () => { const n = await import("/js/nube.js"); try { await n.intercambia("aaaaaaaa-0000-4000-8000-000000000005"); return "sin error"; } catch (e) { return e.message; } });
  ok(/La otra persona ya ha hecho sus tres intercambios de estos 7 días\. Se libera uno mañana a las \d\d:\d\d\./.test(err), `${w}: error claro al aceptar`, err);
  // Eric con 3: lo dice al proponer, antes de elegir
  await p.evaluate((ts) => { const db = window.__fakeDb(); db.intercambios.push(...ts); window.__fakeReset(db); },
    [trato("aaaaaaaa-0000-4000-8000-000000000006", ERIC, MIO, ms[1], ms[80], { hecho: hace(2) }), trato("aaaaaaaa-0000-4000-8000-000000000007", MIO, ERIC, ms[80], ms[1], { hecho: hace(2.5) })]);
  await soy(p, ERIC, "#/@kai/gacha");
  await p.waitForSelector("[data-modo=album]", { timeout: 8000 }).catch(() => {}); await pulsa(p, "[data-modo=album]", 900);
  await pulsa(p, `[data-cambia="${ms[82].id}"]`, 600);
  ok(!await p.evaluate(() => document.querySelector("dialog[open]")) && /Ya has hecho tus tres intercambios de estos 7 días/.test(await avisos(p)), `${w}: con 3 hechos, avisa antes de elegir`, await avisos(p));

  // ── 3. «La busco»: quién la tiene y «Lo buscas» ─────────────────────────
  ok(await p.evaluate(() => !!document.querySelector('[data-f="ver"][data-v="buscas"]')), `${w}: en el álbum de Kai, chip «Lo buscas»`);
  await pulsa(p, '[data-f="ver"][data-v="buscas"]', 500);
  // 0.9.9: ms[80] ya es de Eric (se la cambió Kai), así que ha salido de su «La busco»
  ok(await p.evaluate((ids) => { const l = [...document.querySelectorAll(".album-celda [data-abre]")].map((b) => +b.dataset.abre); return l.every((x) => ids.includes(x)) && !l.includes(ids[0]); }, [ms[80].id, ms[81].id]), `${w}: «Lo buscas» deja solo las que aún buscas (no la que ya consiguió)`, await p.evaluate(() => [...document.querySelectorAll(".album-celda [data-abre]")].map((b) => b.dataset.abre).join()));
  await pulsa(p, '[data-f="ver"][data-v=""]', 300);
  // ms[80] ya es de Eric (se la cambió Kai): en su «La busco» queda ms[81]; Mio la tiene, pero es su Eclipse única
  await ve(p, "#/gacha", "[data-modo=album]"); await pulsa(p, "[data-modo=album]", 300); await pulsa(p, "[data-seccion=busca]", 1200);
  let tienen = await p.evaluate(() => document.querySelector("[data-tienen]")?.textContent || "");
  ok(/no la tiene nadie|Nadie de quien puedes ver el álbum la tiene/.test(tienen), `${w}: la Eclipse única de Mio no cuenta`, tienen);
  await p.evaluate((m) => { const db = window.__fakeDb(); Object.assign(db.cartas.find((c) => c.usuario === "33333333-3333-4333-8333-333333333333" && c.media_id === m.id), { eclipse: false, veces: 2 }); db.cartas.push({ ...db.cartas.find((c) => c.usuario === "22222222-2222-4222-8222-222222222222"), media_id: m.id, media: m, veces: 1, numero: 9 }); window.__fakeReset(db); }, ms[81]);
  await soy(p, ERIC, "#/gacha"); await p.waitForSelector("[data-modo=album]", { timeout: 8000 }).catch(() => {}); await pulsa(p, "[data-modo=album]", 300); await pulsa(p, "[data-seccion=busca]", 1400);
  tienen = await p.evaluate(() => document.querySelector("[data-tienen]")?.textContent || "");
  ok(/Quién las tiene/.test(tienen) && /@mio ×2/.test(tienen) && /@kai/.test(tienen), `${w}: «Quién las tiene»: @mio ×2 y @kai`, tienen);
  ok(await p.evaluate((id) => document.querySelector(`[data-nobusca="${id}"] .cm-n`)?.textContent === "2", ms[81].id), `${w}: y un 2 en la carta`);
  ok(await p.evaluate(() => document.querySelector('[data-tienen] a[href="#/@mio/gacha"]') !== null), `${w}: con enlace a su álbum`);
  await p.evaluate(() => document.querySelector(".cm-busca").scrollIntoView()); await p.screenshot({ path: `${S}/v095-busco-${w}.png` });
  ok(!(await fuera(p)).length, `${w}: álbum: nada se sale`, (await fuera(p)).join());

  // ── 4. Gente: amigos y @ ───────────────────────────────────────────────
  await ve(p, "#/operadores", ".op-tarjeta", 1200);
  await p.evaluate(() => document.querySelector("[data-ir='.ops-lista']")?.click()); await espera(300);
  const tarjetas = () => p.evaluate(() => [...document.querySelectorAll(".ops-lista .op-tarjeta .opt-alias")].map((x) => x.textContent.split(" ")[0]).join(","));
  ok((await tarjetas()).split(",").length === 4, `${w}: Gente, todos (4)`, await tarjetas());
  await pulsa(p, '[data-solo="amigos"]', 400);
  ok(await tarjetas() === "@eric,@mio" || await tarjetas() === "@mio,@eric", `${w}: «Amigos»: tú y Mio`, await tarjetas());
  await p.focus("[data-ops-busca]"); await p.keyboard.type("@mi"); await espera(300);
  ok(await tarjetas() === "@mio" && await p.evaluate(() => document.activeElement?.matches("[data-ops-busca]")), `${w}: buscar «@mi» entre amigos (y el foco se queda)`, await tarjetas());
  await pulsa(p, '[data-solo="todos"]', 300);
  await p.evaluate(() => { const i = document.querySelector("[data-ops-busca]"); i.value = "kai"; i.dispatchEvent(new Event("input")); }); await espera(300);
  ok(await tarjetas() === "@kai,@kaito" || await tarjetas() === "@kaito,@kai", `${w}: «kai» en todos: Kai y Kaito`, await tarjetas());
  await p.evaluate(() => { const i = document.querySelector("[data-ops-busca]"); i.value = "@nadie"; i.dispatchEvent(new Event("input")); }); await espera(300);
  ok(await p.evaluate(() => /Nadie con «@nadie»/.test(document.querySelector(".ops-lista").textContent)), `${w}: sin resultados, lo dice`);
  await p.evaluate(() => { const i = document.querySelector("[data-ops-busca]"); i.value = ""; i.dispatchEvent(new Event("input")); }); await pulsa(p, '[data-solo="amigos"]', 300);
  await ve(p, "#/hoy", ".hoy", 300); await ve(p, "#/operadores", ".op-tarjeta", 1000);
  ok(await p.evaluate(() => document.querySelector('[data-solo="amigos"]').classList.contains("on")) && (await tarjetas()).split(",").length === 2, `${w}: recuerda «Amigos»`);
  await p.screenshot({ path: `${S}/v095-gente-${w}.png` });
  ok(!(await fuera(p)).length, `${w}: Gente: nada se sale`, (await fuera(p)).join());
  await pulsa(p, '[data-solo="todos"]', 300);

  // ── 5. Admin: usuarios y uso de AniList ────────────────────────────────
  // uso.js: lo de este navegador se manda (aquí, a mano en vez de esperar 20 s)
  await p.evaluate(async () => { const u = await import("/js/uso.js"); u.cuenta("a"); u.cuenta("a"); u.cuenta("c"); await u.manda(); });
  d = await D(p);
  const mio = d.uso.find((x) => x.usuario === ERIC);
  ok(mio && mio.anilist >= 2 && mio.cache >= 1 && mio.version === (await p.evaluate(async () => (await import("/js/parches.js")).VERSION)), `${w}: uso.js manda lo contado con la versión`, JSON.stringify(mio));
  await p.evaluate(async () => { const u = await import("/js/uso.js"); await u.manda(); });
  ok((await D(p)).uso.find((x) => x.usuario === ERIC).anilist === mio.anilist, `${w}: lo ya mandado no se manda dos veces`);
  await ve(p, "#/admin/usuarios", ".adm-u", 900);
  ok(await p.evaluate(() => document.querySelectorAll(".adm-u").length) === 4, `${w}: Admin → Usuarios: los 4`);
  const kai = await p.evaluate(() => [...document.querySelectorAll(".adm-u")].find((x) => /@kai ·/.test(x.textContent))?.innerText || "");
  ok(/v0\.9\.4/.test(kai) && /50/.test(kai) && /hoy 40/.test(kai) && /2\s*\/14/.test(kai.replace(/\n/g, " ")), `${w}: Kai: 50 peticiones en 14 días, hoy 40, 2 días activo, v0.9.4`, kai.replace(/\n/g, " | "));
  ok(await p.evaluate(() => [...document.querySelectorAll(".adm-u")].find((x) => /@eric ·/.test(x.textContent))?.querySelector(".adm-et")?.textContent === "ADMIN"), `${w}: Eric, marcado ADMIN`);
  await p.evaluate(() => { const i = document.querySelector("[data-adm-busca]"); i.value = "@kai"; i.dispatchEvent(new Event("input")); }); await espera(300);
  ok(await p.evaluate(() => document.querySelectorAll(".adm-u").length) === 2, `${w}: buscar @kai (Kai y Kaito)`);
  await p.screenshot({ path: `${S}/v095-admin-usuarios-${w}.png` });
  ok(!(await fuera(p)).length, `${w}: Admin usuarios: nada se sale`, (await fuera(p)).join());
  await pulsa(p, '[data-adm-p="uso"]', 900);
  ok(await p.evaluate(() => location.hash === "#/admin/uso" && document.querySelectorAll(".adm-barras:not(.act) .adm-b").length === 14), `${w}: Uso: 14 días`);
  ok(await p.evaluate(() => /Activos \(7 días\)\s*2/i.test(document.querySelector(".adm-cifras").innerText.replace(/\n/g, " "))), `${w}: 2 activos en 7 días (Kai y Eric)`, await p.evaluate(() => document.querySelector(".adm-cifras").innerText.replace(/\n/g, " ")));
  await p.evaluate(() => { const s = document.querySelector("[data-adm-dias]"); s.value = "30"; s.dispatchEvent(new Event("change")); }); await espera(900);
  ok(await p.evaluate(() => document.querySelectorAll(".adm-barras:not(.act) .adm-b").length) === 30 && await p.evaluate(() => /@mio/.test(document.querySelector(".adm-top")?.textContent || "")), `${w}: 30 días: ya sale Mio (hace 20 días)`);
  await p.screenshot({ path: `${S}/v095-admin-uso-${w}.png`, fullPage: true });
  ok(!(await fuera(p)).length, `${w}: Admin uso: nada se sale`, (await fuera(p)).join());
  await soy(p, KAI, "#/admin/usuarios");
  ok(await p.evaluate(() => /solo (lo puede hacer )?el admin/.test(document.querySelector("#adm")?.textContent || "")), `${w}: a Kai no le da nada`, await p.evaluate(() => document.querySelector("#adm")?.textContent));

  // ── 6. Personajes: buscar por título o por nombre ──────────────────────
  await soy(p, ERIC, "#/perfil/editar-escaparate");
  await p.waitForSelector("[data-pj]", { timeout: 8000 }).catch(() => {});
  if (!await pulsa(p, "[data-pj]", 800)) {   // el widget de personajes, si no está puesto
    await p.evaluate(() => { const db = window.__fakeDb(); const e = db.perfiles.find((x) => x.alias === "eric"); e.escaparate = { w: ["personajes"] }; window.__fakeReset(db); });
    await soy(p, ERIC, "#/perfil/editar-escaparate"); await p.waitForSelector("[data-pj]", { timeout: 8000 }).catch(() => {}); await pulsa(p, "[data-pj]", 800);
  }
  ok(await p.evaluate(() => !!document.querySelector("dialog[open] [data-pj-busca]")), `${w}: Personajes: hay buscador`);
  const titulo = await p.evaluate(() => document.querySelector("dialog[open] select").selectedOptions[0].textContent);
  const otro = await p.evaluate(() => [...document.querySelector("dialog[open] select").options].at(-1).textContent);
  await p.evaluate((q) => { const i = document.querySelector("[data-pj-busca]"); i.value = q; i.dispatchEvent(new Event("input")); }, otro); await espera(400);
  ok(await p.evaluate((o) => document.querySelector("dialog[open] select").selectedOptions[0].textContent === o && [...document.querySelector("dialog[open] select").options].some((x) => x.hidden || x.textContent === o), otro), `${w}: escribir un título lo elige`, otro);
  await p.evaluate(() => { const i = document.querySelector("[data-pj-busca]"); i.value = "spike"; i.dispatchEvent(new Event("input")); }); await espera(1200);
  const res = await p.evaluate(() => [...document.querySelectorAll("dialog[open] .cs-cara")].map((b) => `${b.dataset.n}@${b.dataset.m}:${b.dataset.r}`));
  ok(res.length === 2 && res.includes(`Spike Spiegel@${ms[0].id}:M`) && res.includes(`Jet Black@${ms[1].id}:S`), `${w}: «spike»: solo los de tus cartas despertadas (sin imagen rara)`, res.join(" "));
  await p.screenshot({ path: `${S}/v095-personajes-${w}.png` });
  await pulsa(p, 'dialog[open] .cs-cara[data-n="Jet Black"]', 200); await pulsa(p, "[data-pj-ok]", 900);
  const pj = (await D(p)).perfiles.find((x) => x.id === ERIC).escaparate.pj || [];
  ok(pj.some((x) => x[1] === "Jet Black" && x[2] === 3 && x[3] === ms[1].id && x[4] === "S"), `${w}: se guarda con su título y su papel`, JSON.stringify(pj));
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}

// ── 7. Sin la migración: todo sigue como en la 0.9.4 ──────────────────────
{
  const db = base();
  db.intercambios = [trato("aaaaaaaa-0000-4000-8000-000000000009", KAI, ERIC, ms[82], ms[1])];
  const t = await abre({ db, ls: { "fake-sin095": "1" }, anilist }), { p } = t;
  await p.waitForSelector(".hoy");
  await ve(p, "#/buzon/cambios", "[data-acepta-trato]", 900);
  ok(await p.evaluate(() => !document.querySelector(".cm-cupo") && !document.querySelector("[data-acepta-trato]").disabled), "sin 0.9.5: sin cupo, y se puede aceptar");
  await pulsa(p, "[data-acepta-trato]", 1200);
  ok((await D(p)).intercambios[0].hecho && !(await D(p)).avisos_cambio.length, "sin 0.9.5: aceptar va (sin aviso)");
  await p.evaluate(async () => { const u = await import("/js/uso.js"); u.cuenta("a"); await u.manda(); });
  ok(!(await D(p)).uso.some((x) => x.usuario === ERIC), "sin 0.9.5: el uso no se manda");
  await ve(p, "#/admin/usuarios", "#adm .vacio, .adm-u", 900);
  ok(await p.evaluate(() => /2026-12-11-admin-y-cambios/.test(document.querySelector("#adm").textContent)), "sin 0.9.5: el admin dice qué migración falta");
  await ve(p, "#/admin", ".adm", 900);
  ok(await p.evaluate(() => /No hay comentarios (ni mensajes )?reportados|reporte/.test(document.querySelector("#adm").textContent)), "sin 0.9.5: los reportes siguen");
  await ve(p, "#/gacha", "[data-modo=album]"); await pulsa(p, "[data-modo=album]", 300); await pulsa(p, "[data-seccion=busca]", 1200);
  ok(await p.evaluate(() => /Quién las tiene|nadie/i.test(document.querySelector("[data-tienen]")?.textContent || "")), "sin 0.9.5: «quién la tiene» va igual (no pide la migración)");
  ok(!t.errores.length, "sin 0.9.5: sin errores", t.errores.join(" | "));
  await t.cierra();
}
fin();
