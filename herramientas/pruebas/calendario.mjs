// 1.0 (E): el calendario en el móvil. El Worker (/api/cal/<token>.ics) con Supabase
// y AniList de imitación; y en la web, Editar perfil → Cuenta → «Calendario en tu
// móvil»: crear (el enlace sale una vez), cambiar (el de antes deja de valer) y
// quitar. De punta a punta: el token que da la web, por el Worker, da un .ics con
// lo de Viendo. Las reglas de la base de datos, en pg_calendario.sql.
import { ok, fin, abre, dbBase, espera, ERIC } from "./lib.mjs";
const S = process.env.S || "/tmp";
const W = await import("../../worker/index.js");
const TOK = "a".repeat(64), ahora = Math.floor(Date.now() / 1000);
const peticion = (ruta, op) => new Request("https://kiroku.test" + ruta, op);
const jsonR = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
// AniList de imitación: los ids que pide, con dos episodios por salir cada uno
let alPedidas = [];
const anilist = (body) => { const { variables } = JSON.parse(body); alPedidas.push(variables.ids);
  return jsonR({ data: { Page: { media: variables.ids.map((id, i) => ({ id, episodes: 12, duration: 24, airingSchedule: { nodes: [{ episode: 5, airingAt: ahora + 3600 * (i + 2) }, { episode: 6, airingAt: ahora + 3600 * (i + 2) + 7 * 86400 }] } })) } } }); };
const pide = (filas, { sb = null, al = null } = {}) => async (url, op) => {
  if (url.includes("/rpc/kiroku_ics")) return sb ? sb(op) : jsonR(filas);
  if (url.includes("graphql.anilist.co")) return al ? al(op) : anilist(op.body);
  throw new Error("dirección inesperada " + url);
};

// ── El Worker ──
let r = await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide([{ media_id: 2, titulo: "Mi Frieren" }, { media_id: 1, titulo: "Uno, con coma; y punto y coma" }]));
let t = await r.text();
ok(r.status === 200 && /^text\/calendar/.test(r.headers.get("content-type")), "con un token bueno: 200 y text/calendar", r.status);
ok(t.startsWith("BEGIN:VCALENDAR\r\n") && t.endsWith("END:VCALENDAR\r\n") && (t.match(/BEGIN:VEVENT/g) || []).length === 4, "un .ics con 4 episodios (2 títulos × 2)", (t.match(/BEGIN:VEVENT/g) || []).length);
ok(/SUMMARY:Mi Frieren · Ep\. 5\/12/.test(t) && /SUMMARY:Uno\\, con coma\\; y punto y coma · Ep\. 5\/12/.test(t), "con tu título, el episodio y el total (y comas escapadas)");
const inicios = [...t.matchAll(/DTSTART:(\d{8}T\d{6}Z)/g)].map((m) => m[1]);
ok(inicios.join() === [...inicios].sort().join(), "ordenados por fecha");
ok(/DTEND:/.test(t) && /BEGIN:VALARM[\s\S]*TRIGGER:PT0S/.test(t), "con fin y aviso al salir");
ok(t.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75), "ninguna línea pasa de 75 octetos");
ok(/^private, max-age=3600/.test(r.headers.get("cache-control")), "se guarda una hora (privado)", r.headers.get("cache-control"));
ok(/URL:https:\/\/kiroku\.test\/#\/hoy/.test(t), "con el enlace a KIROKU");
alPedidas = [];
r = await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide(Array.from({ length: 70 }, (_, i) => ({ media_id: i + 1, titulo: "T" + i }))));
ok(r.status === 200 && alPedidas.length === 2 && alPedidas[0].length === 50 && alPedidas[1].length === 20, "con 70 en Viendo, dos consultas a AniList (50 + 20)", JSON.stringify(alPedidas.map((x) => x.length)));
r = await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide([]));
t = await r.text();
ok(r.status === 200 && !/BEGIN:VEVENT/.test(t) && /END:VCALENDAR/.test(t), "sin nada en Viendo: un calendario vacío (y sin ir a AniList)");
ok((await W.calendario(peticion("/api/cal/corto.ics"), pide([]))).status === 404, "un token con otra forma: 404");
ok((await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide([], { sb: () => jsonR({ message: "kiroku_ics: token" }, 400) }))).status === 404, "un token que ya no vale: 404");
ok((await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide([], { sb: () => new Response("x", { status: 500 }) }))).status === 502, "Supabase falla: 502");
r = await W.calendario(peticion(`/api/cal/${TOK}.ics`), pide([{ media_id: 1, titulo: "x" }], { al: () => new Response("", { status: 429 }) }));
ok(r.status === 503 && r.headers.get("retry-after"), "AniList saturado: 503 con Retry-After");
ok((await W.calendario(peticion(`/api/cal/${TOK}.ics`, { method: "POST" }), pide([]))).status === 405, "POST: 405");
r = await W.default.fetch(peticion(`/api/cal/${"b".repeat(64)}.ics`));
ok(r.status === 404 || r.status === 502, "por la puerta de entrada del Worker, va al calendario", r.status);

