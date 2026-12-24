// El enlace público de un perfil, para que se vea bien al compartirlo (1.0.3):
//
//   /p/alias       una página con el nombre, la nota media y los favoritos en las
//                  etiquetas que leen Discord, WhatsApp y compañía; a una persona la
//                  lleva a /#/p/alias (js/al-perfil.js)
//   /p/alias.jpg   su imagen (la dibuja su navegador: web/js/imagen-perfil.js)
//
// Solo con lo que kiroku_publico ya enseña sin cuenta. Con el enlace apagado, o un
// alias que no existe, sale lo mismo: nada de nadie.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../web/js/config.js";

const RUTA = /^\/p\/([a-z0-9_]{3,20})(\.jpg|\/)?$/i;
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rpc = async (pide, nombre, alias) => {
  const r = await pide(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "content-type": "application/json" }, body: JSON.stringify({ p_alias: alias }) });
  if (!r.ok) throw new Error("Supabase " + r.status);
  return r.json();
};
const FIJAS = { "x-content-type-options": "nosniff", "strict-transport-security": "max-age=31536000", "referrer-policy": "strict-origin-when-cross-origin", "x-robots-tag": "noindex" };

export const esPerfil = (ruta) => RUTA.test(ruta);
export async function perfil(req, pide = fetch) {
  const url = new URL(req.url), m = RUTA.exec(url.pathname), alias = m[1].toLowerCase(), cuerpo = (x) => req.method === "HEAD" ? null : x;
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Solo GET", { status: 405, headers: { allow: "GET, HEAD" } });

  if (m[2] === ".jpg") {
    const b64 = await rpc(pide, "kiroku_imagen", alias).catch(() => null);
    // Sin imagen, la de KIROKU
    if (typeof b64 !== "string" || !b64) return new Response(null, { status: 302, headers: { ...FIJAS, location: `${url.origin}/img/og.png`, "cache-control": "public, max-age=300" } });
    return new Response(cuerpo(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))), { headers: { ...FIJAS, "content-type": "image/jpeg", "cache-control": "public, max-age=600", "content-security-policy": "default-src 'none'" } });
  }

  let d = null, caido = false;
  try { d = await rpc(pide, "kiroku_publico", alias); } catch { caido = true; }
  const p = d?.perfil, c = d?.cifras || {}, num = (n) => Math.round(+n || 0).toLocaleString("es-ES");
  const favs = (Array.isArray(d?.favoritos) ? d.favoritos : []).map((f) => String(f?.titulo || "").slice(0, 60)).filter(Boolean).slice(0, 3);
  const titulo = p ? `${String(p.nombre || alias).slice(0, 24)} (@${alias})` : "KIROKU 記録";
  const texto = p ? [c.media == null ? null : `Nota media ${(+c.media).toFixed(2).replace(".", ",")}`, `${num(c.vistos ?? c.terminados)} vistos`, `${num(c.eps)} episodios`].filter(Boolean).join(" · ") + (favs.length ? `. Favoritos: ${favs.join(", ")}.` : ".")
    : "Tu archivo de anime y manga.";
  // `v` cambia con sus cifras: así Discord vuelve a pedir la imagen
  const img = p ? `${url.origin}/p/${alias}.jpg?v=${Math.round((+c.vistos || 0) * 1000 + (+c.media || 0) * 100)}` : `${url.origin}/img/og.png`;
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(titulo)} · KIROKU</title><meta name="description" content="${esc(texto)}"><meta name="theme-color" content="#ff6b1a"><link rel="icon" href="/favicon.ico">
<meta property="og:site_name" content="KIROKU"><meta property="og:type" content="website"><meta property="og:locale" content="es_ES"><meta property="og:url" content="${url.origin}/p/${alias}">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(texto)}"><meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script src="/js/al-perfil.js"></script>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#060609;color:#f4efe6;font:16px/1.5 system-ui,sans-serif}a{color:#ff6b1a}</style></head>
<body><a href="/#/p/${alias}">Abrir en KIROKU</a></body></html>`;
  return new Response(cuerpo(html), { status: p || caido ? 200 : 404, headers: { ...FIJAS, "content-type": "text/html; charset=utf-8", "cache-control": p ? "public, max-age=300" : "no-store",
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'" } });
}
