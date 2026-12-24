// 24-12: lo que Eric mandó en capturas. En el móvil y con la letra grande:
// Editar escaparate con el texto a lo ancho, «Al día» sin montarse sobre el
// contador, el icono del Buzón encendido, el logo a ras de las tarjetas, el
// perfil de otro sin partirse y «Tus meses» solo con lo terminado. Y http → https.
import { readFileSync } from "node:fs";
import { abre, dbBase, ok, fin, espera, ERIC, WEB } from "./lib.mjs";
const S = process.env.S;
const ahora = new Date(), A = ahora.getFullYear(), M = ahora.getMonth() + 1;
for (const w of [390, 300, 1280]) {
  const movil = w < 721;
  const db = dbBase(60, (e) => ({ ...e, anio: 2020, mes: 1 }));
  const mias = db.entradas.filter((e) => e.usuario === ERIC && e.media);
  ["visto", "visto", "revisto", "viendo", "pausa", "abandonado"].forEach((estado, i) => Object.assign(mias[i], { estado, anio: A, mes: M }));
  // Una en emisión, por detrás: sale «Al día»
  const em = mias[3]; em.tipo = "anime"; em.progreso = 2;
  em.media = { ...em.media, status: "RELEASING", episodes: 12, nextAiringEpisode: { episode: 8, airingAt: Math.floor(Date.now() / 1000) + 3e5 } };
  (db.amistades ||= []).push({ de: ERIC, para: db.perfiles[1].id, creado: "2026-12-01T10:00:00Z", aceptada: "2026-12-01T11:00:00Z" });
  const t = await abre({ w, h: 844, movil, db }), { p } = t;
  await espera(1800);
  const ir = async (h, sel) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForSelector(sel, { timeout: 8000 }); await espera(700); };

  await ir("#/perfil/editar-escaparate", ".ed-wgs li");
  const filas = await p.evaluate(() => [...document.querySelectorAll(".ed-wgs li")].map((l) => ({ k: l.querySelector("[data-pone]").dataset.pone, li: l.clientWidth, txt: l.querySelector(".ed-wg span").getBoundingClientRect().width, alto: l.offsetHeight, sale: l.scrollWidth > l.clientWidth + 1 })));
  ok(filas.length > 8 && filas.every((f) => f.txt > (w === 300 ? 95 : 150) && f.alto < 240 && !f.sale), `${w}: en Editar escaparate el texto va a lo ancho`, JSON.stringify(filas.filter((f) => f.txt < 150 || f.alto >= 240 || f.sale)));
  ok(!filas.some((f) => f.k === "reto"), `${w}: sin el reto del año`);

  await ir("#/archivo", ".carta");
  const izq = await p.evaluate(() => [document.querySelector(".logo-kanji"), document.querySelector(".carta")].map((e) => e.getBoundingClientRect().left));
  if (w !== 300) ok(Math.abs(izq[0] - izq[1]) < 1, `${w}: el logo empieza donde las tarjetas`, izq.join());

  await p.evaluate(async (u) => { (await import("/js/ficha.js")).abre(u); }, em.id); await espera(900);
  const ad = await p.evaluate(() => { const b = document.querySelector("#ficha [data-aldia]"), r = (e) => e.getBoundingClientRect(); if (!b || b.hidden) return null; const a = r(b);
    return [...document.querySelectorAll("#ficha .reg-paso > *")].some((x) => { const c = r(x); return a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom; }) ? "se pisan" : "bien"; });
  ok(ad === "bien", `${w}: «Al día» no se monta sobre el contador`, String(ad));
  if (S) await p.screenshot({ path: `${S}/arreglos-ficha-${w}.png` });
  ok(await p.evaluate(() => !document.querySelector("#ficha [data-traduce], #ficha .tr-boton")), `${w}: sin el botón de traducir`);
  await p.evaluate(() => document.querySelector("#ficha").close()); await espera(300);

  await ir("#/perfil/cifras", ".p-meses .mes-c");
  const mes = await p.evaluate(() => [...document.querySelectorAll(".mes-c")].at(-1).textContent.trim());
  ok(/^3/.test(mes), `${w}: «Tus meses» cuenta lo terminado (3 de 6 de este mes)`, mes);

  // Tu registro: cuatro pestañas y una a la vista (24-12)
  await p.evaluate(async () => { const A = await import("/js/almacen.js"); (await import("/js/ficha.js")).abre(A.propias()[0].uid); }); await p.waitForSelector("#ficha[open] .rgp"); await espera(300);
  const rg = await p.evaluate(() => { const ve = () => [...document.querySelectorAll(".rgv")].filter((x) => x.getClientRects().length).map((x) => x.id.slice(4)).join(), b = [...document.querySelectorAll("[data-rgp]")]; const r = [b.map((x) => x.textContent).join(), ve()]; for (const x of b.slice(1)) { x.click(); r.push(ve()); } b[3].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); r.push(ve(), b.every((x) => x.scrollWidth <= x.clientWidth + 1)); return r.join(" "); });
  ok(rg === "Comentario,Apartados,Fecha,Más com ap cu mas com true", `${w}: Tu registro, en cuatro pestañas`, rg);
  await p.evaluate(() => document.querySelector("#ficha").close()); await espera(300);

  await ir("#/buzon", ".bz-pest, .vista-tit");
  const bz = await p.evaluate(() => { const b = document.querySelector("#btn-buzon"); b.classList.add("con"); const c = getComputedStyle(b); return { on: b.classList.contains("on"), fondo: c.backgroundColor, svg: getComputedStyle(b.querySelector("svg")).color }; });
  ok(bz.on && bz.fondo !== bz.svg, `${w}: el icono del Buzón se ve también encendido y con algo nuevo`, JSON.stringify(bz));

  await ir("#/@kai/perfil", ".id-afin"); await p.evaluate(() => document.querySelector("[data-pf-ir=escaparate]")?.click()); await espera(300);
  const aj = await p.evaluate(() => { const una = (s) => { const e = document.querySelector(s); if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
    const on = document.querySelector(".pestana.on"), c = getComputedStyle(on); return { amigo: una(".id-amigo"), comp: una(".id-afin span"), fondo: c.backgroundColor, color: c.color, svg: [...document.querySelectorAll(".pestana:not(.volver)")].every((x) => x.querySelector("svg")) }; });
  ok(aj.amigo === 1 && aj.comp === 1, `${w}: «AMIGOS» y «Comparar» no se parten`, JSON.stringify(aj));
  ok(aj.fondo !== aj.color && !(movil && /255, 107, 26/.test(aj.color)) && aj.svg, `${w}: la pestaña elegida se lee y todas tienen dibujo`, JSON.stringify(aj));
  await ir("#/@kai/comparar", ".cp-op");
  ok(await p.evaluate(() => { const c = document.querySelector(".cp-cab").getBoundingClientRect(); return [...document.querySelectorAll(".cp-op small")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right; }); }), `${w}: Comparar, sin salirse`);
  if (S) await p.screenshot({ path: `${S}/arreglos-comparar-${w}.png` });
  ok(!t.errores.length, `${w}: sin errores en la consola`, t.errores.join(" | "));
  await t.cierra();
}
// http y el punto final llevan a la dirección buena; en local, no se toca nada
const cod = readFileSync(`${WEB}/js/segura.js`, "utf8");
const va = (href) => { const u = new URL(href); let a = null; new Function("location", cod)({ protocol: u.protocol, hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: (x) => { a = x; } }); return a; };
ok(va("http://kiroku.el-grimorio.workers.dev/?a=1#/hoy") === "https://kiroku.el-grimorio.workers.dev/?a=1#/hoy", "http pasa a https con lo que llevara", String(va("http://kiroku.el-grimorio.workers.dev/?a=1#/hoy")));
ok(va("https://kiroku.el-grimorio.workers.dev./") === "https://kiroku.el-grimorio.workers.dev/", "el punto final se quita");
ok(["https://kiroku.el-grimorio.workers.dev/", "http://localhost:8640/", "http://127.0.0.1:8640/", "http://192.168.1.5:8640/"].every((x) => va(x) === null), "la dirección buena y en local, sin tocar");
ok(/<script src="js\/segura\.js"><\/script>[\s\S]*<script type="module"/.test(readFileSync(`${WEB}/index.html`, "utf8")), "va antes que la web");
// 24-12 (Eric): en el perfil de un amigo, «Amigos» y no «Sois amigos»: los cinco botones, sin texto cortado
for (const w of [411, 360, 300]) {
  const db = dbBase(121); db.amistades = [{ de: db.perfiles[1].id, para: db.perfiles[0].id, creado: "2026-12-01T00:00:00Z", aceptada: "2026-12-02T00:00:00Z" }];
  const t = await abre({ db, w, h: 850, movil: true }), { p } = t; await p.waitForSelector(".hoy");
  await p.evaluate((a) => { location.hash = `#/@${a}/perfil`; }, db.perfiles[1].alias); await p.waitForSelector(".id-acc .am-si"); await espera(900);
  const r = await p.evaluate(() => [...document.querySelectorAll(".id-acc .btn")].map((b) => { const g = document.createRange(); g.selectNodeContents(b); const a = b.getBoundingClientRect(), x = g.getBoundingClientRect(); return [b.textContent.trim(), Math.round(Math.min(x.left - a.left, a.right - x.right))]; }));
  ok(r.length === 5 && r.some(([x]) => /^友?Amigos$/.test(x)) && r.every(([, m]) => m >= 4), `${w}: los cinco botones del perfil de un amigo caben`, JSON.stringify(r));
  ok(await p.evaluate(() => { const v = document.querySelector(".visita-movil .visita"); return Math.abs(v.querySelector("em").getBoundingClientRect().left - v.querySelector("b").getBoundingClientRect().left) < 1; }), `${w}: la @ de «Estás viendo a», alineada con el nombre`);
  await p.screenshot({ path: `${process.env.S || "/tmp"}/amigos-${w}.png` }); await t.cierra();
}
fin();
