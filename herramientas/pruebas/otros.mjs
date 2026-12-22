// «Otros operadores» en la ficha (Eric, 21-12): plegado de entrada; dentro, las
// pestañas «Amigos» (la de entrada si alguno lo tiene) y «Todos», en rejilla.
import { abre, dbBase, espera, ok, fin, ERIC, KAI, MIO } from "./lib.mjs";
const S = process.env.S || "/tmp";
const base = ({ amigo = true } = {}) => {
  const db = dbBase(40);
  const [a] = db.entradas.filter((e) => e.usuario === ERIC && e.media);
  a.estado = "visto";
  db.entradas = db.entradas.filter((e) => e.usuario === ERIC);
  const de = (u, i, nota, com = "") => ({ ...a, id: `${u.slice(0, 8)}-1111-4000-8000-${String(i).padStart(12, "0")}`, usuario: u, estado: "visto", nota, comentario: com, oculto: false });
  db.entradas.push(de(KAI, 1, 8, "Kai: me encantó."), de(MIO, 2, 6));
  db.amistades = amigo ? [{ id: crypto.randomUUID(), de: ERIC, para: KAI, creado: "2026-11-01T00:00:00Z", aceptada: "2026-11-02T00:00:00Z" }] : [];
  return { db, a };
};
const estado = (p) => p.evaluate(() => {
  const d = document.querySelector("#fi-otros details"), l = [...document.querySelectorAll("#fi-otros .fo-lista li")];
  const cols = l.length ? new Set(l.map((x) => Math.round(x.getBoundingClientRect().left))).size : 0;
  return { hay: !!d, abierto: d?.open, pest: document.querySelector("#fi-otros [data-fo-pest].on")?.dataset.foPest, nombres: l.map((x) => x.querySelector(".fo-d b").textContent),
    resumen: document.querySelector("#fi-otros summary")?.textContent.replace(/\s+/g, " ").trim(), chips: [...document.querySelectorAll("#fi-otros [data-fo-pest]")].map((b) => b.textContent.replace(/\s+/g, " ").trim()),
    vacio: document.querySelector("#fi-otros .fo-vacio")?.textContent, cols, ancho: document.documentElement.scrollWidth };
});
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const { db, a } = base();
  const t = await abre({ db, w, h, movil }), { p } = t;
  await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.abre(u); }, a.id);
  await p.waitForSelector("#fi-otros details", { timeout: 9000 }).catch(() => {});
  await espera(400);
  let v = await estado(p);
  ok(v.hay && v.abierto === false, `${w}: «Otros operadores» sale plegado`, JSON.stringify(v));
  ok(/Qué opina la gente/.test(v.resumen) && /2 lo tienen · media 7/.test(v.resumen), `${w}: plegado, se ve cuántos y la media`, v.resumen);
  ok(v.pest === "amigos" && v.nombres.join() === "Kai" && v.chips.join("|") === "Amigos 1|Todos 2", `${w}: de entrada, la pestaña Amigos (solo Kai)`, JSON.stringify(v));
  // Plegado, uno de verdad a la vista: el amigo que ha comentado
  const as = await p.evaluate(() => { const x = document.querySelector("#fi-otros .fo-asomo"); return x && { txt: x.textContent.replace(/\s+/g, " "), ve: x.getBoundingClientRect().height > 30 }; });
  ok(as?.ve && /Kai/.test(as.txt) && /me encantó/.test(as.txt) && /amigo/.test(as.txt), `${w}: plegado, se ve el comentario de Kai (amigo)`, JSON.stringify(as));
  await p.evaluate(() => document.querySelector("#fi-otros").scrollIntoView({ block: "center" })); await espera(300);
  await p.screenshot({ path: `${S}/otros-plegado-${w}.png` });
  await p.evaluate(() => document.querySelector("#fi-otros summary").click()); await espera(300);
  ok((await estado(p)).abierto === true, `${w}: al tocarlo se despliega`);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#fi-otros .fo-asoma")).display === "none"), `${w}: desplegado, el adelanto se esconde`);
  await p.evaluate(() => document.querySelector('[data-fo-pest="todos"]').click()); await espera(300);
  v = await estado(p);
  ok(v.pest === "todos" && v.nombres.length === 2 && v.nombres[0] === "Kai", `${w}: «Todos»: los dos (con comentario, primero)`, JSON.stringify(v));
  ok(movil ? v.cols === 1 : v.cols >= 2, `${w}: ${movil ? "una columna en el móvil" : "en rejilla, no en una columna"}`, String(v.cols));
  ok(v.ancho <= w, `${w}: no se sale de lado`);
  // El me gusta sigue funcionando tras cambiar de pestaña
  await p.evaluate(() => document.querySelector("#fi-otros .mg-boton")?.click()); await espera(600);
  ok(await p.evaluate((e) => window.__fakeDb().megusta.some((x) => x.usuario === e), ERIC), `${w}: el me gusta funciona después de cambiar de pestaña`);
  await p.evaluate(() => document.querySelector("#fi-otros").scrollIntoView({ block: "start" })); await espera(300);
  await p.screenshot({ path: `${S}/otros-${w}.png` });
  ok(!t.errores.length, `${w}: sin errores`, t.errores.join(" | "));
  await t.cierra();
}
// Sin amigos que lo tengan: de entrada «Todos»; «Amigos» lo dice
{
  const { db, a } = base({ amigo: false });
  const t = await abre({ db }), { p } = t;
  await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.abre(u); }, a.id);
  await p.waitForSelector("#fi-otros details", { timeout: 9000 }).catch(() => {}); await espera(400);
  let v = await estado(p);
  ok(v.pest === "todos" && v.nombres.length === 2 && v.chips[0] === "Amigos 0", "sin amigos que lo tengan: de entrada «Todos»", JSON.stringify(v));
  await p.evaluate(() => document.querySelector('[data-fo-pest="amigos"]').click()); await espera(300);
  v = await estado(p);
  ok(/Ninguno de tus amigos lo tiene/.test(v.vacio || ""), "y «Amigos» dice que ninguno lo tiene", v.vacio);
  await t.cierra();
}
// Nadie ha comentado: sale alguien con nota y «Aún nadie lo ha comentado»; nadie más lo tiene: lo dice
{
  const { db, a } = base();
  db.entradas.forEach((e) => { e.comentario = ""; });
  const t = await abre({ db }), { p } = t;
  await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.abre(u); }, a.id);
  await p.waitForSelector("#fi-otros details", { timeout: 9000 }).catch(() => {}); await espera(400);
  const txt = await p.evaluate(() => document.querySelector("#fi-otros .fo-asoma")?.textContent.replace(/\s+/g, " "));
  ok(/Kai/.test(txt || "") && /Aún nadie lo ha comentado/.test(txt || ""), "sin comentarios: uno con nota y «Aún nadie lo ha comentado»", txt);
  await t.cierra();
}
{
  const { db, a } = base();
  db.entradas = db.entradas.filter((e) => e.usuario === ERIC);
  const t = await abre({ db }), { p } = t;
  await p.waitForSelector(".hoy");
  await p.evaluate(async (u) => { const f = await import("/js/ficha.js"); f.abre(u); }, a.id);
  await p.waitForSelector("#fi-otros .fo-nadie", { timeout: 9000 }).catch(() => {});
  ok(/Aún nadie más lo tiene/.test(await p.evaluate(() => document.querySelector("#fi-otros")?.textContent || "")), "nadie más lo tiene: lo dice");
  await t.cierra();
}
fin();
