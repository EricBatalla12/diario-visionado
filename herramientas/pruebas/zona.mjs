// 0.9.8: la zona +18. El admin la habilita a cada uno, se entra por el menú ⋮,
// se confirma la edad una vez, tiene su archivo (buscar en AniList con lo
// adulto, ficha, velo en las portadas, Viendo con +1, estadísticas, exportar)
// y por defecto solo la ve su dueño; él deja pasar a quien quiera (que también
// tiene que tenerla). Nada sale fuera de la zona. Sin la migración, ni rastro.
//   node herramientas/pruebas/zona.mjs     (S=carpeta para las capturas)
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO, semilla } from "./lib.mjs";
const S = process.env.S || "/tmp";
const ms = semilla.filter((e) => e.media?.type === "ANIME" && e.media.coverImage).map((e) => e.media);
const A1 = { ...ms[0], id: 990001, title: { romaji: "Zona Uno", english: null, native: null }, isAdult: true, episodes: 3, genres: ["Romance", "Drama"] };
const A2 = { ...ms[1], id: 990002, title: { romaji: "Zona Dos", english: null, native: null }, isAdult: false, episodes: 12, genres: ["Comedy"] };
const anilist = (q) => /media\(search: \$q, type: \$t, sort: SEARCH_MATCH\)/.test(q.query) ? { Page: { media: [A1, A2] } } : null;
const base = () => { const db = dbBase(40); db.admins = [{ usuario: ERIC }]; db.amistades = []; db.funciones = []; db.adulto_entradas = []; db.adulto_permisos = []; db.adulto_ajustes = []; return db; };
const D = (p) => p.evaluate(() => window.__fakeDb());
const ve = async (p, h, ms_ = 1200) => { await p.evaluate((h) => { location.hash = h; }, h); await espera(ms_); };
const pulsa = async (p, s, ms_ = 600) => { const si = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, s); await espera(ms_); return si; };
const soy = async (p, u, hash) => { await p.evaluate((u, h) => { localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: u, user_metadata: {} }, access_token: "x" })); localStorage.setItem("kiroku:sinc:" + u, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + u, String(Date.now())); location.hash = h; location.reload(); }, u, hash); await espera(3000); };
const menuZona = (p) => p.evaluate(() => { const b = document.querySelector('#menu [data-acc="zona"]'); return b ? !b.hidden : null; });
const texto = (p) => p.evaluate(() => document.querySelector("#vista").innerText);
const fuera = (p) => p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1 ? "página" : "", ...[...document.querySelectorAll(".zn *, dialog[open] *")].filter((x) => x.getClientRects().length && !x.closest(".zn-kanji") && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.className || x.tagName).slice(0, 4)].filter(Boolean));

