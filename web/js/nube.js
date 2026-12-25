// Conexión con Supabase: sesión (Discord y Google), perfiles y lectura de
// archivos. La escritura de entradas vive en almacen.js, que es quien lleva la
// cola de guardado.
import { createClient } from "./vendor/supabase.js";   // hecho por herramientas/supabase.sh
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const configurado = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// PKCE: el proveedor vuelve con ?code=… en la URL (no con #access_token=…),
// que así no choca con las rutas por hash de la web (#/archivo, #/@alias…).
export const sb = configurado ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  global: { fetch: conReintento },
}) : null;

// ── Reloj desfasado ──────────────────────────────────────────────────────
// supabase-js decide cuándo renovar la sesión con la hora del dispositivo. Si
// va atrasada, cree que el permiso aún vale cuando el servidor ya lo da por
// caducado, y salía «JWT expired» (Eric, 3-12). Dos remedios: si una consulta
// vuelve con la sesión caducada, se renueva y se repite una vez; y se mide el
// desfase con la hora a la que el servidor firmó el permiso (iat), para
// explicarlo si pasa de 2 minutos.
let desfase = 0;   // segundos que va adelantado el dispositivo (negativo: atrasado)
const avisosReloj = new Set();
export const alDesfase = (fn) => { avisosReloj.add(fn); if (Math.abs(desfase) > 120) fn(desfase); };
function midePermiso(token) {
  try {
    const iat = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).iat;
    if (!iat) return;
    desfase = Math.round(Date.now() / 1000 - iat);
    if (Math.abs(desfase) > 120) avisosReloj.forEach((fn) => fn(desfase));
  } catch {}
}
export const desfaseReloj = () => desfase;
async function conReintento(url, opc = {}) {
  const r = await fetch(url, opc);
  if (r.status !== 401 || !sb || !/\/(rest|storage)\/v1\//.test(String(url))) return r;
  const txt = await r.clone().text().catch(() => "");
  if (!/JWT expired|PGRST30[13]/i.test(txt)) return r;
  const { data, error } = await sb.auth.refreshSession();
  if (error || !data?.session) return r;
  const h = new Headers(opc.headers);
  h.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(url, { ...opc, headers: h });
}
sb?.auth.onAuthStateChange((ev, s) => { if (s?.access_token && (ev === "SIGNED_IN" || ev === "TOKEN_REFRESHED" || ev === "INITIAL_SESSION")) midePermiso(s.access_token); });

// ── Sesión ───────────────────────────────────────────────────────────────
export async function sesion() {
  const { data, error } = await sb.auth.getSession();
  if (error) throw error;
  // Quita el ?code= de la barra de direcciones tras volver del proveedor
  if (location.search.includes("code=")) history.replaceState(null, "", location.pathname + location.hash);
  return data.session;
}

// De quién es la sesión guardada en este navegador, sin hablar con nadie (para
// abrir sin conexión). Está donde la guarda supabase-js: sb-<proyecto>-auth-token
export function sesionGuardada() {
  try {
    for (const k of Object.keys(localStorage)) if (/^sb-.+-auth-token$/.test(k)) {
      const id = JSON.parse(localStorage.getItem(k))?.user?.id;
      if (id) return id;
    }
  } catch {}
  return null;
}
// ¿Es un fallo de red (y no un «no» de la base de datos)?
export const esDeRed = (err) => /failed to fetch|networkerror|load failed|network request|fetch failed|sin respuesta/i.test(err?.message || "") || err?.name === "AuthRetryableFetchError";

export function entra(proveedor) {
  return sb.auth.signInWithOAuth({
    provider: proveedor,
    options: { redirectTo: location.origin + location.pathname },
  });
}

// Qué proveedores de login están activados en Supabase, para no enseñar un
// botón que acabaría en "provider is not enabled". Si la consulta falla se
// devuelve null y la pantalla de acceso enseña todos.
export async function proveedoresActivos() {
  if (sb?.proveedores) return sb.proveedores();   // la página de pruebas
  try {
    // Con límite de tiempo: si la red va lenta, mejor todos los botones que una pantalla vacía
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY }, signal: AbortSignal.timeout(3000) });
    if (!r.ok) return null;
    const { external = {} } = await r.json();
    return new Set(Object.keys(external).filter((k) => external[k] === true));
  } catch { return null; }
}

export const sal = () => sb.auth.signOut();
export const alCambiarSesion = (fn) => sb.auth.onAuthStateChange((ev, s) => fn(ev, s));

// Nombre, alias y avatar que propone el proveedor para el registro
export function datosProveedor(user) {
  const m = user?.user_metadata || {};
  const nombre = m.custom_claims?.global_name || m.full_name || m.name || m.user_name || (user?.email || "").split("@")[0] || "Alguien";
  const alias = String(m.user_name || m.preferred_username || nombre).toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20);
  const avatar = m.avatar_url || m.picture || null;
  return { nombre: nombre.slice(0, 24), alias: alias.length >= 3 ? alias : (alias + "_op").slice(0, 20), avatar: avatar && avatar.startsWith("https://") ? avatar : null };
}

// La foto que da Discord o Google (para volver a ella tras usar la minifoto)
export async function avatarProveedor() {
  const { data } = await sb.auth.getUser();
  return datosProveedor(data?.user).avatar;
}

