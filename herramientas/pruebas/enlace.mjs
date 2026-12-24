// 1.0.3: el enlace público al compartirlo. El Worker (/p/alias y /p/alias.jpg) con
// Supabase de imitación, y la web: al activar el enlace se dibuja y se guarda la
// imagen, y «Copiar enlace» da /p/alias. Con IMG=1, con portadas de verdad.
import fs from "node:fs";
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp", W = (await import("../../worker/index.js")).default, { perfil } = await import("../../worker/perfil.js");
const pet = (r, o) => new Request("https://kiroku.test" + r, o), js = (o, status = 200) => new Response(JSON.stringify(o), { status });
const D = { perfil: { alias: "kai", nombre: `Kai "<b>"` }, cifras: { media: 7.846, vistos: 121, eps: 1204.4 }, favoritos: [{ titulo: "Frieren" }, { titulo: "A & B" }, { titulo: "C" }, { titulo: "D" }] };
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300, 7)]); let pedido = [];
const sb = (d, img) => async (u, o) => { pedido.push([u.split("/").pop(), JSON.parse(o.body).p_alias]); return js(u.endsWith("kiroku_imagen") ? img : d); };
let r = await perfil(pet("/p/KAI"), sb(D, null)), h = await r.text();
ok(r.status === 200 && pedido[0].join() === "kiroku_publico,kai", "/p/alias, sin importar mayúsculas", pedido.join());
ok(h.includes('og:description" content="Nota media 7,85 · 121 vistos · 1204 episodios. Favoritos: Frieren, A &#38; B, C."'), "nota, vistos, episodios y tres favoritos", h.match(/og:description.*?>/)?.[0]);
ok(!h.includes("<b>") && h.includes("Kai &#34;&#60;b&#62;&#34; (@kai)"), "el nombre, escapado");
ok(/og:image" content="https:\/\/kiroku\.test\/p\/kai\.jpg\?v=\d+"/.test(h) && h.includes("summary_large_image") && h.includes('src="/js/al-perfil.js"') && h.includes('name="robots" content="noindex"'), "su imagen, en grande, y sin buscadores");
ok(/script-src 'self'/.test(r.headers.get("content-security-policy")) && r.headers.get("x-content-type-options") === "nosniff", "con sus cabeceras");
r = await perfil(pet("/p/nadie"), sb(null, null)); h = await r.text(); ok(r.status === 404 && h.includes("/img/og.png") && !/Nota media/.test(h), "apagado o inventado: 404 y nada de nadie", r.status);
r = await perfil(pet("/p/kai"), async () => { throw new Error("caído"); }); ok(r.status === 200 && (await r.text()).includes("/#/p/kai"), "Supabase caído: el enlace sigue llevando al perfil");
r = await perfil(pet("/p/kai.jpg?v=1"), sb(D, jpg.toString("base64"))); ok(r.headers.get("content-type") === "image/jpeg" && Buffer.from(await r.arrayBuffer()).equals(jpg), "/p/alias.jpg, la imagen");
r = await perfil(pet("/p/kai.jpg"), sb(D, null)); ok(r.status === 302 && r.headers.get("location") === "https://kiroku.test/img/og.png", "sin imagen, la de KIROKU");
r = await perfil(pet("/p/kai", { method: "POST" }), sb(D, null)); ok(r.status === 405, "solo GET");
r = await W.fetch(pet("/p/ka"), {}, {}); ok(r.status === 404, "un alias imposible, la 404 de siempre");

const db = dbBase(150); db.perfiles.find((x) => x.id === ERIC).publico = false;
const t = await abre({ db, w: 1300, h: 900, imagenes: !!process.env.IMG }), { p } = t, bd = () => p.evaluate(() => JSON.parse(localStorage.getItem("fake-sb-db")).imagenes_publicas);
await p.evaluate(() => { location.hash = "#/perfil/editar-privacidad"; }); await p.waitForSelector('[data-pub="1"]'); ok(!(await bd()).length, "apagado: sin imagen");
await p.evaluate(() => document.querySelector('[data-pub="1"]').click()); await p.waitForFunction(() => JSON.parse(localStorage.getItem("fake-sb-db")).imagenes_publicas.length, { timeout: 25000 }).catch(() => {});
const im = (await bd())[0]; ok(im?.usuario === ERIC && im.img.startsWith("/9j/") && im.img.length < 330000, "al activarlo, se dibuja y se guarda", im?.img.length);
if (im) fs.writeFileSync(`${S}/enlace.jpg`, Buffer.from(im.img, "base64"));
ok(/\/p\/[a-z0-9_]+$/.test(await p.evaluate(() => document.querySelector(".pb-url code").textContent)) && !(await p.evaluate(() => document.querySelector(".pb-url code").textContent)).includes("#"), "el enlace que se copia es /p/alias");
// Lo que no se ve sin cuenta no sale en la imagen: solo se dibuja lo de kiroku_publico
ok(await p.evaluate(async () => { const f = (await (await fetch("/js/imagen-perfil.js")).text()); return !/entradas|comentario|porMedia/.test(f); }), "se dibuja solo con lo del enlace público");
const dato = await p.evaluate(async () => { const m = await import("/js/imagen-perfil.js"), c = document.createElement("canvas"); await m.dibuja(c, { perfil: { alias: "nuevo", nombre: "Una cuenta con un nombre muy largo de verdad que no cabe" }, cifras: {}, favoritos: [] }); return c.toDataURL("image/jpeg", .85).split(",")[1]; });
fs.writeFileSync(`${S}/enlace-vacio.jpg`, Buffer.from(dato, "base64"));
ok(!t.errores.length, "sin errores", t.errores.join(" | ").slice(0, 300)); await t.cierra();
{ const m = await abre({ db: (() => { const d = dbBase(20); d.perfiles.find((x) => x.id === ERIC).publico = false; return d; })(), w: 390, h: 844, movil: true, ls: { "fake-sin106": "1" } }); await m.p.evaluate(() => { location.hash = "#/perfil/editar-privacidad"; }); await m.p.waitForSelector('[data-pub="1"]'); await m.p.evaluate(() => document.querySelector('[data-pub="1"]').click()); await espera(2500);
  ok(await m.p.evaluate(() => !!document.querySelector("[data-copia]")) && !m.errores.length, "sin la migración: se activa igual", m.errores.join(" | ").slice(0, 200)); await m.cierra(); }
fin();