// ── Sin la migración: ni rastro ─────────────────────────────────────────
{
  const t = await abre({ db: base(), ls: { "fake-sinzona": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1500);
  ok(await menuZona(p) === false, "sin la migración: no sale «Zona +18» en el menú");
  await ve(p, "#/admin/usuarios", 2000);
  ok(await p.evaluate(() => document.querySelectorAll(".adm-u").length > 0 && !document.querySelector("[data-zona-f]")), "sin la migración: el admin no ve el botón de la zona");
  await ve(p, "#/zona", 1500);
  ok(/no está habilitada/.test(await texto(p)), "sin la migración: #/zona dice que no está habilitada");
  ok(!t.errores.length, "sin la migración: sin errores", t.errores.join(" | "));
  await t.cierra();
}

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const t = await abre({ db: base(), w, h, movil, anilist }), { p } = t;
  await p.waitForSelector(".hoy"); await espera(1500);
  const n = `${w}:`;

  // ── 1. Sin la función, nada ──────────────────────────────────────────────
  ok(await menuZona(p) === false, `${n} sin la función: no sale en el menú`);
  await ve(p, "#/zona", 1500);
  ok(/no está habilitada/.test(await texto(p)), `${n} sin la función: #/zona no deja entrar`);

  // ── 2. El admin se la da (a sí mismo y a Kai) ────────────────────────────
  await ve(p, "#/admin/usuarios", 2000);
  const botones = await p.evaluate(() => [...document.querySelectorAll("[data-zona-f]")].map((b) => b.textContent));
  ok(botones.length === 3 && botones.every((b) => b === "Habilitar zona +18"), `${n} admin: un botón «Habilitar zona +18» por usuario`, botones.join(", "));
  await pulsa(p, `[data-zona-f="${ERIC}"]`, 900);
  await pulsa(p, `[data-zona-f="${KAI}"]`, 900);
  let db = await D(p);
  ok(db.funciones.length === 2 && db.funciones.every((f) => f.funcion === "adulto" && f.por === ERIC), `${n} admin: la función queda apuntada`, JSON.stringify(db.funciones.map((f) => f.usuario.slice(0, 4))));
  ok(await p.evaluate((id) => document.querySelector(`[data-zona-f="${id}"]`)?.textContent === "Quitar zona +18", ERIC), `${n} admin: el botón pasa a «Quitar zona +18»`);
  ok(await menuZona(p) === true, `${n} al dársela a sí mismo, sale al momento en su menú`);

  // ── 3. Entrar: confirmar la edad, KIROKU se aparta ───────────────────────
  await pulsa(p, '#btn-menu', 300);
  await pulsa(p, '#menu [data-acc="zona"]', 1800);
  ok(await p.evaluate(() => location.hash) === "#/zona", `${n} el menú lleva a #/zona`);
  ok(await p.evaluate(() => !!document.querySelector("[data-zn-edad]")), `${n} la primera vez pide confirmar la edad`);
  const cab = await p.evaluate(() => [getComputedStyle(document.querySelector(".cab")).display, getComputedStyle(document.querySelector(".nav")).display, getComputedStyle(document.querySelector(".amb-crt")).display, document.title]);
  ok(cab[0] === "none" && cab[1] === "none" && cab[2] === "none", `${n} dentro, sin la cabecera, las pestañas ni las rayitas de KIROKU`, cab.join(" "));
  ok(cab[3] === "KIROKU 記録", `${n} la pestaña del navegador no dice «Zona»`, cab[3]);
  if (w > 500) await p.screenshot({ path: `${S}/zona-edad-${w}.png` });
  await pulsa(p, "[data-zn-edad]", 1500);
  db = await D(p);
  ok(db.adulto_ajustes.some((a) => a.usuario === ERIC && a.edad), `${n} la edad se guarda en la cuenta`);
  ok(await p.evaluate(() => !!document.querySelector(".zn[data-listo]") && !document.querySelector("[data-zn-edad]")), `${n} tras confirmar, entra en la zona`);
  ok(/Solo tú/.test(await texto(p)), `${n} por defecto la ve solo su dueño`);
  await p.keyboard.press("3"); await espera(500);
  ok(await p.evaluate(() => location.hash) === "#/zona", `${n} los atajos de teclado de KIROKU no funcionan dentro`);

  // ── 4. Buscar (con lo adulto) y añadir ───────────────────────────────────
  await p.click("#zn-busca"); await p.keyboard.type("zona"); await espera(1300);
  const res = await p.evaluate(() => [...document.querySelectorAll("#zn-res [data-zn-anade]")].map((b) => b.innerText.replace(/\s+/g, " ")));
  ok(res.length === 2 && /\+18/.test(res[0]) && !/\+18/.test(res[1]), `${n} el buscador trae lo marcado como adulto (y lo marca)`, res.join(" | "));
  await pulsa(p, `[data-zn-anade="${A1.id}"]`, 1300);
  db = await D(p);
  ok(db.adulto_entradas.length === 1 && db.adulto_entradas[0].media_id === A1.id && db.adulto_entradas[0].estado === "pendiente", `${n} se añade a la zona como Pendiente`);
  ok(!db.entradas.some((e) => e.media_id === A1.id || e.titulo === "Zona Uno"), `${n} …y no al archivo normal`);
  ok(await p.evaluate(() => document.querySelector("dialog.zn-ficha")?.open), `${n} se abre su ficha`);
  ok(!(await p.evaluate(() => Object.keys(localStorage).filter((k) => /zona|bus:/i.test(k) && !/^fake-/.test(k)))).length, `${n} la búsqueda no se guarda en el navegador`);

  // ── 5. La ficha: estado, progreso, nota y comentario ─────────────────────
  await p.evaluate(() => {
    const f = document.querySelector(".zn-f-form");
    f.querySelector("input[value=viendo]").click();
    f.elements.progreso.value = 1;
    f.elements.nota.value = 8.5; f.elements.nota.dispatchEvent(new Event("input"));
    f.elements.comentario.value = "Muy bonita"; f.elements.comentario.dispatchEvent(new Event("input"));
  });
  if (movil) await p.screenshot({ path: `${S}/zona-ficha-${w}.png` });
  ok(!(await fuera(p)).length, `${n} la ficha no se sale de la pantalla`, (await fuera(p)).join(", "));
  await pulsa(p, ".zn-f-form .zn-btn.lleno", 1200);
  db = await D(p);
  const e1 = db.adulto_entradas[0];
  ok(e1.estado === "viendo" && e1.progreso === 1 && e1.nota === 8.5 && e1.comentario === "Muy bonita", `${n} se guarda lo de la ficha`, JSON.stringify([e1.estado, e1.progreso, e1.nota, e1.comentario]));
  ok(!(await p.evaluate(() => document.querySelector("dialog.zn-ficha")?.open)), `${n} al guardar se cierra la ficha`);

  // ── 6. El velo ───────────────────────────────────────────────────────────
  const filtro = () => p.evaluate(() => getComputedStyle(document.querySelector(".zn-rejilla .zn-arco img")).filter);
  ok(/blur/.test(await filtro()), `${n} las portadas salen con velo`, await filtro());
  await pulsa(p, ".zn-rejilla .zn-arco", 700);
  ok(await p.evaluate(() => document.querySelector(".zn-rejilla .zn-arco").classList.contains("ve") && !document.querySelector("dialog.zn-ficha")?.open), `${n} pulsar la portada le quita el velo (sin abrir la ficha)`);
  await pulsa(p, ".zn-rejilla .zn-arco", 700);
  ok(await p.evaluate(() => document.querySelector("dialog.zn-ficha")?.open), `${n} pulsarla otra vez abre la ficha`);
  await p.evaluate(() => document.querySelector("dialog.zn-ficha").close()); await espera(300);
  await pulsa(p, "[data-zn-velo]", 900);
  db = await D(p);
  ok(db.adulto_ajustes.find((a) => a.usuario === ERIC)?.velo === false, `${n} el ajuste del velo se guarda`);
  await p.evaluate(() => document.querySelector(".zn-rejilla .zn-arco").classList.remove("ve"));
  ok(!/blur/.test(await filtro()), `${n} sin velo, las portadas se ven`, await filtro());
  await pulsa(p, "[data-zn-velo]", 900);   // se vuelve a poner, para las demás

  // ── 7. Viendo (+1 hasta terminar) y estadísticas ─────────────────────────
  await pulsa(p, '[data-zn-p="viendo"]', 700);
  ok(/Episodio 1 de 3/.test(await texto(p)), `${n} Viendo enseña el progreso`);
  await pulsa(p, "[data-zn-mas1]", 900);
  await pulsa(p, "[data-zn-mas1]", 900);
  db = await D(p);
  ok(db.adulto_entradas[0].progreso === 3 && db.adulto_entradas[0].estado === "visto" && db.adulto_entradas[0].anio === new Date().getFullYear(), `${n} el +1 llega al total y pasa a Visto con el año de hoy`, JSON.stringify([db.adulto_entradas[0].progreso, db.adulto_entradas[0].estado, db.adulto_entradas[0].anio]));
  await pulsa(p, '[data-zn-p="estadisticas"]', 700);
  const st = await texto(p);
  ok(/Llevas 1 título, 3 episodios/.test(st) && /8,5/.test(st) && /romance/.test(st), `${n} estadísticas propias de la zona`, st.match(/Llevas[^\n]*/)?.[0]);
  if (w > 500) await p.screenshot({ path: `${S}/zona-stats-${w}.png` });
  await pulsa(p, '[data-zn-p="archivo"]', 700);

  // ── 8. Exportar ──────────────────────────────────────────────────────────
  await p.evaluate(() => { const o = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__exp = b; return o(b); }; });
  await pulsa(p, "[data-zn-exporta]", 600);
  const exp = await p.evaluate(async () => window.__exp ? JSON.parse(await window.__exp.text()) : null);
  ok(exp?.kiroku === "zona" && exp.entradas.length === 1 && exp.entradas[0].comentario === "Muy bonita" && !("usuario" in exp.entradas[0]), `${n} exportar da un JSON con la zona`);

  // ── 9. Dejar pasar a Kai (y a Mio, que no la tiene) ──────────────────────
  for (const alias of ["kai", "mio"]) {
    await pulsa(p, "[data-zn-deja]", 300);
    await p.evaluate((a) => { document.querySelector("#zn-deja-alias").value = a; document.querySelector(".zn-deja").requestSubmit(); }, alias);
    await espera(1200);
  }
  db = await D(p);
  ok(db.adulto_permisos.length === 2 && db.adulto_permisos.every((x) => x.dueno === ERIC), `${n} deja pasar a Kai y a Mio`);
  ok(/@kai/.test(await texto(p)) && !/Solo tú/.test(await texto(p)), `${n} «Quién puede verla» los enseña`);
  if (w > 500) await p.screenshot({ path: `${S}/zona-archivo-${w}.png`, fullPage: true });
  else await p.screenshot({ path: `${S}/zona-archivo-${w}.png`, fullPage: true });
  ok(!(await fuera(p)).length, `${n} nada se sale de la pantalla`, (await fuera(p)).join(", "));

  // ── 10. Nada sale fuera de la zona ───────────────────────────────────────
  await pulsa(p, ".zn-salir", 1500);
  ok(await p.evaluate(() => !document.documentElement.hasAttribute("data-zona") && getComputedStyle(document.querySelector(".cab")).display !== "none"), `${n} «Volver a KIROKU» devuelve todo como estaba`);
  for (const h of ["#/perfil", "#/archivo", "#/operadores", "#/hoy"]) { await ve(p, h, 1800); ok(!/Zona Uno/.test(await texto(p)), `${n} «Zona Uno» no sale en ${h}`); }

  // ── 11. Kai entra y ve la de Eric ────────────────────────────────────────
  await soy(p, KAI, "#/zona/@eric");
  ok(await p.evaluate(() => !!document.querySelector("[data-zn-edad]")), `${n} Kai también confirma su edad la primera vez`);
  await pulsa(p, "[data-zn-edad]", 1800);
  let tk = await texto(p);
  ok(/La zona de Eric/.test(tk) && /Zona Uno/.test(tk), `${n} Kai ve la zona de Eric`);
  await pulsa(p, ".zn-rejilla .zn-arco", 500); await pulsa(p, ".zn-rejilla .zn-arco", 900);
  const lee = await p.evaluate(() => document.querySelector("dialog.zn-ficha .zn-f-lee")?.innerText || "");
  ok(/Muy bonita/.test(lee) && /8,5/.test(lee) && !(await p.evaluate(() => !!document.querySelector("dialog.zn-ficha form"))), `${n} con nota y comentario, y sin poder cambiar nada`);
  await p.evaluate(() => document.querySelector("dialog.zn-ficha")?.close());
  ok(!(await p.evaluate(() => !!document.querySelector("#zn-busca, [data-zn-exporta], [data-zn-velo]"))), `${n} en la de otro no hay buscador, exportar ni velo`);
  await ve(p, "#/zona", 1800);
  ok(/Te dejan pasar/.test(await texto(p)) && /@eric/.test(await texto(p)), `${n} en su zona, Kai ve que Eric le deja pasar`);

  // ── 12. Mio (sin la función) no ve nada ──────────────────────────────────
  await soy(p, MIO, "#/zona/@eric");
  ok(/no está habilitada/.test(await texto(p)), `${n} Mio, elegida pero sin la función, no entra`);
  ok(await menuZona(p) === false, `${n} a Mio no le sale en el menú`);

  // ── 13. El admin se la quita a Eric ──────────────────────────────────────
  await soy(p, ERIC, "#/admin/usuarios");
  await espera(800);
  await pulsa(p, `[data-zona-f="${ERIC}"]`, 1200);
  await soy(p, ERIC, "#/zona");
  ok(/no está habilitada/.test(await texto(p)), `${n} quitada la función, ya no entra`);
  ok(await menuZona(p) === false, `${n} …ni le sale en el menú`);
  db = await D(p);
  ok(db.adulto_entradas.length === 1, `${n} sus datos se quedan guardados (sin acceso)`);

  ok(!t.errores.length, `${n} sin errores`, t.errores.join(" | "));
  await t.cierra();
}
fin();
