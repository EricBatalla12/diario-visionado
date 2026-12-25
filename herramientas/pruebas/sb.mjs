import { abre, espera, ok, fin } from "./lib.mjs";
import { readFileSync } from "node:fs";
// Sin sesión, contra el Supabase de verdad, con la web real (sin import map)
const t = await abre({ ses: null, ruta: "/index.html", real: true, w: 1000, h: 800 }); const { p } = t;
await p.waitForSelector(".ac-btn", { timeout: 15000 });
ok(await p.evaluate(() => [...document.querySelectorAll(".ac-btn")].map((b) => b.dataset.prov).join()) === "discord,google", "pantalla de acceso con los proveedores activos");
ok(!t.pet.some((u) => /jsdelivr/.test(u)), "nada de jsDelivr");
const r = await p.evaluate(async () => {
  const { createClient } = await import("/js/vendor/supabase.js"); const c = await import("/js/config.js");
  const mk = (cc) => cc(c.SUPABASE_URL, c.SUPABASE_ANON_KEY, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  const sb = mk(createClient); const out = {};
  out.sesion = (await sb.auth.getSession()).data.session; out.sel = (await sb.from("perfiles").select("id").eq("id", "11111111-1111-4111-8111-111111111111").maybeSingle()).error?.code; out.rpc = (await sb.rpc("kiroku_canjea", { p_tickets: 1 })).error?.code;
  const o = await sb.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: "http://localhost/", skipBrowserRedirect: true } }); out.oauth = o.data.url.replace(/code_challenge=[^&]+/, "code_challenge=X"); out.claves = Object.keys(localStorage).filter((k) => k.startsWith("sb-")); out.clave = sb.storageKey;
  await sb.auth.signOut();
  // Una sesión caducada con un refresh falso: se tiene que descartar igual que la librería entera
  return out; });
const r2 = await p.evaluate(async (src) => { localStorage.clear(); const u = URL.createObjectURL(new Blob([src], { type: "text/javascript" })); return u; }, "").then(() => null);
console.log(JSON.stringify(r, null, 1));
ok(r.sesion === null && r.sel === "42501" && /42501/.test(r.rpc), "lecturas y RPC sin sesión: 42501"); ok(r.clave === "sb-ihxokfwwoxzrynhfoips-auth-token", "misma clave de sesión que antes (nadie tiene que volver a entrar)");
ok(/provider=discord/.test(r.oauth) && /code_challenge_method=s256/.test(r.oauth), "OAuth con PKCE"); ok(!t.errores.length, "sin errores", t.errores.join("|")); await t.cierra(); fin();
