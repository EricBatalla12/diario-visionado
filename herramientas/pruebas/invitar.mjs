// 0.9.6: invitaciones con recompensa y ranking de la semana en Gente. Las
// reglas de verdad (cuándo cuenta, topes, plazo) las prueba pg_096.sql en
// Docker; aquí, que la web las enseña y las usa con la imitación.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, perfil } from "./lib.mjs";
const S = process.env.S || "/tmp";
const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
const NANAMI = "44444444-4444-4444-8444-444444444444", RYO = "55555555-5555-4555-8555-555555555555", HANA = "66666666-6666-4666-8666-666666666666", TOJI = "77777777-7777-4777-8777-777777777777";
const fila = (u, i, estado) => ({ id: crypto.randomUUID(), usuario: u, media_id: 90000 + i, media: null, titulo: "Prueba " + i, tipo: "anime", estado, nota: null, comentario: "", progreso: 0, anio: null, mes: null, generos: [], creado: hace(1), editado: hace(1) });
// Lunes de esta semana y de la pasada (Madrid), como la imitación
const lunes = (atras = 0) => { const h = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) + "T12:00:00Z"); h.setUTCDate(h.getUTCDate() - ((h.getUTCDay() + 6) % 7) - atras * 7); return h.toISOString().slice(0, 10); };
const base = () => {
  const db = dbBase(121);
  // 0.9.9: el ranking pide un mes de cuenta: quien sale en él, de hace más de un
  // mes (Toji pasa a tener 2 días justo antes de su parte, «¿Te invitó alguien?»)
  for (const x of db.perfiles) x.creado = hace(60);
  db.perfiles.push(perfil(NANAMI, "nanami", "Nanami", { creado: hace(40) }), perfil(RYO, "ryo", "Ryo", { creado: hace(40) }),
    perfil(HANA, "hana", "Hana", { creado: hace(40) }), perfil(TOJI, "toji", "Toji", { creado: hace(40) }));
  for (let i = 0; i < 10; i++) db.entradas.push(fila(NANAMI, i, "visto"));
  for (let i = 0; i < 4; i++) db.entradas.push(fila(HANA, 20 + i, "viendo"));
  const L = lunes(), P = lunes(1), s = (u, l, e, c, t) => ({ usuario: u, lunes: l, episodios: e, capitulos: c, terminados: t });
  db.semana = [s(KAI, L, 47, 0, 3), s(MIO, L, 12, 130, 1), s(ERIC, L, 8, 12, 0), s(NANAMI, L, 33, 0, 2), s(RYO, L, 21, 45, 1), s(HANA, L, 19, 0, 0), s(TOJI, L, 11, 0, 4),
    s(KAI, P, 60, 0, 5), s(MIO, P, 5, 210, 2)];
  db.invitaciones = [{ invitado: NANAMI, invita: ERIC, creado: hace(3), cobrada: hace(2) }, { invitado: HANA, invita: ERIC, creado: hace(1), cobrada: null }];
  db.gacha = [{ usuario: ERIC, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, misiones: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, invitaciones: 5 }];
  db.amistades = [{ de: ERIC, para: MIO, creado: hace(5), aceptada: hace(5) }];
  return db;
};
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = async (p, h, sel, ms = 600) => { await p.evaluate((h) => { location.hash = h; }, h); if (sel) await p.waitForSelector(sel, { timeout: 8000 }).catch(() => {}); await espera(ms); };
const pulsa = async (p, s, ms = 500) => { const si = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, s); await espera(ms); return si; };
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso, .avisos > *")].map((x) => x.textContent).join(" | "));
const soy = async (p, u, hash) => { await p.evaluate((u, h) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:normas:" + u, "1"); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash); await espera(3000); };
const fuera = (p) => p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1, ...[...document.querySelectorAll("#vista *")].filter((x) => x.getClientRects().length && !x.closest(".chips") && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className).slice(0, 4)].filter(Boolean));
const columnas = (p) => p.evaluate(() => [...document.querySelectorAll(".sem-col")].filter((c) => c.getClientRects().length).map((c) => c.dataset.cat + ":" + [...c.querySelectorAll("li:not(.sem-sep)")].map((l) => l.querySelector(".sem-nom").textContent.replace(" TÚ", "") + "=" + l.querySelector(".sem-v").textContent).join(",")));

