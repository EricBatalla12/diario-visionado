// Los logros de lo nuevo de la 1.0 (Z): «Diario de a bordo» (primera nota por
// episodio), «Eco» (primera reacción) y «Constancia» (4 semanas seguidas en el
// diario). Los apunta hitos.js; al conseguirse, aviso y se guardan en `logros`.
import { abre, dbBase, espera, ok, fin, ERIC } from "./lib.mjs";
const db = dbBase(40);
// Cuatro semanas seguidas con algo en el diario (hasta esta)
const mia = db.entradas.find((e) => e.usuario === ERIC && e.media_id);
db.visionados = [0, 1, 2, 3].map((s) => ({ id: s + 1, usuario: ERIC, media_id: mia.media_id, manga: false, desde: s, hasta: s + 1, termina: false, cuando: new Date(Date.now() - s * 7 * 864e5).toISOString() }));
const t = await abre({ db }), { p } = t;
await p.waitForSelector(".hoy"); await espera(800);
const L = () => p.evaluate(async () => { const S = await import("/js/stats.js"); return { n: S.LOGROS.length, ids: S.LOGROS.map((l) => l.id) }; });
const l = await L();
ok(l.n === 67 && ["notaep", "reacc", "constan"].every((x) => l.ids.includes(x)) && new Set(l.ids).size === l.n, "68 logros, con los tres nuevos y sin ids repetidos", JSON.stringify(l.n));
ok(await p.evaluate(async () => { const S = await import("/js/stats.js"); return S.LOGROS.every((x) => /^[a-z]{2,20}$/.test(x.id)); }), "los ids valen para la tabla de logros");
const avisos = () => p.evaluate(() => document.querySelector("#avisos").textContent);
// Primera nota por episodio y primera reacción
await p.evaluate(async () => { const H = await import("/js/hitos.js"); H.marca("notas"); }); await espera(500);
ok(/Diario de a bordo/.test(await avisos()), "primera nota por episodio: «Diario de a bordo»", await avisos());
await p.evaluate(async () => { const H = await import("/js/hitos.js"); H.marca("reacciones"); }); await espera(500);
ok(/Eco/.test(await avisos()), "primera reacción: «Eco»", await avisos());
// La racha: al entrar, una vez al día, sin abrir el Perfil
await p.evaluate(async (u) => { localStorage.removeItem(`kiroku:hitos-diario:${u}`); const D = await import("/js/diario.js"); await D.revisaRacha(u); }, ERIC); await espera(500);
ok(/Constancia/.test(await avisos()), "4 semanas seguidas en el diario: «Constancia»", await avisos());
ok(await p.evaluate((u) => JSON.parse(localStorage.getItem(`kiroku:hitos:${u}`)).racha >= 4, ERIC), "la racha queda apuntada");
// Se guardan en la base de datos (a los 25 s, como todos)
await espera(26000);
const guardados = await p.evaluate((u) => window.__fakeDb().logros.filter((x) => x.usuario === u).map((x) => x.logro), ERIC);
ok(["notaep", "reacc", "constan"].every((x) => guardados.includes(x)), "y se guardan en la tabla de logros", guardados.join());
// Escribir una nota de verdad y reaccionar de verdad los apuntan (notas.js y reacciones.js)
const src = await p.evaluate(async () => [await (await fetch("/js/notas.js")).text(), await (await fetch("/js/reacciones.js")).text()]);
ok(/escribeNota\(mediaId, ep, t\.value\); Hitos\.marca\("notas"\)/.test(src[0]) && /if \(nuevo\) Hitos\.marca\("reacciones"\)/.test(src[1]), "escribir una nota y reaccionar llaman a hitos");
ok(!t.errores.length, "sin errores", t.errores.join(" | "));
await t.cierra();
fin();