// ── Perfiles ─────────────────────────────────────────────────────────────
const COLS_PERFIL_BASE = "id, alias, nombre, avatar_url, privado, recibe_recos, recos_max, creado";
// Lo que añaden 2026-11-30-fase2, 2026-12-01-banner y 2026-12-04-recuerdos: si aún
// no se han ejecutado, la base de datos no tiene esas columnas y se pide lo de antes.
// 0.9.4 (2026-12-10-amigos): privacidad por amistad, normas y baneo
const COLS_PERFIL = [COLS_PERFIL_BASE, COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico", COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner", COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner, emblema",
  COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner, emblema, ve_archivo, ve_comentarios, normas, baneado_hasta",
  // 2026-12-16-foto-perfil: la foto de personaje, aparte de la minifoto
  COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner, emblema, ve_archivo, ve_comentarios, normas, baneado_hasta, foto"];
const sinColumna = (error) => error?.code === "42703" || /column .* does not exist/.test(error?.message || "");
let nivel = COLS_PERFIL.length - 1;
export const hayFase2 = () => nivel >= 1;
export const hayBanner = () => nivel >= 2;
// Despertar, pulir, regalos, intercambio y minifoto
export const hayRecuerdos = () => nivel >= 3;
// Amigos, comentarios privados, me gusta, normas y reportes (0.9.4)
export const hay094 = () => nivel >= 4;
// La foto de perfil aparte de la minifoto (2026-12-16-foto-perfil)
export const hayFoto = () => nivel >= 5;
async function conPerfil(consulta) {
  for (;;) {
    const n = nivel, r = await consulta(COLS_PERFIL[n]);
    if (!r.error || !n || !sinColumna(r.error)) return r;
    nivel = Math.min(nivel, n - 1);
  }
}

export async function miPerfil(id) {
  const { data, error } = await conPerfil((c) => sb.from("perfiles").select(c).eq("id", id).maybeSingle());
  if (error) throw error;
  return data;
}

export async function perfilPorAlias(alias) {
  const { data, error } = await conPerfil((c) => sb.from("perfiles").select(c).eq("alias", alias.toLowerCase()).maybeSingle());
  if (error) throw error;
  return data;
}

export async function aliasLibre(alias, miId) {
  const { data, error } = await sb.from("perfiles").select("id").eq("alias", alias).maybeSingle();
  if (error) throw error;
  return !data || data.id === miId;
}

export async function creaPerfil(p) {
  const { data, error } = await conPerfil((c) => sb.from("perfiles").insert(p).select(c).single());
  if (error) throw traduce(error);
  return data;
}

export async function cambiaPerfil(id, cambios) {
  const { data, error } = await conPerfil((c) => sb.from("perfiles").update(cambios).eq("id", id).select(c).single());
  if (error) throw traduce(error);
  return data;
}

// Borra perfil y, en cascada, todas sus entradas. La cuenta de Discord/Google
// en Supabase (auth.users) queda, pero sin datos; al volver se registra de cero.
export async function borraPerfil(id) {
  const { error } = await sb.from("perfiles").delete().eq("id", id);
  if (error) throw traduce(error);
}
// 1.0 (P): «Borrar cuenta» borra también la cuenta de acceso (auth.users), y la
// cascada, todo lo demás. Si la función no está (o falla), como antes: el perfil.
export async function borraCuenta(id) {
  const { error } = await sb.rpc("kiroku_borra_cuenta");
  if (error) await borraPerfil(id);
}

// ── Lectura de entradas ──────────────────────────────────────────────────
// PostgREST devuelve como mucho 1000 filas por petición: se pagina.
async function todas(consulta) {
  const out = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta().range(desde, desde + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
// Lo mismo, pero si hay más de una página, las siguientes de tres en tres a la
// vez (0.9.9: Gente leía las páginas una detrás de otra). Una tabla pequeña
// sigue siendo una sola petición.
async function todasYa(consulta, tanda = 3) {
  const pagina = async (i) => { const { data, error } = await consulta().range(i * 1000, i * 1000 + 999); if (error) throw error; return data; };
  const out = await pagina(0);
  if (out.length < 1000) return out;
  for (let i = 1; ; i += tanda) {
    const ps = await Promise.all(Array.from({ length: tanda }, (_, k) => pagina(i + k)));
    for (const d of ps) out.push(...d);
    if (ps.some((d) => d.length < 1000)) return out;
  }
}

export const COLS_ENTRADA = "id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado, editado";

// 0.9.4: las entradas se leen con la vista `entradas_ver`, que trae vacíos los
// comentarios que no te dejan ver (y `oculto` en los tuyos), y se guardan con
// kiroku_guarda (en almacen.js). Sin la migración, de la tabla, como antes.
let conVista = true;
// 1.0 (D): la columna «solo_yo» (2026-12-25-privacidad-titulo.sql). Sin ella, se lee sin
let conSoloYo = true;
export const haySoloYo = () => conVista && conSoloYo;
// 1.0 (H): la nota por apartados (2026-12-27-apartados.sql). Sin ella, se lee sin
let conApartados = true;
export const hayApartados = () => conVista && conSoloYo && conApartados;
const sinRelacion = (error) => ["PGRST205", "42P01", "PGRST202"].includes(error?.code) || /Could not find the (table|function)|does not exist/.test(error?.message || "");
async function deEntradas(consulta) {
  if (conVista) {
    if (conSoloYo && conApartados) {
      try { return await consulta("entradas_ver", ", oculto, solo_yo, apartados"); }
      catch (err) { if (sinColumna(err)) conApartados = false; else if (sinRelacion(err)) conVista = false; else throw err; }
    }
    if (conVista && conSoloYo) {
      try { return await consulta("entradas_ver", ", oculto, solo_yo"); }
      catch (err) { if (sinColumna(err)) conSoloYo = false; else if (sinRelacion(err)) conVista = false; else throw err; }   // («does not exist» casa con las dos: primero la columna)
    }
    if (conVista) {
      try { return await consulta("entradas_ver", ", oculto"); }
      catch (err) { if (!sinRelacion(err)) throw err; conVista = false; }
    }
  }
  return consulta("entradas", "");
}
export const entradasDe = (usuario) =>
  deEntradas((t, mas) => todas(() => sb.from(t).select(COLS_ENTRADA + mas).eq("usuario", usuario).order("creado")));

// Guardar filas propias: kiroku_guarda (0.9.4) o, sin la migración, el upsert
// de siempre. Devuelve { data: [{ id, editado }], error } como supabase-js.
let conGuarda = true;
export async function guardaFilas(filas) {
  if (conGuarda) {
    const r = await sb.rpc("kiroku_guarda", { p_filas: filas });
    if (!r.error || !sinRelacion(r.error)) return r;
    conGuarda = false;
  }
  // (la base de datos de antes de la 0.9.4 no tiene «solo_yo»)
  return sb.from("entradas").upsert(filas.map(({ solo_yo, apartados, ...f }) => f), { onConflict: "id" }).select("id, editado");
}

// Para el directorio de operadores basta una versión ligera: sin la ficha
// entera de AniList, solo los campos que usan las estadísticas.
export async function directorio(yo) {
  // 0.9.9 (Eric, 12-12: «que Gente cargue más rápido»): todo a la vez, en una
  // sola tanda (antes eran tres seguidas) y las páginas de tres en tres.
  // Medido con medir-gente.mjs.
  const [perfiles, filas, recibidos, cartas, gachas, logros, amigos] = await Promise.all([
    // Los perfiles se ven todos; las entradas de un perfil privado solo llegan
    // si te ha dado permiso (lo filtra la base de datos)
    todas(() => sb.from("perfiles").select(COLS_PERFIL[nivel]).order("creado")),
    deEntradas((t, mas) => todasYa(() => sb.from(t).select(`id, usuario, media_id, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, editado, recomendado_por, creado,
      episodes:media->episodes, duration:media->duration, genres:media->genres, studio:media->>studio, seasonYear:media->seasonYear,
      status:media->>status, averageScore:media->averageScore, cover:media->coverImage->>large,
      format:media->>format, pais:media->>countryOfOrigin, saga:media->saga, season:media->>season${/apartados/.test(mas) ? ", apartados" : ""}`).order("editado", { ascending: false }))),
    permisosRecibidos(yo),
    // Cartas del Gacha (para los logros y el nivel): si aún no existen las
    // tablas, sin ellas. Con la 0.9.2, también si es Eclipse (insignia y aura)
    todasYa(() => sb.from("cartas").select("usuario, media_id, eclipse").order("usuario").order("media_id")).catch(() => todasYa(() => sb.from("cartas").select("usuario, media_id").order("usuario").order("media_id"))).catch(() => []),
    todas(() => sb.from("gacha").select("usuario, premios")).catch(() => []),
    todasYa(() => sb.from("logros").select("usuario, logro").order("usuario").order("logro")).catch(() => []),
    nivel >= 4 ? amistades().catch(() => null) : Promise.resolve(null),
  ]);
  // 0.9.4: tus amigos también te dejan ver lo suyo (si no lo tienen en «nadie»)
  for (const f of amigos || []) if (f.aceptada) recibidos.add(f.de === yo ? f.para : f.de);
  return { perfiles, filas, recibidos, cartas, gachas, logros };
}

// Ojo clínico: cuántas entradas de otros, con 9 o más, vienen de una
// recomendación de `id`. Las reglas de lectura filtran: solo cuentan los
// archivos públicos y los privados que te dejan ver, así que no revela nada
// de un archivo privado.
export async function aciertosDe(id) {
  const { data, error } = await sb.from("entradas").select("id").eq("recomendado_por", id).gte("nota", 9).limit(1000);
  if (error) throw error;
  return data.length;
}

// Lo que otros operadores tienen registrado de un mismo título
// 1.0 (AD, Eric 17-12: cambia su decisión del 29-11): también su comentario. Se lee
// de la vista `entradas_ver`, que ya da vacío el que no te dejan ver (privacidad de
// cada uno) y el ocultado por el admin: la privacidad la impone la base de datos.
// Los perfiles, en una segunda consulta (sin fiarse de que la vista deje incrustarlos).
// Sin la 0.9.4, como antes: sin comentarios.
export async function otrosDe(mediaId, yo) {
  if (conVista) {
    const { data, error } = await sb.from("entradas_ver").select("id, usuario, estado, nota, progreso, editado, comentario, oculto")
      .eq("media_id", mediaId).neq("usuario", yo).order("nota", { ascending: false, nullsFirst: false }).limit(50);
    if (!error) {
      const ids = [...new Set(data.map((f) => f.usuario))];
      const pf = ids.length ? await sb.from("perfiles").select("id, alias, nombre, avatar_url").in("id", ids) : { data: [] };
      if (pf.error) throw pf.error;
      const de = new Map(pf.data.map((p) => [p.id, p]));
      return data.filter((f) => de.has(f.usuario)).map((f) => ({ ...f, comentario: f.oculto ? "" : String(f.comentario || "").slice(0, 600), perfiles: de.get(f.usuario) }));
    }
    if (!sinRelacion(error)) throw error;
    conVista = false;
  }
  const { data, error } = await sb.from("entradas")
    .select("id, usuario, estado, nota, progreso, editado, perfiles!inner(alias, nombre, avatar_url)")
    .eq("media_id", mediaId).neq("usuario", yo).order("nota", { ascending: false, nullsFirst: false }).limit(50);
  if (error) throw error;
  return data;
}

// Mensajes de error de Postgres en cristiano
export function traduce(error) {
  const m = error?.message || String(error);
  if (/perfiles_alias_key|duplicate key.*alias/.test(m)) return new Error("Ese alias ya está cogido.");
  if (/perfiles_alias_check/.test(m)) return new Error("El alias va en minúsculas, números o _, de 3 a 20 caracteres.");
  if (/perfiles_nombre_check/.test(m)) return new Error("El nombre va de 1 a 24 caracteres.");
  if (/Límite de 5000/.test(m)) return new Error("Has llegado al límite de 5000 entradas.");
  if (/kiroku_recos_no_acepta|row-level security.*recomendaciones/.test(m)) return new Error("No acepta tus recomendaciones.");
  if (/kiroku_recos_max/.test(m)) return new Error("Ya tiene el máximo de recomendaciones tuyas pendientes.");
  if (/kiroku_recos_total/.test(m)) return new Error("Tienes 200 recomendaciones pendientes: espera a que las resuelvan.");
  if (/recomendaciones_de_para_media_id_key/.test(m)) return new Error("Ya se lo habías recomendado.");
  if (/recomendaciones_mensaje_check/.test(m)) return new Error("El mensaje va hasta 280 caracteres.");
  if (/kiroku_fotos_tope|row-level security.*(fotos|objects)/.test(m)) return new Error("Como mucho 3 fotos: quita alguna antes.");
  if (/fotos_pie_check/.test(m)) return new Error("El pie va hasta 140 caracteres.");
  if (/exceeded the maximum allowed size|Payload too large|413/.test(m)) return new Error("La foto pesa demasiado incluso reducida.");
  if (/mime type .* is not supported|invalid_mime_type/i.test(m)) return new Error("Ese formato de imagen no se admite.");
  // 0.9.4
  if (/kiroku_baneado/.test(m)) return new Error("Estás baneado: mientras dure, no puedes escribir comentarios, recomendar, dar me gusta, reportar ni pedir amistad.");
  if (/kiroku_amistad_tope/.test(m)) return new Error("Tienes 50 solicitudes de amistad sin responder: cancela alguna.");
  if (/kiroku_amistad_max/.test(m)) return new Error("Has llegado al máximo de 500 amigos.");
  if (/kiroku_amistad_id/.test(m)) return new Error("Esa solicitud ya no está.");
  if (/kiroku_amistad_quien/.test(m)) return new Error("Esa cuenta ya no existe.");
  if (/kiroku_reporte_tope/.test(m)) return new Error("Tienes 30 reportes sin resolver: espera a que los revisen.");
  if (/kiroku_reporte_id|kiroku_megusta|row-level security.*megusta/.test(m)) return new Error("Ese comentario ya no se puede ver.");
  if (/megusta_pkey/.test(m)) return new Error("Ya le habías dado me gusta.");
  if (/kiroku_admin/.test(m)) return new Error("Eso solo lo puede hacer el admin.");
  // 0.9.8: zona +18
  if (/row-level security.*adulto_/.test(m)) return new Error("No tienes la zona +18 habilitada (o te la han quitado).");
  if (/kiroku_zona_tope: límite/.test(m)) return new Error("Has llegado al límite de 2000 títulos en la zona.");
  if (/adulto_permisos_check/.test(m)) return new Error("Tu zona ya la ves tú: elige a otra persona.");
  if (/adulto_entradas_comentario_check/.test(m)) return new Error("El comentario va hasta 600 caracteres.");
  if (/already linked|identity_already_exists/i.test(m)) return new Error("Esa cuenta ya es de otra cuenta de KIROKU. Si quieres enlazarla aquí, entra con ella y borra aquella cuenta primero.");
  if (/manual linking|manual_linking_disabled/i.test(m)) return new Error("Enlazar cuentas aún no está activado en el servidor de KIROKU.");
  if (/single identity|single_identity_not_deletable/i.test(m)) return new Error("No puedes quitar la única forma de entrar que tienes.");
  if (/JWT|session|401/.test(m)) return new Error(Math.abs(desfase) > 120
    ? `La sesión ha caducado antes de tiempo: la hora de tu dispositivo va ${Math.round(Math.abs(desfase) / 60)} min ${desfase > 0 ? "adelantada" : "atrasada"}. Pon la hora automática y vuelve a entrar.`
    : "La sesión ha caducado: vuelve a entrar.");
  return new Error(m);
}

// ── Privacidad ───────────────────────────────────────────────────────────
// A quién has dado permiso para ver tu archivo (cuando es privado)
export async function misPermisos(yo) {
  const { data, error } = await sb.from("permisos")
    .select("invitado, creado, perfiles!permisos_invitado_fkey(id, alias, nombre, avatar_url)")
    .eq("dueno", yo).order("creado");
  if (error) throw traduce(error);
  return data.map((r) => r.perfiles).filter(Boolean);
}

// Quién te ha dado permiso a ti: conjunto de ids de dueños
export async function permisosRecibidos(yo) {
  const { data, error } = await sb.from("permisos").select("dueno").eq("invitado", yo);
  if (error) throw traduce(error);
  return new Set(data.map((r) => r.dueno));
}

export async function concede(yo, invitado) {
  const { error } = await sb.from("permisos").insert({ dueno: yo, invitado });
  if (error && !/duplicate key/.test(error.message)) throw traduce(error);
}

export async function retira(yo, invitado) {
  const { error } = await sb.from("permisos").delete().eq("dueno", yo).eq("invitado", invitado);
  if (error) throw traduce(error);
}

// ¿Puedo ver el archivo de este perfil? (la base de datos lo impone igual;
// esto solo sirve para enseñar "perfil privado" en vez de un archivo vacío)
export async function puedoVer(perfil, yo) {
  if (!perfil.privado || perfil.id === yo) return true;
  // 0.9.4: amigos (o la lista de antes, mientras su solicitud esté sin responder)
  if (perfil.ve_archivo) {
    const { data, error } = await sb.rpc("kiroku_puede_ver", { objetivo: perfil.id });
    if (!error) return data === true;
  }
  const { data, error } = await sb.from("permisos").select("dueno").eq("dueno", perfil.id).eq("invitado", yo).maybeSingle();
  if (error) throw traduce(error);
  return Boolean(data);
}

// ── Recomendaciones ──────────────────────────────────────────────────────
const COLS_RECO_BASE = "id, de, para, media_id, media, mensaje, nota, creado";
const COLS_RECO = () => hayRecuerdos() ? COLS_RECO_BASE + ", regalo" : COLS_RECO_BASE;
const PERFIL_CORTO = "id, alias, nombre, avatar_url";

export async function recosRecibidas(yo) {
  const { data, error } = await sb.from("recomendaciones")
    .select(`${COLS_RECO()}, remitente:perfiles!recomendaciones_de_fkey(${PERFIL_CORTO})`)
    .eq("para", yo).order("creado", { ascending: false });
  if (error) throw traduce(error);
  return data;
}

export async function recosEnviadas(yo) {
  const { data, error } = await sb.from("recomendaciones")
    .select(`${COLS_RECO()}, receptor:perfiles!recomendaciones_para_fkey(${PERFIL_CORTO})`)
    .eq("de", yo).order("creado", { ascending: false });
  if (error) throw traduce(error);
  return data;
}

// Una inserción por receptor: si uno no la acepta, a los demás les llega igual
export async function mandaReco(para, reco) {
  const { error } = await sb.from("recomendaciones").insert({ para, ...reco });
  if (error) throw /kiroku_cambio_repetida/.test(error.message) ? new Error("Ya no tienes esa carta repetida.") : traduce(error);
}

export async function borraReco(id) {
  const { error } = await sb.from("recomendaciones").delete().eq("id", id);
  if (error) throw traduce(error);
}

// A quién puedo recomendar: todos los perfiles con sus ajustes, las listas
// "pueden recomendarme" en las que estoy y lo que ya les he mandado
export async function destinatarios(yo) {
  const [perfiles, lista, enviadas] = await Promise.all([
    todas(() => sb.from("perfiles").select(`${PERFIL_CORTO}, recibe_recos, recos_max`).neq("id", yo).order("nombre")),
    sb.from("permisos_reco").select("dueno").eq("autorizado", yo),
    sb.from("recomendaciones").select("para, media_id").eq("de", yo),
  ]);
  if (lista.error) throw traduce(lista.error);
  if (enviadas.error) throw traduce(enviadas.error);
  return { perfiles, meAceptan: new Set(lista.data.map((r) => r.dueno)), enviadas: enviadas.data };
}

// Lista "pueden recomendarme" (aparte de la de privacidad)
export async function misPermisosReco(yo) {
  const { data, error } = await sb.from("permisos_reco")
    .select(`autorizado, creado, perfiles!permisos_reco_autorizado_fkey(${PERFIL_CORTO})`)
    .eq("dueno", yo).order("creado");
  if (error) throw traduce(error);
  return data.map((r) => r.perfiles).filter(Boolean);
}

export async function concedeReco(yo, autorizado) {
  const { error } = await sb.from("permisos_reco").insert({ dueno: yo, autorizado });
  if (error && !/duplicate key/.test(error.message)) throw traduce(error);
}

export async function retiraReco(yo, autorizado) {
  const { error } = await sb.from("permisos_reco").delete().eq("dueno", yo).eq("autorizado", autorizado);
  if (error) throw traduce(error);
}

const perfilesCortos = new Map();
export function perfilCorto(id) {
  if (!perfilesCortos.has(id)) {
    const p = sb.from("perfiles").select(PERFIL_CORTO).eq("id", id).maybeSingle()
      .then(({ data, error }) => { if (error) throw error; return data; });
    p.catch(() => perfilesCortos.delete(id));
    perfilesCortos.set(id, p);
  }
  return perfilesCortos.get(id);
}

// ── Gacha de cartas ──────────────────────────────────────────────────────
// Las cartas y el estado (tickets gastados, fragmentos, piedad, tirada del
// día) solo se escriben con las funciones de la base de datos, que lo hacen
// todo de una vez. Se leen como el archivo.
const COLS_CARTA = "media_id, pozo, rareza, media, numero, veces, brillante, creado";
const COLS_GACHA = "gastados, fragmentos, canjeados, premios, piedad_anime, piedad_manga, diaria, racha";
let conMisiones = true, conRegalos = true, con092 = true, conNavidad = true, conExtra = true;   // lo que tiene la base de datos
// 0.9.10 (2026-12-19-navidad.sql): el adviento de Navidad
export const hayNavidad = () => conNavidad;
// 0.9.2 (2026-12-08-perfil-gacha.sql): Eclipse, calendario y brillante en el intercambio

export async function cartasDe(usuario) {
  const pide = (c) => todas(() => sb.from("cartas").select(c).eq("usuario", usuario).order("numero"));
  if (!conRegalos) return pide(COLS_CARTA);
  if (con092) {
    try { return await pide(COLS_CARTA + ", despierta, eclipse"); }
    catch (err) { if (!sinColumna(err)) throw err; con092 = false; }
  }
  try { return await pide(COLS_CARTA + ", despierta"); }
  catch (err) { if (!sinColumna(err)) throw err; conRegalos = false; return pide(COLS_CARTA); }
}

export async function gachaDe(usuario) {
  const pide = (c) => sb.from("gacha").select(c).eq("usuario", usuario).maybeSingle();
  // 1.0 (AB y AC): los tickets de votar y del aniversario
  if (conExtra && conNavidad && con096 && conMisiones && conRegalos && con092) {
    const r = await pide(COLS_GACHA + ", misiones, regalos, busca, calendario, cal_dia, cal_tickets, invitaciones, adviento, adviento_tickets, extra_tickets");
    if (!r.error) return r.data;
    if (!sinColumna(r.error)) throw r.error;
    conExtra = false;
  }
  // 0.9.10: el adviento de Navidad (sin la migración, sin él)
  if (conNavidad && con096 && conMisiones && conRegalos && con092) {
    const r = await pide(COLS_GACHA + ", misiones, regalos, busca, calendario, cal_dia, cal_tickets, invitaciones, adviento, adviento_tickets");
    if (!r.error) return r.data;
    if (!sinColumna(r.error)) throw r.error;
    conNavidad = false;
  }
  // 0.9.6: los tickets de las invitaciones
  if (con096 && conMisiones && conRegalos && con092) {
    const r = await pide(COLS_GACHA + ", misiones, regalos, busca, calendario, cal_dia, cal_tickets, invitaciones");
    if (!r.error) return r.data;
    if (!sinColumna(r.error)) throw r.error;
    con096 = false;
  }
  let r = await pide(COLS_GACHA + (conMisiones ? ", misiones" : "") + (conMisiones && conRegalos ? ", regalos, busca" : "") + (conMisiones && conRegalos && con092 ? ", calendario, cal_dia, cal_tickets" : ""));
  if (r.error && con092 && sinColumna(r.error)) { con092 = false; r = await pide(COLS_GACHA + (conMisiones ? ", misiones" : "") + (conMisiones && conRegalos ? ", regalos, busca" : "")); }
  if (r.error && conRegalos && sinColumna(r.error)) { conRegalos = false; r = await pide(COLS_GACHA + (conMisiones ? ", misiones" : "")); }
  if (r.error && conMisiones && sinColumna(r.error)) { conMisiones = false; r = await pide(COLS_GACHA); }
  if (r.error) throw r.error;
  return r.data;
}

async function llama(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw traduceGacha(error);
  return data;
}
// 1.0.3: la carta la sortea la base (2027-01-04-gacha-servidor.sql). `sorteo` da null si
// aún no puede (sin la migración o con el pozo sin rellenar): entonces, como antes
let conSorteo = true;
const sinSorteo = (error) => { if (sinFuncion(error)) { conSorteo = false; return true; } return /kiroku_gacha_vacio/.test(error?.message || ""); };
async function sorteo(nombre, args) {
  if (!conSorteo) return null;
  const { data, error } = await sb.rpc(nombre, args);
  if (!error) return data;
  if (sinSorteo(error)) return null;
  throw traduceGacha(error);
}
export const tira = (pozo, n, set = null, diaria = null) => sorteo("kiroku_tira", { p_pozo: pozo, p_n: n, p_set: set, p_diaria: diaria });
export const abreCasilla = (dia, pozo = "anime") => sorteo("kiroku_adviento_abre", { p_dia: dia, p_pozo: pozo });
export const setsBase = async (ids) => await sorteo("kiroku_sets", { p_sets: ids }) || {};
// Rellenar el pozo (pozo.js, solo el admin). null si no se puede
// 1.0.3 (2027-01-06): historial del Gacha, errores de la web e imagen del enlace
// público. Sin la migración: null o false, y la web sigue como antes.
export async function historialGacha(usuario) {
  const { data, error } = await sb.from("gacha_historial").select("media_id, titulo, pozo, rareza, via, nueva, brilla, eclipse, tras, creado").eq("usuario", usuario).order("id", { ascending: false }).limit(200);
  if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
  return data;
}
export async function mandaFallo({ mensaje, donde, vista, version, navegador }) {
  const { error } = await sb.rpc("kiroku_fallo", { p_mensaje: mensaje, p_donde: donde, p_vista: vista, p_version: version, p_navegador: navegador });
  if (error) throw error;
}
export async function fallosWeb() {
  const { data, error } = await sb.rpc("kiroku_fallos");
  if (error) { if (sinFuncion(error)) return null; throw traduce(error); }
  return data;
}
export async function quitaFallos(huella = null) {
  const { error } = await sb.rpc("kiroku_fallos_quita", { p_huella: huella });
  if (error) throw traduce(error);
}
export async function guardaImagen(b64) {
  const { error } = await sb.rpc("kiroku_imagen_guarda", { p_img: b64 });
  if (error) { if (sinFuncion(error)) return false; throw traduce(error); }
  return true;
}
export async function pozoEstado() {
  const { data, error } = await sb.rpc("kiroku_pozo_estado");
  return error ? null : data;
}
export async function pozoGuarda(pozo, lista, { general = false, set = null, fin = false } = {}) {
  const { data, error } = await sb.rpc("kiroku_pozo_guarda", { p_pozo: pozo, p_lista: lista, p_general: general, p_set: set, p_fin: fin });
  if (error) throw error;
  return data;
}
export const invoca = (pozo, cartas, diaria = null) => llama("kiroku_invoca", { p_pozo: pozo, p_cartas: cartas, p_diaria: diaria });
export const canjea = (tickets = 1) => llama("kiroku_canjea", { p_tickets: tickets });
// Calendario (0.9.2): `dia` es la fecha de hoy del navegador
export const calendario = (dia) => llama("kiroku_calendario", { p_dia: dia });
// null si la base dice que no está completo (su lista ha cambiado y la nuestra es de ayer)
export async function premia(set) {
  const { data, error } = await sb.rpc("kiroku_premio", { p_set: set });
  if (error && /te faltan cartas|kiroku_gacha_vacio/.test(error.message || "")) return null;
  if (error) throw traduceGacha(error);
  return data;
}
// Navidad (0.9.10): abrir la casilla `dia`; en la del 25 y la del 6, con la carta que sale
export async function adviento(dia, carta = null) {
  const { data, error } = await sb.rpc("kiroku_adviento", { p_dia: dia, p_carta: carta });
  if (error && sinFuncion(error)) { conNavidad = false; throw new Error("El calendario de adviento aún no está listo. Vuelve a intentarlo en un rato."); }
  if (error) throw traduceGacha(error);
  return data;
}
export const despierta = (ids) => llama("kiroku_despierta", { p_ids: ids });
export const pule = (id) => llama("kiroku_pule", { p_media: id });
export const recibeRegalo = (reco) => llama("kiroku_recibe_regalo", { p_reco: reco });
export const ponBusca = (items) => llama("kiroku_busca", { p_items: items });
// Lo recaudado en Ko-fi (2026-12-17-apoyo): { total, pagos, ultimo } o null si
// la base de datos aún no lo tiene (Apoyar usa entonces lo de config.js)
export async function apoyo() {
  const { data, error } = await sb.rpc("kiroku_apoyo");
  return error || !data ? null : { total: +data.total || 0, pagos: +data.pagos || 0, ultimo: data.ultimo || null };
}
export const ponEmblema = (url, id) => llama("kiroku_emblema", { p_url: url, p_media: id });
// La foto de perfil: un personaje (con la brillante de su título) o, con url
// null, la de tu cuenta de Discord o Google
export const ponFotoPerfil = async (url, id) => llama("kiroku_foto", { p_url: url, p_media: id, p_cuenta: url ? null : await avatarProveedor() });

// Intercambios: las propuestas que me hacen y las que hago (sin hacer)
const COLS_CAMBIO = "id, de, para, da, pide, rareza, da_media, pide_media, hecho, creado";
export async function intercambiosDe(yo) {
  const pide = (col, otro) => sb.from("intercambios").select(`${COLS_CAMBIO}${con092 ? ", da_brilla, pide_brilla" : ""}, otro:perfiles!intercambios_${otro}_fkey(${PERFIL_CORTO})`).eq(col, yo).is("hecho", null).order("creado", { ascending: false });
  let [a, b] = await Promise.all([pide("para", "de"), pide("de", "para")]);
  if (con092 && (sinColumna(a.error) || sinColumna(b.error))) { con092 = false; [a, b] = await Promise.all([pide("para", "de"), pide("de", "para")]); }
  if (a.error || b.error) throw traduceGacha(a.error || b.error);
  return { recibidos: a.data, enviados: b.data };
}
export const propone = (para, da, quiero) => llama("kiroku_propone", { p_para: para, p_da: da, p_pide: quiero });
export const intercambia = (id) => llama("kiroku_intercambia", { p_id: id });
export const retiraCambio = (id) => llama("kiroku_retira", { p_id: id });

// ── Logros guardados y misiones ──────────────────────────────────────────
// Conjunto de ids, o null si la base de datos aún no tiene la tabla
export async function logrosDe(usuario) {
  const { data, error } = await sb.from("logros").select("logro").eq("usuario", usuario);
  return error ? null : new Set(data.map((r) => r.logro));
}
export async function guardaLogros(ids) {
  const { error } = await sb.from("logros").upsert(ids.map((logro) => ({ logro })), { onConflict: "usuario,logro", ignoreDuplicates: true });
  if (error) throw traduce(error);
}
export const misionesDe = (semana, base) => llama("kiroku_misiones", { p_semana: semana, p_base: base });
export const cobraMision = (semana, mision) => llama("kiroku_mision_cobra", { p_semana: semana, p_mision: mision });

// ── Cosméticos, listas y enlace público ──────────────────────────────────
export const cosmeticos = (marco, fondo, titulo, banner = null) => llama("kiroku_cosmeticos", { p_marco: marco, p_fondo: fondo, p_titulo: titulo, ...(hayBanner() ? { p_banner: banner } : {}) });

const COLS_LISTA = "id, usuario, nombre, descripcion, numerada, ve, items, editado";
export async function listasDe(usuario) {
  const { data, error } = await sb.from("listas").select(COLS_LISTA).eq("usuario", usuario).order("editado", { ascending: false });
  if (error) throw /PGRST205|42P01|does not exist|Could not find the table/.test((error.code || "") + error.message) ? new Error("Falta actualizar la base de datos para las listas.") : traduce(error);
  return data;
}
export async function creaLista(l) {
  const { data, error } = await sb.from("listas").insert(l).select(COLS_LISTA).single();
  if (error) throw traduceLista(error);
  return data;
}
export async function cambiaLista(id, cambios) {
  const { data, error } = await sb.from("listas").update(cambios).eq("id", id).select(COLS_LISTA).single();
  if (error) throw traduceLista(error);
  return data;
}
export async function borraLista(id) {
  const { error } = await sb.from("listas").delete().eq("id", id);
  if (error) throw traduceLista(error);
}
function traduceLista(error) {
  const m = error?.message || "";
  if (/kiroku_listas_tope/.test(m)) return new Error("Has llegado al límite de 40 listas.");
  if (/listas_items_check/.test(m)) return new Error("Una lista admite hasta 100 títulos.");
  if (/listas_nombre_check/.test(m)) return new Error("El nombre va de 1 a 60 caracteres.");
  return traduce(error);
}

// El resumen que ve cualquiera con el enlace (null si no está activado)
export async function publico(alias) {
  const { data, error } = await sb.rpc("kiroku_publico", { p_alias: alias });
  if (error) throw /PGRST202|Could not find the function/.test((error.code || "") + error.message) ? new Error("Los enlaces públicos aún no están disponibles.") : traduce(error);
  return data;
}

// «el martes a las 18:40» (o «mañana a las…», «hoy a las…»)
export function fechaLibre(t) {
  const d = new Date(t), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = Math.round((new Date(d).setHours(0, 0, 0, 0) - hoy) / 864e5);
  const hora = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const dia = dias <= 0 ? "hoy" : dias === 1 ? "mañana" : `el ${d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric" })}`;
  return `${dia} a las ${hora}`;
}

function traduceGacha(error) {
  const m = error?.message || String(error);
  if (/kiroku_cosmetico: /.test(m)) return new Error(m.split("kiroku_cosmetico: ")[1].replace(/^./, (c) => c.toUpperCase()) + ".");
  if (/perfiles_titulo_check/.test(m)) return new Error("El título va de 1 a 28 caracteres.");
  if (/kiroku_gacha_vacio|permission denied for function kiroku_(invoca|adviento)/.test(m)) return new Error("El Gacha se está preparando: prueba en un rato.");
  if (/kiroku_gacha_set: ese set no/.test(m)) return new Error("Ese set ya no está esta semana: recarga la página.");
  if (/kiroku_gacha_diaria: la tirada de hoy/.test(m)) return new Error("La tirada de hoy ya está hecha.");
  if (/kiroku_gacha_diaria: fecha/.test(m)) return new Error("La fecha de tu dispositivo no cuadra: revisa el reloj.");
  if (/kiroku_pule/.test(m)) return new Error("Solo se puede pulir una carta despertada que no sea ya brillante.");
  if (/kiroku_regalo/.test(m)) return new Error("Ese regalo ya no está.");
  if (/kiroku_cambio_repetida/.test(m)) return new Error("Una de las dos cartas ya no está (o ya no es brillante).");
  if (/kiroku_cambio_eclipse/.test(m)) return new Error("La carta Eclipse no se cambia.");
  if (/kiroku_adviento_abierta/.test(m)) return new Error("Esa casilla ya está abierta.");
  if (/kiroku_adviento_carta: esa ya/.test(m)) return new Error("Esa carta ya la tienes brillante: vuelve a intentarlo.");
  if (/kiroku_adviento_carta/.test(m)) return new Error("No se pudo preparar la carta: vuelve a intentarlo.");
  if (/kiroku_adviento_fecha: aún/.test(m)) return new Error("Esa casilla aún no se puede abrir.");
  if (/kiroku_adviento_fecha: el evento/.test(m)) return new Error("El calendario de adviento no está abierto ahora.");
  if (/kiroku_adviento_fecha/.test(m)) return new Error("Esa casilla no es la de hoy. Si es medianoche, espera un minuto; si no, revisa la hora de tu dispositivo.");
  if (/kiroku_calendario: el de hoy/.test(m)) return new Error("El calendario de hoy ya está recogido.");
  if (/kiroku_calendario: fecha/.test(m)) return new Error("La fecha de tu dispositivo no cuadra: revisa el reloj.");
  if (/kiroku_cambio_rareza/.test(m)) return new Error("Las dos tienen que ser de la misma rareza.");
  if (/kiroku_cambio_semana/.test(m)) {
    // 0.9.5: «(yo|otro) fecha en UTC»; antes, sin decir de quién
    const x = /\((yo|otro) (\S+)\)/.exec(m), libre = x && Date.parse(x[2]);
    if (!x) return new Error("Ya se han hecho tres intercambios esta semana.");
    const cuando = libre ? ` Se libera uno ${fechaLibre(libre)}.` : "";
    return new Error(x[1] === "yo" ? `Ya has hecho tus tres intercambios de estos 7 días.${cuando}` : `La otra persona ya ha hecho sus tres intercambios de estos 7 días.${cuando}`);
  }
  if (/kiroku_cambio_tope/.test(m)) return new Error("Tienes 10 propuestas sin respuesta: retira alguna.");
  if (/kiroku_cambio_no_acepta/.test(m)) return new Error("No acepta propuestas tuyas (lo decide en «Quién puede recomendarme»).");
  if (/kiroku_cambio_id/.test(m)) return new Error("Esa propuesta ya no está.");
  if (/intercambios_uno_idx/.test(m)) return new Error("Ya le habías propuesto ese cambio.");
  if (/kiroku_cambio/.test(m)) return new Error("No se puede proponer ese intercambio.");
  if (/kiroku_gacha_canje/.test(m)) return new Error("No tienes fragmentos suficientes.");
  if (/kiroku_gacha_tope/.test(m)) return new Error("Has llegado al límite de 8000 cartas.");
  if (/kiroku_gacha_tickets/.test(m)) return new Error("No tienes tickets suficientes.");
  if (/PGRST202|Could not find the function/.test(m)) return new Error("Falta actualizar la base de datos para el Gacha.");
  return traduce(error);
}

// ── Fotos de eventos (0.9.3, punto 29) ───────────────────────────────────
// Los ficheros van en el cajón privado «fotos» de Storage (carpeta = tu id) y
// cada foto tiene su fila en `fotos` (pie, tamaño). El supabase-js propio no
// trae Storage (herramientas/supabase.sh): son cuatro llamadas a su API con
// fetch. La página de pruebas trae su imitación (sb.cajon). Para verlas se
// firman direcciones que duran una hora (el cajón no es público).
const CAJON = "fotos";
export const MAX_FOTOS = 3;
const sinTabla = (error) => ["PGRST205", "42P01"].includes(error?.code) || /Could not find the table/.test(error?.message || "");
let fotosSi = true;
export const hayFotos = () => fotosSi;
async function cabeceras(mas = {}) {
  const { data } = await sb.auth.getSession();
  const t = data?.session?.access_token;
  if (!t) throw new Error("La sesión ha caducado: vuelve a entrar.");
  return { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${t}`, ...mas };
}
async function pide(ruta, opciones) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/${ruta}`, opciones);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw traduce({ message: j?.message || j?.error || `Storage respondió ${r.status}` });
  return j;
}
const cajon = () => sb.cajon ? sb.cajon(CAJON) : {
  sube: async (ruta, blob) => pide(`object/${CAJON}/${ruta}`, { method: "POST", headers: await cabeceras({ "Content-Type": blob.type, "x-upsert": "false", "cache-control": "max-age=31536000" }), body: blob }),
  borra: async (rutas) => pide(`object/${CAJON}`, { method: "DELETE", headers: await cabeceras({ "Content-Type": "application/json" }), body: JSON.stringify({ prefixes: rutas }) }),
  firma: async (rutas, segundos) => (await pide(`object/sign/${CAJON}`, { method: "POST", headers: await cabeceras({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: segundos, paths: rutas }) }))
    .map((x) => ({ ruta: x.path, url: x.signedURL ? `${SUPABASE_URL}/storage/v1${x.signedURL}` : null })),
  lista: async (prefijo) => (await pide(`object/list/${CAJON}`, { method: "POST", headers: await cabeceras({ "Content-Type": "application/json" }), body: JSON.stringify({ prefix: prefijo, limit: 100 }) }))
    .map((x) => `${prefijo}/${x.name}`),
};
// Direcciones firmadas: una hora; se piden otra vez a los 50 minutos
const firmadas = new Map();
async function conUrl(filas) {
  const faltan = filas.map((f) => f.ruta).filter((r) => !(firmadas.get(r)?.hasta > Date.now()));
  if (faltan.length) {
    const l = await cajon().firma(faltan, 3600);
    for (const x of l) if (x.url) firmadas.set(x.ruta, { url: x.url, hasta: Date.now() + 50 * 60e3 });
  }
  return filas.map((f) => ({ ...f, url: firmadas.get(f.ruta)?.url || null }));
}
// Las fotos de alguien, si te deja verlas (si no, ninguna: lo decide la base de datos)
export async function fotosDe(usuario) {
  const { data, error } = await sb.from("fotos").select("id, usuario, ruta, pie, ancho, alto, creado").eq("usuario", usuario).order("creado");
  if (error) { if (sinTabla(error)) { fotosSi = false; return []; } throw traduce(error); }
  fotosSi = true;
  return data.length ? conUrl(data) : [];
}
// `foto`: lo que da fotos.js (blob ya reducido). Primero el fichero y luego la
// fila; si la fila falla, se borra el fichero.
export async function subeFoto(yo, foto, pie = "") {
  const ruta = `${yo}/${crypto.randomUUID()}.${foto.ext}`;
  try { await cajon().sube(ruta, foto.blob); } catch (err) { throw traduce(err); }
  const { data, error } = await sb.from("fotos").insert({ usuario: yo, ruta, pie: pie.slice(0, 140), ancho: foto.ancho, alto: foto.alto }).select("id, usuario, ruta, pie, ancho, alto, creado").single();
  if (error) { await cajon().borra([ruta]).catch(() => {}); throw traduce(error); }
  return (await conUrl([data]))[0];
}
export async function borraFoto(foto) {
  await cajon().borra([foto.ruta]);
  const { error } = await sb.from("fotos").delete().eq("id", foto.id);
  if (error) throw traduce(error);
  firmadas.delete(foto.ruta);
}
export async function pieFoto(id, pie) {
  const { error } = await sb.from("fotos").update({ pie: pie.slice(0, 140) }).eq("id", id);
  if (error) throw traduce(error);
}
// Quién las ve: 'todos', 'archivo' (lo de serie) o 'nadie'
export async function fotosVe(yo) {
  const { data, error } = await sb.from("perfiles").select("fotos_ve").eq("id", yo).maybeSingle();
  if (error) { if (sinColumna(error)) { fotosSi = false; return null; } throw traduce(error); }
  return data?.fotos_ve || "archivo";
}
export async function ponFotosVe(yo, v) {
  const { error } = await sb.from("perfiles").update({ fotos_ve: v }).eq("id", yo);
  if (error) throw traduce(error);
}
// Ficheros sin fila (una subida que se cortó a medias): se borran, que si no
// ocupan sitio y cuentan para el tope de 3
export async function limpiaFotos(yo, filas) {
  const quedan = new Set(filas.map((f) => f.ruta));
  const sobran = (await cajon().lista(yo)).filter((r) => !quedan.has(r));
  if (sobran.length) await cajon().borra(sobran);
  return sobran.length;
}
// Al borrar la cuenta: los ficheros no se van solos con el perfil
export async function borraTodasFotos(yo) {
  if (!fotosSi) return;
  const l = await cajon().lista(yo).catch(() => []);
  if (l.length) await cajon().borra(l);
}

// ── Amigos (0.9.4) ───────────────────────────────────────────────────────
// Las solicitudes y amistades en las que estás tú (null si la base de datos
// aún no tiene la tabla). Cada fila trae los dos perfiles.
const COLS_AMISTAD = `de, para, aceptada, creado, perfil_de:perfiles!amistades_de_fkey(${PERFIL_CORTO}), perfil_para:perfiles!amistades_para_fkey(${PERFIL_CORTO})`;
export async function amistades() {
  const { data, error } = await sb.from("amistades").select(COLS_AMISTAD).order("creado", { ascending: false });
  if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
  return data;
}
async function rpc(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw traduce(error);
  return data;
}
// 'pedida' o 'amigos' (si el otro ya te la había pedido)
export const pideAmistad = (id) => rpc("kiroku_pide_amistad", { p_para: id });
export const aceptaAmistad = (id) => rpc("kiroku_acepta_amistad", { p_de: id });
// Rechazar, cancelar o dejar de ser amigos: la fila, esté en el sentido que esté
export async function quitaAmistad(yo, otro) {
  const [a, b] = await Promise.all([
    sb.from("amistades").delete().eq("de", yo).eq("para", otro),
    sb.from("amistades").delete().eq("de", otro).eq("para", yo),
  ]);
  if (a.error || b.error) throw traduce(a.error || b.error);
}

// ── Me gusta en los comentarios (0.9.4) ──────────────────────────────────
// Los de los comentarios de `dueno` (los que te deja ver), con quién los dio
export async function megustaDe(dueno) {
  const { data, error } = await sb.from("megusta").select(`entrada, usuario, creado, quien:perfiles!megusta_usuario_fkey(${PERFIL_CORTO})`).eq("dueno", dueno).order("creado", { ascending: false });
  if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
  return data;
}
// Los de unas entradas sueltas (la actividad de Gente), de 100 en 100
export async function megustaEnEntradas(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from("megusta").select("entrada, usuario").in("entrada", ids.slice(i, i + 100));
    if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
    out.push(...data);
  }
  return out;
}
export async function ponMegusta(yo, entrada, si) {
  const { error } = si ? await sb.from("megusta").insert({ entrada }) : await sb.from("megusta").delete().eq("entrada", entrada).eq("usuario", yo);
  if (error && !(si && /megusta_pkey|duplicate key/.test(error.message))) throw traduce(error);
}

// ── Normas, reportes, avisos y admin (0.9.4) ─────────────────────────────
export const reporta = (entrada) => rpc("kiroku_reporta", { p_entrada: entrada });
// Lo que ya has reportado (para no ofrecerlo otra vez): conjunto de ids
export async function misReportes() {
  const { data, error } = await sb.from("reportes").select("entrada");
  return error ? new Set() : new Set(data.map((r) => r.entrada));
}
// Lo que te ha llegado del admin: comentario ocultado, aviso o baneo
export async function misAvisos(yo) {
  const { data, error } = await sb.from("avisos").select("id, tipo, texto, titulo, hasta, creado").eq("para", yo).order("creado");
  if (error) { if (sinRelacion(error)) return []; throw traduce(error); }
  return data;
}
export async function borraAvisos(ids) {
  const { error } = await sb.from("avisos").delete().in("id", ids);
  if (error) throw traduce(error);
}
export async function soyAdmin() {
  const { data, error } = await sb.rpc("kiroku_soy_admin");
  return !error && data === true;
}
export async function reportesAbiertos() {
  const { data, error } = await sb.rpc("kiroku_reportes_abiertos");
  return error ? 0 : data || 0;
}
export const reportes = () => rpc("kiroku_reportes", {});
// accion: 'descarta' | 'oculta' | 'avisa' | 'banea' (dias: 0 = para siempre)
export const modera = (entrada, accion, texto = null, dias = null) => rpc("kiroku_modera", { p_entrada: entrada, p_accion: accion, p_texto: texto, p_dias: dias });
export const desbanea = (usuario) => rpc("kiroku_desbanea", { p_usuario: usuario });

// ── 0.9.5 (2026-12-11-admin-y-cambios.sql) ───────────────────────────────
// Sin la migración, lo nuevo no está: cada función lo dice con null/[] y la
// web sigue como la 0.9.4.
const sinFuncion = (error) => error?.code === "PGRST202" || /Could not find the function/.test(error?.message || "");
let con095 = true;
const sin095 = (error) => { if (sinFuncion(error) || sinRelacion(error)) { con095 = false; return true; } return false; };

// Cuántos intercambios llevas en 7 días y cuándo se libera el siguiente; lo
// mismo de cada uno con quien tienes una propuesta abierta
export async function cupoCambios() {
  if (!con095) return null;
  const { data, error } = await sb.rpc("kiroku_cupo_cambios");
  if (error) { if (sin095(error)) return null; throw traduceGacha(error); }
  return data;
}
// Lo que contestaron a tus propuestas (hecho / rechazado)
export async function avisosCambio(yo) {
  if (!con095) return [];
  const { data, error } = await sb.from("avisos_cambio").select(`id, tipo, da, pide, rareza, da_media, pide_media, da_brilla, pide_brilla, creado, otro:perfiles!avisos_cambio_otro_fkey(${PERFIL_CORTO})`)
    .eq("para", yo).order("creado");
  if (error) { if (sin095(error)) return []; throw traduceGacha(error); }
  return data;
}
export async function borraAvisosCambio(ids) {
  const { error } = await sb.from("avisos_cambio").delete().in("id", ids);
  if (error && !sin095(error)) throw traduceGacha(error);
}
// Los intercambios hechos en los últimos 7 días (los dos sentidos). No pide
// la migración: la tabla y su regla de lectura son de la 0.9.1.
export async function cambiosHechos(yo) {
  const desde = new Date(Date.now() - 7 * 864e5).toISOString();
  const pide = (col, otro) => sb.from("intercambios").select(`${COLS_CAMBIO}, otro:perfiles!intercambios_${otro}_fkey(${PERFIL_CORTO})`).eq(col, yo).gt("hecho", desde);
  const [a, b] = await Promise.all([pide("para", "de"), pide("de", "para")]);
  if (a.error || b.error) throw traduceGacha(a.error || b.error);
  return [...a.data.map((t) => ({ ...t, mia: false })), ...b.data.map((t) => ({ ...t, mia: true }))].sort((x, y) => Date.parse(y.hecho) - Date.parse(x.hecho));
}
// Uso de AniList: suma lo de un día (la base de datos recorta lo raro)
export async function mandaUso(dia, anilist, fallos, cache, version) {
  if (!con095) return false;
  const { error } = await sb.rpc("kiroku_uso", { p_dia: dia, p_anilist: anilist, p_fallos: fallos, p_cache: cache, p_version: version });
  if (error) { if (sin095(error)) return false; throw traduce(error); }
  return true;
}
export async function datosAdmin(dias = 14) {
  const { data, error } = await sb.rpc("kiroku_admin_datos", { p_dias: dias });
  if (error) { if (sinFuncion(error)) throw new Error("Falta ejecutar la migración 2026-12-11-admin-y-cambios.sql."); throw traduce(error); }
  return data;
}
// Quién tiene cada carta de `ids` (de los álbumes que te dejan ver): mapa id → [{ perfil, veces, eclipse }]
export async function quienTiene(ids, yo) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const cartas = await todas(() => sb.from("cartas").select("usuario, media_id, veces, eclipse").in("media_id", ids).neq("usuario", yo))
    .catch(() => todas(() => sb.from("cartas").select("usuario, media_id, veces").in("media_id", ids).neq("usuario", yo)));
  const us = [...new Set(cartas.map((c) => c.usuario))];
  if (!us.length) return mapa;
  const { data, error } = await sb.from("perfiles").select(PERFIL_CORTO).in("id", us);
  if (error) throw traduce(error);
  const perfiles = new Map(data.map((p) => [p.id, p]));
  for (const c of cartas) {
    const p = perfiles.get(c.usuario);
    if (!p) continue;
    if (!mapa.has(c.media_id)) mapa.set(c.media_id, []);
    mapa.get(c.media_id).push({ perfil: p, veces: c.veces, eclipse: Boolean(c.eclipse) });
  }
  return mapa;
}

// ── Cuentas enlazadas (0.9.4, B2) ────────────────────────────────────────
// Para enlazar, Supabase tiene que tener activado «manual linking»
export async function identidades() {
  const { data, error } = await sb.auth.getUserIdentities();
  if (error) throw traduce(error);
  return data?.identities || [];
}
// Vuelve a la misma dirección que el login (la que admite Supabase) y, al
// arrancar, app.js lleva a la pestaña Cuenta
export async function enlaza(proveedor) {
  try { sessionStorage.setItem("kiroku:enlazando", proveedor); } catch {}
  const { error } = await sb.auth.linkIdentity({ provider: proveedor, options: { redirectTo: location.origin + location.pathname } });
  if (error) { try { sessionStorage.removeItem("kiroku:enlazando"); } catch {} throw traduce(error); }
}
export async function desenlaza(identidad) {
  const { error } = await sb.auth.unlinkIdentity(identidad);
  if (error) throw traduce(error);
}

// ── 0.9.6 (2026-12-12-invitaciones-y-semana.sql) ─────────────────────────
// Sin la migración no hay invitaciones ni ranking: null y la web lo esconde.
let con096 = true;
export const hay096 = () => con096;
const sin096 = (error) => { if (sinFuncion(error) || sinRelacion(error)) { con096 = false; return true; } return false; };
function traduceInv(error) {
  const m = error?.message || String(error);
  if (/kiroku_inv_ya/.test(m)) return new Error("Ya tienes a alguien apuntado como quien te invitó.");
  if (/kiroku_inv_plazo/.test(m)) return new Error("Solo se puede decir en los 7 primeros días de la cuenta.");
  if (/kiroku_inv_alias/.test(m)) return new Error("No hay nadie con ese alias.");
  if (/kiroku_inv_tu/.test(m)) return new Error("No puedes invitarte a ti.");
  if (/kiroku_inv_nuevo/.test(m)) return new Error(`${/@\S+/.exec(m)?.[0] || "Esa persona"} llegó a KIROKU después que tú.`);
  return traduce(error);
}
// Quién te invitó, a quién has invitado y cuánto les falta; de paso, la base
// de datos cobra lo que ya esté cumplido (en `ahora`, con la fila del gacha)
export async function invitaciones() {
  if (!con096) return null;
  const { data, error } = await sb.rpc("kiroku_invitaciones");
  if (error) { if (sin096(error)) return null; throw traduceInv(error); }
  return data;
}
// Una vez, en los 7 primeros días. Devuelve el perfil corto de quien invitó
export async function invitadoPor(alias) {
  const { data, error } = await sb.rpc("kiroku_invitado_por", { p_alias: alias });
  if (error) { if (sin096(error)) return null; throw traduceInv(error); }
  return data;
}
// Ranking: { lunes, esta: [...], pasada: [...] } de la gente que ves y tú
export async function semana() {
  if (!con096) return null;
  const { data, error } = await sb.rpc("kiroku_semana");
  if (error) { if (sin096(error)) return null; throw traduce(error); }
  return data;
}

// ── Aviso de honestidad del ranking (0.9.9, 2026-12-15-ranking-mes.sql) ──
// Sin la migración: null (la web no enseña el aviso).
export async function avisoRankingLeido(yo) {
  const { data, error } = await sb.from("ranking_aviso").select("usuario").eq("usuario", yo).maybeSingle();
  if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
  return Boolean(data);
}
export async function apuntaAvisoRanking(opinion) {
  const { error } = await sb.from("ranking_aviso").insert({ opinion: String(opinion || "").slice(0, 1000) });
  if (error && !/duplicate key|23505/.test(error.code + error.message)) throw traduce(error);
}
// Las opiniones (solo el admin las ve todas): [{ usuario, leido, opinion, perfil }]
export async function opinionesRanking() {
  const { data, error } = await sb.from("ranking_aviso").select("usuario, leido, opinion").order("leido", { ascending: false });
  if (error) { if (sinRelacion(error)) return null; throw traduce(error); }
  const ids = [...new Set(data.map((x) => x.usuario))];
  const ps = ids.length ? (await sb.from("perfiles").select("id, alias, nombre, avatar_url").in("id", ids)).data || [] : [];
  const m = new Map(ps.map((p) => [p.id, p]));
  return data.map((x) => ({ ...x, perfil: m.get(x.usuario) || null }));
}

// ── Diario con fechas (1.0, C; 2026-12-22-diario.sql) ─────────────────────
// Qué día vio `usuario` cada episodio desde `desde` (AAAA-MM-DD). Filas
// { dia, media_id, manga, desde, hasta, termina } y, en el tuyo, `cuando`.
// Sin la migración, null (el Perfil no enseña el diario).
let conDiario = true;
export async function diario(usuario, desde) {
  if (!conDiario) return null;
  const { data, error } = await sb.rpc("kiroku_diario", { p_usuario: usuario, p_desde: desde });
  if (error) { if (sinFuncion(error)) { conDiario = false; return null; } throw traduce(error); }
  return Array.isArray(data) ? data : [];
}

// ── Notas por episodio (1.0, A; 2026-12-23-notas.sql) ─────────────────────
// Las de un título que puedes leer: { notas: [...], bloqueadas: [{ episodio, n }] }.
// Sin la migración, null (la ficha no enseña las notas).
let conNotas = true;
export const hayNotas = () => conNotas;
const ERR_NOTA = { kiroku_nota_puntos: "La puntuación va de 0 a 10, de medio en medio.", kiroku_nota_llega: "Solo puedes dejar notas en episodios a los que ya has llegado.", kiroku_nota_texto: "La nota va de 1 a 500 caracteres.",
  kiroku_nota_tope: "Ya tienes 2000 notas: borra alguna para dejar más.", kiroku_nota_falta: "Esa nota ya no está.", kiroku_nota_sesion: "Hace falta una sesión." };
const traduceNota = (error) => {
  const m = (error?.message || String(error));
  const k = Object.keys(ERR_NOTA).find((x) => m.includes(x));
  return k ? new Error(ERR_NOTA[k]) : traduce(error);
};
export async function notas(media) {
  if (!conNotas) return null;
  const { data, error } = await sb.rpc("kiroku_notas", { p_media: media });
  if (error) { if (sinFuncion(error)) { conNotas = false; return null; } throw traduceNota(error); }
  return { notas: data?.notas || [], bloqueadas: data?.bloqueadas || [], puntua: Boolean(data?.puntua) };
}
// `nota` (0-10, opcional) y editar: 2027-01-03-notas-y-cambios.sql; `notas()` dice en `puntua` si está
export async function escribeNota(media, episodio, texto, responde = null, nota = null) {
  const { data, error } = await sb.rpc("kiroku_nota_escribe", { p_media: media, p_episodio: episodio, p_texto: texto, p_responde: responde, ...(nota == null ? {} : { p_nota: nota }) });
  if (error) throw traduceNota(error);
  return data;
}
export async function editaNota(id, texto, nota = null) {
  const { data, error } = await sb.rpc("kiroku_nota_edita", { p_id: id, p_texto: texto, p_nota: nota });
  if (error) throw traduceNota(error);
  return data;
}
export async function borraNota(id) {
  const { error } = await sb.rpc("kiroku_nota_borra", { p_id: id });
  if (error) throw traduceNota(error);
}

// ── Reacciones y bloquear (1.0, F y H; 2026-12-24-reacciones-bloqueos.sql) ──
// Sin la migración: hayBloqueos() da false y lo que lee devuelve null.
let conBloqueos = true;
export const hayBloqueos = () => conBloqueos;
const ERR_BLOQ = { kiroku_bloqueo_admin: "Al admin no se le puede bloquear.", kiroku_bloqueo_tope: "Ya tienes 500 bloqueados.",
  kiroku_bloqueo_quien: "Esa cuenta ya no está.", kiroku_reac_falta: "Eso ya no se puede ver.", kiroku_reac_emoji: "Esa reacción no existe.",
  kiroku_baneado: "Estás baneado: mientras dure, no puedes reaccionar." };
const traduceBloq = (error) => {
  const m = error?.message || String(error), k = Object.keys(ERR_BLOQ).find((x) => m.includes(x));
  return k ? new Error(ERR_BLOQ[k]) : traduce(error);
};
async function rpcBloq(nombre, args) {
  if (!conBloqueos) return null;
  const { data, error } = await sb.rpc(nombre, args);
  if (error) { if (sinFuncion(error)) { conBloqueos = false; return null; } throw traduceBloq(error); }
  return data;
}
// Cada fila: { entrada, cuenta: { fuego: 2, … }, mia, quien: [...] | null }
export const reacciones = (ids) => ids.length ? rpcBloq("kiroku_reacciones", { p_entradas: ids }) : Promise.resolve([]);
export const reacciona = (entrada, emoji) => rpcBloq("kiroku_reacciona", { p_entrada: entrada, p_emoji: emoji });
export const reaccionesNuevas = (desde) => rpcBloq("kiroku_reacciones_nuevas", { p_desde: desde });
export const bloquea = (id) => rpcBloq("kiroku_bloquea", { p_usuario: id });
export const desbloquea = (id) => rpcBloq("kiroku_desbloquea", { p_usuario: id });
export const bloqueados = () => rpcBloq("kiroku_bloqueados", {});

// ── Calendario en el móvil (1.0, E; 2026-12-28-calendario.sql) ──────────────
// null = sin la migración. El token solo llega al crearlo (se guarda su huella).
export async function calendarioEstado() {
  const { data, error } = await sb.rpc("kiroku_cal_estado");
  if (error) { if (sinFuncion(error)) return null; throw traduce(error); }
  const f = Array.isArray(data) ? data[0] : data;
  return { tiene: Boolean(f?.creado), creado: f?.creado || null, usado: f?.usado || null };
}
export async function calendarioCrea() {
  const { data, error } = await sb.rpc("kiroku_cal_crea");
  if (error) throw traduce(error);
  return String(data || "");
}
export async function calendarioQuita() {
  const { error } = await sb.rpc("kiroku_cal_quita");
  if (error) throw traduce(error);
}

// ── Anime de la temporada y aniversario (1.0, AB y AC; 2026-12-29-temporada-aniversario.sql) ─
// null = sin la migración
const ERR_VOTO = { kiroku_vota_cerrada: "La votación ya no está abierta.", kiroku_vota_nueva: "Tu cuenta es de después de abrirse esta votación: votarás en la siguiente.",
  kiroku_vota_titulo: "Ese título no es de esta temporada o no lo tienes en Visto o Viendo.", kiroku_vota_baneado: "Estás baneado: no puedes votar." };
export async function votacion(temporada = null) {
  const { data, error } = await sb.rpc("kiroku_votacion", temporada ? { p_temporada: temporada } : {});
  if (error) { if (sinFuncion(error)) return null; throw traduce(error); }
  return data;
}
export async function vota(temporada, mediaId) {
  const { data, error } = await sb.rpc("kiroku_vota", { p_temporada: temporada, p_media: mediaId });
  if (error) { const k = Object.keys(ERR_VOTO).find((x) => String(error.message || "").includes(x)); throw k ? new Error(ERR_VOTO[k]) : traduce(error); }
  return data;
}
export async function votaciones() {
  const { data, error } = await sb.rpc("kiroku_votaciones");
  if (error) { if (sinFuncion(error)) return []; throw traduce(error); }
  return data || [];
}
export async function aniversario() {
  const { data, error } = await sb.rpc("kiroku_aniversario");
  if (error) { if (sinFuncion(error)) return null; throw traduce(error); }
  return data;
}

// 1.0 (M): regalos por cobrar (el de la beta y los que vengan). Cobra todos los
// pendientes de una vez: { nuevos: [{motivo, tickets}], tickets, fundador }.
// Sin 2026-12-31-obsequios.sql, null.
export async function obsequios() {
  const { data, error } = await sb.rpc("kiroku_obsequios");
  if (error) { if (sinFuncion(error)) return null; throw traduce(error); }
  return data;
}

// ── Mensajes entre amigos (1.0, O: 2026-12-30-mensajes.sql) ──────────────
// Sin la migración, `hayMensajes()` pasa a false y la web no enseña el chat.
let conMensajes = true;
export const hayMensajes = () => conMensajes;
const ERR_MSJ = {
  kiroku_chat_amigos: "Solo puedes escribir a tus amigos.", kiroku_chat_baneado: "Ahora no puede recibir mensajes.",
  kiroku_chat_texto: "El mensaje tiene que tener de 1 a 1000 caracteres.", kiroku_chat_prisa: "Vas muy rápido: espera un momento antes de seguir.",
  kiroku_chat_tope: "Ya has mandado 300 mensajes hoy. Mañana más.", kiroku_chat_quien: "Esa conversación ya no está.",
  kiroku_chat_cambio: "Ese intercambio ya no está.", kiroku_chat_falta: "Ese mensaje ya no está.", kiroku_baneado: "Estás baneado: no puedes escribir mensajes.",
  kiroku_reporte_tope: "Tienes 30 reportes sin resolver: espera a que el admin los mire.",
};
async function rpcMsj(nombre, args = {}) {
  if (!conMensajes) return null;
  const { data, error } = await sb.rpc(nombre, args);
  if (error) {
    if (sinFuncion(error)) { conMensajes = false; return null; }
    const k = Object.keys(ERR_MSJ).find((x) => String(error.message || "").includes(x));
    throw k ? new Error(ERR_MSJ[k]) : traduce(error);
  }
  return data;
}
export const conversaciones = () => rpcMsj("kiroku_conversaciones");
export const mensajes = (con, antes = null) => rpcMsj("kiroku_mensajes", { p_con: con, p_antes: antes });
// `cambio`: el intercambio al que contesta. Sin la migración del 2027-01-03, el mensaje va sin él
export async function escribe(para, texto, cambio = null) {
  if (cambio) {
    const { data, error } = await sb.rpc("kiroku_escribe", { p_para: para, p_texto: texto, p_cambio: cambio });
    if (!error) return data;
    if (!sinFuncion(error)) {
      const k = Object.keys(ERR_MSJ).find((x) => String(error.message || "").includes(x));
      throw k ? new Error(ERR_MSJ[k]) : traduce(error);
    }
  }
  return rpcMsj("kiroku_escribe", { p_para: para, p_texto: texto });
}
export const borraMensaje = (id) => rpcMsj("kiroku_mensaje_borra", { p_id: id });
export const reportaMensaje = (id) => rpcMsj("kiroku_reporta_mensaje", { p_id: id });
export const reportesMensajes = () => rpcMsj("kiroku_reportes_mensajes");
export const moderaMensaje = (id, accion, texto = null, dias = null) => rpcMsj("kiroku_modera_mensaje", { p_reporte: id, p_accion: accion, p_texto: texto, p_dias: dias });