// ── 1. Con el enlace: la pantalla de entrada lo dice y el registro lo trae ──
{
  const db = base();
  db.perfiles = db.perfiles.filter((x) => x.id !== ERIC); db.entradas = db.entradas.filter((e) => e.usuario !== ERIC);
  db.invitaciones = []; db.gacha = []; db.amistades = [];
  const t = await abre({ db, ses: null, w: 390, h: 844, movil: true, ruta: "/_prueba/index.html?inv=kai" }), { p } = t;
  await p.waitForSelector(".ac-btn", { timeout: 8000 }).catch(() => {});
  await espera(600);
  ok(!(await p.evaluate(() => location.search)).includes("inv"), "el ?inv= se quita de la dirección", await p.evaluate(() => location.href));
  ok(/Te ha invitado @kai/.test(await p.evaluate(() => document.querySelector(".ac-inv")?.textContent || "")), "la pantalla de entrada dice quién te invita");
  await p.screenshot({ path: `${S}/inv-entrada-390.png` });
  // Entrar con Discord (la imitación crea la sesión de Eric y recarga): registro
  await pulsa(p, '[data-prov="discord"]', 2500);
  await p.waitForSelector("form [name=invita]", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelector("form [name=invita]")?.value) === "kai", "el registro trae @kai rellenado");
  await p.screenshot({ path: `${S}/inv-registro-390.png` });
  await p.evaluate(() => { const f = document.querySelector(".ac-form"); f.alias.value = "eric"; f.requestSubmit(); });
  await espera(5500);
  const d = await D(p);
  ok(d.invitaciones.some((x) => x.invitado === ERIC && x.invita === KAI), "al arrancar se apunta que te invitó Kai", JSON.stringify(d.invitaciones));
  ok(/Te ha invitado @kai/.test(await avisos(p)), "…y se avisa", await avisos(p));
  ok(await p.evaluate(() => localStorage.getItem("kiroku:inv")) === null, "…y se olvida el enlace");
  // Llega a 10 títulos: al cambiar el archivo, se cobra solo
  await p.evaluate(async (ERIC) => {
    const db = window.__fakeDb();
    for (let i = 0; i < 10; i++) db.entradas.push({ id: crypto.randomUUID(), usuario: ERIC, media_id: 91000 + i, media: null, titulo: "Mía " + i, tipo: "anime", estado: "visto", nota: null, comentario: "", progreso: 0, anio: null, mes: null, generos: [], creado: new Date().toISOString(), editado: new Date().toISOString() });
    localStorage.setItem("fake-sb-db", JSON.stringify(db));
    window.__fakeReset(db);
    await (await import("/js/almacen.js")).recarga();
  }, ERIC);
  await espera(2500);
  const d2 = await D(p);
  ok(d2.invitaciones[0]?.cobrada && d2.gacha.find((g) => g.usuario === ERIC)?.invitaciones === 5 && d2.gacha.find((g) => g.usuario === KAI)?.invitaciones === 5, "con 10 títulos: 5 tickets para cada uno", JSON.stringify(d2.gacha.map((g) => [g.usuario.slice(0, 4), g.invitaciones])));
  ok(/Invitación cumplida/.test(await avisos(p)), "…con su aviso", await avisos(p));
  ok(await p.evaluate(async () => (await import("/js/almacen.js")).coleccionPropia().gacha?.invitaciones) === 5, "…y los tickets ya están en memoria (sin recargar)");
  ok(!t.errores.length, "sin errores en la consola", t.errores.join(" | "));
  await t.cierra();
}

