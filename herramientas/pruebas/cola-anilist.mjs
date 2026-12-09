// La cola de AniList y las sagas, con una AniList de imitación (sin red)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs"; import { join, dirname } from "node:path"; import { tmpdir } from "node:os"; import { fileURLToPath } from "node:url";
const js = join(dirname(fileURLToPath(import.meta.url)), "../../web/js"), T = mkdtempSync(join(tmpdir(), "ca-"));
writeFileSync(T + "/package.json", '{"type":"module"}'); for (const f of ["anilist", "cache"]) writeFileSync(`${T}/${f}.js`, readFileSync(`${js}/${f}.js`));
// uso.js (0.9.5) habla con Supabase: aquí solo cuenta
globalThis.__uso = { a: 0, f: 0, c: 0 }; writeFileSync(`${T}/uso.js`, "export const cuenta = (q) => { globalThis.__uso[q]++; };");
const M = new Map(); globalThis.localStorage = globalThis.sessionStorage = { getItem: (k) => M.get(k) ?? null, setItem: (k, v) => M.set(k, v), removeItem: (k) => M.delete(k), get length() { return M.size; }, key: (i) => [...M.keys()][i] };
let plan = () => ({}), vivas = 0, maxVivas = 0, hechas = [];
globalThis.fetch = async (u, o) => { const q = JSON.parse(o.body); vivas++; maxVivas = Math.max(maxVivas, vivas); const p = plan(q) || {}; await new Promise((r, ko) => { const t = setTimeout(r, p.ms ?? 50); o.signal?.addEventListener("abort", () => { clearTimeout(t); ko(new DOMException("x", "AbortError")); }); }).finally(() => vivas--); hechas.push(q.variables.k); if (p.red) throw new TypeError("Failed to fetch"); return { status: p.status || 200, headers: { get: (h) => p.h?.[h] ?? null }, json: async () => p.json || { data: { ok: q.variables.k, Page: { media: [] } } } }; };
const A = await import(T + "/anilist.js"); const espera = (ms) => new Promise((r) => setTimeout(r, ms)); let mal = 0; const ok = (c, t, x = "") => { if (!c) mal++; console.log(c ? "  ✓" : "  ✗ FALLA", t, x); };
let t = Date.now(); plan = (q) => ({ ms: q.variables.k === "lenta" ? 1500 : 50 });
const f = A.gql("q", { k: "lenta" }, { fondo: true }); await espera(20); t = Date.now(); await A.gql("q", { k: "u" }); ok(Date.now() - t < 200, "lo tuyo no espera a una petición de fondo lenta", Date.now() - t + " ms");
t = Date.now(); await Promise.all([1, 2, 3, 4].map((k) => A.gql("q", { k }))); ok(Date.now() - t < 260 && maxVivas <= 3, "cuatro tuyas de dos en dos y sin esperas", Date.now() - t + " ms"); await f;
t = Date.now(); await Promise.all([1, 2].map((k) => A.gql("q", { k }, { fondo: true }))); ok(Date.now() - t > 650, "lo de fondo va espaciado", Date.now() - t + " ms");
// Reserva: quedan 6 → lo de fondo espera al minuto; lo tuyo sigue
plan = () => ({ h: { "X-RateLimit-Remaining": "6", "X-RateLimit-Reset": String(Math.floor(Date.now() / 1000) + 2) } }); await A.gql("q", { k: "a" }); hechas = []; t = Date.now(); const ff = A.gql("q", { k: "fondo" }, { fondo: true }); await A.gql("q", { k: "tuya" }); ok(Date.now() - t < 900 && hechas[0] === "tuya", "con poco cupo, lo tuyo pasa", Date.now() - t + " ms"); plan = () => ({ h: { "X-RateLimit-Remaining": "28" } }); await ff; ok(Date.now() - t > 1000, "y lo de fondo espera a que se renueve", Date.now() - t + " ms");
// 429 con Retry-After y luego bien
let n = 0; plan = () => (n++ === 0 ? { status: 429, h: { "Retry-After": "1" } } : {}); t = Date.now(); const r = await A.gql("q", { k: "tras429" }); ok(r.ok === "tras429" && Date.now() - t >= 1000 && n === 2, "un 429 se reintenta", Date.now() - t + " ms");
ok(__uso.f === 1 && __uso.a >= 12, "uso: cuenta las peticiones y el 429 como fallo", JSON.stringify(__uso));
// Error de datos y respuesta que no es JSON
plan = () => ({ json: { errors: [{ message: "User not found" }] } }); ok(await A.gql("q", {}).catch((e) => e.message) === "User not found", "los errores llegan");
// Abortar: en camino y en cola
plan = () => ({ ms: 400 }); const c = new AbortController(); const ps = [1, 2, 3].map((k) => A.gql("q", { k }, { signal: c.signal }).catch((e) => e.name)); setTimeout(() => c.abort(), 50); ok((await Promise.all(ps)).every((x) => x === "AbortError"), "abortar, en camino y en cola"); plan = () => ({}); ok((await A.gql("q", { k: "sigue" })).ok === "sigue", "y la cola sigue viva");
// Sagas: cadena de 9, desde la primera y desde el medio, sin perder ninguna
const ids = [...Array(9)].map((_, i) => 500 + i), n0 = (i, prof) => { const id = 500 + i; const ed = []; if (i > 0) ed.push(["PREQUEL", i - 1]); if (i < 8) ed.push(["SEQUEL", i + 1]); return { id, type: "ANIME", format: "TV", status: "FINISHED", startDate: { year: 2000 + i }, title: { romaji: "T" + i }, relations: { edges: prof < 0 ? [] : ed.map(([relationType, k]) => ({ relationType, node: prof === 0 ? { id: 500 + k, type: "ANIME", format: "TV" } : n0(k, prof - 1) })) } }; };
let viajes = 0; plan = (q) => { viajes++; const anid = (q.query.match(/relations/g) || []).length - 1; return { json: { data: { Page: { media: (q.variables.ids || []).filter((id) => ids.includes(id)).map((id) => n0(id - 500, anid)) } } } }; };
let av = []; let s = await A.sagas([500], { alAvanzar: (l) => av.push(l.length) }); ok(s.get(500).cadena.map((x) => x.id).join() === ids.join(), "cadena de 9 entera", `${viajes} viajes, avances ${av}`); ok(viajes <= 5, "en 5 viajes como mucho"); viajes = 0; s = await A.sagas([504]); ok(viajes === 0 && s.get(504).n === 5, "otra de la misma saga, sin pedir nada");
M.clear(); viajes = 0; ok((await A.sagas([999])).get(999) === undefined && viajes === 1, "un id que AniList no da");
console.log(mal ? mal + " FALLOS" : "Todo bien"); process.exit(mal ? 1 : 0);
