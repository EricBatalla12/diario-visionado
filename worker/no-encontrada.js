// La página 404 de KIROKU (24-12). Va entera en este texto: así no depende de cómo sirva
// Cloudflare los archivos. Sin JavaScript ni nada de fuera.
const HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>No está · KIROKU 記録</title><link rel="icon" href="/favicon.ico"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#060609;color:#f4efe6;font:16px/1.5 system-ui,sans-serif;text-align:center}
main{padding:24px}i{display:block;font:900 clamp(90px,30vw,190px)/1 serif;color:#ff6b1a}h1{margin:18px 0 6px;font-size:28px}p{margin:0 0 24px;color:#c9c2b6}
a{display:inline-block;padding:14px 26px;background:#ff6b1a;color:#060609;font-weight:700;text-decoration:none}a:focus-visible{outline:3px solid #fff;outline-offset:3px}
</style></head><body><main><i aria-hidden="true">迷</i><h1>Aquí no hay nada</h1><p>Esa página no existe o ha cambiado de sitio.</p><a href="/">Ir a KIROKU</a></main></body></html>`;
export function noEncontrada(req) {
  // A una persona que navega, la página; a un programa o a /api/, dos palabras
  const pagina = (req.headers.get("accept") || "").includes("text/html") && !new URL(req.url).pathname.startsWith("/api/");
  return new Response(req.method === "HEAD" ? null : pagina ? HTML : "No encontrado", { status: 404, headers: {
    "content-type": `text/${pagina ? "html" : "plain"}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    "strict-transport-security": "max-age=31536000", "referrer-policy": "strict-origin-when-cross-origin" } });
}