// ── 2. Gente: ranking e invitar, en PC y en el móvil ──────────────────────
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: base(), w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy", { timeout: 8000 }).catch(() => {});
  await ve(p, "#/operadores", ".sem", 1500);
  // 22-12: hasta 1320 px, Gente va por pestañas: la semana está en la suya
  ok(!(await columnas(p)).length, `${w}: la semana no sale hasta abrir su pestaña`);
  await pulsa(p, '.ops-indice [data-ir=".ops-sem"]');
  const cols = await columnas(p);
  if (!movil) {
    ok(cols.length === 3, `${w}: tres columnas (episodios, capítulos, terminados)`, cols.length);
    ok(cols[0] === "episodios:Kai=47,Nanami=33,Ryo=21,Hana=19,Mio=12,Eric=8", `${w}: episodios por orden, y tú (7.º) tras los cinco primeros`, cols[0]);
    ok(cols[1] === "capitulos:Mio=130,Ryo=45,Eric=12", `${w}: capítulos (solo quien tiene alguno)`, cols[1]);
    ok(await p.evaluate(() => /Tú, 0/.test(document.querySelector('.sem-col[data-cat="terminados"]').textContent)), `${w}: en terminados, «Tú, 0»`);
    ok(await p.evaluate(() => document.querySelector('.sem-col[data-cat="episodios"] .sem-pasada')?.textContent.includes("@kai (60)")), `${w}: la semana pasada, quién ganó`);
    ok(await p.evaluate(() => document.querySelector(".sem-sep") && document.querySelector(".sem-col li.yo .sem-n")?.textContent === "7"), `${w}: tu puesto (7) tras «⋯»`);
  } else {
    ok(cols.length === 1 && cols[0].startsWith("episodios:"), `${w}: una categoría cada vez`, cols.join(" / "));
    await pulsa(p, '[data-sem-cat="terminados"]');
    const c2 = await columnas(p);
    ok(c2.length === 1 && c2[0].startsWith("terminados:Toji=4,Kai=3"), `${w}: el chip cambia a terminados`, c2.join(" / "));
    await pulsa(p, '[data-sem-cat="episodios"]');
  }
  // Con «Amigos», solo Mio y tú
  await pulsa(p, '[data-solo="amigos"]', 700);
  const am = await columnas(p);
  ok(am[0] === "episodios:Mio=12,Eric=8", `${w}: con Amigos, solo tus amigos y tú`, am[0]);
  ok(await p.evaluate(() => /Entre tus amigos/i.test(document.querySelector(".sem-cab small").textContent)), `${w}: …y lo dice`);
  await pulsa(p, '[data-solo="todos"]', 700);
  await pulsa(p, '.ops-indice [data-ir=".ops-lista"]');

  // Invitar
  const inv = await p.evaluate(() => ({ url: document.querySelector("[data-inv-url]")?.value, filas: [...document.querySelectorAll(".inv-lista li")].map((l) => l.textContent.replace(/\s+/g, " ").trim()), nota: document.querySelector(".inv-lista + .inv-nota")?.textContent }));
  ok(/\/_prueba\/index\.html\?inv=eric$/.test(inv.url || ""), `${w}: el enlace lleva tu alias`, inv.url);
  ok(inv.filas.length === 2 && /@nanami ✓ \+5/.test(inv.filas[0]) && /@hana 4\/10/.test(inv.filas[1]), `${w}: tus invitados: Nanami cumplida, Hana 4/10`, inv.filas.join(" | "));
  ok(/1 de 10/.test(inv.nota || ""), `${w}: «Llevas 1 de 10 invitaciones cobradas»`, inv.nota);
  ok(!(await p.evaluate(() => document.querySelector("[data-inv-form]"))), `${w}: tu cuenta tiene más de 7 días: no se pregunta quién te invitó`);
  const fu = await fuera(p);
  ok(!fu.length, `${w}: nada se sale`, fu.join(" "));
  await p.screenshot({ path: `${S}/inv-gente-${w}.png` });
  await p.evaluate(() => scrollTo(0, 0));
  await p.screenshot({ path: `${S}/inv-gente-arriba-${w}.png` });

  if (!movil) {
    // Los tickets de la invitación, en el desglose del Gacha
    await ve(p, "#/gacha", ".gch-tk", 1200);
    const tk = await p.evaluate(() => [...document.querySelectorAll(".gch-tk-det dl > div")].map((d) => d.textContent.replace(/\s+/g, " ").trim()).find((x) => /Invitaciones/.test(x)));
    ok(tk === "Invitaciones+5", `${w}: el Gacha cuenta los 5 tickets de invitar`, tk);

    // Lo que avanzas cuenta: +3 episodios en algo que estás viendo
    const antes = (await D(p)).semana.find((s) => s.usuario === ERIC && s.lunes === lunes()).episodios;
    await p.evaluate(async () => {
      const A = await import("/js/almacen.js");
      const e = A.propias().find((x) => x.estado === "viendo" && x.mediaId && (x.media?.episodes || 0) >= (x.progreso || 0) + 3);
      A.actualiza(e.uid, { progreso: (e.progreso || 0) + 3 });
    });
    await espera(3500);
    const despues = (await D(p)).semana.find((s) => s.usuario === ERIC && s.lunes === lunes()).episodios;
    ok(despues === antes + 3, `${w}: avanzar 3 episodios suma 3 a la semana`, `${antes} → ${despues}`);

    // Cuenta nueva sin invitador (Toji, 2 días): puede decir quién le invitó
    await p.evaluate((id, c) => { const db = window.__fakeDb(); db.perfiles.find((x) => x.id === id).creado = c; window.__fakeReset(db); }, TOJI, hace(2));
    await soy(p, TOJI, "#/operadores");
    await p.waitForSelector("[data-inv-form]", { timeout: 8000 }).catch(() => {});
    ok(await p.evaluate(() => Boolean(document.querySelector("[data-inv-form]"))), `${w}: cuenta de 2 días: «¿Te invitó alguien?»`);
    await p.evaluate(() => { const f = document.querySelector("[data-inv-form]"); f.alias.value = "nadie_x"; f.requestSubmit(); });
    await espera(900);
    ok(/No hay nadie con ese alias/.test(await avisos(p)), `${w}: un alias que no existe se explica`, await avisos(p));
    await p.evaluate(() => { const f = document.querySelector("[data-inv-form]"); f.alias.value = "@kai"; f.requestSubmit(); });
    await espera(1500);
    ok(/Te invitó @kai/.test(await p.evaluate(() => document.querySelector(".inv-mia")?.textContent.replace(/\s+/g, " ") || "")) && !(await p.evaluate(() => document.querySelector("[data-inv-form]"))), `${w}: con @kai: «Te invitó @kai» y el formulario se va`);
    ok((await D(p)).invitaciones.some((x) => x.invitado === TOJI && x.invita === KAI), `${w}: …y queda apuntado`);
    await p.screenshot({ path: `${S}/inv-toji-${w}.png` });

    // Sin la migración: ni ranking ni panel, y lo demás igual
    await p.evaluate(() => localStorage.setItem("fake-sin096", "1"));
    await soy(p, ERIC, "#/operadores");
    await p.waitForSelector(".op-tarjeta", { timeout: 8000 }).catch(() => {});
    await espera(800);
    ok(await p.evaluate(() => !document.querySelector(".ops-sem") && document.querySelectorAll(".op-tarjeta").length >= 3), `${w}: sin la migración, Gente como antes`);
    await ve(p, "#/gacha", ".gch-tk", 1200);
    ok(await p.evaluate(() => Boolean(document.querySelector(".gch-tk b")) && !/Invitaciones/.test(document.querySelector(".gch-tk-det").textContent)), `${w}: …y el Gacha, sin la línea de invitaciones`);
  }
  ok(!t.errores.length, `${w}: sin errores en la consola`, t.errores.join(" | "));
  await t.cierra();
}

