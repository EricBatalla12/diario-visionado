// Arnés de pruebas: sirve una carpeta, abre Chrome sin cabeza con la página de
// pruebas y contesta por AniList (sin gastar cupo).
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";
const RAIZ = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
// En el PC, el puppeteer y el Chrome que trae HyperFrames; en GitHub Actions
// (.github/workflows/pruebas.yml), los que dicen KIROKU_PUPPETEER y KIROKU_CHROME.
function modulos() {
  if (process.env.KIROKU_PUPPETEER) return process.env.KIROKU_PUPPETEER;
  const npx = join(process.env.HOME, ".npm/_npx");
  return join(npx, readdirSync(npx).find((d) => existsSync(join(npx, d, "node_modules/puppeteer-core"))), "node_modules");
}
const puppeteer = createRequire(modulos() + "/")("puppeteer-core");
const CHROME = process.env.KIROKU_CHROME || join(process.env.HOME, ".cache/hyperframes/chrome/chrome-headless-shell/linux-158.0.8127.36/chrome-headless-shell-linux64/chrome-headless-shell");
export const WEB = join(RAIZ, "web");
const PARCHE = readFileSync(join(WEB, "js/parches.js"), "utf8").match(/id: "([^"]+)"/)[1];   // el último, para que no salte el aviso
export { puppeteer, CHROME };   // para las pruebas que no usan la página de pruebas (visita.mjs)
export const ERIC = "11111111-1111-4111-8111-111111111111", KAI = "22222222-2222-4222-8222-222222222222", MIO = "33333333-3333-4333-8333-333333333333";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export function sirve(dir, puerto = 0) {
  return new Promise((ok) => {
    let alPedir = null;
    const s = createServer((q, r) => {
      alPedir?.(q.url.split("?")[0]);
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      try { const d = readFileSync(join(dir, p)); const gz = /\.(js|css|html|json)$/.test(p); r.writeHead(200, { "Content-Type": MIME[extname(p)] || "application/octet-stream", "Cache-Control": "no-store", ...(gz ? { "Content-Encoding": "gzip" } : {}) }); r.end(gz ? gzipSync(d) : d); }
      catch { r.writeHead(404); r.end(); }
    });
    s.listen(puerto, "127.0.0.1", () => ok({ url: `http://localhost:${s.address().port}`, cierra: () => s.close(), alPedir: (f) => { alPedir = f; } }));
  });
}
export const semilla = JSON.parse(readFileSync(join(WEB, "_prueba/semilla.json"), "utf8"));
export function perfil(id, alias, nombre, mas = {}) { return { id, alias, nombre, avatar_url: null, privado: false, recibe_recos: "todos", recos_max: 3, creado: "2026-11-21T10:00:00Z", ...mas }; }
export function entradas(usuario, n = semilla.length, mod = (e) => e) {
  return Array.from({ length: n }, (_, i) => {
    const s = semilla[i % semilla.length], vez = Math.floor(i / semilla.length);
    const mediaId = s.mediaId ? s.mediaId + vez * 1000000 : null;
    const media = s.media ? { ...s.media, id: mediaId, saga: null, endDate: null } : null;
    const uuid = `${usuario.slice(0, 8)}-0000-4000-8000-${String(i).padStart(12, "0")}`;
    return mod({ id: uuid, usuario, media_id: mediaId, media, titulo: vez ? `${s.titulo} ${vez + 1}` : s.titulo, tipo: s.tipo, estado: s.estado, nota: s.nota, comentario: s.comentario,
      progreso: s.progreso, anio: vez ? 2005 + (vez % 20) : s.anio, mes: s.mes, generos: s.generos, recomendado_por: null, creado: new Date(1.7e12 + i * 6e7).toISOString(), editado: new Date(1.79e12 + i * 6e7).toISOString() }, i);
  });
}
export const dbBase = (n, mod) => ({ perfiles: [perfil(ERIC, "eric", "Eric"), perfil(KAI, "kai", "Kai"), perfil(MIO, "mio", "Mio")], entradas: [...entradas(ERIC, n, mod), ...entradas(KAI, 60, (e, i) => ({ ...e, nota: e.nota == null ? null : Math.max(0, Math.min(10, e.nota + ((i % 5) - 2))) }))], cartas: [], gacha: [], permisos: [], permisos_reco: [], recomendaciones: [] });
const PIX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export async function abre({ dir = WEB, db = dbBase(), ses = ERIC, w = 1280, h = 900, anilist = null, ruta = "/_prueba/index.html", ls = {}, movil = false, real = false, imagenes = false, otras = null, fecha = null, votoAviso = false } = {}) {
  const srv = await sirve(dir);
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: mkdtempSync(join(tmpdir(), "kt-")), args: ["--no-sandbox", "--hide-scrollbars", "--enable-precise-memory-info"] });
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h, isMobile: movil, hasTouch: movil, deviceScaleFactor: 1 });
  const errores = [], pet = [];
  p.on("pageerror", (e) => errores.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errores.push("console: " + m.text()); });
  await p.setRequestInterception(true);
  p.on("request", async (r) => {
    const u = r.url();
    pet.push(u);
    try {
      if (u.startsWith(srv.url) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
      if (real) return r.continue();
      if (/graphql\.anilist/.test(u)) {
        if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" } });
        const q = JSON.parse(r.postData() || "{}");
        const d = (anilist && await anilist(q)) || {};
        const cuerpo = d.__errors ? { errors: d.__errors, data: null } : { data: { Page: { media: [], airingSchedules: [], pageInfo: { hasNextPage: false } }, Media: null, ...d } };
        return r.respond({ status: d.__status || 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(cuerpo) });
      }
      if (r.resourceType() === "image" && imagenes && /^https:\/\/s\d\.anilist\.co\//.test(u)) return r.continue();   // portadas de verdad, para las capturas
      if (r.resourceType() === "image") return r.respond({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: PIX });
      // `otras(r)`: la prueba contesta lo que quiera de fuera (p. ej. los reproductores de edit.mjs)
      const h = otras && await otras(r);
      if (h) return r.respond(h);
      return r.abort();
    } catch {}
  });
  // `fecha` (p. ej. "2026-12-20T12:00:00+01:00"): finge ese momento con un Date de imitación, en cada carga
  if (fecha) await p.evaluateOnNewDocument((f) => { const D = Date, delta = D.parse(f) - D.now(); window.Date = class extends D { constructor(...x) { if (x.length) super(...x); else super(D.now() + delta); } static now() { return D.now() + delta; } }; }, fecha);
  // 22-12: las confirmaciones son ahora una ventana propia (`pregunta` en ui.js), no
  // el confirm() del navegador. Una prueba que acepta los diálogos (p.on("dialog"))
  // acepta también esas: se pulsa «sí» en cuanto salen.
  await p.evaluateOnNewDocument(() => {
    new MutationObserver(() => {
      if (sessionStorage.getItem("prueba:acepta") !== "1") return;
      setTimeout(() => document.querySelector("dialog.pregunta[open] [data-si]")?.click(), 0);
    }).observe(document, { childList: true, subtree: true });
  });
  const on0 = p.on.bind(p);
  p.on = (ev, fn) => {
    if (ev === "dialog") {
      p.evaluateOnNewDocument(() => sessionStorage.setItem("prueba:acepta", "1")).catch(() => {});
      p.evaluate(() => sessionStorage.setItem("prueba:acepta", "1")).catch(() => {});
    }
    return on0(ev, fn);
  };
  await p.evaluateOnNewDocument((db, ses, ls, parche, votoAviso) => {
    if (sessionStorage.getItem("__listo")) return;
    sessionStorage.setItem("__listo", "1"); sessionStorage.setItem("kiroku:arrancado", "1");
    localStorage.setItem("fake-sb-db", JSON.stringify(db));
    if (ses) localStorage.setItem("fake-sb-sesion", JSON.stringify({ user: { id: ses, user_metadata: { full_name: "Eric" } }, access_token: "falso" }));
    localStorage.setItem("kiroku:tutorial", "1"); localStorage.setItem("kiroku:parche-visto", parche);
    // 1.0 (M): sin el regalo de la beta, que saca la presentación y suma 10 tickets (presentacion.mjs lo pone a "0")
    localStorage.setItem("fake-sinobsequios", "1");
    // 1.0 (AB): la ventana de la votación (una al día mientras está abierta) tapa la pantalla: dada por vista hoy,
    // salvo `votoAviso: true` (votacion.mjs)
    if (!votoAviso) { const d = new Date(), dia = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }), m = +dia.slice(5, 7);
      localStorage.setItem(`kiroku:voto-aviso:${["WINTER", "SPRING", "SUMMER", "FALL"][Math.floor((m - 1) / 3)]}-${dia.slice(0, 4)}:${dia}`, "1"); }
    // Las normas de la 0.9.4 y el aviso del ranking de la 0.9.9 (una vez por cuenta): vistos, salvo que la prueba diga otra cosa en `ls`
    for (const id of [ses, "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"]) if (id) { localStorage.setItem("kiroku:normas:" + id, "1"); localStorage.setItem("kiroku:ranking-aviso:" + id, "1"); }
    localStorage.setItem("kiroku:sinc:" + ses, String(Date.now())); localStorage.setItem("kiroku:sinc-emision:" + ses, String(Date.now()));
    for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
  }, db, ses, ls, PARCHE, votoAviso);
  await p.goto(srv.url + ruta, { waitUntil: "load" });
  return { b, p, errores, pet, srv, async cierra() { await b.close(); srv.cierra(); } };
}
let malas = 0;
export const ok = (c, t, extra = "") => { if (!c) malas++; console.log(`${c ? "  ✓" : "  ✗ FALLA"} ${t}${extra !== "" ? " — " + extra : ""}`); };
export const fin = () => { console.log(malas ? `\n${malas} FALLOS` : "\nTodo bien"); process.exitCode = malas ? 1 : 0; };
