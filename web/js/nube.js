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
}) : null;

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
  const nombre = m.custom_claims?.global_name || m.full_name || m.name || m.user_name || (user?.email || "").split("@")[0] || "Operador";
  const alias = String(m.user_name || m.preferred_username || nombre).toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20);
  const avatar = m.avatar_url || m.picture || null;
  return { nombre: nombre.slice(0, 24), alias: alias.length >= 3 ? alias : (alias + "_op").slice(0, 20), avatar: avatar && avatar.startsWith("https://") ? avatar : null };
}

// ── Perfiles ─────────────────────────────────────────────────────────────
const COLS_PERFIL_BASE = "id, alias, nombre, avatar_url, privado, recibe_recos, recos_max, creado";
// Lo que añaden 2026-11-30-fase2, 2026-12-01-banner y 2026-12-04-recuerdos: si aún
// no se han ejecutado, la base de datos no tiene esas columnas y se pide lo de antes.
const COLS_PERFIL = [COLS_PERFIL_BASE, COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico", COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner", COLS_PERFIL_BASE + ", marco, fondo, titulo, escaparate, publico, banner, emblema"];
const sinColumna = (error) => error?.code === "42703" || /column .* does not exist/.test(error?.message || "");
let nivel = COLS_PERFIL.length - 1;
export const hayFase2 = () => nivel >= 1;
export const hayBanner = () => nivel >= 2;
// Despertar, pulir, regalos, intercambio y minifoto
export const hayRecuerdos = () => nivel >= 3;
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

export const COLS_ENTRADA = "id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado, editado";

export const entradasDe = (usuario) =>
  todas(() => sb.from("entradas").select(COLS_ENTRADA).eq("usuario", usuario).order("creado"));

// Para el directorio de operadores basta una versión ligera: sin la ficha
// entera de AniList, solo los campos que usan las estadísticas.
export async function directorio(yo) {
  const [perfiles, filas, recibidos] = await Promise.all([
    // Los perfiles se ven todos; las entradas de un perfil privado solo llegan
    // si te ha dado permiso (lo filtra la base de datos)
    todas(() => sb.from("perfiles").select(COLS_PERFIL[nivel]).order("creado")),
    todas(() => sb.from("entradas").select(`id, usuario, media_id, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, editado, recomendado_por,
      episodes:media->episodes, duration:media->duration, genres:media->genres, studio:media->>studio, seasonYear:media->seasonYear,
      status:media->>status, averageScore:media->averageScore, cover:media->coverImage->>large, sagaId:media->saga->id`).order("editado", { ascending: false })),
    permisosRecibidos(yo),
  ]);
  // Cartas del Gacha (para los logros y el nivel): si aún no existen las
  // tablas, sin ellas
  const [cartas, gachas, logros] = await Promise.all([
    todas(() => sb.from("cartas").select("usuario, media_id")).catch(() => []),
    todas(() => sb.from("gacha").select("usuario, premios")).catch(() => []),
    todas(() => sb.from("logros").select("usuario, logro")).catch(() => []),
  ]);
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
export async function otrosDe(mediaId, yo) {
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
  if (/JWT|session|401/.test(m)) return new Error("La sesión ha caducado: vuelve a entrar.");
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
let conMisiones = true, conRegalos = true;   // lo que tiene la base de datos

export async function cartasDe(usuario) {
  const pide = (c) => todas(() => sb.from("cartas").select(c).eq("usuario", usuario).order("numero"));
  if (!conRegalos) return pide(COLS_CARTA);
  try { return await pide(COLS_CARTA + ", despierta"); }
  catch (err) { if (!sinColumna(err)) throw err; conRegalos = false; return pide(COLS_CARTA); }
}

export async function gachaDe(usuario) {
  const pide = (c) => sb.from("gacha").select(c).eq("usuario", usuario).maybeSingle();
  let r = await pide(COLS_GACHA + (conMisiones ? ", misiones" : "") + (conMisiones && conRegalos ? ", regalos, busca" : ""));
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
export const invoca = (pozo, cartas, diaria = null) => llama("kiroku_invoca", { p_pozo: pozo, p_cartas: cartas, p_diaria: diaria });
export const canjea = (tickets = 1) => llama("kiroku_canjea", { p_tickets: tickets });
export const premia = (set) => llama("kiroku_premio", { p_set: set });
export const despierta = (ids) => llama("kiroku_despierta", { p_ids: ids });
export const pule = (id) => llama("kiroku_pule", { p_media: id });
export const recibeRegalo = (reco) => llama("kiroku_recibe_regalo", { p_reco: reco });
export const ponBusca = (items) => llama("kiroku_busca", { p_items: items });
export const ponEmblema = (url, id) => llama("kiroku_emblema", { p_url: url, p_media: id });

// Intercambios: las propuestas que me hacen y las que hago (sin hacer)
const COLS_CAMBIO = "id, de, para, da, pide, rareza, da_media, pide_media, hecho, creado";
export async function intercambiosDe(yo) {
  const pide = (col, otro) => sb.from("intercambios").select(`${COLS_CAMBIO}, otro:perfiles!intercambios_${otro}_fkey(${PERFIL_CORTO})`).eq(col, yo).is("hecho", null).order("creado", { ascending: false });
  const [a, b] = await Promise.all([pide("para", "de"), pide("de", "para")]);
  if (a.error || b.error) throw traduceGacha(a.error || b.error);
  return { recibidos: a.data, enviados: b.data };
}
export const propone = (para, da, quiero) => llama("kiroku_propone", { p_para: para, p_da: da, p_pide: quiero });
export const intercambia = (id) => llama("kiroku_intercambia", { p_id: id });
export const retiraCambio = (id) => llama("kiroku_retira", { p_id: id });
// Las repetidas y lo que busca cada operador que me deja ver su archivo
export async function quienBusca(yo) {
  const { data, error } = await sb.from("gacha").select("usuario, busca").neq("usuario", yo);
  if (error) throw traduceGacha(error);
  return data.filter((r) => Array.isArray(r.busca) && r.busca.length);
}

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

function traduceGacha(error) {
  const m = error?.message || String(error);
  if (/kiroku_cosmetico: /.test(m)) return new Error(m.split("kiroku_cosmetico: ")[1].replace(/^./, (c) => c.toUpperCase()) + ".");
  if (/perfiles_titulo_check/.test(m)) return new Error("El título va de 1 a 28 caracteres.");
  if (/kiroku_gacha_diaria: la tirada de hoy/.test(m)) return new Error("La tirada de hoy ya está hecha.");
  if (/kiroku_gacha_diaria: fecha/.test(m)) return new Error("La fecha de tu dispositivo no cuadra: revisa el reloj.");
  if (/kiroku_pule/.test(m)) return new Error("Solo se puede pulir una carta despertada que no sea ya brillante.");
  if (/kiroku_regalo/.test(m)) return new Error("Ese regalo ya no está.");
  if (/kiroku_cambio_repetida/.test(m)) return new Error("Una de las dos cartas ya no está repetida.");
  if (/kiroku_cambio_rareza/.test(m)) return new Error("Las dos tienen que ser de la misma rareza.");
  if (/kiroku_cambio_semana/.test(m)) return new Error("Ya se han hecho tres intercambios esta semana.");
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
