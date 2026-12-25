// El Worker de /api/kofi (worker/index.js) con Supabase de imitación.
import { ok, fin, abre, dbBase, espera } from "./lib.mjs";
const S = process.env.S || "/tmp";
const W = await import("../../worker/index.js");
const pedidas = [];
const sb = (respuesta) => async (url, op) => { pedidas.push({ url, op, cuerpo: JSON.parse(op.body) }); return respuesta(); };
const bien = sb(() => new Response('"ok"', { status: 200 }));
const AVISO = { verification_token: "tok-1", message_id: "m1", timestamp: "2026-12-13T10:00:00Z", type: "Donation", is_public: true, from_name: "Ana", message: "¡Ánimo!", amount: "3.00", url: "https://ko-fi.com/Home/CoffeeShop?txid=x", email: "ana@example.com", currency: "EUR", kofi_transaction_id: "tx-1", shipping: { full_name: "Ana" } };
const form = (o) => new Request("https://k/api/kofi", { method: "POST", body: new URLSearchParams({ data: JSON.stringify(o) }) });

let r = await W.kofi(form(AVISO), bien);
ok(r.status === 200, "formulario con «data»: 200", r.status);
const c = pedidas.at(-1);
ok(c.url.endsWith("/rest/v1/rpc/kiroku_kofi") && c.op.headers.apikey.startsWith("sb_publishable_"), "llama a kiroku_kofi con la clave pública");
ok(c.cuerpo.p_token === "tok-1" && c.cuerpo.p_datos.amount === "3.00" && c.cuerpo.p_datos.kofi_transaction_id === "tx-1", "pasa token, cantidad e id");
ok(!["from_name", "email", "message", "shipping", "url", "verification_token"].some((k) => k in c.cuerpo.p_datos), "sin nombre, correo, mensaje ni token en los datos", Object.keys(c.cuerpo.p_datos).join());
await W.kofi(form({ ...AVISO, type: "Tip" }), bien);
ok(pedidas.at(-1).cuerpo.p_datos.type === "Donation", "«Tip» (como dice Ko-fi) se apunta como propina");
await W.kofi(form({ ...AVISO, type: "Shop Order" }), bien);
ok(pedidas.at(-1).cuerpo.p_datos.type === "Shop Order", "una venta de la tienda se queda como venta");
r = await W.kofi(new Request("https://k/api/kofi", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(AVISO) }), bien);
ok(r.status === 200, "también como JSON a secas");
ok((await W.kofi(new Request("https://k/api/kofi"), bien)).status === 405, "GET: 405");
ok((await W.kofi(new Request("https://k/api/kofi", { method: "POST", body: new URLSearchParams({ data: "{roto" }) }), bien)).status === 400, "JSON roto: 400");
ok((await W.kofi(form(AVISO), sb(() => new Response(JSON.stringify({ message: "kiroku_kofi: token" }), { status: 400 })))).status === 403, "token malo: 403");
ok((await W.kofi(form(AVISO), sb(() => new Response(JSON.stringify({ message: "kiroku_kofi: cantidad" }), { status: 400 })))).status === 400, "aviso no válido: 400");
ok((await W.kofi(form(AVISO), sb(() => new Response("x", { status: 500 })))).status === 502, "Supabase falla: 502 (Ko-fi reintenta)");
ok((await W.kofi(form(AVISO), async () => { throw new Error("red"); })).status === 502, "Supabase no responde: 502");
ok((await W.default.fetch(new Request("https://k/otra"))).status === 404, "otra dirección: 404");

// La página Apoyar lee el total (kiroku_apoyo): lo que pase de la primera meta va a la segunda
const cifras = (p) => p.evaluate(() => [...document.querySelectorAll(".ap-meta .ap-cifra")].filter((e) => e.checkVisibility()).map((e) => e.textContent.replace(/\s+/g, " ").trim()));
for (const [w, movil] of [[1400, false], [390, true]]) {
  const db = dbBase(20); db.apoyo = [{ id: "a", cantidad: 9, moneda: "EUR", tipo: "Donation" }, { id: "b", cantidad: 3, moneda: "EUR", tipo: "Subscription" }, { id: "c", cantidad: 50, moneda: "EUR", tipo: "Shop Order" }, { id: "d", cantidad: 7, moneda: "USD", tipo: "Donation" }];
  const t = await abre({ db, w, h: 900, movil }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/apoyar"; }); await p.waitForSelector(".ap-meta"); await espera(800);
  const c = await cifras(p);
  ok(/^10 € de 10 €.*Conseguido/.test(c[0]) && /^2 € de 25 € ?8 %/.test(c[1]), `${w}: 12 € (solo propinas y cuotas en euros): 10 llenan la primera meta y 2 van a la segunda`, c.join(" | "));
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('[data-meta="1"] .ap-barra > span')).getPropertyValue("--p").trim() === "100%"), "la barra llena");
  ok(await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return r(".ap-corre").top >= r('[data-meta="1"] .ap-det').bottom; }), "la mascota no pisa el texto");
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= w && !t.errores.length, "sin desbordes ni errores", t.errores.join(" | "));
  await p.evaluate(() => { document.querySelector(".ap-meta").scrollIntoView({ block: "center" }); document.querySelector("#avisos")?.replaceChildren(); }); await espera(300);
  await p.screenshot({ path: `${S}/apoyar-${w}.png` });
  await t.cierra();
}
{ const t = await abre({ db: dbBase(20), w: 1400, h: 900, ls: { "fake-sinapoyo": "1" } }), { p } = t;
  await p.waitForSelector(".hoy"); await p.evaluate(() => { location.hash = "#/apoyar"; }); await p.waitForSelector(".ap-meta"); await espera(800);
  const c = await cifras(p);
  ok(/^1 € de 10 €/.test(c[0]) && c[1] === "Hacen falta 25 €" && !t.errores.length, "sin la migración, lo de config.js (1 €)", c.join(" | ") + t.errores.join(" | "));
  await t.cierra(); }
fin();