// ── 0.9.7: lo que marcas como visto «Atemporal» no cuenta para la semana ──
{
  const db = base();
  const e = db.entradas.find((x) => x.usuario === ERIC && x.tipo === "anime" && x.media);
  Object.assign(e, { estado: "viendo", progreso: 2, anio: null, mes: null, media: { ...e.media, episodes: 12, status: "FINISHED", nextAiringEpisode: null } });
  const t = await abre({ db }), { p } = t;
  await p.waitForSelector(`.vh[data-uid="${e.id}"]`, { timeout: 8000 });
  const sem = () => p.evaluate(() => { const f = window.__fakeDb().semana.find((x) => x.usuario === "11111111-1111-4111-8111-111111111111" && x.lunes === window.__lunesF()); return f ? `${f.episodios}/${f.terminados}` : "0/0"; });
  const antes = await sem();
  await p.evaluate((u) => document.querySelector(`.vh[data-uid="${u}"] .vh-abre`).click(), e.id); await p.waitForSelector("#ficha[open] [data-estado='visto']"); await espera(500);
  await p.evaluate(() => document.querySelector("#ficha [data-estado='visto']").click()); await espera(2200);
  const [ae, at] = antes.split("/").map(Number);
  ok(await sem() === `${ae + 10}/${at + 1}`, "Visto (con el año de hoy): suma los 10 que faltaban y 1 terminado", `${antes} → ${await sem()}`);
  await p.evaluate(() => document.querySelector("#ficha [data-atemporal]").click()); await espera(2200);
  ok(await sem() === antes, "al pasarlo a «∞ Atemporal», se quita lo que sumó", await sem());
  ok(await p.evaluate(() => /Atemporal/.test(document.querySelector("#ficha [data-atemporal]").getAttribute("aria-pressed") === "true" ? "Atemporal" : "")), "y la ficha lo enseña como Atemporal");
  ok(!t.errores.length, "sin errores en la consola", t.errores.join(" | "));
  await t.cierra();
}
fin();
