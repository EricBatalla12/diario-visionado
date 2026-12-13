// Worker de KIROKU en Cloudflare. La web es estática (web/, la sirve
// Cloudflare sin pasar por aquí): este código solo corre con las direcciones
// que no son un archivo de la web. Hoy, una: /api/kofi.
//
// /api/kofi (13-12, Eric: «automatiza» lo recaudado de Apoyar): Ko-fi avisa
// de cada pago con un POST (webhook). Se pasa tal cual a kiroku_kofi de
// Supabase, que comprueba el «Verification Token» de Ko-fi (guarda su huella,
// no el token) y apunta el pago una sola vez. Aquí no hay ningún secreto: la
// clave de Supabase es la pública de la web.
//
// Ko-fi espera un 200; si no, reintenta con el mismo message_id. Un token
// malo da 403 (reintentarlo no sirve de nada, pero tampoco hace daño).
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
  } catch { return new Response("Supabase no responde", { status: 502 }); }
  if (r.ok) return new Response("ok");
  const texto = await r.text().catch(() => "");
  if (/kiroku_kofi: token/.test(texto)) return new Response("Token incorrecto", { status: 403 });
  if (/kiroku_kofi: /.test(texto)) return new Response("Aviso no válido", { status: 400 });
  return new Response("Supabase falló", { status: 502 });
}

export default {
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/kofi") return kofi(req);
    return new Response("No encontrado", { status: 404 });
  },
};