// ── La web ──
for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const db = dbBase(30);
  const mias = db.entradas.filter((x) => x.usuario === ERIC);
  Object.assign(mias[0], { estado: "viendo", progreso: 3 }); Object.assign(mias[1], { estado: "viendo", progreso: 1, tipo: "manga" });
  const tt = await abre({ db, w, h, movil }), { p } = tt;
  p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/perfil/editar-cuenta"; }); await p.waitForSelector("#ajustes-calendario [data-cal-crea]", { timeout: 8000 });
  ok(await p.evaluate(() => Boolean(document.querySelector("#ajustes-cuenta")) && /Calendario en tu móvil/.test(document.querySelector("#ajustes-calendario").textContent)), `${w}: en Cuenta, «Calendario en tu móvil», debajo de con qué entras`);
  await p.evaluate(() => document.querySelector("#ajustes-calendario [data-cal-crea]").click()); await p.waitForSelector("[data-cal-nuevo]", { timeout: 5000 });
  const n = await p.evaluate(() => ({ url: document.querySelector("[data-cal-url]").value, g: document.querySelector("[data-cal-google]").href, wc: document.querySelector("[data-cal-webcal]").getAttribute("href"),
    est: document.querySelector("[data-cal-estado]")?.textContent, ancho: document.documentElement.scrollWidth }));
  const tok = n.url.match(/\/api\/cal\/([0-9a-f]{64})\.ics$/)?.[1];
  ok(tok && n.url.startsWith("http://localhost"), `${w}: crea el enlace /api/cal/<64 letras>.ics`, n.url);
  ok(n.wc === n.url.replace(/^http:/, "webcal:") && n.g.startsWith("https://calendar.google.com/calendar/r?cid=webcal%3A"), `${w}: con «Google Calendar» y «iPhone, Mac u Outlook» (webcal:)`, n.g.slice(0, 70));
  ok(/Tienes un enlace desde el/.test(n.est || "") && /aún no lo ha pedido/.test(n.est), `${w}: y dice desde cuándo`, n.est);
  ok(n.ancho <= w, `${w}: no desborda`, n.ancho);
  await p.evaluate(() => document.querySelector("#ajustes-calendario").scrollIntoView({ block: "start" })); await espera(200);
  await p.screenshot({ path: `${S}/calendario-${w}.png` });
  const huella = (await p.evaluate(() => window.__fakeDb().calendarios))[0]?.token_sha;
  ok(huella && huella !== tok && /^[0-9a-f]{64}$/.test(huella), `${w}: en la base, la huella (no el token)`);

  // De punta a punta: el Worker con este token y la base de la página
  const deLaPagina = async (op) => { const { p_token } = JSON.parse(op.body);
    const x = await p.evaluate(async (t) => { const { sb } = await import("/js/nube.js"); return await sb.rpc("kiroku_ics", { p_token: t }); }, p_token);
    return x.error ? jsonR({ message: x.error.message }, 400) : jsonR(x.data); };
  alPedidas = [];
  r = await W.calendario(peticion(`/api/cal/${tok}.ics`), pide(null, { sb: deLaPagina }));
  t = await r.text();
  ok(r.status === 200 && alPedidas[0]?.join() === String(mias[0].media_id) && t.includes(`SUMMARY:${mias[0].titulo.replace(/([,;])/g, "\\$1")}`.slice(0, 60)), `${w}: el Worker con ese enlace da lo de Viendo (sin el manga)`, JSON.stringify(alPedidas));
  await p.evaluate(() => { location.hash = "#/perfil"; }); await espera(400);
  await p.evaluate(() => { location.hash = "#/perfil/editar-cuenta"; }); await p.waitForSelector("[data-cal-estado]", { timeout: 8000 });
  const vuelta = await p.evaluate(() => ({ url: Boolean(document.querySelector("[data-cal-url]")), est: document.querySelector("[data-cal-estado]").textContent }));
  ok(!vuelta.url && /pidió por última vez/.test(vuelta.est), `${w}: al volver, el enlace ya no se enseña, y dice que tu calendario lo pidió`, JSON.stringify(vuelta));

  // Cambiarlo: el de antes deja de valer
  await p.evaluate(() => document.querySelector("[data-cal-cambia]").click()); await p.waitForSelector("[data-cal-nuevo]", { timeout: 5000 });
  const tok2 = (await p.evaluate(() => document.querySelector("[data-cal-url]").value)).match(/([0-9a-f]{64})\.ics$/)?.[1];
  ok(tok2 && tok2 !== tok, `${w}: «Cambiar el enlace» da otro`);
  ok((await W.calendario(peticion(`/api/cal/${tok}.ics`), pide(null, { sb: deLaPagina }))).status === 404, `${w}: y el de antes da 404`);
  ok((await W.calendario(peticion(`/api/cal/${tok2}.ics`), pide(null, { sb: deLaPagina }))).status === 200, `${w}: el nuevo, 200`);
  // Quitarlo
  await p.evaluate(() => document.querySelector("[data-cal-quita]").click()); await p.waitForSelector("[data-cal-crea]", { timeout: 5000 });
  ok((await W.calendario(peticion(`/api/cal/${tok2}.ics`), pide(null, { sb: deLaPagina }))).status === 404, `${w}: «Quitarlo» lo invalida y vuelve «Crear mi enlace»`);
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}

// Sin la migración: no sale, y Cuenta sí
{
  const tt = await abre({ ls: { "fake-sincalendario": "1" } }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/perfil/editar-cuenta"; }); await p.waitForSelector("#ajustes-cuenta .cu-lista", { timeout: 8000 }); await espera(500);
  ok(await p.evaluate(() => document.querySelector("#ajustes-calendario")?.hidden === true), "sin la migración, el calendario no sale (y Cuenta sí)");
  ok(!tt.errores.length, "sin la migración, sin errores", tt.errores.join("|"));
  await tt.cierra();
}
fin();
