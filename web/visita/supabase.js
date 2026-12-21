// «Echar un vistazo» (1.0, AA): lo que la web importa como supabase-js. Antes
// de dar la imitación, siembra los datos de ejemplo la primera vez (o tras
// «Empezar de nuevo»), con las fechas movidas a hoy. Va con await de arriba:
// la web espera a que esté sembrado antes de leer nada.
const CLAVE_DB = "fake-sb-db", CLAVE_SES = "fake-sb-sesion";
export const VISITANTE = "11111111-1111-4111-8111-111111111111";

// Mueve todas las fechas del ejemplo para que lo último sea de hoy
function aHoy(d) {
  const base = Date.parse(d.fecha_base || "2026-12-20T12:00:00Z"), dif = Date.now() - base;
  const dias = Math.round(dif / 864e5);
  const mueve = (v) => {
    if (typeof v === "string") {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t + dif).toISOString() : v; }
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { const t = Date.parse(v + "T12:00:00Z"); return new Date(t + dias * 864e5).toISOString().slice(0, 10); }
      return v;
    }
    if (Array.isArray(v)) return v.map(mueve);
    if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = k === "media" ? x : mueve(x); return o; }
    return v;
  };
  const { fecha_base, ...resto } = d;
  return mueve(resto);
}

if (!localStorage.getItem(CLAVE_DB) || !localStorage.getItem(CLAVE_SES) || localStorage.getItem("visita:nueva")) {
  localStorage.removeItem("visita:nueva");
  const r = await fetch("/visita/datos.json");
  const d = aHoy(await r.json());
  localStorage.setItem(CLAVE_DB, JSON.stringify(d));
  // Quien está de visita no necesita el aviso de novedades, ni las normas ni el
  // aviso del ranking (son de una cuenta que ya los ha visto); el tutorial
  // tampoco salta solo (el archivo de ejemplo ya está lleno)
  try { localStorage.setItem("kiroku:parche-visto", (await import("/js/parches.js")).ultimo().id); } catch {}
  for (const k of ["kiroku:normas:", "kiroku:ranking-aviso:"]) localStorage.setItem(k + VISITANTE, "1");
  localStorage.setItem("kiroku:tutorial", "1");
  localStorage.setItem(CLAVE_SES, JSON.stringify({ user: { id: VISITANTE, user_metadata: { full_name: "Visitante" } }, access_token: "visita" }));
}
const m = await import("/visita/fake-sb.js");
export const createClient = m.createClient;
