// Worker de KIROKU en Cloudflare. La web es estática (web/, la sirve
// Cloudflare sin pasar por aquí): este código solo corre con las direcciones
// que no son un archivo de la web: /api/kofi y /api/tiktok.
//
// /api/kofi (13-12, Eric: «automatiza» lo recaudado de Apoyar): Ko-fi avisa
// de cada pago con un POST (webhook). Se pasa tal cual a kiroku_kofi de
// Supabase, que comprueba el «Verification Token» de Ko-fi (guarda su huella,
// no el token) y apunta el pago una sola vez. Aquí no hay ningún secreto: la
// clave de Supabase es la pública de la web.
//
// Ko-fi espera un 200; si no, reintenta con el mismo message_id. Un token
// malo da 403 (reintentarlo no sirve de nada, pero tampoco hace daño).
import { noEncontrada } from "./no-encontrada.js";
import { esPerfil, perfil } from "./perfil.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../web/js/config.js";

// Lo que se pasa a Supabase: lo justo para apuntar el pago. Ni nombre, ni
// correo, ni mensaje, ni dirección de envío.
const CAMPOS = ["kofi_transaction_id", "message_id", "amount", "currency", "type", "timestamp"];

async function leeAviso(req) {
  const tipo = req.headers.get("content-type") || "";
  // Ko-fi lo manda como formulario, con el JSON en el campo «data»; por si
  // algún día lo manda como JSON a secas, también vale
  if (tipo.includes("application/json")) return await req.json();
  const form = await req.formData();
  return JSON.parse(String(form.get("data") || ""));
}

export async function kofi(req, fetchSb = fetch) {
  if (req.method !== "POST") return new Response("Solo POST", { status: 405, headers: { allow: "POST" } });
  if (+(req.headers.get("content-length") || 0) > 20000) return new Response("Demasiado grande", { status: 413 });
  let aviso;
  try { aviso = await leeAviso(req); } catch { return new Response("No entiendo el aviso", { status: 400 }); }
  if (!aviso || typeof aviso !== "object") return new Response("No entiendo el aviso", { status: 400 });
  const datos = Object.fromEntries(CAMPOS.filter((k) => aviso[k] != null).map((k) => [k, String(aviso[k]).slice(0, 200)]));
  // Ko-fi dice que las propinas llegan como «Tip», pero su propio ejemplo
  // (13-12) trae «Donation»: las dos son propinas, y la base de datos suma
  // «Donation» y «Subscription»
  if (datos.type === "Tip") datos.type = "Donation";
  let r;
  try {
    r = await fetchSb(`${SUPABASE_URL}/rest/v1/rpc/kiroku_kofi`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "content-type": "application/json" },
      body: JSON.stringify({ p_token: String(aviso.verification_token || ""), p_datos: datos }),
    });
  } catch { return new Response("El servidor no responde", { status: 502 }); }
  if (r.ok) return new Response("ok");
  const texto = await r.text().catch(() => "");
  if (/kiroku_kofi: token/.test(texto)) return new Response("Token incorrecto", { status: 403 });
  if (/kiroku_kofi: /.test(texto)) return new Response("Aviso no válido", { status: 400 });
  return new Response("El servidor falló", { status: 502 });
}

