// 0.9.6: lo que pidió Eric el 9-12 por la tarde. El botón de Admin solo para el
// admin, las fotos de personaje sin cortar la cabeza, el panel de uso (sin
// «Invalid Date» y con más desglose), «Viendo ahora» (más y filtro anime/manga),
// el escaparate sin huecos, el intercambio del buzón (cuántas tienes y si la
// que recibes es nueva) y el apartado «Apoyar».
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp", ms = semilla.filter((e) => e.media?.type === "ANIME").map((e) => e.media);
const carta = (u, m, i, mas = {}) => ({ usuario: u, media_id: m.id, pozo: "anime", rareza: "sr", media: m, numero: i + 1, veces: 1, brillante: false, despierta: null, regalo_de: null, creado: "2026-11-28T10:00:00Z", ...mas });
const G = (u, mas = {}) => ({ usuario: u, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], ...mas });
const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
const trato = (id, de, para, da, pide, mas = {}) => ({ id, de, para, da: da.id, pide: pide.id, rareza: "sr", da_media: da, pide_media: pide, da_brilla: false, pide_brilla: false, hecho: null, creado: hace(0.1), ...mas });
const PJ = "https://s4.anilist.co/file/anilistcdn/character/large/";
// Eric: 6 animes más y 3 mangas en Viendo (con los 3 de la semilla, 12)
const MANGA = new Set([6, 7, 8]);
const base = () => {
  const db = dbBase(121, (e, i) => i < 6 ? { ...e, estado: "viendo", progreso: 1 } : MANGA.has(i) ? { ...e, estado: "viendo", tipo: "manga", progreso: 3, media: e.media && { ...e.media, type: "MANGA", format: "MANGA", chapters: 40 } } : e);
  Object.assign(db.perfiles[0], { avatar_url: PJ + "b1-x.png", emblema: PJ + "b2-x.png", escaparate: { w: ["favoritos", "viendo", "cartas", "album", "logros", "ultimos", "resena"] } });
  // Eric: ms[0] ×3, ms[1] ×2, ms[2] única; busca ms[80]. Kai: ms[80] ×2, ms[82], ms[1]
  db.cartas = [carta(ERIC, ms[0], 0, { veces: 3 }), carta(ERIC, ms[1], 1, { veces: 2 }), carta(ERIC, ms[2], 2), carta(KAI, ms[80], 0, { veces: 2 }), carta(KAI, ms[82], 1), carta(KAI, ms[1], 2)];
  db.gacha = [G(ERIC, { busca: [{ id: ms[80].id, t: "Ochenta", c: ms[80].coverImage.large, r: "sr" }] }), G(KAI), G(MIO)];
  db.admins = [{ usuario: ERIC }];
  db.amistades = []; db.avisos_cambio = [];
  db.intercambios = [
    // Con horas distintas: el buzón las ordena de la más nueva a la más vieja (con la misma hora, el
    // orden dependía de si se calculaban en el mismo milisegundo y la prueba fallaba a veces)
    trato("bbbbbbbb-0000-4000-8000-000000000001", KAI, ERIC, ms[80], ms[0], { creado: hace(0.1) }),    // da: Eric ×3; recibe: nueva y la busca
    trato("bbbbbbbb-0000-4000-8000-000000000002", KAI, ERIC, ms[82], ms[2], { creado: hace(0.11) }),   // da: la única de Eric
    trato("bbbbbbbb-0000-4000-8000-000000000003", KAI, ERIC, ms[1], ms[0], { creado: hace(0.12) }),    // recibe: ya la tiene ×2
  ];
  const f = (d) => { const x = new Date(); x.setDate(x.getDate() - d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  db.uso = [{ usuario: KAI, dia: f(0), anilist: 40, fallos: 4, cache: 60, version: "0.9.5", editado: hace(0.01) }, { usuario: KAI, dia: f(3), anilist: 10, fallos: 0, cache: 5, version: "0.9.5", editado: hace(3) },
    { usuario: MIO, dia: f(6), anilist: 99, fallos: 0, cache: 0, version: "0.9.4", editado: hace(6) }];
  return db;
};
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = async (p, h, sel, ms_ = 500) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 8000 }).catch(() => {}); await espera(ms_); };
const pulsa = async (p, s, ms_ = 500) => { const si = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, s); await espera(ms_); return si; };
const soy = async (p, u, hash) => { await p.evaluate((u, h) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash); await espera(2800); };
const fuera = (p) => p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1, ...[...document.querySelectorAll("#vista *, dialog[open] *")].filter((x) => x.getClientRects().length && !x.closest(".cm-fila, .chips, .adm-barras, .adm-tabla-scroll, .ap-escena, svg") && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className).slice(0, 4)].filter(Boolean));
const perfilEric = (p, e) => p.evaluate(async (e) => { const db = window.__fakeDb(); db.perfiles.find((x) => x.alias === "eric").escaparate = e; window.__fakeReset(db); }, e);

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true], [1000, 800, false], [1900, 1000, false]]) {
  const solo = w === 1000 || w === 1900;   // solo el escaparate
  const t = await abre({ db: base(), w, h, movil, ses: KAI }), { p } = t;
  p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".hoy");

  // ── 1. El botón de Admin, solo para el admin ────────────────────────────
  await espera(1200);
  const adm = () => p.evaluate(() => getComputedStyle(document.querySelector('#menu [data-acc="admin"]')).display);
  ok(await adm() === "none", `${w}: Kai (no es admin): «Admin» no sale en el menú`, await adm());
  await soy(p, ERIC, "#/perfil");
  await p.waitForSelector(".id-avatar", { timeout: 8000 }).catch(() => {});
  await espera(1500);
  ok(await adm() !== "none", `${w}: Eric (admin): «Admin» sí sale`, await adm());

  // ── 2. Foto de personaje: recortada por arriba, no por el centro ────────
  const pos = await p.evaluate(() => [getComputedStyle(document.querySelector(".id-foto")).objectPosition, getComputedStyle(document.querySelector(".id-avatar .emblema")).objectPosition]);
  ok(pos[0] === "50% 12%" && pos[1] === "50% 12%", `${w}: foto y minifoto de personaje, con la cara a la vista`, pos.join(" / "));

  // ── 3. Escaparate sin huecos ────────────────────────────────────────────
  await p.waitForSelector(".wgs", { timeout: 8000 }).catch(() => {});
  await espera(800);
  const huecos = () => p.evaluate(() => {
    const caja = document.querySelector(".escaparate > .wgs"), c = caja.getBoundingClientRect();
    const r = [...caja.children].map((x) => ({ k: x.dataset.wg, b: x.getBoundingClientRect() }));
    const malos = [];
    for (const a of r) {
      for (const o of r) if (o !== a && a.b.left < o.b.right - 1 && o.b.left < a.b.right - 1 && a.b.top < o.b.bottom - 1 && o.b.top < a.b.bottom - 1) malos.push(`${a.k} pisa a ${o.k}`);
      const debajo = r.filter((o) => o !== a && o.b.top >= a.b.bottom - 1 && a.b.left < o.b.right - 1 && o.b.left < a.b.right - 1).map((o) => o.b.top);
      const hasta = debajo.length ? Math.min(...debajo) : c.bottom;   // el último: su margen de 14 llega al fondo
      if (hasta - a.b.bottom > 16.5) malos.push(`${a.k}: ${Math.round(hasta - a.b.bottom)} px de hueco debajo`);
      const encima = r.filter((o) => o !== a && o.b.bottom <= a.b.top + 1 && a.b.left < o.b.right - 1 && o.b.left < a.b.right - 1).map((o) => o.b.bottom + 14);
      const desde = encima.length ? Math.max(...encima) : c.top;
      if (a.b.top - desde > 2.5) malos.push(`${a.k}: ${Math.round(a.b.top - desde)} px de hueco encima`);
    }
    return { rejilla: caja.classList.contains("wgs-rejilla"), malos, n: r.length };
  });
  let hu = await huecos();
  if (movil) ok(!hu.rejilla && !hu.malos.length, `${w}: escaparate en una columna, como siempre`, JSON.stringify(hu));
  else ok(hu.rejilla && hu.n >= 6 && !hu.malos.length, `${w}: escaparate sin huecos ni widgets montados (${hu.n} widgets)`, JSON.stringify(hu.malos));

  if (solo) {
    // En otros anchos, solo el escaparate (el de serie y el de la captura de Eric)
    await perfilEric(p, { w: ["fotos", "viendo", "cartas", "resena", "album", "logros", "personajes"], vt: "expositor" });
    await soy(p, ERIC, "#/perfil");
    await espera(800);
    hu = await huecos();
    ok(hu.rejilla && !hu.malos.length, `${w}: el escaparate de la captura de Eric, sin huecos`, JSON.stringify(hu.malos));
    await p.screenshot({ path: `${S}/v096-perfil-${w}.png`, fullPage: true });
    await t.cierra();
    continue;
  }

  // ── 4. Viendo ahora: 6 y «Ver N más»; filtro anime / manga ──────────────
  const filas = () => p.evaluate(() => [...document.querySelectorAll(".wg-viendo .wg-fila")].filter((x) => x.getClientRects().length).map((x) => x.title));
  const d0 = await D(p), viendoEric = d0.entradas.filter((e) => e.usuario === ERIC && e.estado === "viendo");
  const nManga = viendoEric.filter((e) => e.tipo === "manga").length;
  ok((await filas()).length === 6 && await p.evaluate(() => document.querySelector("[data-wg-mas]")?.textContent.trim()) === `Ver ${viendoEric.length - 6} más ▾`, `${w}: Viendo: 6 a la vista y «Ver ${viendoEric.length - 6} más»`, (await filas()).length);
  await pulsa(p, "[data-wg-mas]", 400);
  ok((await filas()).length === viendoEric.length, `${w}: «Ver más» enseña los ${viendoEric.length}`, (await filas()).length);
  if (!movil) { hu = await huecos(); ok(!hu.malos.length, `${w}: tras abrir «Ver más», sigue sin huecos`, JSON.stringify(hu.malos)); }
  await perfilEric(p, { w: ["viendo", "album"], vf: "manga" });
  await soy(p, ERIC, "#/perfil");
  await p.waitForSelector(".wg-viendo", { timeout: 8000 }).catch(() => {});
  const mangas = await filas();
  ok(mangas.length === nManga && !(await p.evaluate(() => document.querySelector("[data-wg-mas]"))), `${w}: «Solo manga»: los ${nManga} mangas`, mangas.join(", "));
  await perfilEric(p, { w: ["viendo", "album"], vf: "anime" });
  await soy(p, ERIC, "#/perfil");
  await p.waitForSelector(".wg-viendo", { timeout: 8000 }).catch(() => {});
  await pulsa(p, "[data-wg-mas]", 300);
  ok((await filas()).length === viendoEric.length - nManga, `${w}: «Solo anime»: ${viendoEric.length - nManga}`, (await filas()).length);
  // En Editar: el desplegable lo guarda (y «Todo», que es lo de serie, no se guarda)
  await ve(p, "#/perfil/editar-escaparate", "[data-estilo=vf]", 600);
  await p.evaluate(() => { const s = document.querySelector("[data-estilo=vf]"); s.value = "manga"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await espera(900);
  ok((await D(p)).perfiles.find((x) => x.id === ERIC).escaparate.vf === "manga", `${w}: Editar → Viendo → «Solo manga» se guarda`);
  await p.evaluate(() => { const s = document.querySelector("[data-estilo=vf]"); s.value = "todo"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await espera(900);
  ok(!("vf" in (await D(p)).perfiles.find((x) => x.id === ERIC).escaparate), `${w}: «Todo» no ocupa sitio en la base de datos`);

  // ── 5. Intercambio: cuántas tienes de la que das y si la que recibes es nueva
  await ve(p, "#/buzon/cambios", ".cm-trato", 900);
  const tratos = await p.evaluate(() => [...document.querySelectorAll(".cm-trato")].map((x) => [...x.querySelectorAll(".cm-est")].map((e) => `${e.className.replace("cm-est ", "")}: ${e.textContent}`)));
  const tx = JSON.stringify(tratos);
  ok(tratos.length === 3, `${w}: las 3 propuestas de Kai`, tx);
  ok(tratos[0]?.[0] === "bien: Tienes ×3 · te quedan 2" && tratos[0]?.[1] === "nueva: ★ Nueva para tu álbum · la buscabas", `${w}: das una de 3 (te quedan 2) y recibes una nueva que buscabas`, tx);
  ok(/^ojo: Tu única copia/.test(tratos[1]?.[0] || ""), `${w}: das tu única copia: avisa`, tx);
  ok(tratos[2]?.[1] === "ya: Ya la tienes ×2 · tendrás 3", `${w}: recibes una que ya tienes ×2`, tx);
  ok(await p.evaluate(() => document.querySelectorAll(".cm-trato .kc").length === 6 && !document.querySelector(".cm-lado")), `${w}: cada lado con su carta del Gacha`);
  ok(await p.evaluate(() => /#\?\?\?\?/.test(document.querySelectorAll(".cm-trato")[0].querySelector(".recibes .kc-pie").textContent)), `${w}: la que no tienes, sin número (#????)`);
  ok(!(await fuera(p)).length, `${w}: buzón: nada se sale`, (await fuera(p)).join());
  await p.screenshot({ path: `${S}/v096-buzon-${w}.png`, fullPage: true });
  await pulsa(p, "[data-acepta-trato]", 1200);
  const d1 = await D(p);
  ok(d1.cartas.find((c) => c.usuario === ERIC && c.media_id === ms[0].id)?.veces === 2 && d1.cartas.some((c) => c.usuario === ERIC && c.media_id === ms[80].id), `${w}: aceptar sigue funcionando (te quedan 2 y llega la nueva)`);

  // ── 6. Admin → Uso: sin «Invalid Date» y con el desglose ────────────────
  await ve(p, "#/admin/uso", ".adm-res", 900);
  const uso = await p.evaluate(() => {
    document.querySelector(".adm-tabla-caja").open = true;
    return { invalid: /invalid/i.test(document.querySelector("#adm").innerText), dias: [...document.querySelectorAll(".adm-barras:not(.act) .adm-b small")].map((x) => x.textContent),
      filas: document.querySelectorAll(".adm-tabla tbody tr").length, res: document.querySelector(".adm-res").innerText.replace(/\n/g, " "),
      top: document.querySelector(".adm-top")?.innerText || "", ver: document.querySelectorAll(".adm-tramos")[1]?.innerText.replace(/\n/g, " ") || "", hoy: document.querySelectorAll(".adm-barras:not(.act) .adm-b.adm-hoy").length };
  });
  ok(!uso.invalid && uso.dias.length === 14 && uso.dias.every((x) => /^(lu|ma|mi|ju|vi|sá|do) \d{1,2}$/.test(x)), `${w}: Uso: 14 días con fecha de verdad (no «Invalid Date»)`, uso.dias.join(","));
  ok(uso.filas === 14 && uso.hoy === 1, `${w}: Uso: tabla día a día (14) y hoy marcado`, `${uso.filas} ${uso.hoy}`);
  ok(/Peticiones 149/i.test(uso.res) && /Pico 99/i.test(uso.res) && /Activos \(7 días\)\s*2/i.test(uso.res), `${w}: Uso: resumen del periodo (peticiones, pico, activos)`, uso.res);
  ok(/@mio/.test(uso.top) && /@kai/.test(uso.top) && /v0\.9\.5.*v0\.9\.4/.test(uso.ver), `${w}: Uso: quién pide más y qué versiones llevan`, uso.ver);
  ok(!(await fuera(p)).length, `${w}: Admin → Uso: nada se sale`, (await fuera(p)).join());
  await p.screenshot({ path: `${S}/v096-admin-uso-${w}.png`, fullPage: true });
  await p.evaluate(() => { const s = document.querySelector("[data-adm-dias]"); s.value = "30"; s.dispatchEvent(new Event("change")); }); await espera(900);
  const d30 = await p.evaluate(() => [...document.querySelectorAll(".adm-barras:not(.act) .adm-b")].length);
  ok(d30 === 30 && !(await p.evaluate(() => /invalid/i.test(document.querySelector("#adm").innerText))), `${w}: 30 días: también bien`, d30);
  // Versiones (20-12): de cada vieja, cuándo volvieron; y aviso si alguien entra con la vieja después de la nueva
  ok(/v0\.9\.4.*No ha vuelto desde el \d{1,2} \w+/.test(uso.ver), `${w}: Versiones: la vieja dice cuándo volvió por última vez`, uso.ver);
  await p.evaluate(() => { const db = window.__fakeDb(), hoy = new Date(); window.__fakeReset({ ...db, uso: [...db.uso, { usuario: db.uso.find((u) => u.version === "0.9.4").usuario, dia: `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`, anilist: 0, fallos: 0, cache: 0, version: "0.9.4", editado: new Date().toISOString() }] }); });
  await p.evaluate(() => { const s = document.querySelector("[data-adm-dias]"); s.value = "14"; s.dispatchEvent(new Event("change")); }); await espera(900);
  const atasco = await p.evaluate(() => document.querySelectorAll(".adm-tramos")[1]?.innerText.replace(/\n/g, " ") || "");
  ok(/⚠ @mio entró con ella después de salir la v0\.9\.5/.test(atasco), `${w}: Versiones: avisa si alguien entra con la vieja después de salir la nueva`, atasco);

  // ── 7. Apoyar ────────────────────────────────────────────────────────────
  const enl = await p.evaluate(() => [...document.querySelectorAll("[data-donar]")].map((a) => `${a.getAttribute("href")}|${a.target}`));
  ok(enl.length && enl.every((x) => x === "#/apoyar|"), `${w}: «Apoyar» del menú y del pie llevan a #/apoyar`, enl.join(" "));
  await ve(p, "#/apoyar", ".ap", 800);
  const ap = await p.evaluate(() => ({ meta: document.querySelector(".ap-meta")?.innerText.replace(/\n/g, " ") || "", boton: document.querySelector(".ap-boton")?.href || "", nota: document.querySelector(".ap-nota")?.textContent || "", tit: document.title }));
  ok(/Dominio propio/.test(ap.meta) && /Hacen falta 10 €/.test(ap.meta) && /^https:\/\//.test(ap.boton) && /Ko-fi/.test(ap.nota) && /Apoya KIROKU/.test(ap.tit), `${w}: Apoyar: objetivo (sin barra a 0 €) y botón al enlace`, JSON.stringify(ap));
  ok(!(await fuera(p)).length, `${w}: Apoyar: nada se sale`, (await fuera(p)).join());
  await p.screenshot({ path: `${S}/v096-apoyar-${w}.png`, fullPage: true });

  // El perfil con el escaparate de Eric en la captura
  await perfilEric(p, { w: ["fotos", "viendo", "cartas", "resena", "album", "logros", "personajes"], vt: "expositor" });
  await soy(p, ERIC, "#/perfil");
  await espera(800);
  if (!movil) { hu = await huecos(); ok(!hu.malos.length, `${w}: el escaparate de la captura de Eric, sin huecos`, JSON.stringify(hu.malos)); }
  await p.screenshot({ path: `${S}/v096-perfil-${w}.png`, fullPage: true });
  await t.cierra();
}
fin();
