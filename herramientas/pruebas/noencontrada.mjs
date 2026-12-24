// 24-12: la 404 propia del Worker: página para quien navega, texto para lo demás.
import { ok, fin, abre } from "./lib.mjs";
const W = (await import("../../worker/index.js")).default, S = process.env.S || "/tmp";
const pide = (r, h = {}, method = "GET") => W.fetch(new Request("https://x.dev" + r, { headers: h, method }), {}, {});
const r = await pide("/lo-que-sea", { accept: "text/html" }), t = await r.text();
ok(r.status === 404 && /Aquí no hay nada/.test(t) && /href="\/"/.test(t), "navegando: 404 con la página y el botón de volver");
const a = await pide("/api/nada", { accept: "text/html" }); ok(a.status === 404 && (await a.text()) === "No encontrado", "en /api/, solo texto");
const b = await pide("/x.png", { accept: "image/*" }); ok(b.status === 404 && (await b.text()) === "No encontrado", "una imagen que falta, solo texto");
for (const w of [1200, 320]) { const v = await abre({ w, h: 640 }); await v.p.setContent(t); ok(await v.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: cabe`); await v.p.screenshot({ path: `${S}/404-${w}.png` }); await v.cierra(); }
fin();