// /api/tiktok?u=<enlace corto> (13-12, el edit de la Eclipse): los enlaces de
// «Compartir» de TikTok son cortos (vm.tiktok.com/ZM…/) y solo dicen a qué
// vídeo llevan al seguirlos, cosa que el navegador no puede (TikTok no da
// CORS). Aquí se siguen, sin salir de tiktok.com, y se devuelve el id del
// vídeo. Solo enlaces cortos de TikTok y solo desde la propia web: no es un
// proxy para cualquier dirección.
const CORTO = /^https:\/\/(?:(?:vm|vt)\.tiktok\.com\/|(?:www\.|m\.)?tiktok\.com\/t\/)[A-Za-z0-9]{4,24}\/?$/;
const LARGO = /^https:\/\/(?:www\.|m\.)?tiktok\.com\/@[\w.-]*\/video\/(\d{8,25})(?:[/?#]|$)/;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": status === 200 ? "public, max-age=86400" : "no-store" } });
export async function tiktok(req, pide = fetch) {
  if (req.method !== "GET") return json({ error: "Solo GET" }, 405);
  const sitio = req.headers.get("sec-fetch-site");
  if (sitio && sitio !== "same-origin") return json({ error: "Solo desde KIROKU" }, 403);
  let u = String(new URL(req.url).searchParams.get("u") || "").trim().replace(/^http:/, "https:").replace(/[?#].*$/, "");
  if (!CORTO.test(u)) return json({ error: "No es un enlace corto de TikTok" }, 400);
  for (let i = 0; i < 4; i++) {
    let r;
    try { r = await pide(u, { method: "GET", redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (compatible; KIROKU)" } }); } catch { return json({ error: "TikTok no responde" }, 502); }
    const sig = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!sig) break;
    try { u = new URL(sig, u).href; } catch { break; }
    const id = u.match(LARGO)?.[1];
    if (id) return json({ id });
    if (!/^https:\/\/([\w-]+\.)*tiktok\.com\//.test(u)) break;
  }
  return json({ error: "Ese enlace no lleva a un vídeo" }, 404);
}

// /api/cal/<token>.ics (1.0, E): el calendario para suscribirse desde Google
// Calendar o el iPhone. Con el token, Supabase (kiroku_ics, con la clave pública)
// dice qué tienes en Viendo; AniList, cuándo salen sus próximos episodios. Una
// sola consulta a AniList (dos si tienes más de 50 en Viendo) por cada vez que
// tu calendario lo pide (Google, cada pocas horas). Nada se guarda aquí.
const TOKEN = /^\/api\/cal\/([0-9a-f]{64})\.ics$/;
const AL = "https://graphql.anilist.co";
const Q_CAL = `query($ids:[Int]){ Page(perPage:50){ media(id_in:$ids, type:ANIME){ id episodes duration
  airingSchedule(notYetAired:true, perPage:8){ nodes { episode airingAt } } } } }`;
// Texto de iCalendar: escapar y doblar las líneas largas (75 octetos)
const escIcs = (t) => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function dobla(linea) {
  const b = new TextEncoder().encode(linea);
  if (b.length <= 75) return linea;
  const out = []; let trozo = "", n = 0;
  for (const c of linea) {
    const k = new TextEncoder().encode(c).length;
    if (n + k > (out.length ? 74 : 75)) { out.push(trozo); trozo = ""; n = 0; }
    trozo += c; n += k;
  }
  out.push(trozo);
  return out.join("\r\n ");
}
const fechaIcs = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export function ics(eventos, { origen, ahora = Date.now() } = {}) {
  const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KIROKU//Calendario//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:KIROKU · Viendo", "X-WR-CALDESC:Los próximos episodios de lo que tienes en Viendo en KIROKU",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const e of eventos) {
    const fin = e.inicio + (e.minutos || 24) * 60000;
    l.push("BEGIN:VEVENT", `UID:kiroku-${e.media}-${e.episodio}@kiroku`, `DTSTAMP:${fechaIcs(ahora)}`,
      `DTSTART:${fechaIcs(e.inicio)}`, `DTEND:${fechaIcs(fin)}`,
      `SUMMARY:${escIcs(`${e.titulo} · Ep. ${e.episodio}${e.total ? "/" + e.total : ""}`)}`,
      `DESCRIPTION:${escIcs(`Episodio ${e.episodio}${e.total ? " de " + e.total : ""} de «${e.titulo}». Apúntalo en KIROKU: ${origen}/#/hoy`)}`,
      `URL:${origen}/#/hoy`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escIcs(`${e.titulo}: sale el ${e.episodio}`)}`, "TRIGGER:PT0S", "END:VALARM",
      "END:VEVENT");
  }
  l.push("END:VCALENDAR");
  return l.map(dobla).join("\r\n") + "\r\n";
}
export async function calendario(req, pide = fetch) {
  const url = new URL(req.url), m = url.pathname.match(TOKEN);
  const texto = (t, status, mas = {}) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...mas } });
  if (!m) return texto("Ese enlace de calendario no vale", 404);
  if (req.method !== "GET" && req.method !== "HEAD") return texto("Solo GET", 405, { allow: "GET, HEAD" });
  let r;
  try {
    r = await pide(`${SUPABASE_URL}/rest/v1/rpc/kiroku_ics`, { method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "content-type": "application/json" }, body: JSON.stringify({ p_token: m[1] }) });
  } catch { return texto("El servidor no responde", 502); }
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    // Un enlace cambiado o quitado: 404 (el calendario deja de pedirlo)
    return /kiroku_ics: token/.test(t) ? texto("Ese enlace de calendario ya no vale: crea otro en KIROKU (Editar perfil → Cuenta)", 404) : texto("El servidor falló", 502);
  }
  const filas = (await r.json().catch(() => [])) || [];
  const titulo = new Map(filas.filter((f) => Number.isInteger(f.media_id)).map((f) => [f.media_id, String(f.titulo || "").slice(0, 120)]));
  const ids = [...titulo.keys()], eventos = [];
  for (let i = 0; i < ids.length; i += 50) {
    let a;
    try { a = await pide(AL, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ query: Q_CAL, variables: { ids: ids.slice(i, i + 50) } }) }); }
    catch { return texto("AniList no responde", 503, { "retry-after": "3600" }); }
    if (!a.ok) return texto(a.status === 429 ? "AniList va saturado: prueba más tarde" : "AniList falló", 503, { "retry-after": "3600" });
    const d = await a.json().catch(() => null);
    for (const md of d?.data?.Page?.media || []) {
      for (const n of md.airingSchedule?.nodes || []) {
        if (!Number.isFinite(n.airingAt) || !Number.isFinite(n.episode)) continue;
        eventos.push({ media: md.id, episodio: n.episode, total: md.episodes || null, minutos: md.duration || 24, inicio: n.airingAt * 1000, titulo: titulo.get(md.id) || "Sin título" });
      }
    }
  }
  eventos.sort((x, y) => x.inicio - y.inicio);
  return new Response(req.method === "HEAD" ? null : ics(eventos, { origen: url.origin }), { status: 200, headers: {
    "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="kiroku.ics"',
    // Una hora: lo que pidan dos veces seguidas no vuelve a AniList
    "cache-control": "private, max-age=3600", "x-robots-tag": "noindex" } });
}

// /api/noticias (1.0, J): las noticias de anime de cuatro webs, juntas. Sus RSS
// no mandan CORS, así que el navegador no los puede leer: los lee aquí. Solo
// titular, fecha, foto, un par de líneas y el enlace a la noticia (nunca el
// artículo). Para no pedírselos por cada visitante: con KV (env.NOTICIAS, que
// rellena el Cron cada 30 min) se sirven de ahí; sin KV, de la memoria del Worker
// durante 30 min. El navegador las guarda 10 min.
export const FUENTES = [
  { id: "ramen", nombre: "Ramen Para Dos", idioma: "es", url: "https://ramenparados.com/feed/" },
  { id: "sugoi", nombre: "AnmoSugoi", idioma: "es", url: "https://www.anmosugoi.com/feed/" },
  { id: "mal", nombre: "MyAnimeList", idioma: "en", url: "https://myanimelist.net/rss/news.xml" },
  { id: "ann", nombre: "Anime News Network", idioma: "en", url: "https://www.animenewsnetwork.com/all/rss.xml?ann-edition=w" },
];
// Las fotos, solo de estos sitios (los mismos que la CSP de la web deja ver)
const FOTOS = /^https:\/\/(cdn\.myanimelist\.net|img\.anmosugoi\.com)\//;
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", mdash: "—", ndash: "–", iexcl: "¡", iquest: "¿" };
const desEnt = (t) => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c) => c[0] === "#" ? String.fromCodePoint(c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : +c.slice(1)) : ENT[c.toLowerCase()] ?? m);
// Texto limpio: sin CDATA, sin etiquetas, sin entidades (MyAnimeList las manda dobles)
const limpia = (t) => desEnt(desEnt(String(t || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]*>/g, " ")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const corta = (t, n) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, "") + "…";
const etiqueta = (x, tag) => x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? null;
const atributo = (x, tag, attr) => x.match(new RegExp(`<${tag}\\s[^>]*${attr}="([^"]+)"`))?.[1] ?? null;
export function leeRss(xml, fuente, max = 25) {
  const out = [], host = new URL(fuente.url).hostname.replace(/^www\./, "");
  for (const m of String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
    if (out.length >= max) break;
    const x = m[0];
    const titulo = corta(limpia(etiqueta(x, "title")), 200), enlace = limpia(etiqueta(x, "link"));
    let url; try { url = new URL(enlace); } catch { continue; }
    if (!titulo || url.protocol !== "https:" || !url.hostname.replace(/^www\./, "").endsWith(host)) continue;
    // AnmoSugoi termina la descripción con «La publicación … apareció primero en …»
    const resumen = corta(limpia(etiqueta(x, "description")).replace(/\s*La (publicación|entrada) .{0,300}? (apareció|se publicó) primero en .*$/i, ""), 240);
    const fecha = Date.parse(limpia(etiqueta(x, "pubDate")));
    const foto = [limpia(etiqueta(x, "media:thumbnail")), atributo(x, "media:thumbnail", "url"), atributo(x, "media:content", "url"), atributo(x, "enclosure", "url")]
      .map((u) => desEnt(u || "")).find((u) => FOTOS.test(u)) || null;
    out.push({ fuente: fuente.id, idioma: fuente.idioma, titulo, resumen, enlace: url.href, fecha: Number.isFinite(fecha) ? new Date(fecha).toISOString() : null, foto });
  }
  return out;
}
export async function recogeNoticias(pide = fetch) {
  const res = await Promise.all(FUENTES.map(async (f) => {
    try {
      const r = await pide(f.url, { headers: { "user-agent": "KIROKU/1.0 (+https://kiroku.el-grimorio.workers.dev)", accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return { f, l: [] , ok: false };
      return { f, l: leeRss(await r.text(), f), ok: true };
    } catch { return { f, l: [], ok: false }; }
  }));
  const noticias = res.flatMap((x) => x.l).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "")).slice(0, 80);
  return { actualizado: new Date().toISOString(), fuentes: res.map(({ f, ok }) => ({ id: f.id, nombre: f.nombre, idioma: f.idioma, ok })), noticias };
}
const FRESCAS = 30 * 60000;
let enMemoria = null, enCamino = null;
async function noticiasFrescas(env, ctx, pide) {
  const kv = env?.NOTICIAS;
  if (kv) {
    const g = await kv.get("noticias", "json").catch(() => null);
    if (g && Date.now() - Date.parse(g.actualizado) < FRESCAS * 1.5) return g;
    const nuevas = recogeNoticias(pide).then(async (d) => { if (d.noticias.length) await kv.put("noticias", JSON.stringify(d)); return d; });
    if (g) { ctx?.waitUntil?.(nuevas.catch(() => {})); return g; }   // las de antes ya, y se renuevan detrás
    return nuevas;
  }
  if (enMemoria && Date.now() - Date.parse(enMemoria.actualizado) < FRESCAS) return enMemoria;
  enCamino ||= recogeNoticias(pide).then((d) => { if (d.noticias.length) enMemoria = d; return d; }).finally(() => { enCamino = null; });
  return enMemoria && ctx?.waitUntil ? (ctx.waitUntil(enCamino.catch(() => {})), enMemoria) : enCamino;
}
export const _olvidaNoticias = () => { enMemoria = null; enCamino = null; };   // (para las pruebas)
export async function noticias(req, env, ctx, pide = fetch) {
  if (req.method !== "GET") return json({ error: "Solo GET" }, 405);
  let d;
  try { d = await noticiasFrescas(env, ctx, pide); } catch { return json({ error: "No se pudieron leer" }, 502); }
  if (!d.noticias.length) return json({ error: "Ninguna fuente responde" }, 502);
  return new Response(JSON.stringify(d), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600" } });
}

export default {
  // El Cron (si lo hay en wrangler.jsonc, con KV): renueva las noticias
  async scheduled(ev, env, ctx) {
    if (!env?.NOTICIAS) return;
    ctx.waitUntil(recogeNoticias().then((d) => d.noticias.length ? env.NOTICIAS.put("noticias", JSON.stringify(d)) : null));
  },
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/noticias") return noticias(req, env, ctx);
    if (pathname === "/api/kofi") return kofi(req);
    if (pathname === "/api/tiktok") return tiktok(req);
    if (pathname.startsWith("/api/cal/")) return calendario(req);
    if (esPerfil(pathname)) return perfil(req);
    return noEncontrada(req);
  },
};
