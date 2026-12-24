// Imitación mínima de supabase-js para probar KIROKU sin servidor. Guarda la
// "base de datos" en localStorage e impone las mismas reglas que esquema.sql:
// sin sesión no hay nada; con sesión se lee todo pero solo se escribe lo propio.
// window.__fallaRed = true simula que la red se cae.

const CLAVE_DB = "fake-sb-db", CLAVE_SES = "fake-sb-sesion";
const lee = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const VACIA = () => ({ perfiles: [], entradas: [], permisos: [], permisos_reco: [], recomendaciones: [], cartas: [], gacha: [], logros: [], misiones: [], listas: [], intercambios: [], fotos: [], amistades: [], megusta: [], reportes: [], avisos: [], admins: [], avisos_cambio: [], uso: [], invitaciones: [], semana: [], semana_marcas: [], funciones: [], adulto_entradas: [], adulto_permisos: [], adulto_ajustes: [], ranking_aviso: [], apoyo: [], edits: [], visionados: [], notas_ep: [], bloqueos: [], reacciones: [], preferencias: [], calendarios: [], votos_temporada: [], aniversarios: [], mensajes: [], reportes_msj: [], obsequios: [], gacha_historial: [], fallos_web: [], imagenes_publicas: [] });
// window.__sinFase2 imita una base de datos sin la migración 2026-11-30
const sinFase2 = () => localStorage.getItem("fake-sinfase2") === "1";
// "fake-sinrecuerdos" imita una sin la migración 2026-12-04
const sinRecuerdos = () => localStorage.getItem("fake-sinrecuerdos") === "1";
// "fake-sinfoto" imita una sin 2026-12-16-foto-perfil (la foto, aparte de la minifoto)
const sinFoto = () => localStorage.getItem("fake-sinfoto") === "1";
// kiroku_avatar: Discord, Google, la foto elegida con kiroku_foto o la minifoto
const avatarVale = (u, p) => !u || /^https:\/\/(cdn\.discordapp\.com|lh\d+\.googleusercontent\.com)\//.test(u) || u === p?.emblema || (!sinFoto() && u === p?.foto);
// Como Postgres con los valores por defecto de las columnas nuevas: un perfil
// guardado aquí antes de que existieran no las tiene, y la regla de
// recibe_recos fallaba al cambiar cualquier cosa del perfil (Eric, 8-12)
const DEFECTO_PERFIL = { fotos_ve: "archivo", recibe_recos: "todos", recos_max: 3, privado: false, escaparate: {}, publico: false, marco: null, fondo: null, titulo: null, banner: null, emblema: null, foto: null, ve_comentarios: "todos", normas: null, baneado_hasta: null };
const completaPerfiles = (d) => { for (const p of d.perfiles || []) for (const [k, v] of Object.entries(DEFECTO_PERFIL)) if (p[k] === undefined) p[k] = typeof v === "object" && v ? { ...v } : v; return d; };
// "fake-sin094" imita la base de datos sin 2026-12-10-amigos.sql (ni la de
// comentarios cerrados); sin él, con las dos ya ejecutadas.
const sin094 = () => localStorage.getItem("fake-sin094") === "1";
// "fake-sin095" imita la base de datos sin 2026-12-11-admin-y-cambios.sql
const sin095 = () => localStorage.getItem("fake-sin095") === "1" || sin094();
// "fake-sin096" imita la base de datos sin 2026-12-12-invitaciones-y-semana.sql
const sin096 = () => localStorage.getItem("fake-sin096") === "1" || sin095();
// Lo que hace 2026-12-10-amigos.sql con lo de antes (idempotente, como allí)
function migra094(d) {
  if (sin094()) return d;
  const ahora = new Date().toISOString();
  for (const p of d.perfiles) {
    if (p.ve_archivo === undefined) p.ve_archivo = p.privado ? "amigos" : "todos";
    p.privado = p.ve_archivo !== "todos";
    if (p.recibe_recos === "lista") p.recibe_recos = "amigos";
    if (p.fotos_ve === "archivo") p.fotos_ve = p.ve_archivo;
  }
  const pares = [...d.permisos.map((x) => [x.dueno, x.invitado, x.creado]), ...d.permisos_reco.map((x) => [x.dueno, x.autorizado, x.creado])];
  for (const [a, b, creado] of pares) {
    if (d.amistades.some((x) => (x.de === a && x.para === b) || (x.de === b && x.para === a))) continue;
    const mutuo = pares.some(([c, e]) => c === b && e === a);
    d.amistades.push({ de: a, para: b, creado: creado || ahora, aceptada: mutuo ? ahora : null });
    if (mutuo) limpiaLegado(d, a, b);
  }
  return d;
}
// Al responder una solicitud que salió de una lista de antes, se borra
function limpiaLegado(d, a, b) {
  d.permisos = d.permisos.filter((x) => !((x.dueno === a && x.invitado === b) || (x.dueno === b && x.invitado === a)));
  d.permisos_reco = d.permisos_reco.filter((x) => !((x.dueno === a && x.autorizado === b) || (x.dueno === b && x.autorizado === a)));
}
const prepara = (d) => migra094(completaPerfiles(d));
let db = prepara({ ...VACIA(), ...(lee(CLAVE_DB) || {}) });
const guarda = () => localStorage.setItem(CLAVE_DB, JSON.stringify(db));
window.__fakeDb = () => db;
window.__fakeReset = (nueva) => { db = prepara({ ...VACIA(), ...(nueva || {}) }); guarda(); };
window.__peticiones = [];

const USUARIOS = {
  discord: { id: "11111111-1111-4111-8111-111111111111", user_metadata: { full_name: "Eric Prueba", user_name: "eric.prueba", custom_claims: { global_name: "Eric" } } },
  google:  { id: "22222222-2222-4222-8222-222222222222", user_metadata: { full_name: "Amigo de Google", name: "Amigo de Google" } },
  tercero: { id: "33333333-3333-4333-8333-333333333333", user_metadata: { full_name: "Tercera Persona" } },
};

// Como supabase-js: la sesión también está en sb-<proyecto>-auth-token
const espejo = () => { const s = localStorage.getItem(CLAVE_SES); s ? localStorage.setItem("sb-falso-auth-token", s) : localStorage.removeItem("sb-falso-auth-token"); };
espejo();
const oyentes = new Set();
const auth = {
  async getSession() { if (window.__fallaRed || navigator.onLine === false) return { data: { session: null }, error: { message: "Failed to fetch", name: "AuthRetryableFetchError" } }; return { data: { session: lee(CLAVE_SES) }, error: null }; },
  async getUser() { return { data: { user: lee(CLAVE_SES)?.user || null }, error: null }; },
  async signInWithOAuth({ provider }) {
    localStorage.setItem(CLAVE_SES, JSON.stringify({ user: USUARIOS[provider], access_token: "falso" }));
    setTimeout(() => location.reload(), 50);
    return { error: null };
  },
  // Cuentas enlazadas (0.9.4): "fake-sinenlazar" imita Supabase sin «manual linking»
  async getUserIdentities() {
    const u = lee(CLAVE_SES)?.user;
    if (!u) return { data: null, error: { message: "Auth session missing!" } };
    const prov = Object.entries(USUARIOS).find(([, x]) => x.id === u.id)?.[0] || "discord";
    return { data: { identities: u.identities || [{ id: u.id + "-1", identity_id: u.id + "-1", provider: prov, identity_data: { full_name: u.user_metadata?.full_name } }] }, error: null };
  },
  async linkIdentity({ provider }) {
    if (localStorage.getItem("fake-sinenlazar") === "1") return { data: null, error: { message: "Manual linking is disabled" } };
    const s = lee(CLAVE_SES), l = (await auth.getUserIdentities()).data.identities;
    if (l.some((x) => x.provider === provider)) return { data: null, error: { message: "Identity is already linked" } };
    s.user.identities = [...l, { id: s.user.id + "-" + provider, identity_id: s.user.id + "-" + provider, provider, identity_data: { full_name: s.user.user_metadata?.full_name } }];
    localStorage.setItem(CLAVE_SES, JSON.stringify(s));
    setTimeout(() => location.reload(), 50);
    return { data: {}, error: null };
  },
  async unlinkIdentity(identidad) {
    const s = lee(CLAVE_SES), l = (await auth.getUserIdentities()).data.identities;
    if (l.length < 2) return { data: null, error: { message: "User must have at least 1 identity after unlinking", code: "single_identity_not_deletable" } };
    s.user.identities = l.filter((x) => x.identity_id !== identidad.identity_id);
    localStorage.setItem(CLAVE_SES, JSON.stringify(s));
    return { data: {}, error: null };
  },
  async signOut() { localStorage.removeItem(CLAVE_SES); espejo(); oyentes.forEach((f) => f("SIGNED_OUT", null)); return { error: null }; },
  onAuthStateChange(fn) { oyentes.add(fn); return { data: { subscription: { unsubscribe: () => oyentes.delete(fn) } } }; },
};

// Divide "a, b:c->d, perfiles!inner(x,y)" respetando paréntesis
function trozos(cols) {
  const out = []; let nivel = 0, act = "";
  for (const c of cols.replace(/\s+/g, "")) {
    if (c === "(") nivel++; if (c === ")") nivel--;
    if (c === "," && !nivel) { out.push(act); act = ""; } else act += c;
  }
  if (act) out.push(act);
  return out;
}
function camino(fila, expr) {
  const partes = expr.split(/(->>|->)/);
  let v = fila[partes[0]];
  for (let i = 1; i < partes.length; i += 2) {
    if (v == null) return null;
    v = v[partes[i + 1]];
    if (partes[i] === "->>" && v != null && typeof v === "object") v = JSON.stringify(v);
    if (partes[i] === "->>" && v != null) v = String(v);
  }
  return v ?? null;
}
const FKEYS = {
  permisos_invitado_fkey: "invitado", permisos_dueno_fkey: "dueno",
  permisos_reco_autorizado_fkey: "autorizado", permisos_reco_dueno_fkey: "dueno",
  intercambios_de_fkey: "de", intercambios_para_fkey: "para", recomendaciones_de_fkey: "de", recomendaciones_para_fkey: "para",
  amistades_de_fkey: "de", amistades_para_fkey: "para", megusta_usuario_fkey: "usuario", avisos_cambio_otro_fkey: "otro",
};
function proyecta(tabla, filas, cols) {
  if (!cols || cols === "*") return filas.map((f) => ({ ...f }));
  const defs = trozos(cols);
  const out = [];
  for (const f of filas) {
    const o = {}; let fuera = false;
    for (const d0 of defs) {
      // "alias:tabla!fkey(cols)" → incrustado con otro nombre
      const ali = d0.match(/^(\w+):(\w+!?\w*\(.*\))$/);
      const otroNombre = ali ? ali[1] : null, d = ali ? ali[2] : d0;
      const emb = d.match(/^(\w+)(!inner|!(\w+))?\((.*)\)$/);
      if (emb) {
        const col = FKEYS[emb[3]] || "usuario";
        const otra = db[emb[1]].find((p) => p.id === f[col]);
        if (!otra && emb[2] === "!inner") { fuera = true; break; }
        o[otroNombre || emb[1]] = otra ? proyecta(emb[1], [otra], emb[4])[0] : null;
        continue;
      }
      const [alias, expr] = d.includes(":") ? d.split(":") : [d.replace(/.*->>?/, ""), d];
      o[alias] = camino(f, expr);
    }
    if (!fuera) out.push(o);
  }
  return out;
}

// ── 0.9.4: amigos, comentarios cerrados, me gusta, reportes ──────────────
// Las mismas reglas que esquema.sql (kiroku_puede_ver, kiroku_comentarios_visibles…)
const perfilDe = (id) => db.perfiles.find((p) => p.id === id);
// 1.0 (H): bloqueos ("fake-sinbloqueos" = sin 2026-12-24-reacciones-bloqueos.sql)
const sinBloqueos = () => localStorage.getItem("fake-sinbloqueos") === "1";
const bloqueoF = (a, b) => !sinBloqueos() && (db.bloqueos || []).some((x) => (x.quien === a && x.a_quien === b) || (x.quien === b && x.a_quien === a));
const sonAmigos = (a, b) => (db.amistades || []).some((x) => x.aceptada && ((x.de === a && x.para === b) || (x.de === b && x.para === a)));
const legado = (dueno, uid) => db.permisos.some((x) => x.dueno === dueno && x.invitado === uid);
const baneadoF = (u) => { const h = perfilDe(u)?.baneado_hasta; return Boolean(h) && (h === "infinity" || Date.parse(h) > Date.now()); };
const puedeVerF = (dueno, uid) => {
  if (!uid) return false;
  if (dueno === uid) return true;
  const p = perfilDe(dueno);
  if (!p || bloqueoF(dueno, uid)) return false;
  if (sin094()) return !p.privado || legado(dueno, uid);
  return p.ve_archivo === "todos" || (p.ve_archivo === "amigos" && (sonAmigos(dueno, uid) || legado(dueno, uid)));
};
const comentariosF = (dueno, uid) => {
  if (dueno === uid) return true;
  if (!puedeVerF(dueno, uid) || baneadoF(dueno)) return false;
  const v = perfilDe(dueno)?.ve_comentarios || "todos";
  return v === "todos" || (v === "amigos" && (sonAmigos(dueno, uid) || legado(dueno, uid)));
};
// 1.0 (D, 2026-12-25-privacidad-titulo.sql): «Solo yo». "fake-sinsoloyo" = sin la migración
const sinSoloYo = () => localStorage.getItem("fake-sinsoloyo") === "1";
// 1.0 (H): "fake-sinpreferencias" imita la base sin 2026-12-26-preferencias.sql
const sinPreferencias = () => localStorage.getItem("fake-sinpreferencias") === "1";
// 1.0 (H): "fake-sinapartados" imita la base sin 2026-12-27-apartados.sql
const sinApartados = () => localStorage.getItem("fake-sinapartados") === "1";
// Como kiroku_apartados_validos
const APART_K = ["historia", "animacion", "musica", "personajes", "disfrute"];
const apartadoK = (k) => APART_K.includes(k) || (k.startsWith("x:") && [...k].length >= 3 && [...k].length <= 32 && !/\p{Cc}/u.test(k) && k.slice(2).trim() === k.slice(2));   // 21-12: los propios
const apartadosValidos = (a) => a == null || (typeof a === "object" && !Array.isArray(a) && Object.keys(a).length <= 10 && Object.entries(a).every(([k, v]) => apartadoK(k) && typeof v === "number" && v >= 0 && v <= 10 && Math.round(v * 10) === v * 10));
const soloYoF = (e, uid) => !sinSoloYo() && Boolean(e?.solo_yo) && e.usuario !== uid;
const soloYoDe = (quien, media) => !sinSoloYo() && db.entradas.some((e) => e.usuario === quien && e.media_id === media && e.solo_yo);
const veComentarioF = (entrada, uid) => { const e = db.entradas.find((x) => x.id === entrada); return Boolean(e) && !soloYoF(e, "") && String(e.comentario || "").trim() !== "" && !e.oculto && e.usuario !== uid && comentariosF(e.usuario, uid); };
const aceptaF = (receptor, uid) => {
  const p = perfilDe(receptor);
  if (!p || receptor === uid || bloqueoF(receptor, uid)) return false;
  if (!sin094() && baneadoF(uid)) return false;
  const modo = p.recibe_recos || "todos", lista = db.permisos_reco.some((r) => r.dueno === receptor && r.autorizado === uid);
  return modo === "todos" || ((modo === "lista" || modo === "amigos") && (lista || sonAmigos(receptor, uid)));
};
const vistaEntrada = (e, uid) => { const v = { ...e, comentario: e.usuario === uid || (!e.oculto && comentariosF(e.usuario, uid)) ? e.comentario : "", oculto: e.usuario === uid ? Boolean(e.oculto) : false, solo_yo: Boolean(e.solo_yo), apartados: e.apartados ?? null };
  if (sinSoloYo()) delete v.solo_yo; if (sinApartados()) delete v.apartados; return v; };
const NUEVAS_094 = ["amistades", "megusta", "reportes", "avisos", "admins", "entradas_ver"];
// 0.9.8: zona +18 (2026-12-14-zona-adulta.sql). "fake-sinzona" imita la base sin ella.
const ZONA = ["funciones", "adulto_entradas", "adulto_permisos", "adulto_ajustes"];
const sinZona = () => localStorage.getItem("fake-sinzona") === "1";
const sinEdit = () => localStorage.getItem("fake-sinedit") === "1";
const sinNavidad = () => localStorage.getItem("fake-sinnavidad") === "1";
const sinTemporada = () => localStorage.getItem("fake-sintemporada") === "1";
const tieneF = (uid, f = "adulto") => db.funciones.some((x) => x.usuario === uid && x.funcion === f);
// Como kiroku_zona_lee: tú con la función; la de otro, si él la tiene y te eligió
const zonaLeeF = (dueno, uid) => tieneF(uid) && (dueno === uid || (tieneF(dueno) && !bloqueoF(dueno, uid) && db.adulto_permisos.some((x) => x.dueno === dueno && x.invitado === uid)));

class Consulta {
  constructor(tabla) { this.t = tabla; this.filtros = []; this.op = "select"; this.cols = "*"; this.devuelve = false; }
  select(cols = "*") { if (this.op === "select") this.cols = cols; else { this.devuelve = true; this.cols = cols; } return this; }
  insert(filas) { this.op = "insert"; this.datos = [].concat(filas); return this; }
  upsert(filas, o = {}) { this.op = "upsert"; this.datos = [].concat(filas); this.ignora = o.ignoreDuplicates; return this; }
  update(obj) { this.op = "update"; this.datos = obj; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c, v) { this.filtros.push((f) => f[c] === v); return this; }
  is(c, v) { this.filtros.push((f) => (f[c] ?? null) === v); return this; }
  neq(c, v) { this.filtros.push((f) => f[c] !== v); return this; }
  gte(c, v) { this.filtros.push((f) => f[c] != null && +f[c] >= v); return this; }
  // Con una fecha ISO se compara como fecha (0.9.5: intercambios hechos en 7 días)
  gt(c, v) { this.filtros.push((f) => f[c] != null && (typeof v === "string" ? Date.parse(f[c]) > Date.parse(v) : +f[c] > v)); return this; }
  in(c, vs) { this.filtros.push((f) => vs.includes(f[c])); return this; }
  order(c, { ascending = true, nullsFirst } = {}) { this.orden = { c, ascending, nullsFirst: nullsFirst ?? !ascending }; return this; }
  range(a, b) { this.rango = [a, b]; return this; }
  limit(n) { this.lim = n; return this; }
  maybeSingle() { this.uno = "quizas"; return this; }
  single() { this.uno = "si"; return this; }
  then(ok, ko) { return this.ejecuta().then(ok, ko); }

  async ejecuta() {
    await new Promise((r) => setTimeout(r, 40 + (window.__latencia || 0)));   // __latencia: red más lenta (medir-gente.mjs)
    window.__peticiones.push(`${this.op} ${this.t}`);
    if (window.__fallaRed || navigator.onLine === false) return { data: null, error: { message: "Failed to fetch" } };
    const ses = lee(CLAVE_SES);
    if (!ses) return { data: null, error: { message: `permission denied for table ${this.t}` } };
    if (sinFase2() && ["logros", "misiones", "listas"].includes(this.t)) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } };
    if (sinFase2() && ((this.t === "perfiles" && /marco|escaparate|banner/.test(this.cols + JSON.stringify(this.datos || ""))) || (this.t === "gacha" && /misiones/.test(this.cols)))) return { data: null, error: { code: "42703", message: `column ${this.t}.x does not exist` } };
    if (sinRecuerdos() && ((this.t === "perfiles" && /emblema/.test(this.cols)) || (this.t === "cartas" && /despierta/.test(this.cols)) || (this.t === "gacha" && /regalos/.test(this.cols)) || (this.t === "recomendaciones" && /regalo/.test(this.cols + JSON.stringify(this.datos || ""))))) return { data: null, error: { code: "42703", message: `column ${this.t}.x does not exist` } };
    if (sinRecuerdos() && this.t === "intercambios") return { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
    // "fake-sinfotos" imita la base de datos sin 2026-12-09-fotos.sql
    if (localStorage.getItem("fake-sinfotos") === "1" && (this.t === "fotos" || (this.t === "perfiles" && /fotos_ve/.test(this.cols + JSON.stringify(this.datos || ""))))) return this.t === "fotos" ? { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.fotos' in the schema cache" } } : { data: null, error: { code: "42703", message: "column perfiles.fotos_ve does not exist" } };
    if (sinFoto() && this.t === "perfiles" && /\bfoto\b/.test(this.cols)) return { data: null, error: { code: "42703", message: "column perfiles.foto does not exist" } };
    if (localStorage.getItem("fake-sinbanner") === "1" && this.t === "perfiles" && /banner/.test(this.cols)) return { data: null, error: { code: "42703", message: "column perfiles.banner does not exist" } };
    const todo = this.cols + JSON.stringify(this.datos || "");
    // 0.9.9: el aviso de honestidad del ranking. Cada uno apunta el suyo una vez
    // (solo opinión); lo lee él y el admin
    // 1.0 (H): preferencias. Cada uno lee y escribe solo la suya; nadie borra
    if (this.t === "preferencias") {
      if (sinPreferencias()) return { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.preferencias' in the schema cache" } };
      const yo = ses.user.id; db.preferencias ||= [];
      if (this.op === "select") { const filas = db.preferencias.filter((f) => f.usuario === yo && this.filtros.every((fn) => fn(f))); return { data: this.uno ? copia(filas[0]) || null : copia(filas), error: null }; }
      if (!["insert", "upsert", "update"].includes(this.op)) return { data: null, error: { code: "42501", message: "permission denied for table preferencias" } };
      for (const d of [].concat(this.datos)) {
        if (Object.keys(d).some((k) => !["usuario", "generos_fuera", "actualizado"].includes(k))) return { data: null, error: { code: "42703", message: "column preferencias.x does not exist" } };
        if ((d.usuario ?? yo) !== yo) return { data: null, error: { message: 'new row violates row-level security policy for table "preferencias"' } };
        const g = d.generos_fuera ?? [];
        if (!Array.isArray(g) || g.length > 30 || g.join(",").length > 600) return { data: null, error: { code: "23514", message: 'violates check constraint "preferencias_generos_fuera_check"' } };
        const ya = db.preferencias.find((f) => f.usuario === yo);
        if (ya && this.op === "insert") return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "preferencias_pkey"' } };
        if (ya) Object.assign(ya, { generos_fuera: g, actualizado: d.actualizado || new Date().toISOString() });
        else if (this.op !== "update") db.preferencias.push({ usuario: yo, generos_fuera: g, actualizado: d.actualizado || new Date().toISOString() });
      }
      guarda(); return { data: null, error: null };
    }
    if (this.t === "ranking_aviso") {
      if (sin099()) return { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.ranking_aviso' in the schema cache" } };
      const yo = ses.user.id;
      if (this.op === "select") { const filas = db.ranking_aviso.filter((f) => (f.usuario === yo || esAdmin(yo)) && this.filtros.every((fn) => fn(f))); return { data: this.uno ? filas[0] || null : copia(filas), error: null }; }
      if (this.op !== "insert") return { data: null, error: { code: "42501", message: "permission denied for table ranking_aviso" } };
      for (const d of this.datos) {
        if (Object.keys(d).some((k) => !["usuario", "opinion"].includes(k))) return { data: null, error: { code: "42501", message: "permission denied for table ranking_aviso" } };
        if ((d.usuario ?? yo) !== yo) return { data: null, error: { message: 'new row violates row-level security policy for table "ranking_aviso"' } };
        if (String(d.opinion ?? "").length > 1000) return { data: null, error: { code: "23514", message: 'violates check constraint "ranking_aviso_opinion_check"' } };
        if (db.ranking_aviso.some((f) => f.usuario === yo)) return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "ranking_aviso_pkey"' } };
        db.ranking_aviso.push({ usuario: yo, leido: new Date().toISOString(), opinion: d.opinion ?? "" });
      }
      guarda(); return { data: null, error: null };
    }
    // 2026-12-18 (el edit de la Eclipse): la leen todos; solo la cambia kiroku_edit.
    // "fake-sinedit" imita la base sin la migración
    if (this.t === "edits") {
      if (sinEdit()) return { data: null, error: { code: "PGRST205", message: "Could not find the table 'public.edits' in the schema cache" } };
      if (this.op !== "select") return { data: null, error: { code: "42501", message: "permission denied for table edits" } };
      const filas = (db.edits || []).filter((f) => this.filtros.every((fn) => fn(f)));
      return { data: this.uno ? filas[0] || null : copia(filas), error: null };
    }
    if (ZONA.includes(this.t) && sinZona()) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } };
    if (this.t === "funciones" && this.op !== "select") return { data: null, error: { code: "42501", message: "permission denied for table funciones" } };
    if ((this.t === "adulto_permisos" && ["update", "upsert"].includes(this.op)) || (this.t === "adulto_ajustes" && this.op === "delete")) return { data: null, error: { code: "42501", message: `permission denied for table ${this.t}` } };
    // 0.9.6: invitaciones y semana, solo con funciones
    if (["invitaciones", "semana", "semana_marcas"].includes(this.t)) return sin096() ? { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } } : { data: null, error: { code: "42501", message: `permission denied for table ${this.t}` } };
    // 0.9.10: "fake-sinnavidad" imita la base sin 2026-12-19-navidad.sql
    // 1.0 (AB y AC): "fake-sintemporada" imita la base sin 2026-12-29-temporada-aniversario.sql
    if (sinTemporada() && this.t === "gacha" && /extra_tickets/.test(this.cols)) return { data: null, error: { code: "42703", message: "column gacha.extra_tickets does not exist" } };
    if (sinNavidad() && this.t === "gacha" && /adviento/.test(this.cols)) return { data: null, error: { code: "42703", message: "column gacha.adviento does not exist" } };
    if (sin096() && this.t === "gacha" && /invitaciones/.test(this.cols)) return { data: null, error: { code: "42703", message: "column gacha.invitaciones does not exist" } };
    if (sin095() && ["avisos_cambio", "uso"].includes(this.t)) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } };
    // 0.9.5: el uso solo se escribe con kiroku_uso y nadie lo lee; los avisos de cambio, solo leer y borrar los tuyos
    if (this.t === "uso" || (this.t === "avisos_cambio" && !["select", "delete"].includes(this.op))) return { data: null, error: { code: "42501", message: `permission denied for table ${this.t}` } };
    if (sin094() && NUEVAS_094.includes(this.t)) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } };
    if (sin094() && this.t === "perfiles" && /ve_archivo|ve_comentarios|normas|baneado_hasta/.test(todo)) return { data: null, error: { code: "42703", message: "column perfiles.ve_archivo does not exist" } };
    // Con la 0.9.4 (comentarios cerrados): el comentario no se lee de la tabla y
    // las entradas solo se escriben con kiroku_guarda
    const denegado = { data: null, error: { code: "42501", message: `permission denied for table ${this.t}` } };
    if (!sin094() && this.t === "entradas" && this.op === "select" && (this.cols === "*" || /(^|[\s,])comentario([\s,]|$)/.test(this.cols))) return denegado;
    if (!sin094() && this.t === "entradas" && ["insert", "upsert", "update"].includes(this.op) && !this.interno) return denegado;
    if (this.t === "entradas_ver" && this.op !== "select") return denegado;
    if (["gacha_historial", "fallos_web", "imagenes_publicas"].includes(this.t) && sin106()) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${this.t}' in the schema cache` } };
    if (["fallos_web", "imagenes_publicas"].includes(this.t) || (this.t === "gacha_historial" && this.op !== "select")) return denegado;
    if (["bloqueos", "reacciones", "notas_ep", "visionados"].includes(this.t)) return denegado;   // sin acceso directo: solo con sus funciones
    if (["amistades", "reportes", "admins"].includes(this.t) && this.op !== "select" && !(this.op === "delete" && this.t === "amistades")) return denegado;
    if (this.t === "admins" || (["avisos", "megusta"].includes(this.t) && ["update", "upsert"].includes(this.op)) || (this.t === "avisos" && this.op === "insert")) return denegado;
    if (this.t === "perfiles" && this.datos && "baneado_hasta" in this.datos) return denegado;
    // Sin la migración de D, pedir la columna da 42703 (como Postgres)
    if (sinSoloYo() && ["entradas", "entradas_ver"].includes(this.t) && this.op === "select" && /(^|[\s,])solo_yo([\s,]|$)/.test(this.cols || "")) return { data: null, error: { code: "42703", message: `column ${this.t}.solo_yo does not exist` } };
    if (sinApartados() && ["entradas", "entradas_ver"].includes(this.t) && this.op === "select" && /(^|[\s,])apartados([\s,]|$)/.test(this.cols || "")) return { data: null, error: { code: "42703", message: `column ${this.t}.apartados does not exist` } };
    const uid = ses.user.id, T = this.t === "entradas_ver" ? db.entradas.filter((e) => puedeVerF(e.usuario, uid) && !soloYoF(e, uid)).map((e) => vistaEntrada(e, uid)) : db[this.t];
    const DUENO = { perfiles: "id", permisos: "dueno", permisos_reco: "dueno", recomendaciones: "de", entradas: "usuario", logros: "usuario", listas: "usuario", fotos: "usuario", megusta: "usuario", avisos: "para", avisos_cambio: "para", adulto_entradas: "usuario", adulto_permisos: "dueno", adulto_ajustes: "usuario" };
    // En la zona, escribir lo propio pide además tener la función (las reglas de esquema.sql)
    const propia = (f) => f[DUENO[this.t]] === uid && (!ZONA.includes(this.t) || tieneF(uid));
    // Igual que kiroku_acepta_recos y kiroku_puede_ver en esquema.sql
    const acepta = (receptor) => aceptaF(receptor, uid);
    const puedeVer = (dueno) => puedeVerF(dueno, uid);
    const legible = (f) => this.t === "adulto_entradas" ? zonaLeeF(f.usuario, uid)
      : this.t === "adulto_permisos" ? tieneF(uid) && (f.dueno === uid || f.invitado === uid)
      : this.t === "adulto_ajustes" ? f.usuario === uid && tieneF(uid)
      : this.t === "funciones" ? f.usuario === uid || esAdmin(uid)
      : this.t === "entradas_ver" ? true : this.t === "amistades" ? (f.de === uid || f.para === uid)
      : this.t === "megusta" ? (f.usuario === uid || comentariosF(f.dueno, uid)) : this.t === "reportes" ? f.reporta === uid : this.t === "avisos" || this.t === "avisos_cambio" ? f.para === uid
      : this.t === "fotos" ? veFotos(f.usuario, uid) : this.t === "entradas" ? puedeVer(f.usuario) && !soloYoF(f, uid) : this.t === "cartas" || this.t === "gacha" || this.t === "logros" ? puedeVer(f.usuario)
      : this.t === "misiones" || this.t === "gacha_historial" ? f.usuario === uid : this.t === "listas" ? f.usuario === uid || (f.ve !== "yo" && puedeVer(f.usuario))
      : this.t === "permisos" ? (f.dueno === uid || f.invitado === uid)
      : this.t === "permisos_reco" ? (f.dueno === uid || f.autorizado === uid)
      : this.t === "recomendaciones" || this.t === "intercambios" ? (f.de === uid || f.para === uid)
      : this.t === "perfiles" ? f.id === uid || !bloqueoF(uid, f.id)
      : this.t === "bloqueos" || this.t === "reacciones" ? false : true;
    if ((this.t === "cartas" || this.t === "gacha" || this.t === "intercambios" || this.t === "misiones" || (this.t === "logros" && this.op !== "upsert")) && this.op !== "select")
      return { data: null, error: { message: `permission denied for table ${this.t}` } };
    if (this.op === "update" && (this.t === "recomendaciones" || this.t === "permisos" || this.t === "permisos_reco"))
      return { data: null, error: { message: `permission denied for table ${this.t}` } };
    if (this.t === "fotos" && this.op === "update" && Object.keys(this.datos).some((k) => k !== "pie"))
      return { data: null, error: { code: "42501", message: "permission denied for table fotos" } };
    if (this.t === "perfiles" && this.op === "update" && Object.keys(this.datos).some((k) => !["alias", "nombre", "avatar_url", "privado", "recibe_recos", "recos_max", "escaparate", "publico", "fotos_ve", "ve_archivo", "ve_comentarios", "normas"].includes(k)))
      return { data: null, error: { code: "42501", message: "permission denied for table perfiles" } };
    if (this.t === "perfiles" && "avatar_url" in (this.datos || {}) && !avatarVale(this.datos.avatar_url, db.perfiles.find((x) => x.id === uid))) this.datos = { ...this.datos, avatar_url: null };
    if (this.t === "logros" && this.op === "upsert") { for (const d of this.datos) if (!T.some((x) => x.usuario === uid && x.logro === d.logro)) T.push({ usuario: uid, logro: d.logro, creado: new Date().toISOString() }); guarda(); return { data: null, error: null }; }
    const casa = (f) => this.filtros.every((fn) => fn(f));
    const rls = { data: null, error: { message: `new row violates row-level security policy for table "${this.t}"` } };
    let res = [];
    const ahora = () => new Date().toISOString();
    const completa = (f) => this.t === "adulto_entradas"
      ? { id: crypto.randomUUID(), usuario: uid, media_id: null, media: null, tipo: "anime", estado: "pendiente", nota: null, comentario: "", progreso: 0, anio: null, mes: null, generos: [], creado: ahora(), ...f, editado: ahora() }
      : this.t === "adulto_permisos" ? { dueno: uid, creado: ahora(), ...f }
      : this.t === "adulto_ajustes" ? { usuario: uid, edad: null, velo: true, creado: ahora(), ...f }
      : this.t === "entradas"
      ? { id: crypto.randomUUID(), usuario: uid, media_id: null, media: null, tipo: "anime", estado: "pendiente", nota: null, comentario: "", progreso: 0, anio: null, mes: null, generos: [], recomendado_por: null, creado: ahora(), editado: ahora(), ...f }
      : this.t === "permisos" || this.t === "permisos_reco" ? { dueno: uid, creado: ahora(), ...f }
      : this.t === "recomendaciones" ? { id: crypto.randomUUID(), de: uid, mensaje: "", nota: null, regalo: false, creado: ahora(), ...f }
      : this.t === "listas" ? { id: crypto.randomUUID(), usuario: uid, descripcion: "", numerada: false, ve: "operadores", items: [], creado: ahora(), ...f, editado: ahora() }
      : this.t === "fotos" ? { id: crypto.randomUUID(), usuario: uid, pie: "", ancho: null, alto: null, creado: ahora(), ...f }
      : { marco: null, fondo: null, titulo: null, banner: null, escaparate: {}, publico: false, creado: ahora(), nombre: "Operador", avatar_url: null, privado: false, recibe_recos: "todos", recos_max: 3,
          ...(sin094() ? {} : { ve_archivo: "todos", ve_comentarios: "todos", fotos_ve: "amigos", normas: null, baneado_hasta: null }), ...f };
    const valida = (f) => {
      if (this.t === "perfiles" && !/^[a-z0-9_]{3,20}$/.test(f.alias)) return 'violates check constraint "perfiles_alias_check"';
      if (this.t === "perfiles" && T.some((p) => p.alias === f.alias && p.id !== f.id)) return 'duplicate key value violates unique constraint "perfiles_alias_key"';
      if (this.t === "permisos" && f.dueno === f.invitado) return 'violates check constraint "permisos_check"';
      if (this.t === "permisos" && T.some((p) => p !== f && p.dueno === f.dueno && p.invitado === f.invitado)) return 'duplicate key value violates unique constraint "permisos_pkey"';
      if (window.__rechaza && f.id === window.__rechaza) return 'violates check constraint "prueba"';
      if (this.t === "adulto_entradas") {
        if (!f.titulo || f.titulo.length > 120) return 'violates check constraint "adulto_entradas_titulo_check"';
        if (!["anime", "manga", "peli"].includes(f.tipo)) return 'violates check constraint "adulto_entradas_tipo_check"';
        if (!["visto", "viendo", "pendiente", "revisto", "abandonado", ...(localStorage.getItem("fake-sinpausa") === "1" ? [] : ["pausa"])].includes(f.estado)) return 'violates check constraint "adulto_entradas_estado_check"';
        if (f.nota != null && (f.nota < 0 || f.nota > 10)) return 'violates check constraint "adulto_entradas_nota_check"';
        if (!(f.progreso >= 0 && f.progreso <= 100000)) return 'violates check constraint "adulto_entradas_progreso_check"';
        if (String(f.comentario || "").length > 600) return 'violates check constraint "adulto_entradas_comentario_check"';
        if (!T.includes(f) && T.filter((x) => x.usuario === f.usuario).length >= 2000) return "kiroku_zona_tope: límite de 2000 títulos en la zona";
      }
      if (this.t === "adulto_permisos") {
        if (f.dueno === f.invitado) return 'violates check constraint "adulto_permisos_check"';
        if (!db.perfiles.some((x) => x.id === f.invitado)) return 'insert or update on table "adulto_permisos" violates foreign key constraint';
        if (T.some((x) => x !== f && x.dueno === f.dueno && x.invitado === f.invitado)) return 'duplicate key value violates unique constraint "adulto_permisos_pkey"';
        if (T.filter((x) => x.dueno === f.dueno).length >= 50) return "kiroku_zona_tope: como mucho 50 personas";
      }
      if (this.t === "entradas" && (!f.titulo || f.titulo.length > 120)) return 'violates check constraint "entradas_titulo_check"';
      if (this.t === "entradas" && !(f.progreso >= 0 && f.progreso <= 100000)) return 'violates check constraint "entradas_progreso_check"';
      if (this.t === "entradas" && f.mes != null && !(f.mes >= 1 && f.mes <= 12)) return 'violates check constraint "entradas_mes_check"';
      if (this.t === "entradas" && f.nota != null && (f.nota < 0 || f.nota > 10)) return 'violates check constraint "entradas_nota_check"';
      if (this.t === "entradas" && f.recomendado_por && !db.perfiles.some((p) => p.id === f.recomendado_por)) f.recomendado_por = null;
      // Fotos (2026-12-09-fotos.sql): tope de 3 (trigger), pie, ruta en tu carpeta
      if (this.t === "fotos" && !T.includes(f) && T.filter((x) => x.usuario === f.usuario).length >= 3) return "kiroku_fotos_tope: como mucho 3 fotos";
      if (this.t === "fotos" && String(f.pie).length > 140) return 'violates check constraint "fotos_pie_check"';
      if (this.t === "fotos" && (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/.test(f.ruta) || f.ruta.split("/")[0] !== f.usuario)) return 'violates check constraint "fotos_carpeta_check"';
      if (this.t === "perfiles" && !["todos", "archivo", "nadie", ...(sin094() ? [] : ["amigos"])].includes(f.fotos_ve ?? "archivo")) return 'violates check constraint "perfiles_fotos_ve_check"';
      if (this.t === "perfiles" && !["nadie", "lista", "todos", ...(sin094() ? [] : ["amigos"])].includes(f.recibe_recos)) return 'violates check constraint "perfiles_recibe_recos_check"';
      if (this.t === "perfiles" && !sin094() && (!["todos", "amigos", "nadie"].includes(f.ve_archivo) || !["todos", "amigos", "nadie"].includes(f.ve_comentarios))) return 'violates check constraint "perfiles_ve_archivo_check"';
      if (this.t === "entradas" && String(f.comentario || "").length > 600) return 'violates check constraint "entradas_comentario_check"';
      if (this.t === "perfiles" && !(f.recos_max >= 1 && f.recos_max <= 10)) return 'violates check constraint "perfiles_recos_max_check"';
      if (this.t === "listas" && (!f.nombre?.trim() || f.nombre.length > 60)) return 'violates check constraint "listas_nombre_check"';
      if (this.t === "listas" && (!Array.isArray(f.items) || f.items.length > 100)) return 'violates check constraint "listas_items_check"';
      if (this.t === "listas" && !T.includes(f) && T.filter((x) => x.usuario === uid && x.id !== f.id).length >= 40) return "kiroku_listas_tope: límite de 40 listas";
      if (this.t === "permisos_reco" && f.dueno === f.autorizado) return 'violates check constraint "permisos_reco_check"';
      if (this.t === "permisos_reco" && T.some((p) => p !== f && p.dueno === f.dueno && p.autorizado === f.autorizado)) return 'duplicate key value violates unique constraint "permisos_reco_pkey"';
      if (this.t === "recomendaciones") {
        // Mismo orden que en Postgres: trigger (baneo, acepta, tope) y luego restricciones
        if (!sin094() && baneadoF(f.de)) return "kiroku_baneado: estás baneado";
        if (!acepta(f.para)) return "kiroku_recos_no_acepta: este operador no acepta tus recomendaciones";
        const max = db.perfiles.find((p) => p.id === f.para)?.recos_max || 3;
        if (T.filter((r) => r.de === f.de && r.para === f.para).length >= max) return `kiroku_recos_max: este operador ya tiene ${max} recomendaciones tuyas pendientes`;
        if (T.filter((r) => r.de === f.de).length >= 200) return "kiroku_recos_total: límite de 200 recomendaciones pendientes";
        if (String(f.mensaje).length > 280) return 'violates check constraint "recomendaciones_mensaje_check"';
        if (T.some((r) => r.de === f.de && r.para === f.para && r.media_id === f.media_id)) return 'duplicate key value violates unique constraint "recomendaciones_de_para_media_id_key"';
        if (f.regalo) { const c = db.cartas.find((x) => x.usuario === f.de && x.media_id === f.media_id && x.veces > 1); if (!c) return "kiroku_cambio_repetida: ya no está repetida"; c.veces--; }
      }
      return null;
    };
    if (this.t === "megusta" && this.op === "insert") {
      for (const d of this.datos) {
        if (Object.keys(d).some((k) => k !== "entrada")) return denegado;
        const e = db.entradas.find((x) => x.id === d.entrada);
        if (!e) return { data: null, error: { code: "P0001", message: "kiroku_megusta: ese comentario ya no está" } };
        if (baneadoF(uid)) return { data: null, error: { code: "P0001", message: "kiroku_baneado: estás baneado" } };
        if (!veComentarioF(d.entrada, uid)) return rls;
        if (T.some((x) => x.entrada === d.entrada && x.usuario === uid)) return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "megusta_pkey"' } };
        T.push({ entrada: d.entrada, usuario: uid, dueno: e.usuario, creado: ahora() });
      }
      guarda();
      return { data: null, error: null };
    }
    // El trigger del comentario (kiroku_comentario) y el de los me gusta
    const comentario = (n, previa) => {
      if (this.t !== "entradas" || sin094()) return null;
      const cambia = !previa || n.comentario !== previa.comentario;
      if (cambia && String(n.comentario || "").trim() && baneadoF(n.usuario)) return "kiroku_baneado: no puedes escribir comentarios mientras dure el baneo";
      n.oculto = cambia ? false : Boolean(previa?.oculto);
      if (previa && !String(n.comentario || "").trim() && String(previa.comentario || "").trim()) db.megusta = db.megusta.filter((x) => x.entrada !== n.id);
      if (previa && ((["visto", "revisto"].includes(previa.estado) && !["visto", "revisto"].includes(n.estado)) || n.media_id !== previa.media_id)) db.reacciones = (db.reacciones || []).filter((x) => x.entrada !== n.id);
      return null;
    };
    if (this.op === "select") res = T.filter((f) => legible(f) && casa(f));
    if (this.op === "insert" || this.op === "upsert") {
      for (const d of this.datos) {
        const previa = this.op !== "upsert" ? null : this.t === "adulto_ajustes" ? T.find((f) => f.usuario === (d.usuario ?? uid)) : T.find((f) => f.id === d.id);
        if (previa) {
          if (!propia(previa)) return rls;
          const n = { ...previa, ...d, editado: ahora() };
          if (!propia(n)) return rls;
          const ec = comentario(n, previa); if (ec) return { data: null, error: { code: "P0001", message: ec } };
          const e = valida(n); if (e) return { data: null, error: { code: /violates check|duplicate key/.test(e) ? "23514" : "P0001", message: e } };
          Object.assign(previa, n); res.push(previa);
        } else {
          const n = completa(d);
          if (!propia(n)) return rls;
          const ec = comentario(n, null); if (ec) return { data: null, error: { code: "P0001", message: ec } };
          const e = valida(n); if (e) return { data: null, error: { code: /violates check|duplicate key/.test(e) ? "23514" : "P0001", message: e } };
          T.push(n); res.push(n);
        }
      }
      guarda();
    }
    if (this.op === "update") {
      for (const f of T.filter((x) => casa(x) && propia(x))) {
        const n = { ...f, ...this.datos };
        if (!propia(n)) return rls;
        // kiroku_sincroniza_privado
        if (this.t === "perfiles" && !sin094()) { if ("ve_archivo" in this.datos) n.privado = n.ve_archivo !== "todos"; else if ("privado" in this.datos) n.ve_archivo = n.privado ? "amigos" : "todos"; }
        const e = valida(n); if (e) return { data: null, error: { code: /violates check|duplicate key/.test(e) ? "23514" : "P0001", message: e } };
        Object.assign(f, n, this.t === "entradas" || this.t === "listas" || this.t === "adulto_entradas" ? { editado: ahora() } : {}); res.push(f);
      }
      guarda();
    }
    if (this.op === "delete") {
      const borrar = T.filter((x) => casa(x) && (propia(x) || (this.t === "permisos" && x.invitado === uid) || (this.t === "amistades" && (x.de === uid || x.para === uid))
        || (this.t === "permisos_reco" && x.autorizado === uid) || (this.t === "recomendaciones" && x.para === uid)
        || (this.t === "adulto_permisos" && x.invitado === uid) || (this.t === "adulto_entradas" && x.usuario === uid)));
      db[this.t] = T.filter((x) => !borrar.includes(x));
      if (this.t === "recomendaciones") for (const r of borrar) if (r.regalo) { const c = db.cartas.find((x) => x.usuario === r.de && x.media_id === r.media_id); if (c) c.veces++; }
      if (this.t === "amistades") for (const x of borrar) limpiaLegado(db, x.de, x.para);
      if (this.t === "entradas") { const ids = new Set(borrar.map((e) => e.id)); db.megusta = db.megusta.filter((x) => !ids.has(x.entrada)); db.reacciones = (db.reacciones || []).filter((x) => !ids.has(x.entrada)); db.reportes = db.reportes.filter((x) => !ids.has(x.entrada)); }
      if (this.t === "perfiles") {
        const fuera = new Set(borrar.map((p) => p.id));
        db.amistades = db.amistades.filter((x) => !fuera.has(x.de) && !fuera.has(x.para));
        db.megusta = db.megusta.filter((x) => !fuera.has(x.usuario) && !fuera.has(x.dueno));
        db.reacciones = (db.reacciones || []).filter((x) => !fuera.has(x.usuario) && !fuera.has(x.dueno));
        db.bloqueos = (db.bloqueos || []).filter((x) => !fuera.has(x.quien) && !fuera.has(x.a_quien));
        { const ids = new Set((db.mensajes || []).filter((m) => fuera.has(m.de) || fuera.has(m.para)).map((m) => m.id));
          db.mensajes = (db.mensajes || []).filter((m) => !ids.has(m.id));
          db.reportes_msj = (db.reportes_msj || []).filter((x) => !fuera.has(x.autor) && !fuera.has(x.reporta)).map((x) => ids.has(x.mensaje) ? { ...x, mensaje: null } : x); }
        db.reportes = db.reportes.filter((x) => !fuera.has(x.autor) && !fuera.has(x.reporta));
        db.avisos = db.avisos.filter((x) => !fuera.has(x.para));
        db.avisos_cambio = db.avisos_cambio.filter((x) => !fuera.has(x.para)).map((x) => fuera.has(x.otro) ? { ...x, otro: null } : x);
        db.uso = db.uso.filter((x) => !fuera.has(x.usuario));
        db.admins = db.admins.filter((x) => !fuera.has(x.usuario));
        for (const k of ["funciones", "adulto_entradas", "adulto_ajustes", "ranking_aviso", "edits", "visionados", "preferencias", "calendarios", "votos_temporada", "aniversarios", "obsequios"]) db[k] = (db[k] || []).filter((x) => !fuera.has(x.usuario));
        { const ids = new Set((db.notas_ep || []).filter((n) => fuera.has(n.autor)).map((n) => n.id)); db.notas_ep = (db.notas_ep || []).filter((n) => !ids.has(n.id) && !ids.has(n.responde_a)); }
        db.adulto_permisos = db.adulto_permisos.filter((x) => !fuera.has(x.dueno) && !fuera.has(x.invitado));
        db.entradas = db.entradas.filter((e) => !borrar.some((p) => p.id === e.usuario));
        db.permisos = db.permisos.filter((x) => !borrar.some((p) => p.id === x.dueno || p.id === x.invitado));
        db.permisos_reco = db.permisos_reco.filter((x) => !borrar.some((p) => p.id === x.dueno || p.id === x.autorizado));
        db.recomendaciones = db.recomendaciones.filter((x) => !borrar.some((p) => p.id === x.de || p.id === x.para));
        db.entradas.forEach((e) => { if (borrar.some((p) => p.id === e.recomendado_por)) e.recomendado_por = null; });
        for (const k of ["logros", "misiones", "listas", "fotos"]) db[k] = (db[k] || []).filter((x) => !borrar.some((p) => p.id === x.usuario));
        db.cartas = db.cartas.filter((x) => !borrar.some((p) => p.id === x.usuario));
        db.gacha = db.gacha.filter((x) => !borrar.some((p) => p.id === x.usuario));
      }
      guarda();
      res = borrar;
    }
    if (this.op !== "select" && !this.devuelve) return { data: null, error: null };
    if (this.orden) {
      const { c, ascending, nullsFirst } = this.orden;
      res = [...res].sort((a, b) => {
        if (a[c] == null && b[c] == null) return 0;
        if (a[c] == null) return nullsFirst ? -1 : 1;
        if (b[c] == null) return nullsFirst ? 1 : -1;
        return (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (ascending ? 1 : -1);
      });
    }
    let datos = proyecta(this.t, res, this.cols);
    if (this.rango) datos = datos.slice(this.rango[0], this.rango[1] + 1);
    if (this.lim) datos = datos.slice(0, this.lim);
    if (this.uno) {
      if (datos.length > 1) return { data: null, error: { message: "varias filas" } };
      if (!datos.length && this.uno === "si") return { data: null, error: { message: "ninguna fila" } };
      return { data: datos[0] || null, error: null };
    }
    return { data: datos, error: null };
  }
}

// Las funciones del Gacha, con las mismas reglas que en esquema.sql
// (kiroku_invoca, kiroku_canjea, kiroku_premio)
const fecha = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diasEntre = (a, b) => Math.round((Date.parse(b + "T12:00:00") - Date.parse(a + "T12:00:00")) / 864e5);
const visto = (u, m) => db.entradas.some((e) => e.usuario === u && e.media_id === m && (e.estado === "visto" || e.estado === "revisto"));
const RPC = {
  kiroku_invoca(uid, { p_pozo, p_cartas, p_diaria = null, ...mas }) {
    if (Object.keys(mas).length) throw "PGRST202 Could not find the function";
    if (!db.perfiles.some((p) => p.id === uid)) throw "kiroku_gacha_sesion: hace falta un perfil";
    if (!["anime", "manga"].includes(p_pozo)) throw "kiroku_gacha_pozo: pozo desconocido";
    const n = (p_cartas || []).length;
    if (n < 1 || n > 10) throw "kiroku_gacha_cartas: de 1 a 10 cartas por invocación";
    if (p_diaria && n !== 1) throw "kiroku_gacha_diaria: la tirada del día es de una carta";
    if (p_diaria && Math.abs(diasEntre(fecha(new Date()), p_diaria)) > 1) throw "kiroku_gacha_diaria: fecha fuera de plazo";
    let est = db.gacha.find((g) => g.usuario === uid);
    if (!est) { est = { usuario: uid, misiones: 0, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, regalos: 0, busca: [] }; db.gacha.push(est); }
    const e = JSON.parse(JSON.stringify(est));
    if (p_diaria) {
      if (e.diaria && e.diaria >= p_diaria) throw "kiroku_gacha_diaria: la tirada de hoy ya está hecha";
      e.racha = e.diaria && diasEntre(e.diaria, p_diaria) === 1 ? e.racha + 1 : 1;
      e.diaria = p_diaria;
    } else e.gastados += n;
    const k = "piedad_" + p_pozo;
    let piedad = e[k];
    const cartas = db.cartas.map((c) => ({ ...c })), salida = [];
    for (const c of p_cartas) {
      if (!["n", "r", "sr", "ssr"].includes(c.rareza)) throw "kiroku_gacha_cartas: rareza desconocida";
      const tras = !p_diaria && c.rareza === "ssr" ? piedad + 1 : null;
      if (!p_diaria) piedad = c.rareza === "ssr" ? 0 : Math.min(piedad + 1, 1000);
      let f = cartas.find((x) => x.usuario === uid && x.media_id === c.media_id);
      const nueva = !f;
      const ahora = new Date().toISOString();
      if (nueva) {
        const numero = Math.max(0, ...cartas.filter((x) => x.usuario === uid && x.pozo === p_pozo).map((x) => x.numero)) + 1;
        f = { usuario: uid, media_id: c.media_id, pozo: p_pozo, rareza: c.rareza, media: c.media, numero, veces: 1, brillante: Boolean(c.brillante), eclipse: false, despierta: visto(uid, c.media_id) ? ahora : null, regalo_de: null, creado: ahora, editado: ahora };
        cartas.push(f);
      } else {
        Object.assign(f, { veces: f.veces + 1, rareza: c.rareza, media: c.media, brillante: f.brillante || Boolean(c.brillante), editado: ahora });
        e.fragmentos++;
      }
      // Eclipse (0.9.2), 1 de cada 1000; las pruebas lo fuerzan con window.__eclipse
      const eclipsa = Boolean(window.__eclipse ?? Math.random() < 1 / 1000);
      if (eclipsa) f.eclipse = true;
      salida.push({ ...f, nueva, brilla: Boolean(c.brillante), eclipsa, tras });
    }
    if (!p_diaria) e[k] = piedad;
    db.cartas = cartas;
    Object.assign(est, e, { editado: new Date().toISOString() });
    apuntaTirada(uid, p_diaria ? "recuerdo" : "tirada", salida);
    guarda();
    return { gacha: { ...est }, cartas: salida };
  },
  kiroku_canjea(uid, { p_tickets = 1 }) {
    const est = db.gacha.find((g) => g.usuario === uid);
    if (!(p_tickets >= 1 && p_tickets <= 1000)) throw "kiroku_gacha_canje: cantidad no válida";
    if (!est || est.fragmentos < 5 * p_tickets) throw "kiroku_gacha_canje: no tienes fragmentos suficientes";
    est.fragmentos -= 5 * p_tickets; est.canjeados += p_tickets; guarda();
    return { ...est };
  },
  kiroku_premio(uid, { p_set }) {
    if (!db.perfiles.some((p) => p.id === uid)) throw "kiroku_gacha_sesion: hace falta un perfil";
    if (!/^[a-z0-9_-]{1,40}$/.test(p_set || "")) throw "kiroku_gacha_set: set no válido";
    if (localStorage.getItem("fake-cerrado") === "1") {
      if (!db.gacha_sets?.[p_set]) throw "kiroku_gacha_vacio: ese set se está preparando";
      if (db.gacha_sets[p_set].ids.some((i) => !db.cartas.some((c) => c.usuario === uid && c.media_id === i))) throw "kiroku_gacha_set: te faltan cartas";
    }
    let est = db.gacha.find((g) => g.usuario === uid);
    if (!est) { est = { usuario: uid, misiones: 0, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0 }; db.gacha.push(est); }
    if (!est.premios.includes(p_set)) est.premios = [...est.premios, p_set];
    guarda();
    return { ...est };
  },
};
// Lo de 2026-11-30-fase2.sql
const SEMANA = () => Math.floor((Date.now() - Date.UTC(2024, 0, 1)) / (7 * 864e5));
const IDS_MISION = ["episodios", "capitulos", "terminados", "peli", "antiguo", "reciente", "notas", "comentarios", "olvidado", "corto", "accion", "comedia", "drama", "fantasia", "misterio", "cartas"];
const numG = (v) => typeof v === "number" ? v : null;
Object.assign(RPC, {
  kiroku_misiones(uid, { p_semana, p_base }) {
    if (Math.abs(p_semana - SEMANA()) > 1) throw "kiroku_mision_semana: fecha fuera de plazo";
    let f = db.misiones.find((x) => x.usuario === uid && x.semana === p_semana);
    if (!f) { f = { usuario: uid, semana: p_semana, base: p_base, cobradas: [] }; db.misiones.push(f); guarda(); }
    return JSON.parse(JSON.stringify(f));
  },
  kiroku_mision_cobra(uid, { p_semana, p_mision }) {
    if (!IDS_MISION.includes(p_mision)) throw "kiroku_mision_id: misión desconocida";
    const f = db.misiones.find((x) => x.usuario === uid && x.semana === p_semana);
    if (!f || f.cobradas.includes(p_mision) || f.cobradas.length >= 3) throw "kiroku_mision_cobrada: ya está cobrada";
    f.cobradas.push(p_mision);
    let est = db.gacha.find((g) => g.usuario === uid);
    if (!est) { est = { usuario: uid, misiones: 0, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0 }; db.gacha.push(est); }
    est.misiones = (est.misiones || 0) + 2; guarda();
    return JSON.parse(JSON.stringify({ gacha: est, misiones: f }));
  },
  kiroku_cosmeticos(uid, { p_marco, p_fondo, p_titulo, p_banner = null }) {
    const ban = p_fondo === "banner" ? p_banner : null;
    if (p_fondo === "banner" && !ban) throw "kiroku_cosmetico: falta elegir el banner";
    if (ban && !/^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/media\/(anime|manga)\/banner\/[\w.-]+$/.test(ban)) throw 'violates check constraint "perfiles_banner_check"';
    const n = db.cartas.filter((c) => c.usuario === uid && c.brillante).length, t = (p_titulo || "").trim() || null;
    if (p_marco === "nieve" && !sinNavidad()) {
      if (!db.gacha.find((g) => g.usuario === uid)?.premios?.includes("invierno") && db.perfiles.find((p) => p.id === uid)?.marco !== "nieve") throw "kiroku_cosmetico: el marco Nieve pide completar el set Invierno";
    } else if (p_marco && n < 1) throw "kiroku_cosmetico: el marco pide 1 carta brillante";
    if (p_fondo && p_fondo !== "banner") throw "kiroku_cosmetico: ese fondo ya no existe";
    { const pf = db.perfiles.find((p) => p.id === uid);
      if (ban && !(pf.fondo === "banner" && pf.banner === ban) && !db.cartas.some((c) => c.usuario === uid && db.entradas.some((e) => e.usuario === uid && e.media_id === c.media_id && (e.estado === "visto" || e.estado === "revisto") && e.media?.bannerImage === ban))) throw "kiroku_cosmetico: el banner pide la carta despertada de ese título"; }
    if (t && n < 5) throw "kiroku_cosmetico: el título propio pide 5 cartas brillantes";
    Object.assign(db.perfiles.find((p) => p.id === uid), { marco: p_marco, fondo: p_fondo, titulo: t, banner: ban }); guarda();
    return { marco: p_marco, fondo: p_fondo, titulo: t, banner: ban };
  },
  kiroku_publico(uid, { p_alias }) {
    const p = db.perfiles.find((x) => x.alias === String(p_alias).toLowerCase() && x.publico);
    if (!p) return null;
    // Como esquema.sql (0.9.1): los contemplativos no suman; «vistos» con saga = 1
    const CONT = [501, 2471, 8687, 966, 138450];
    const l = db.entradas.filter((e) => e.usuario === p.id && !soloYoF(e, null)), h = l.filter((e) => e.estado !== "pendiente" && !CONT.includes(e.media_id)), cs = db.cartas.filter((c) => c.usuario === p.id);
    const tits = new Map(); for (const e of l) { const k = e.media?.saga?.id ? "s" + e.media.saga.id : e.id; tits.set(k, (tits.get(k) ?? true) && (e.estado === "visto" || e.estado === "revisto")); }
    const total = (e) => numG(e.media?.episodes) ?? (e.tipo === "peli" ? 1 : 0), fin = (e) => e.estado === "visto" || e.estado === "revisto";
    const eps = (e) => e.tipo === "manga" ? 0 : fin(e) ? e.progreso || total(e) : e.progreso, caps = (e) => e.tipo !== "manga" ? 0 : fin(e) ? e.progreso || numG(e.media?.chapters) || 0 : e.progreso;
    const gen = new Map(); for (const e of h) for (const g of new Set([...(Array.isArray(e.media?.genres) ? e.media.genres : []), ...e.generos])) gen.set(g, (gen.get(g) || 0) + 1);
    const notas = h.filter((e) => e.nota != null), ids = [].concat(p.escaparate?.favoritos || []).filter((x) => typeof x === "number"), cids = [].concat(p.escaparate?.cartas || []).filter((x) => typeof x === "number");
    const fav = ids.length ? ids.map((i) => l.find((e) => e.media_id === i)).filter(Boolean) : [...notas].filter((e) => e.media).sort((a, b) => b.nota - a.nota).slice(0, 5);
    const R = ["ssr", "sr", "r", "n"];
    const car = cids.length ? cids.map((i) => cs.find((c) => c.media_id === i)).filter(Boolean) : [...cs].sort((a, b) => b.brillante - a.brillante || R.indexOf(a.rareza) - R.indexOf(b.rareza) || a.numero - b.numero).slice(0, 5);
    return JSON.parse(JSON.stringify({
      perfil: { alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url, marco: p.marco, fondo: p.fondo, banner: p.banner, emblema: p.emblema ?? null, eclipse: cs.some((c) => c.eclipse), titulo: p.titulo, desde: (p.creado || "").slice(0, 10) },
      cifras: { titulos: new Set(l.map((e) => e.media?.saga?.id ? "s" + e.media.saga.id : e.id)).size, terminados: h.filter(fin).length, vistos: [...tits.values()].filter(Boolean).length, viendo: l.filter((e) => e.estado === "viendo").length, pendientes: l.filter((e) => e.estado === "pendiente").length,
        eps: h.reduce((a, e) => a + eps(e), 0), caps: h.reduce((a, e) => a + caps(e), 0), minutos: h.reduce((a, e) => a + eps(e) * (e.media?.duration || { peli: 110, serie: 45, manga: 0 }[e.tipo] || 24), 0),
        notas: notas.length, media: notas.length ? +(notas.reduce((a, e) => a + e.nota, 0) / notas.length).toFixed(2) : null, comentarios: h.filter((e) => e.comentario?.trim()).length, logros: db.logros.filter((x) => x.usuario === p.id).length, cartas: cs.length },
      generos: [...gen].sort((a, b) => b[1] - a[1]).slice(0, 8), favoritos: fav.slice(0, 5).map((e) => ({ titulo: e.titulo, nota: e.nota, tipo: e.tipo, media: e.media })),
      cartas: car.slice(0, 5).map(({ usuario, ...c }) => c), listas: db.listas.filter((x) => x.usuario === p.id && x.ve === "enlace").map(({ usuario, ve, creado, editado, ...x }) => x),
    }));
  },
});
// Lo de 2026-12-04-recuerdos.sql
const copia = (x) => JSON.parse(JSON.stringify(x));
const saca = (u, m) => { const c = db.cartas.find((x) => x.usuario === u && x.media_id === m && x.veces > 1); if (!c) throw "kiroku_cambio_repetida: ya no está repetida"; c.veces--; return c; };
const ponCarta = (u, c, de) => {
  let f = db.cartas.find((x) => x.usuario === u && x.media_id === c.media_id);
  if (f) { f.veces++; return f; }
  const v = visto(u, c.media_id), ahora = new Date().toISOString();
  f = { usuario: u, media_id: c.media_id, pozo: c.pozo, rareza: c.rareza, media: c.media, numero: Math.max(0, ...db.cartas.filter((x) => x.usuario === u && x.pozo === c.pozo).map((x) => x.numero)) + 1, veces: 1, brillante: false, despierta: v ? ahora : null, regalo_de: v ? null : de, creado: ahora, editado: ahora };
  db.cartas.push(f); return f;
};
const miGacha = (u) => { let g = db.gacha.find((x) => x.usuario === u); if (!g) { g = { usuario: u, misiones: 0, gastados: 0, fragmentos: 0, canjeados: 0, premios: [], piedad_anime: 0, piedad_manga: 0, diaria: null, racha: 0, regalos: 0, busca: [], calendario: 0, cal_dia: null, cal_tickets: 0, invitaciones: 0, adviento: [], adviento_tickets: 0 }; db.gacha.push(g); } return g; };
const semanaCambios = (u) => db.intercambios.filter((t) => (t.de === u || t.para === u) && t.hecho && Date.now() - Date.parse(t.hecho) < 7 * 864e5).length;
// 0.9.5: cuándo se libera el siguiente y el error con de quién es
const libreCambios = (u) => { const l = db.intercambios.filter((t) => (t.de === u || t.para === u) && t.hecho && Date.now() - Date.parse(t.hecho) < 7 * 864e5).map((t) => Date.parse(t.hecho)); return l.length ? new Date(Math.min(...l) + 7 * 864e5).toISOString() : null; };
const topeSemana = (u, etiqueta) => { if (semanaCambios(u) >= 3) throw sin095() ? "kiroku_cambio_semana: tres intercambios por semana" : `kiroku_cambio_semana: tres intercambios por semana (${etiqueta} ${libreCambios(u).replace(/\.\d+Z$/, "Z")})`; };
const avisoCambio = (t, tipo) => {
  if (sin095()) return;
  db.avisos_cambio.push({ id: crypto.randomUUID(), para: t.de, otro: t.para, tipo, da: t.da, pide: t.pide, rareza: t.rareza, da_media: t.da_media, pide_media: t.pide_media, da_brilla: !!t.da_brilla, pide_brilla: !!t.pide_brilla, creado: new Date().toISOString() });
  const mios = db.avisos_cambio.filter((x) => x.para === t.de).sort((a, b) => Date.parse(b.creado) - Date.parse(a.creado)).slice(30);
  db.avisos_cambio = db.avisos_cambio.filter((x) => !mios.includes(x));
};
Object.assign(RPC, {
  kiroku_emblema(uid, { p_url, p_media }) {
    if (p_url && !db.cartas.some((c) => c.usuario === uid && c.media_id === p_media && c.brillante)) throw "kiroku_cosmetico: la minifoto pide la carta brillante de ese título";
    if (p_url && !/^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/character\/(large|medium)\/[\w.-]+$/.test(p_url)) throw 'violates check constraint "perfiles_emblema_check"';
    const p = db.perfiles.find((x) => x.id === uid);
    p.emblema = p_url || null;
    if (!avatarVale(p.avatar_url, p)) p.avatar_url = null;   // como el trigger kiroku_avatar
    guarda(); return sinFoto() ? { emblema: p.emblema } : { emblema: p.emblema, avatar_url: p.avatar_url ?? null };
  },
  // Lo recaudado en Ko-fi (2026-12-17-apoyo); "fake-sinapoyo" = sin la migración
  kiroku_apoyo() {
    const l = (db.apoyo || []).filter((a) => ["Donation", "Subscription"].includes(a.tipo || "Donation") && (a.moneda || "EUR") === "EUR");
    return { total: l.reduce((n, a) => n + (+a.cantidad || 0), 0), pagos: l.length, ultimo: l.map((a) => a.creado).sort().at(-1) || null };
  },
  kiroku_foto(uid, { p_url, p_media, p_cuenta }) {
    if (p_url && !db.cartas.some((c) => c.usuario === uid && c.media_id === p_media && c.brillante)) throw "kiroku_cosmetico: la foto de personaje pide la carta brillante de ese título";
    if (p_url && !/^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/character\/(large|medium)\/[\w.-]+$/.test(p_url)) throw 'violates check constraint "perfiles_foto_check"';
    const p = db.perfiles.find((x) => x.id === uid);
    p.foto = p_url || null;
    p.avatar_url = p_url || p_cuenta || null;
    if (!avatarVale(p.avatar_url, p)) p.avatar_url = null;
    guarda(); return { foto: p.foto, avatar_url: p.avatar_url };
  },
  kiroku_despierta(uid, { p_ids }) {
    const out = [];
    for (const c of db.cartas) if (c.usuario === uid && p_ids.includes(c.media_id) && !c.despierta && visto(uid, c.media_id)) {
      const brilla = !c.brillante && (window.__brilla ?? Math.random() < 0.2);
      if (c.regalo_de) miGacha(c.regalo_de).regalos = (miGacha(c.regalo_de).regalos || 0) + 1;
      Object.assign(c, { despierta: new Date().toISOString(), regalo_de: null, brillante: c.brillante || brilla }); out.push({ ...copia(c), brilla });
    }
    guarda(); return out;
  },
  kiroku_pule(uid, { p_media }) {
    const c = db.cartas.find((x) => x.usuario === uid && x.media_id === p_media), g = miGacha(uid);
    if (!c || c.brillante || !c.despierta || !visto(uid, p_media)) throw "kiroku_pule: solo se pule una carta despertada que no sea ya brillante";
    if (g.fragmentos < 50) throw "kiroku_gacha_canje: no tienes fragmentos suficientes";
    g.fragmentos -= 50; c.brillante = true; guarda(); return copia({ gacha: g, cartas: [c] });
  },
  kiroku_recibe_regalo(uid, { p_reco }) {
    const r = db.recomendaciones.find((x) => x.id === p_reco && x.para === uid && x.regalo);
    if (!r) throw "kiroku_regalo: ese regalo ya no está";
    r.regalo = false; const habia = db.cartas.some((x) => x.usuario === uid && x.media_id === r.media_id);
    const f = ponCarta(uid, db.cartas.find((x) => x.usuario === r.de && x.media_id === r.media_id), r.de); guarda(); return copia({ cartas: [{ ...f, nueva: !habia }] });
  },
  // 0.9.2: sin repetidas; la brillante única viaja brillante; la Eclipse única no se cambia
  kiroku_propone(uid, { p_para, p_da, p_pide }) {
    const pf = db.perfiles.find((p) => p.id === p_para);
    if (!pf || p_para === uid || p_da === p_pide || !puedeVerF(p_para, uid)) throw "kiroku_cambio: no se puede proponer";
    if (!aceptaF(p_para, uid)) throw "kiroku_cambio_no_acepta: no acepta propuestas tuyas";
    const a = db.cartas.find((x) => x.usuario === uid && x.media_id === p_da), b = db.cartas.find((x) => x.usuario === p_para && x.media_id === p_pide);
    if (!a || !b) throw "kiroku_cambio_repetida: esa carta ya no está";
    if ((a.veces === 1 && a.eclipse) || (b.veces === 1 && b.eclipse)) throw "kiroku_cambio_eclipse: la Eclipse no se cambia";
    if (a.rareza !== b.rareza) throw "kiroku_cambio_rareza: tienen que ser de la misma rareza";
    if (db.intercambios.filter((t) => t.de === uid && !t.hecho).length >= 10) throw "kiroku_cambio_tope: límite de 10 propuestas";
    topeSemana(uid, "yo");
    if (!sin095()) topeSemana(p_para, "otro");
    if (db.intercambios.some((t) => t.de === uid && t.para === p_para && t.da === p_da && t.pide === p_pide && !t.hecho)) throw 'duplicate key value violates unique constraint "intercambios_uno_idx"';
    const t = { id: crypto.randomUUID(), de: uid, para: p_para, da: p_da, pide: p_pide, rareza: a.rareza, da_media: a.media, pide_media: b.media,
      da_brilla: a.veces === 1 && a.brillante, pide_brilla: b.veces === 1 && b.brillante, hecho: null, creado: new Date().toISOString() };
    db.intercambios.push(t); guarda(); return t.id;
  },
  kiroku_intercambia(uid, { p_id }) {
    const t = db.intercambios.find((x) => x.id === p_id && x.para === uid && !x.hecho);
    if (!t) throw "kiroku_cambio_id: esa propuesta ya no está";
    topeSemana(uid, "yo"); topeSemana(t.de, "otro");
    const sacaC = (u, m, brilla) => {
      const c = db.cartas.find((x) => x.usuario === u && x.media_id === m);
      if (!c) throw "kiroku_cambio_repetida: esa carta ya no está";
      if (brilla && !c.brillante) throw "kiroku_cambio_repetida: esa carta ya no es brillante";
      if (c.veces >= 2) { c.veces--; if (brilla) c.brillante = false; return { ...c }; }
      if (c.eclipse) throw "kiroku_cambio_eclipse: la Eclipse no se cambia";
      db.cartas = db.cartas.filter((x) => x !== c); return { ...c };
    };
    const ponC = (u, c, brilla) => { const f = ponCarta(u, c, null); if (brilla) f.brillante = true; return f; };
    const antes = copia(db.cartas);
    try {
      const a = sacaC(t.de, t.da, t.da_brilla), b = sacaC(t.para, t.pide, t.pide_brilla);
      if (a.rareza !== b.rareza) throw "kiroku_cambio_rareza: tienen que ser de la misma rareza";
      t.hecho = new Date().toISOString();
      const n = ponC(t.para, a, t.da_brilla); ponC(t.de, b, t.pide_brilla);
      const queda = db.cartas.find((x) => x.usuario === uid && x.media_id === t.pide);
      avisoCambio(t, "hecho");
      guarda(); return copia({ cartas: [n, ...(queda ? [queda] : [])], sale: queda ? null : t.pide });
    } catch (e) { db.cartas = antes; throw e; }
  },
  // Calendario (0.9.2): del 1 al 6 un ticket; el séptimo, 5 y 10 fragmentos
  kiroku_calendario(uid, { p_dia }) {
    if (!p_dia || Math.abs(diasEntre(fecha(new Date()), p_dia)) > 1) throw "kiroku_calendario: fecha fuera de plazo";
    const g = miGacha(uid);
    if (g.cal_dia && g.cal_dia >= p_dia) throw "kiroku_calendario: el de hoy ya está recogido";
    const septimo = ((g.calendario || 0) + 1) % 7 === 0, t = septimo ? 5 : 1, f = septimo ? 10 : 0;
    Object.assign(g, { calendario: (g.calendario || 0) + 1, cal_dia: p_dia, cal_tickets: (g.cal_tickets || 0) + t, fragmentos: g.fragmentos + f });
    guarda(); return copia({ gacha: g, tickets: t, fragmentos: f });
  },
  kiroku_retira(uid, { p_id }) {
    const t = db.intercambios.find((x) => x.id === p_id && !x.hecho && (x.de === uid || x.para === uid));
    db.intercambios = db.intercambios.filter((x) => x !== t);
    if (t && t.para === uid) avisoCambio(t, "rechazado");   // 0.9.5: a quien lo propuso le llega
    guarda(); return null;
  },
  kiroku_busca(uid, { p_items }) { if (!Array.isArray(p_items) || p_items.length > 12) throw 'violates check constraint "gacha_busca_check"'; const g = miGacha(uid); g.busca = p_items; guarda(); return copia(g); },
});
// ── Funciones de la 0.9.4 (2026-12-10-amigos.sql) ─────────────────────────
const RPC_094 = ["kiroku_guarda", "kiroku_pide_amistad", "kiroku_acepta_amistad", "kiroku_reporta", "kiroku_reportes_abiertos", "kiroku_reportes", "kiroku_modera", "kiroku_desbanea", "kiroku_soy_admin"];
const esAdmin = (uid) => db.admins.some((x) => x.usuario === uid);
const corto = (p) => p && { id: p.id, alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url };
Object.assign(RPC, {
  async kiroku_guarda(uid, { p_filas }) {
    if (!perfilDe(uid)) throw { code: "42501", message: "kiroku_guarda: hace falta un perfil" };
    if (!Array.isArray(p_filas) || p_filas.length > 200) throw { code: "22023", message: "kiroku_guarda: de 1 a 200 filas" };
    const CAMPOS = ["id", "media_id", "media", "titulo", "tipo", "estado", "nota", "comentario", "progreso", "anio", "mes", "generos", "recomendado_por", "creado", ...(sinSoloYo() ? [] : ["solo_yo"]), ...(sinApartados() ? [] : ["apartados"])];
    if (!sinApartados() && p_filas.some((f) => !apartadosValidos(f.apartados))) throw { code: "23514", message: 'new row for relation "entradas" violates check constraint "entradas_apartados_check"' };
    // Lo de otro con el mismo id no se toca (como el «where» del on conflict)
    const filas = p_filas.filter((f) => { const e = db.entradas.find((x) => x.id === f.id); return !e || e.usuario === uid; })
      .map((f) => ({ ...Object.fromEntries(Object.entries(f).filter(([k]) => CAMPOS.includes(k))), usuario: uid }));
    if (!filas.length) return [];
    // 0.9.6: la semana se cuenta antes de guardar (importar, más de 10, no)
    if (!sin096() && p_filas.length <= 10) cuentaSemana(uid, p_filas);
    // 1.0 (C): el diario, también antes de guardar ("fake-sindiario" = sin la migración)
    if (!sinDiario() && p_filas.length <= 10) apuntaDiario(uid, p_filas);
    const q = new Consulta("entradas"); q.interno = true;
    const { data, error } = await q.upsert(filas, { onConflict: "id" }).select("id, editado");
    if (error) throw error;
    return data;
  },
  kiroku_pide_amistad(uid, { p_para }) {
    if (!perfilDe(uid)) throw "kiroku_amistad_sesion: hace falta un perfil";
    if (!p_para || p_para === uid || !perfilDe(p_para) || bloqueoF(uid, p_para)) throw "kiroku_amistad_quien: ese operador no existe";
    if (baneadoF(uid)) throw "kiroku_baneado: estás baneado";
    const f = db.amistades.find((x) => (x.de === uid && x.para === p_para) || (x.de === p_para && x.para === uid));
    if (f) {
      if (f.aceptada) return "amigos";
      if (f.de === uid) return "pedida";
      f.aceptada = new Date().toISOString(); limpiaLegado(db, f.de, f.para); guarda();
      return "amigos";
    }
    if (db.amistades.filter((x) => x.de === uid && !x.aceptada).length >= 50) throw "kiroku_amistad_tope: 50 solicitudes sin responder";
    if (db.amistades.filter((x) => (x.de === uid || x.para === uid) && x.aceptada).length >= 500) throw "kiroku_amistad_max: 500 amigos";
    db.amistades.push({ de: uid, para: p_para, aceptada: null, creado: new Date().toISOString() });
    guarda();
    return "pedida";
  },
  kiroku_acepta_amistad(uid, { p_de }) {
    const f = db.amistades.find((x) => x.de === p_de && x.para === uid && !x.aceptada);
    if (!f) throw "kiroku_amistad_id: esa solicitud ya no está";
    f.aceptada = new Date().toISOString(); limpiaLegado(db, f.de, f.para); guarda();
    return "amigos";
  },
  kiroku_puede_ver(uid, { objetivo }) { return puedeVerF(objetivo, uid); },
  kiroku_reporta(uid, { p_entrada }) {
    if (baneadoF(uid)) throw "kiroku_baneado: estás baneado";
    if (!veComentarioF(p_entrada, uid)) throw "kiroku_reporte_id: ese comentario ya no está";
    if (db.reportes.some((r) => r.entrada === p_entrada && r.reporta === uid)) return "ya";
    if (db.reportes.filter((r) => r.reporta === uid).length >= 30) throw "kiroku_reporte_tope: 30 reportes sin resolver";
    const e = db.entradas.find((x) => x.id === p_entrada);
    db.reportes.push({ id: crypto.randomUUID(), entrada: p_entrada, autor: e.usuario, reporta: uid, motivo: "spoiler", texto: String(e.comentario).slice(0, 600), titulo: String(e.titulo).slice(0, 120), media_id: e.media_id, creado: new Date().toISOString() });
    guarda();
    return "hecho";
  },
  kiroku_soy_admin(uid) { return esAdmin(uid); },
  kiroku_reportes_abiertos(uid) { return esAdmin(uid) ? new Set(db.reportes.map((r) => r.entrada)).size + (sinMensajes() ? 0 : (db.reportes_msj || []).length) : 0; },
  kiroku_reportes(uid) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    const grupos = new Map();
    for (const r of [...db.reportes].sort((a, b) => a.creado.localeCompare(b.creado))) { if (!grupos.has(r.entrada)) grupos.set(r.entrada, []); grupos.get(r.entrada).push(r); }
    return {
      reportes: [...grupos].map(([entrada, l]) => { const e = db.entradas.find((x) => x.id === entrada), a = perfilDe(l[0].autor);
        return { entrada, titulo: l[0].titulo, media_id: l[0].media_id, texto: l.at(-1).texto, actual: e?.comentario ?? null, oculto: Boolean(e?.oculto), n: l.length, primero: l[0].creado,
          autor: { ...corto(a), baneado_hasta: a?.baneado_hasta || null }, quienes: l.map((r) => { const q = perfilDe(r.reporta); return { alias: q?.alias, nombre: q?.nombre }; }) }; }),
      baneados: db.perfiles.filter((p) => baneadoF(p.id)).map((p) => ({ ...corto(p), hasta: p.baneado_hasta })),
    };
  },
  kiroku_modera(uid, { p_entrada, p_accion, p_texto = null, p_dias = null }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    if (!["descarta", "oculta", "avisa", "banea"].includes(p_accion)) throw "kiroku_modera: acción desconocida";
    const e = db.entradas.find((x) => x.id === p_entrada);
    if (e && p_accion !== "descarta") {
      if (e.usuario === uid && p_accion === "banea") throw "kiroku_modera: no te puedes banear";
      e.oculto = true;
      let hasta = null;
      if (p_accion === "banea") { hasta = !p_dias || p_dias <= 0 ? "infinity" : new Date(Date.now() + Math.min(p_dias, 3650) * 864e5).toISOString(); perfilDe(e.usuario).baneado_hasta = hasta; }
      db.avisos.push({ id: crypto.randomUUID(), para: e.usuario, tipo: { oculta: "oculto", avisa: "aviso", banea: "baneo" }[p_accion], texto: String(p_texto || "").slice(0, 600), titulo: String(e.titulo).slice(0, 120), hasta, creado: new Date().toISOString() });
    }
    db.reportes = db.reportes.filter((r) => r.entrada !== p_entrada);
    guarda();
    return "hecho";
  },
  kiroku_desbanea(uid, { p_usuario }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    const p = perfilDe(p_usuario); if (p) p.baneado_hasta = null;
    guarda();
    return "hecho";
  },
});

// ── Funciones de la 0.9.5 (2026-12-11-admin-y-cambios.sql) ───────────────
const RPC_095 = ["kiroku_cupo_cambios", "kiroku_uso", "kiroku_admin_datos"];
const hoyF = () => fecha(new Date());
Object.assign(RPC, {
  kiroku_cupo_cambios(uid) {
    const otros = [...new Set(db.intercambios.filter((t) => !t.hecho && (t.de === uid || t.para === uid)).map((t) => t.de === uid ? t.para : t.de))];
    return { yo: { n: semanaCambios(uid), libre: libreCambios(uid) }, otros: otros.map((id) => ({ id, n: semanaCambios(id), libre: libreCambios(id) })) };
  },
  kiroku_uso(uid, { p_dia, p_anilist, p_fallos, p_cache, p_version = "" }) {
    if (!perfilDe(uid) || !p_dia || Math.abs(diasEntre(hoyF(), p_dia)) > 1) return null;
    const lim = (v, m) => Math.min(Math.max(+v || 0, 0), m);
    let f = db.uso.find((x) => x.usuario === uid && x.dia === p_dia);
    if (!f) { f = { usuario: uid, dia: p_dia, anilist: 0, fallos: 0, cache: 0, version: "" }; db.uso.push(f); }
    f.anilist = Math.min(f.anilist + lim(p_anilist, 5000), 1e6); f.fallos = Math.min(f.fallos + lim(p_fallos, 5000), 1e6); f.cache = Math.min(f.cache + lim(p_cache, 50000), 1e6);
    if (p_version) f.version = String(p_version).slice(0, 20);
    f.editado = new Date().toISOString();
    db.uso = db.uso.filter((x) => x.usuario !== uid || diasEntre(x.dia, hoyF()) <= 90);
    guarda(); return null;
  },
  kiroku_admin_datos(uid, { p_dias = 14 }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    const d = Math.min(Math.max(+p_dias || 14, 1), 90), hoy = hoyF();
    const dias = Array.from({ length: d }, (_, i) => { const x = new Date(); x.setDate(x.getDate() - (d - 1 - i)); return fecha(x); });
    const enPeriodo = (x) => x.dia >= dias[0];
    const suma = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0);
    const max = (l) => l.length ? l.reduce((a, b) => (a > b ? a : b)) : null;
    return copia({
      dias: d,
      usuarios: [...db.perfiles].sort((a, b) => String(a.creado).localeCompare(String(b.creado))).map((p) => {
        const u = db.uso.filter((x) => x.usuario === p.id), up = u.filter(enPeriodo);
        return { id: p.id, alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url, creado: p.creado, baneado_hasta: p.baneado_hasta ?? null, admin: esAdmin(p.id), ve_archivo: p.ve_archivo,
          entradas: db.entradas.filter((e) => e.usuario === p.id).length, editado: max(db.entradas.filter((e) => e.usuario === p.id).map((e) => e.editado)),
          cartas: db.cartas.filter((c) => c.usuario === p.id).length, amigos: db.amistades.filter((a) => a.aceptada && (a.de === p.id || a.para === p.id)).length,
          cambios: db.intercambios.filter((t) => t.hecho && (t.de === p.id || t.para === p.id)).length, reportado: db.reportes.filter((r) => r.autor === p.id).length,
          visto: max(u.map((x) => x.editado)), dias_activo: up.length, anilist: suma(up, "anilist"), fallos: suma(up, "fallos"), cache: suma(up, "cache"),
          hoy: suma(u.filter((x) => x.dia === hoy), "anilist"), version: [...u].filter((x) => x.version).sort((a, b) => b.dia.localeCompare(a.dia))[0]?.version ?? null };
      }),
      // Como Postgres: generate_series da timestamptz, y en JSON el día va con la hora
      por_dia: dias.map((dia) => { const l = db.uso.filter((x) => x.dia === dia); return { dia: `${dia}T00:00:00+00:00`, activos: l.length, anilist: suma(l, "anilist"), fallos: suma(l, "fallos"), cache: suma(l, "cache"), altas: db.perfiles.filter((p) => String(p.creado || "").slice(0, 10) === dia).length }; }),
      totales: { usuarios: db.perfiles.length, entradas: db.entradas.length, cartas: db.cartas.length, amistades: db.amistades.filter((a) => a.aceptada).length,
        cambios: db.intercambios.filter((t) => t.hecho).length, propuestas: db.intercambios.filter((t) => !t.hecho).length, recomendaciones: db.recomendaciones.length,
        reportes: new Set(db.reportes.map((r) => r.entrada)).size, fotos: db.fotos.length, activos_7: new Set(db.uso.filter((x) => diasEntre(x.dia, hoy) < 7).map((x) => x.usuario)).size },
    });
  },
});

// ── Funciones de la 0.9.6 (2026-12-12-invitaciones-y-semana.sql) ─────────
const RPC_096 = ["kiroku_invitaciones", "kiroku_invitado_por", "kiroku_semana"];
// El lunes de esta semana en Madrid, como kiroku_lunes()
const lunesF = (atras = 0) => {
  const hoy = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) + "T12:00:00Z");
  hoy.setUTCDate(hoy.getUTCDate() - ((hoy.getUTCDay() + 6) % 7) - atras * 7);
  return hoy.toISOString().slice(0, 10);
};
window.__lunesF = lunesF;
// 0.9.9: un mes de cuenta para el ranking (antes, 7 días); "fake-sin099" imita la base sin la migración
const sin099 = () => localStorage.getItem("fake-sin099") === "1";
const viejaF = (uid) => { const p = perfilDe(uid); return p && Date.parse(p.creado || 0) <= Date.now() - (sin099() ? 7 : 30) * 864e5; };
function cuentaSemana(uid, filas) {
  if (!viejaF(uid)) return;
  let eps = 0, caps = 0, term = 0;
  const fin = (e) => e === "visto" || e === "revisto";
  for (const r of filas) {
    if (r.media_id == null) continue;
    const viejo = db.entradas.find((x) => x.id === r.id);
    if (viejo && viejo.usuario !== uid) continue;
    let m = db.semana_marcas.find((x) => x.usuario === uid && x.media_id === r.media_id);
    const mismo = viejo && viejo.media_id === r.media_id;
    const base = Math.max(m?.progreso || 0, mismo ? viejo.progreso || 0 : 0);
    const manga = (r.tipo || "anime") === "manga", total = manga ? r.media?.chapters : r.media?.episodes;
    const tope = typeof total === "number" ? Math.min(total, 100000) : 100000;
    const sube = Math.min(Math.max(Math.min(r.progreso || 0, tope) - base, 0), 200);
    const termina = fin(r.estado) && !m?.terminado && !(mismo && fin(viejo.estado));
    // 0.9.7: Visto/Revisto sin año (Atemporal) no cuenta y quita lo que sumó esta semana
    // 1.0 (D): lo de «Solo yo» tampoco (sin la clave, lo que había)
    const atemporal = (fin(r.estado) && r.anio == null) || (!sinSoloYo() && Boolean(r.solo_yo ?? viejo?.solo_yo)), esta = Boolean(m) && m.lunes === lunesF();
    let sumado, sumoTerm;
    if (atemporal) {
      if (esta) { if (manga) caps -= m.sumado || 0; else eps -= m.sumado || 0; if (m.sumo_term) term--; }
      sumado = 0; sumoTerm = false;
    } else {
      if (manga) caps += sube; else eps += sube;
      if (termina) term++;
      sumado = (esta ? m.sumado || 0 : 0) + sube; sumoTerm = (esta && m.sumo_term) || termina;
    }
    if (!m) { m = { usuario: uid, media_id: r.media_id, progreso: 0, terminado: false }; db.semana_marcas.push(m); }
    m.progreso = Math.max(m.progreso, base, Math.min(r.progreso || 0, tope));
    m.terminado = m.terminado || fin(r.estado) || Boolean(mismo && fin(viejo.estado));
    m.lunes = lunesF(); m.sumado = sumado; m.sumo_term = sumoTerm;
  }
  if (eps || caps || term) {
    const l = lunesF();
    let f = db.semana.find((x) => x.usuario === uid && x.lunes === l);
    if (!f) { f = { usuario: uid, lunes: l, episodios: 0, capitulos: 0, terminados: 0 }; db.semana.push(f); }
    f.episodios = Math.max(0, f.episodios + eps); f.capitulos = Math.max(0, f.capitulos + caps); f.terminados = Math.max(0, f.terminados + term);
    db.semana = db.semana.filter((x) => x.usuario !== uid || diasEntre(x.lunes, l) <= 56);
  }
}
const titulosInv = (u) => db.entradas.filter((e) => e.usuario === u && e.estado !== "pendiente").length;
function cobraInv(invitado) {
  if (titulosInv(invitado) < 10) return false;
  const i = db.invitaciones.find((x) => x.invitado === invitado && !x.cobrada);
  if (!i) return false;
  i.cobrada = new Date().toISOString();
  const g = miGacha(invitado); g.invitaciones = (g.invitaciones || 0) + 5;
  if (i.invita && db.invitaciones.filter((x) => x.invita === i.invita && x.cobrada).length <= 10) { const h = miGacha(i.invita); h.invitaciones = (h.invitaciones || 0) + 5; }
  return true;
}
Object.assign(RPC, {
  kiroku_invitado_por(uid, { p_alias }) {
    const yo = perfilDe(uid);
    if (!yo) throw "kiroku_inv_sesion: hace falta un perfil";
    if (Date.parse(yo.creado || 0) < Date.now() - 7 * 864e5) throw "kiroku_inv_plazo: solo en los 7 primeros días";
    if (db.invitaciones.some((x) => x.invitado === uid)) throw "kiroku_inv_ya: ya tienes quien te invitó";
    const el = db.perfiles.find((p) => p.alias === String(p_alias || "").trim().replace(/^@/, "").toLowerCase());
    if (!el) throw "kiroku_inv_alias: no hay nadie con ese alias";
    if (el.id === uid) throw "kiroku_inv_tu: no puedes invitarte a ti";
    if (Date.parse(el.creado || 0) >= Date.parse(yo.creado || 0)) throw `kiroku_inv_nuevo: @${el.alias} llegó después que tú`;
    db.invitaciones.push({ invitado: uid, invita: el.id, creado: new Date().toISOString(), cobrada: null });
    guarda();
    return corto(el);
  },
  kiroku_invitaciones(uid) {
    const yo = perfilDe(uid);
    if (!yo) throw "kiroku_inv_sesion: hace falta un perfil";
    const ahora = db.invitaciones.filter((x) => (x.invitado === uid || x.invita === uid) && !x.cobrada).map((x) => x.invitado).filter(cobraInv);
    if (ahora.length) guarda();
    const mia = db.invitaciones.find((x) => x.invitado === uid);
    return copia({
      titulos: 10, tickets: 5, tope: 10, plazo: new Date(Date.parse(yo.creado || 0) + 7 * 864e5).toISOString(),
      invita: mia?.invita ? corto(perfilDe(mia.invita)) : null,
      mia: mia ? { cobrada: mia.cobrada, cuenta: titulosInv(uid) } : null,
      invitados: db.invitaciones.filter((x) => x.invita === uid).sort((a, b) => a.creado.localeCompare(b.creado))
        .map((x) => ({ ...corto(perfilDe(x.invitado)), creado: x.creado, cobrada: x.cobrada, cuenta: titulosInv(x.invitado) })),
      ahora, gacha: db.gacha.find((g) => g.usuario === uid) || null,
    });
  },
  kiroku_semana(uid) {
    const fila = (s) => ({ ...corto(perfilDe(s.usuario)), episodios: s.episodios, capitulos: s.capitulos, terminados: s.terminados });
    const de = (l) => db.semana.filter((s) => s.lunes === l && perfilDe(s.usuario) && puedeVerF(s.usuario, uid) && (sin099() || viejaF(s.usuario))).map(fila);
    return copia({ lunes: lunesF(), esta: de(lunesF()), pasada: de(lunesF(1)) });
  },
});

// ── Zona +18 (0.9.8, 2026-12-14-zona-adulta.sql) ───────────────────────────
Object.assign(RPC, {
  kiroku_funcion(uid, { p_usuario, p_funcion, p_activa }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    if (p_funcion !== "adulto") throw "kiroku_funcion: función desconocida";
    db.funciones = db.funciones.filter((x) => !(x.usuario === p_usuario && x.funcion === p_funcion));
    if (p_activa) db.funciones.push({ usuario: p_usuario, funcion: p_funcion, creado: new Date().toISOString(), por: uid });
    guarda(); return "hecho";
  },
  kiroku_zona_lee(uid, { dueno }) { return zonaLeeF(dueno, uid); },
});

// ── El edit de la Eclipse (2026-12-18-edit-eclipse.sql) ───────────────────
const videoVale = (red, v) => (red === "tt" && /^[0-9]{8,25}$/.test(v || "")) || (red === "yt" && /^[A-Za-z0-9_-]{11}$/.test(v || ""));
Object.assign(RPC, {
  kiroku_edit(uid, { p_usuario, p_red, p_video }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    db.edits = db.edits || [];
    if (p_red == null) { db.edits = db.edits.filter((x) => x.usuario !== p_usuario); guarda(); return "quitado"; }
    if (!videoVale(p_red, p_video)) throw "kiroku_edit: el vídeo no es válido";
    if (!perfilDe(p_usuario)) throw "kiroku_edit: esa cuenta no existe";
    db.edits = db.edits.filter((x) => x.usuario !== p_usuario);
    db.edits.push({ usuario: p_usuario, red: p_red, video: p_video, puesto: new Date().toISOString(), por: uid });
    guarda(); return "hecho";
  },
  kiroku_eclipses(uid) { return esAdmin(uid) ? db.cartas.filter((c) => c.eclipse).map((c) => ({ usuario: c.usuario, media_id: c.media_id })) : []; },
});

// Lo de 2026-12-19-navidad.sql (0.9.10): el adviento, del 20-12-2026 al 6-1-2027
// en hora de Madrid. Las pruebas fingen la fecha cambiando Date.
const ADV_INICIO = "2026-12-20", ADV_FIN = "2027-01-06", ADV_ESPECIALES = ["2026-12-25", "2027-01-06"];
const diaMadrid = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
Object.assign(RPC, {
  kiroku_adviento(uid, { p_dia, p_carta = null }) {
    if (!db.perfiles.some((p) => p.id === uid)) throw "kiroku_gacha_sesion: hace falta un perfil";
    const antes = diaMadrid(Date.now() - 15 * 60000), despues = diaMadrid(Date.now() + 15 * 60000), especial = ADV_ESPECIALES.includes(p_dia);
    if (!p_dia || p_dia < ADV_INICIO || p_dia > ADV_FIN) throw "kiroku_adviento_fecha: esa casilla no existe";
    if (despues < ADV_INICIO || antes > ADV_FIN) throw "kiroku_adviento_fecha: el evento no está abierto";
    if (especial) { if (despues < p_dia) throw "kiroku_adviento_fecha: aún no se puede abrir"; }
    else if (p_dia !== antes && p_dia !== despues) throw "kiroku_adviento_fecha: esa casilla no es la de hoy";
    const g = miGacha(uid);
    g.adviento ||= []; g.adviento_tickets ||= 0;
    if (g.adviento.includes(p_dia)) throw "kiroku_adviento_abierta: esa casilla ya está abierta";
    if (!especial) {
      g.adviento = [...g.adviento, p_dia]; g.adviento_tickets += 2; guarda();
      return copia({ gacha: g, tickets: 2, carta: null });
    }
    const c = p_carta;
    if (!c || typeof c !== "object" || !c.media || typeof c.media !== "object" || !(Number.isInteger(c.media_id) && c.media_id > 0) || !["anime", "manga"].includes(c.pozo) || !["n", "r", "sr", "ssr"].includes(c.rareza)) throw "kiroku_adviento_carta: falta la carta";
    let f = db.cartas.find((x) => x.usuario === uid && x.media_id === c.media_id);
    const nueva = !f, ahora = new Date().toISOString();
    if (f?.brillante) throw "kiroku_adviento_carta: esa ya la tienes brillante";
    if (nueva) {
      const numero = Math.max(0, ...db.cartas.filter((x) => x.usuario === uid && x.pozo === c.pozo).map((x) => x.numero)) + 1;
      f = { usuario: uid, media_id: c.media_id, pozo: c.pozo, rareza: c.rareza, media: c.media, numero, veces: 1, brillante: true, eclipse: false, despierta: visto(uid, c.media_id) ? ahora : null, regalo_de: null, creado: ahora, editado: ahora };
      db.cartas.push(f);
    } else { Object.assign(f, { veces: f.veces + 1, rareza: c.rareza, media: c.media, brillante: true, editado: ahora }); g.fragmentos++; }
    g.adviento = [...g.adviento, p_dia]; apuntaTirada(uid, "regalo", [{ ...f, nueva, brilla: true, eclipsa: false }]); guarda();
    return copia({ gacha: g, tickets: 0, carta: { ...f, nueva, brilla: true, eclipsa: false } });
  },
});

// Lo de 2027-01-04-gacha-servidor.sql (1.0.3): el sorteo en la base. Aquí, solo con
// "fake-pozo" = "1"; si no, imita la base sin esa migración (y la web sortea ella).
// "fake-cerrado" = "1" imita además 2027-01-05-gacha-cierra.sql.
// Lo de 2027-01-06-historial-errores-imagen.sql (1.0.3); "fake-sin106" imita la base sin ella
function sin106() { return localStorage.getItem("fake-sin106") === "1"; }
const RPC_106 = ["kiroku_fallo", "kiroku_fallos", "kiroku_fallos_quita", "kiroku_imagen_guarda", "kiroku_imagen"];
function apuntaTirada(uid, via, cartas) {
  if (sin106()) return;
  for (const c of cartas) db.gacha_historial.push({ id: (db.gacha_historial.at(-1)?.id || 0) + 1, usuario: uid, media_id: c.media_id, titulo: c.media?.title?.english || c.media?.title?.romaji || c.media?.title?.native || "", pozo: c.pozo, rareza: c.rareza, via, nueva: !!c.nueva, brilla: !!c.brilla, eclipse: !!c.eclipsa, tras: c.tras ?? null, creado: new Date().toISOString() });
  const viejas = db.gacha_historial.filter((x) => x.usuario === uid).slice(0, -200);
  db.gacha_historial = db.gacha_historial.filter((x) => !viejas.includes(x));
}
Object.assign(RPC, {
  kiroku_fallo(uid, { p_mensaje, p_donde = "", p_vista = "", p_version = "", p_navegador = "" }) {
    if (!db.perfiles.some((p) => p.id === uid) || !String(p_mensaje || "").trim()) return null;
    const huella = [p_mensaje, p_donde, p_version].join("|"), f = db.fallos_web.find((x) => x.huella === huella), ultimo = new Date().toISOString();
    if (f) Object.assign(f, { veces: f.veces + 1, ultimo, vista: p_vista, navegador: p_navegador });
    else if (db.fallos_web.length < 300) db.fallos_web.push({ huella, mensaje: p_mensaje.slice(0, 300), donde: p_donde, vista: p_vista, version: p_version, navegador: p_navegador, veces: 1, primero: ultimo, ultimo });
    guarda(); return null;
  },
  kiroku_fallos(uid) { if (!esAdmin(uid)) throw "kiroku_admin: solo el admin"; return copia([...db.fallos_web].sort((a, b) => b.ultimo.localeCompare(a.ultimo))); },
  kiroku_fallos_quita(uid, { p_huella = null } = {}) { if (!esAdmin(uid)) throw "kiroku_admin: solo el admin"; db.fallos_web = p_huella == null ? [] : db.fallos_web.filter((x) => x.huella !== p_huella); guarda(); return null; },
  kiroku_imagen_guarda(uid, { p_img }) {
    if (!db.perfiles.find((p) => p.id === uid)?.publico) throw "kiroku_imagen: el enlace público está apagado";
    if (!p_img || p_img.length > 340000) throw "kiroku_imagen: demasiado grande";
    if (!p_img.startsWith("/9j/")) throw "kiroku_imagen: no es una imagen";
    db.imagenes_publicas = [...db.imagenes_publicas.filter((x) => x.usuario !== uid), { usuario: uid, img: p_img, editado: new Date().toISOString() }]; guarda(); return null;
  },
  kiroku_imagen(uid, { p_alias }) { const p = db.perfiles.find((x) => x.alias === String(p_alias).toLowerCase() && x.publico); return p ? db.imagenes_publicas.find((x) => x.usuario === p.id)?.img ?? null : null; },
});

const conPozo = () => localStorage.getItem("fake-pozo") === "1";
const RPC_POZO = ["kiroku_tira", "kiroku_adviento_abre", "kiroku_sets", "kiroku_pozo_guarda", "kiroku_pozo_estado"];
const pesada = (l, w) => { let t = Math.random() * l.reduce((a, x) => a + w(x), 0); return l.find((x) => (t -= w(x)) < 0) || l.at(-1); };
const rarAzar = (diaria) => { const t = Math.random() * 100; return diaria ? (t < 15 ? "ssr" : t < 40 ? "sr" : t < 75 ? "r" : "n") : (t < 3 ? "ssr" : t < 15 ? "sr" : t < 50 ? "r" : "n"); };
Object.assign(RPC, {
  kiroku_pozo_guarda(uid, { p_pozo, p_lista, p_general = false, p_set = null, p_fin = false }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    db.gacha_pozo ||= []; db.gacha_sets ||= {};
    for (const m of p_lista) {
      const s = m.averageScore || 0, r = s >= 85 ? "ssr" : s >= 78 ? "sr" : s >= 70 ? "r" : "n", ya = db.gacha_pozo.find((x) => x.media_id === m.id);
      const x = { media_id: m.id, pozo: p_pozo, rareza: r, media: m, general: p_general || Boolean(ya?.general) };
      if (ya) Object.assign(ya, x); else db.gacha_pozo.push(x);
    }
    if (p_set) { if (p_lista.length < 10) throw "kiroku_pozo_set: faltan cartas en el set"; db.gacha_sets[p_set] = { puesto: new Date().toISOString(), ids: p_lista.map((m) => m.id) }; }
    if (p_fin) db.gacha_completo = new Date().toISOString();
    guarda(); return p_lista.length;
  },
  kiroku_pozo_estado(uid) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    const hay = new Set((db.gacha_pozo || []).map((x) => x.media_id));
    return copia({ completo: db.gacha_completo || null, total: (db.gacha_pozo || []).filter((x) => x.general).length, sets: Object.fromEntries(Object.entries(db.gacha_sets || {}).map(([k, v]) => [k, v.puesto])),
      faltan: [...new Set(db.entradas.filter((e) => ["visto", "revisto"].includes(e.estado) && e.media_id && !hay.has(e.media_id)).map((e) => e.media_id))].slice(0, 500) });
  },
  kiroku_sets(uid, { p_sets }) {
    const f = new Map((db.gacha_pozo || []).map((x) => [x.media_id, x.media]));
    return copia(Object.fromEntries(p_sets.filter((s) => db.gacha_sets?.[s]).map((s) => [s, db.gacha_sets[s].ids.map((i) => f.get(i))])));
  },
  kiroku_tira(uid, { p_pozo, p_n, p_set = null, p_diaria = null }) {
    if (!db.gacha_completo) throw "kiroku_gacha_vacio: el pozo se está preparando";
    const g = miGacha(uid), mias = new Set(db.cartas.filter((c) => c.usuario === uid).map((c) => c.media_id)), l = db.gacha_pozo.filter((x) => x.pozo === p_pozo);
    let modo = p_set ? "set" : "pozo", cand = l.filter((x) => x.general), piedad = g["piedad_" + p_pozo] || 0, hubo = false;
    const premio = p_diaria && (g.diaria && diasEntre(g.diaria, p_diaria) === 1 ? g.racha + 1 : 1) % 7 === 0;
    if (p_set) { if (!db.gacha_sets?.[p_set]) throw "kiroku_gacha_vacio: ese set se está preparando"; const ids = new Set(db.gacha_sets[p_set].ids); cand = db.gacha_pozo.filter((x) => ids.has(x.media_id)); }
    if (p_diaria) { const m = l.filter((x) => visto(uid, x.media_id)); if (m.some((x) => !mias.has(x.media_id))) { modo = "recuerdo"; cand = m; } }
    const out = [];
    for (let i = 1; i <= p_n; i++) {
      const libres = cand.filter((x) => !out.includes(x)), bien = (x) => x.rareza === "ssr" || x.rareza === "sr"; let f;
      if (modo === "pozo") {
        let r = !p_diaria && piedad >= 29 ? "ssr" : rarAzar(p_diaria);
        if ((premio || (p_n === 10 && i === 10 && !hubo)) && r !== "ssr") r = "sr";
        f = pesada(libres.filter((x) => x.rareza === r), () => 1);
      } else { const q = libres.filter(premio ? bien : !p_diaria && piedad >= 29 ? (x) => x.rareza === "ssr" : () => true); f = pesada(q.length ? q : libres, (x) => mias.has(x.media_id) ? 1 : 4); }
      if (!f) throw "kiroku_gacha_vacio: no quedan cartas que sacar";
      hubo ||= bien(f); piedad = f.rareza === "ssr" ? 0 : piedad + 1; out.push(f);
    }
    return RPC.kiroku_invoca(uid, { p_pozo, p_cartas: out.map((x) => ({ media_id: x.media_id, rareza: x.rareza, media: x.media })), p_diaria });
  },
  kiroku_adviento_abre(uid, { p_dia, p_pozo = "anime" }) {
    if (!ADV_ESPECIALES.includes(p_dia)) return RPC.kiroku_adviento(uid, { p_dia });
    if (!db.gacha_completo) throw "kiroku_gacha_vacio: el pozo se está preparando";
    const f = pesada(db.gacha_pozo.filter((x) => x.general && x.pozo === p_pozo && !db.cartas.some((c) => c.usuario === uid && c.media_id === x.media_id && c.brillante)), () => 1);
    return RPC.kiroku_adviento(uid, { p_dia, p_carta: { media_id: f.media_id, pozo: p_pozo, rareza: f.rareza, media: f.media } });
  },
});

// Lo de 2026-12-20-borrar-cuenta.sql: borra la cuenta de acceso (aquí, la sesión
// falsa se apunta en `cuentas_borradas`) y en cascada el perfil y todo lo demás
Object.assign(RPC, {
  async kiroku_borra_cuenta(uid) {
    if (!db.perfiles.some((p) => p.id === uid) && (db.cuentas_borradas || []).includes(uid)) throw "kiroku_borra_cuenta: esa cuenta ya no existe";
    const r = await new Consulta("perfiles").delete().eq("id", uid);
    if (r?.error) throw r.error.message;
    db.cuentas_borradas = [...(db.cuentas_borradas || []), uid]; guarda();
    return "borrada";
  },
});

// Lo de 2026-12-28-calendario.sql (1.0, E): el enlace del calendario. Como allí,
// se guarda la huella; kiroku_ics (la del Worker) aquí se llama con sesión.
// "fake-sincalendario" imita la base sin la migración.
const sinCalendario = () => localStorage.getItem("fake-sincalendario") === "1";
const huella = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const sinCal = () => { throw { code: "PGRST202", message: "Could not find the function public.kiroku_cal_estado" }; };
Object.assign(RPC, {
  async kiroku_cal_crea(uid) {
    if (sinCalendario()) sinCal();
    if (!perfilDe(uid)) throw { code: "42501", message: "kiroku_cal: hace falta un perfil" };
    const t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    db.calendarios = (db.calendarios || []).filter((c) => c.usuario !== uid);
    db.calendarios.push({ usuario: uid, token_sha: await huella(t), creado: new Date().toISOString(), usado: null }); guarda();
    return t;
  },
  kiroku_cal_quita(uid) { if (sinCalendario()) sinCal(); db.calendarios = (db.calendarios || []).filter((c) => c.usuario !== uid); guarda(); return null; },
  kiroku_cal_estado(uid) { if (sinCalendario()) sinCal(); return (db.calendarios || []).filter((c) => c.usuario === uid).map(({ creado, usado }) => ({ creado, usado })); },
  async kiroku_ics(uid, { p_token }) {
    if (sinCalendario()) sinCal();
    const h = await huella(String(p_token || "")), c = (db.calendarios || []).find((x) => x.token_sha === h);
    if (!c) throw "kiroku_ics: token";
    c.usado = new Date().toISOString(); guarda();
    return db.entradas.filter((e) => e.usuario === c.usuario && e.estado === "viendo" && e.media_id != null && e.tipo !== "manga").slice(0, 100).map((e) => ({ media_id: e.media_id, titulo: e.titulo }));
  },
});

// Lo de 2026-12-29-temporada-aniversario.sql (1.0, AB y AC): votar el anime de la
// temporada y el aniversario de la cuenta. Las mismas reglas que allí.
const TEMPS = ["WINTER", "SPRING", "SUMMER", "FALL"];
const temporadaDe = (dia) => `${TEMPS[Math.floor((+dia.slice(5, 7) - 1) / 3)]}-${dia.slice(0, 4)}`;
const finDe = (t) => { const m = /^(WINTER|SPRING|SUMMER|FALL)-(\d{4})$/.exec(t || ""); if (!m) return null; const mes = (TEMPS.indexOf(m[1]) + 1) * 3; return diaMadrid(Date.UTC(+m[2], mes, 0, 12)); };
const sumaDias = (dia, n) => new Date(Date.parse(dia + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const altaDe = (uid) => { const p = perfilDe(uid); return p ? diaMadrid(Date.parse(p.creado || 0) || 0) : null; };
const noTemp = (n) => { throw { code: "PGRST202", message: `Could not find the function public.${n}` }; };
const podioDe = (t) => {
  const g = new Map();
  for (const v of db.votos_temporada.filter((x) => x.temporada === t)) { const x = g.get(v.media_id) || { media_id: v.media_id, votos: 0, ficha: v.ficha, ed: "" }; x.votos++; if (v.editado > x.ed) { x.ficha = v.ficha; x.ed = v.editado; } g.set(v.media_id, x); }
  const l = [...g.values()].sort((a, b) => b.votos - a.votos || a.media_id - b.media_id);
  return l.map((x) => ({ media_id: x.media_id, votos: x.votos, ficha: x.ficha, puesto: 1 + l.filter((y) => y.votos > x.votos).length }));
};
Object.assign(RPC, {
  kiroku_vota(uid, { p_temporada, p_media }) {
    if (sinTemporada()) noTemp("kiroku_vota");
    if (!perfilDe(uid)) throw { code: "42501", message: "kiroku_vota: hace falta un perfil" };
    if (baneadoF(uid)) throw "kiroku_vota_baneado: estás baneado";
    const hoy = diaMadrid(Date.now()), fin = finDe(p_temporada);
    if (!fin || hoy < sumaDias(fin, -13) || hoy > fin) throw "kiroku_vota_cerrada: esa votación no está abierta";
    if (altaDe(uid) >= sumaDias(fin, -13)) throw "kiroku_vota_nueva: tu cuenta es de después de abrirse la votación";
    const [S, Y] = p_temporada.split("-");
    const e = db.entradas.find((x) => x.usuario === uid && x.media_id === p_media && ["visto", "revisto", "viendo"].includes(x.estado) && x.tipo !== "manga" && x.media?.season === S && String(x.media?.seasonYear) === Y);
    if (!e) throw "kiroku_vota_titulo: ese título no es de esta temporada o no lo tienes en Visto o Viendo";
    const ficha = Object.fromEntries(Object.entries({ title: e.media?.title, coverImage: e.media?.coverImage, format: e.media?.format }).filter(([, v]) => v != null));
    const ya = db.votos_temporada.find((v) => v.temporada === p_temporada && v.usuario === uid), ahora = new Date().toISOString();
    if (ya) Object.assign(ya, { media_id: p_media, ficha, editado: ahora });
    else { db.votos_temporada.push({ temporada: p_temporada, usuario: uid, media_id: p_media, ficha, creado: ahora, editado: ahora }); const g = miGacha(uid); g.extra_tickets = (g.extra_tickets || 0) + 1; }
    guarda();
    return { temporada: p_temporada, media_id: p_media, ticket: !ya };
  },
  kiroku_votacion(uid, { p_temporada } = {}) {
    if (sinTemporada()) noTemp("kiroku_votacion");
    if (!perfilDe(uid)) throw { code: "42501", message: "kiroku_votacion: hace falta un perfil" };
    const hoy = diaMadrid(Date.now()), t = p_temporada || temporadaDe(hoy), fin = finDe(t);
    if (!fin) throw "kiroku_votacion: esa temporada no existe";
    const abre = sumaDias(fin, -13), estado = hoy > fin ? "cerrada" : hoy >= abre ? "abierta" : "proxima";
    const votos = db.votos_temporada.filter((v) => v.temporada === t);
    return { temporada: t, abre, cierra: fin, estado, total: votos.length, minimo: 3, mio: votos.find((v) => v.usuario === uid)?.media_id ?? null,
      puedes: !baneadoF(uid) && altaDe(uid) < abre, podio: estado === "cerrada" && votos.length >= 3 ? podioDe(t).filter((x) => x.puesto <= 3) : null };
  },
  kiroku_votaciones(uid) {
    if (sinTemporada()) noTemp("kiroku_votaciones");
    const hoy = diaMadrid(Date.now());
    return [...new Set(db.votos_temporada.map((v) => v.temporada))].filter((t) => finDe(t) < hoy && db.votos_temporada.filter((v) => v.temporada === t).length >= 3)
      .sort((a, b) => finDe(b).localeCompare(finDe(a))).flatMap((t) => { const total = db.votos_temporada.filter((v) => v.temporada === t).length; return podioDe(t).filter((x) => x.puesto === 1).map(({ media_id, votos, ficha }) => ({ temporada: t, total, media_id, votos, ficha })); }).slice(0, 12);
  },
  kiroku_aniversario(uid) {
    if (sinTemporada()) noTemp("kiroku_aniversario");
    const alta = altaDe(uid);
    if (!alta) throw { code: "42501", message: "kiroku_aniversario: hace falta un perfil" };
    const hoy = diaMadrid(Date.now());
    let n = +hoy.slice(0, 4) - +alta.slice(0, 4); if (hoy.slice(5) < alta.slice(5)) n--;
    const cumple = `${+alta.slice(0, 4) + n}${alta.slice(4)}`;
    if (n < 1 || hoy > sumaDias(cumple, 30)) return { anios: Math.max(n, 0), nuevo: false, tickets: 0 };
    if (db.aniversarios.some((a) => a.usuario === uid && a.anios === n)) return { anios: n, nuevo: false, tickets: 0 };
    db.aniversarios.push({ usuario: uid, anios: n, cuando: new Date().toISOString() });
    const g = miGacha(uid); g.extra_tickets = (g.extra_tickets || 0) + 5; guarda();
    return { anios: n, nuevo: true, tickets: 5 };
  },
});

// Lo de 2026-12-31-obsequios.sql: el regalo de la beta (10 tickets a las cuentas
// creadas hasta el 21-12-2026, hora de Madrid) y la marca de «Fundador».
// "fake-sinobsequios" imita la base sin la migración.
const CORTE_BETA = Date.parse("2026-12-22T00:00:00+01:00");
Object.assign(RPC, {
  kiroku_obsequios(uid) {
    if (localStorage.getItem("fake-sinobsequios") === "1") noTemp("kiroku_obsequios");
    const p = perfilDe(uid);
    if (!p) throw { code: "42501", message: "kiroku_obsequios: hace falta un perfil" };
    db.obsequios ||= [];
    const fundador = (Date.parse(p.creado || 0) || 0) < CORTE_BETA;
    if (fundador && !db.obsequios.some((o) => o.usuario === uid && o.motivo === "beta")) db.obsequios.push({ usuario: uid, motivo: "beta", tickets: 10, creado: new Date().toISOString(), cobrado: null });
    const nuevos = db.obsequios.filter((o) => o.usuario === uid && !o.cobrado).sort((a, b) => a.motivo.localeCompare(b.motivo));
    const total = nuevos.reduce((t, o) => t + o.tickets, 0);
    for (const o of nuevos) o.cobrado = new Date().toISOString();
    if (total) { const g = miGacha(uid); g.extra_tickets = Math.min(100000, (g.extra_tickets || 0) + total); }
    guarda();
    return { nuevos: nuevos.map((o) => ({ motivo: o.motivo, tickets: o.tickets })), tickets: total, fundador };
  },
});

// Lo de 2026-12-22-diario.sql: qué día ves cada episodio (kiroku_apunta_diario)
const sinDiario = () => localStorage.getItem("fake-sindiario") === "1";
function apuntaDiario(uid, filas) {
  const hoy = diaMadrid(Date.now()), fin = (e) => e === "visto" || e === "revisto", ahora = Date.now();
  const deHoy = (v, media) => v.usuario === uid && v.media_id === media && diaMadrid(Date.parse(v.cuando)) === hoy;
  let puso = false;
  for (const r of filas) {
    if (r.media_id == null) continue;
    const viejo = db.entradas.find((x) => x.id === r.id);
    if (viejo && viejo.usuario !== uid) continue;
    if (viejo && viejo.media_id !== r.media_id) continue;
    const esFin = fin(r.estado || "pendiente");
    if (esFin && r.anio == null) {
      db.visionados = db.visionados.filter((v) => !(v.usuario === uid && v.media_id === r.media_id && Date.parse(v.cuando) > ahora - 7 * 864e5));
      continue;
    }
    const manga = (r.tipo || "anime") === "manga", total = manga ? r.media?.chapters : r.media?.episodes;
    const tope = typeof total === "number" ? Math.min(total, 100000) : 100000;
    const antes = Math.min(viejo ? viejo.progreso || 0 : 0, tope), nuevo = Math.max(Math.min(r.progreso || 0, tope), 0);
    if (nuevo < antes) {
      db.visionados = db.visionados.filter((v) => !(deHoy(v, r.media_id) && v.desde >= nuevo));
      for (const v of db.visionados) if (deHoy(v, r.media_id) && v.hasta > nuevo) { v.hasta = Math.max(nuevo, v.desde); v.termina = v.termina && esFin; }
      continue;
    }
    if (!esFin && viejo && fin(viejo.estado)) for (const v of db.visionados) if (deHoy(v, r.media_id)) v.termina = false;
    const sube = Math.min(nuevo - antes, 200);
    const termina = esFin && !(viejo && fin(viejo.estado) && (viejo.estado === r.estado || r.estado === "visto"));
    if (sube <= 0 && !termina) continue;
    db.visionados.push({ id: (db.visionados.at(-1)?.id || 0) + 1, usuario: uid, media_id: r.media_id, manga, desde: antes, hasta: antes + Math.max(sube, 0), termina, cuando: new Date().toISOString() });
    puso = true;
  }
  if (puso) {
    const mios = db.visionados.filter((v) => v.usuario === uid).sort((a, b) => Date.parse(b.cuando) - Date.parse(a.cuando) || b.id - a.id);
    const fuera = new Set(mios.slice(20000));
    if (fuera.size) db.visionados = db.visionados.filter((v) => !fuera.has(v));
  }
}
Object.assign(RPC, {
  kiroku_diario(uid, { p_usuario, p_desde }) {
    if (!puedeVerF(p_usuario, uid)) return [];
    const desde = Math.max(Date.parse((p_desde || diaMadrid(Date.now())) + "T00:00:00Z"), Date.now() - 800 * 864e5) - 2 * 3600e3;
    return copia(db.visionados.filter((v) => v.usuario === p_usuario && Date.parse(v.cuando) >= desde
        && db.entradas.some((e) => e.usuario === v.usuario && e.media_id === v.media_id && !soloYoF(e, uid)))
      .sort((a, b) => Date.parse(a.cuando) - Date.parse(b.cuando) || a.id - b.id)
      .map((v) => ({ dia: diaMadrid(Date.parse(v.cuando)), media_id: v.media_id, manga: v.manga, desde: v.desde, hasta: v.hasta, termina: v.termina, ...(p_usuario === uid ? { cuando: v.cuando } : {}) })));
  },
});

// Lo de 2026-12-23-notas.sql: notas por episodio ("fake-sinnotas" = sin la migración)
const sinNotas = () => localStorage.getItem("fake-sinnotas") === "1";
// Lo de 2027-01-03-notas-y-cambios.sql: puntuar y editar notas, y citar un intercambio en el chat ("fake-sinpuntua")
const sinPuntua = () => localStorage.getItem("fake-sinpuntua") === "1";
const miraNota = (t, n) => {
  if (n != null && !(n >= 0 && n <= 10 && Number.isInteger(n * 2))) throw "kiroku_nota_puntos: de 0 a 10, en medios puntos";
  if (t.length > 500 || (!t && n == null)) throw "kiroku_nota_texto: de 1 a 500 caracteres";
};
const llegoF = (uid, media, ep) => db.entradas.some((e) => e.usuario === uid && e.media_id === media && ((e.progreso || 0) >= ep || ["visto", "revisto"].includes(e.estado)));
const notaJson = (n, uid) => { const p = perfilDe(n.autor); return { id: n.id, episodio: n.episodio, texto: n.texto, responde_a: n.responde_a, creado: n.creado, ...(sinPuntua() ? {} : { nota: n.nota ?? null, editado: n.editado || null }), mia: n.autor === uid, autor: { id: p.id, alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url || null } }; };
Object.assign(RPC, {
  kiroku_nota_escribe(uid, { p_media, p_episodio, p_texto, p_responde = null, p_nota = null }) {
    if (!perfilDe(uid)) throw "kiroku_nota_sesion: hace falta un perfil";
    if (baneadoF(uid)) throw "kiroku_baneado: estás baneado";
    const t = String(p_texto || "").trim();
    if (p_responde) p_nota = null;
    miraNota(t, p_nota);
    if (p_responde) {
      const r = db.notas_ep.find((n) => n.id === p_responde && !n.responde_a);
      if (!r || !(r.autor === uid || (comentariosF(r.autor, uid) && llegoF(uid, r.media_id, r.episodio)))) throw "kiroku_nota_falta: esa nota ya no está";
      p_media = r.media_id; p_episodio = r.episodio;
    } else if (p_media == null || !(p_episodio >= 1) || !llegoF(uid, p_media, p_episodio)) throw "kiroku_nota_llega: solo en un episodio al que ya has llegado";
    if (db.notas_ep.filter((n) => n.autor === uid).length >= 2000) throw "kiroku_nota_tope: como mucho 2000 notas";
    const n = { id: crypto.randomUUID(), autor: uid, media_id: p_media, episodio: p_episodio, texto: t, responde_a: p_responde, nota: p_nota, creado: new Date().toISOString() };
    db.notas_ep.push(n); guarda();
    return { id: n.id, media_id: n.media_id, episodio: n.episodio, texto: n.texto, responde_a: n.responde_a, creado: n.creado, mia: true };
  },
  kiroku_notas(uid, { p_media }) {
    const ve = (a) => a === uid || (comentariosF(a, uid) && !soloYoDe(a, p_media));
    const raices = db.notas_ep.filter((n) => n.media_id === p_media && !n.responde_a && ve(n.autor) && perfilDe(n.autor));
    const abiertas = raices.filter((n) => n.autor === uid || llegoF(uid, p_media, n.episodio)), ids = new Set(abiertas.map((n) => n.id));
    const todas = [...abiertas, ...db.notas_ep.filter((r) => ids.has(r.responde_a) && ve(r.autor) && perfilDe(r.autor))]
      .sort((a, b) => a.episodio - b.episodio || a.creado.localeCompare(b.creado));
    const bloq = new Map();
    for (const n of raices) if (n.autor !== uid && !llegoF(uid, p_media, n.episodio)) bloq.set(n.episodio, (bloq.get(n.episodio) || 0) + 1);
    return copia({ ...(sinPuntua() ? {} : { puntua: true }), notas: todas.map((n) => notaJson(n, uid)), bloqueadas: [...bloq].sort((a, b) => a[0] - b[0]).map(([episodio, n]) => ({ episodio, n })) });
  },
  kiroku_nota_edita(uid, { p_id, p_texto, p_nota = null }) {
    if (baneadoF(uid)) throw "kiroku_baneado: estás baneado";
    const n = db.notas_ep.find((x) => x.id === p_id && x.autor === uid), t = String(p_texto || "").trim();
    if (!n) throw "kiroku_nota_falta: esa nota ya no está";
    if (n.responde_a) p_nota = null;
    miraNota(t, p_nota);
    Object.assign(n, { texto: t, nota: p_nota, editado: new Date().toISOString() }); guarda();
    return { id: n.id, texto: n.texto, nota: n.nota, editado: n.editado };
  },
  kiroku_nota_borra(uid, { p_id }) {
    const n = db.notas_ep.find((x) => x.id === p_id);
    if (!n || !(n.autor === uid || db.admins.some((a) => a.usuario === uid))) throw "kiroku_nota_falta: esa nota ya no está";
    db.notas_ep = db.notas_ep.filter((x) => x.id !== p_id && x.responde_a !== p_id); guarda();
    return "borrada";
  },
});

// Lo de 2026-12-24-reacciones-bloqueos.sql
const EMOJIS_F = ["fuego", "llora", "risa", "susto", "amor"];
const RPC_BLOQ = ["kiroku_bloquea", "kiroku_desbloquea", "kiroku_bloqueados", "kiroku_reacciona", "kiroku_reacciones", "kiroku_reacciones_nuevas"];
Object.assign(RPC, {
  kiroku_bloquea(uid, { p_usuario }) {
    if (!perfilDe(uid)) throw "kiroku_bloqueo_sesion: hace falta un perfil";
    if (!p_usuario || p_usuario === uid || !perfilDe(p_usuario)) throw "kiroku_bloqueo_quien: ese operador no existe";
    if (db.admins.some((a) => a.usuario === p_usuario)) throw "kiroku_bloqueo_admin: al admin no se le puede bloquear";
    if (db.bloqueos.some((x) => x.quien === uid && x.a_quien === p_usuario)) return "bloqueado";
    if (db.bloqueos.filter((x) => x.quien === uid).length >= 500) throw "kiroku_bloqueo_tope: como mucho 500";
    db.bloqueos.push({ quien: uid, a_quien: p_usuario, creado: new Date().toISOString() });
    const par = (a, b) => (a === uid && b === p_usuario) || (a === p_usuario && b === uid);
    db.amistades = db.amistades.filter((x) => !par(x.de, x.para));
    // Las recomendaciones con regalo devuelven la carta (como el disparador)
    for (const r of db.recomendaciones.filter((x) => par(x.de, x.para) && x.regalo)) { const c = db.cartas.find((k) => k.usuario === r.de && k.media_id === r.media_id); if (c) c.veces = (c.veces || 0) + 1; }
    db.recomendaciones = db.recomendaciones.filter((x) => !par(x.de, x.para));
    db.intercambios = (db.intercambios || []).filter((x) => x.hecho || !par(x.de, x.para));
    db.permisos = db.permisos.filter((x) => !par(x.dueno, x.invitado));
    db.permisos_reco = db.permisos_reco.filter((x) => !par(x.dueno, x.autorizado));
    db.adulto_permisos = db.adulto_permisos.filter((x) => !par(x.dueno, x.invitado));
    db.megusta = db.megusta.filter((x) => !par(x.usuario, x.dueno));
    db.reacciones = db.reacciones.filter((x) => !par(x.usuario, x.dueno));
    if (!sinMensajes()) db.mensajes = (db.mensajes || []).filter((x) => !par(x.de, x.para));
    guarda(); return "bloqueado";
  },
  kiroku_desbloquea(uid, { p_usuario }) { db.bloqueos = db.bloqueos.filter((x) => !(x.quien === uid && x.a_quien === p_usuario)); guarda(); return "desbloqueado"; },
  kiroku_bloqueados(uid) {
    return copia(db.bloqueos.filter((x) => x.quien === uid && perfilDe(x.a_quien)).sort((a, b) => b.creado.localeCompare(a.creado))
      .map((x) => { const p = perfilDe(x.a_quien); return { id: p.id, alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url || null, creado: x.creado }; }));
  },
  kiroku_reacciona(uid, { p_entrada, p_emoji }) {
    if (!perfilDe(uid)) throw "kiroku_reac_sesion: hace falta un perfil";
    if (p_emoji == null) { db.reacciones = db.reacciones.filter((x) => !(x.entrada === p_entrada && x.usuario === uid)); guarda(); return "quitada"; }
    if (baneadoF(uid)) throw "kiroku_baneado: estás baneado";
    if (!EMOJIS_F.includes(p_emoji)) throw "kiroku_reac_emoji: esa reacción no existe";
    const e = db.entradas.find((x) => x.id === p_entrada);
    if (!e || e.usuario === uid || !["visto", "revisto"].includes(e.estado) || soloYoF(e, uid) || !puedeVerF(e.usuario, uid)) throw "kiroku_reac_falta: eso ya no se puede ver";
    const ya = db.reacciones.find((x) => x.entrada === p_entrada && x.usuario === uid);
    if (ya) Object.assign(ya, { emoji: p_emoji, creado: new Date().toISOString() });
    else db.reacciones.push({ entrada: e.id, usuario: uid, dueno: e.usuario, emoji: p_emoji, creado: new Date().toISOString() });
    guarda(); return "puesta";
  },
  kiroku_reacciones(uid, { p_entradas }) {
    const ids = (p_entradas || []).slice(0, 200), out = [];
    for (const id of ids) {
      const e = db.entradas.find((x) => x.id === id);
      if (!e || !puedeVerF(e.usuario, uid) || soloYoF(e, uid)) continue;
      const r = db.reacciones.filter((x) => x.entrada === id && !bloqueoF(x.usuario, uid) && perfilDe(x.usuario));
      if (!r.length) continue;
      const cuenta = {}; for (const x of r) cuenta[x.emoji] = (cuenta[x.emoji] || 0) + 1;
      out.push({ entrada: id, cuenta, mia: r.find((x) => x.usuario === uid)?.emoji || null,
        quien: e.usuario === uid ? [...r].sort((a, b) => b.creado.localeCompare(a.creado)).map((x) => { const p = perfilDe(x.usuario); return { emoji: x.emoji, creado: x.creado, autor: { id: p.id, alias: p.alias, nombre: p.nombre, avatar_url: p.avatar_url || null } }; }) : null });
    }
    return copia(out);
  },
  kiroku_reacciones_nuevas(uid, { p_desde }) {
    const desde = Math.max(Date.parse(p_desde) || 0, Date.now() - 30 * 864e5), m = new Map();
    for (const x of db.reacciones) {
      if (x.dueno !== uid || Date.parse(x.creado) <= desde || bloqueoF(x.usuario, uid) || !perfilDe(x.usuario)) continue;
      const e = db.entradas.find((k) => k.id === x.entrada); if (!e) continue;
      const g = m.get(x.entrada) || { entrada: x.entrada, titulo: e.titulo, n: 0, ultima: x.creado, emojis: [], l: [] };
      g.n++; if (x.creado > g.ultima) g.ultima = x.creado; if (!g.emojis.includes(x.emoji)) g.emojis.push(x.emoji); g.l.push(x);
      m.set(x.entrada, g);
    }
    return copia([...m.values()].sort((a, b) => b.ultima.localeCompare(a.ultima)).map(({ l, ...g }) => ({ ...g, nombres: l.sort((a, b) => b.creado.localeCompare(a.creado)).slice(0, 3).map((x) => perfilDe(x.usuario).nombre) })));
  },
});

// Lo de 2026-12-30-mensajes.sql (1.0, O): mensajes entre amigos.
// "fake-sinmensajes" imita la base sin la migración.
const sinMensajes = () => localStorage.getItem("fake-sinmensajes") === "1";
const RPC_MSJ = ["kiroku_escribe", "kiroku_conversaciones", "kiroku_mensajes", "kiroku_sin_leer", "kiroku_mensaje_borra", "kiroku_reporta_mensaje", "kiroku_reportes_mensajes", "kiroku_modera_mensaje"];
const motivoChat = (a, b) => bloqueoF(a, b) ? "bloqueo" : !sonAmigos(a, b) ? "amigos" : baneadoF(a) ? "baneado" : baneadoF(b) ? "otro_baneado" : null;
const msjDe = (m, uid) => ({ id: m.id, de_mi: m.de === uid, texto: m.texto, creado: m.creado, leido: m.leido || null, cambio: m.cambio ? { ...m.cambio, de: undefined } : null, cambio_mio: m.cambio ? m.cambio.de === uid : null });
const entre = (a, b) => (m) => (m.de === a && m.para === b) || (m.de === b && m.para === a);
Object.assign(RPC, {
  kiroku_escribe(uid, { p_para, p_texto, p_cambio = null }) {
    if (!perfilDe(uid)) throw "kiroku_chat_sesion: hace falta un perfil";
    if (!p_para || p_para === uid || !perfilDe(p_para)) throw "kiroku_chat_quien: ese operador no existe";
    const mot = motivoChat(uid, p_para);
    if (mot === "bloqueo") throw "kiroku_chat_quien: ese operador no existe";
    if (mot === "amigos") throw "kiroku_chat_amigos: solo se escribe a los amigos";
    if (mot === "baneado") throw "kiroku_baneado: estás baneado";
    if (mot === "otro_baneado") throw "kiroku_chat_baneado: ahora no puede recibir mensajes";
    const t = String(p_texto ?? "").trim();
    if (t.length < 1 || t.length > 1000) throw "kiroku_chat_texto: de 1 a 1000 caracteres";
    const mios = db.mensajes.filter((m) => m.de === uid), ahora = Date.now();
    if (mios.filter((m) => ahora - Date.parse(m.creado) < 60e3).length >= 20) throw "kiroku_chat_prisa: espera un momento antes de seguir";
    if (mios.filter((m) => ahora - Date.parse(m.creado) < 864e5).length >= 300) throw "kiroku_chat_tope: 300 mensajes al día como mucho";
    const tr = p_cambio && db.intercambios.find((i) => i.id === p_cambio && ((i.de === uid && i.para === p_para) || (i.de === p_para && i.para === uid)));
    if (p_cambio && !tr) throw "kiroku_chat_cambio: ese intercambio ya no está";
    const lo = (id, x) => ({ id, title: x?.title, coverImage: x?.coverImage });
    const m = { id: crypto.randomUUID(), de: uid, para: p_para, texto: t, creado: new Date().toISOString(), leido: null, cambio: tr ? { id: tr.id, de: tr.de, rareza: tr.rareza, da: lo(tr.da, tr.da_media), pide: lo(tr.pide, tr.pide_media) } : null };
    db.mensajes.push(m); guarda();
    return msjDe(m, uid);
  },
  kiroku_conversaciones(uid) {
    const por = new Map();
    for (const m of db.mensajes.filter((x) => x.de === uid || x.para === uid)) {
      const otro = m.de === uid ? m.para : m.de;
      if (bloqueoF(uid, otro) || !perfilDe(otro)) continue;
      const g = por.get(otro) || { otro, ultimo: null, sin_leer: 0 };
      if (!g.ultimo || m.creado > g.ultimo.creado) g.ultimo = m;
      if (m.para === uid && !m.leido) g.sin_leer++;
      por.set(otro, g);
    }
    return copia([...por.values()].sort((a, b) => b.ultimo.creado.localeCompare(a.ultimo.creado)).slice(0, 100)
      .map((g) => ({ otro: corto(perfilDe(g.otro)), ultimo: { texto: g.ultimo.texto.slice(0, 140), de_mi: g.ultimo.de === uid, creado: g.ultimo.creado }, sin_leer: g.sin_leer, puedes: motivoChat(uid, g.otro) === null })));
  },
  kiroku_mensajes(uid, { p_con, p_antes = null }) {
    if (!perfilDe(uid)) throw "kiroku_chat_sesion: hace falta un perfil";
    if (!p_con || p_con === uid || !perfilDe(p_con) || bloqueoF(uid, p_con)) throw "kiroku_chat_quien: ese operador no existe";
    const ahora = new Date().toISOString();
    if (!p_antes) { let cambia = false; for (const m of db.mensajes) if (m.de === p_con && m.para === uid && !m.leido) { m.leido = ahora; cambia = true; } if (cambia) guarda(); }
    const l = db.mensajes.filter(entre(uid, p_con)).filter((m) => !p_antes || m.creado < p_antes).sort((a, b) => b.creado.localeCompare(a.creado)).slice(0, 50).reverse();
    const mot = motivoChat(uid, p_con);
    return copia({ otro: corto(perfilDe(p_con)), puedes: mot === null, motivo: mot, mensajes: l.map((m) => msjDe(m, uid)), mas: l.length === 50 });
  },
  kiroku_sin_leer(uid) { return db.mensajes.filter((m) => m.para === uid && !m.leido && !bloqueoF(uid, m.de)).length; },
  kiroku_mensaje_borra(uid, { p_id }) {
    const i = db.mensajes.findIndex((m) => m.id === p_id && m.de === uid);
    if (i < 0) throw "kiroku_chat_falta: ese mensaje ya no está";
    db.mensajes.splice(i, 1);
    db.reportes_msj = db.reportes_msj.map((r) => r.mensaje === p_id ? { ...r, mensaje: null } : r);
    guarda(); return "borrado";
  },
  kiroku_reporta_mensaje(uid, { p_id }) {
    if (!perfilDe(uid)) throw "kiroku_reporte_sesion: hace falta un perfil";
    const m = db.mensajes.find((x) => x.id === p_id && x.para === uid);
    if (!m) throw "kiroku_chat_falta: ese mensaje ya no está";
    if (db.reportes_msj.some((r) => r.mensaje === p_id && r.reporta === uid)) return "ya";
    if (db.reportes_msj.filter((r) => r.reporta === uid).length >= 30) throw "kiroku_reporte_tope: 30 reportes sin resolver";
    db.reportes_msj.push({ id: crypto.randomUUID(), mensaje: p_id, autor: m.de, reporta: uid, texto: m.texto, creado: new Date().toISOString() });
    guarda(); return "hecho";
  },
  kiroku_reportes_mensajes(uid) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    return copia([...db.reportes_msj].sort((a, b) => a.creado.localeCompare(b.creado)).filter((r) => perfilDe(r.autor) && perfilDe(r.reporta))
      .map((r) => ({ id: r.id, texto: r.texto, existe: r.mensaje != null, creado: r.creado, autor: { ...corto(perfilDe(r.autor)), baneado_hasta: perfilDe(r.autor).baneado_hasta || null }, reporta: corto(perfilDe(r.reporta)) })));
  },
  kiroku_modera_mensaje(uid, { p_reporte, p_accion, p_texto = null, p_dias = null }) {
    if (!esAdmin(uid)) throw "kiroku_admin: solo el admin";
    if (!["descarta", "borra", "avisa", "banea"].includes(p_accion)) throw "kiroku_modera: acción desconocida";
    const r = db.reportes_msj.find((x) => x.id === p_reporte);
    if (!r) return "hecho";
    if (p_accion === "descarta") { db.reportes_msj = db.reportes_msj.filter((x) => x.id !== p_reporte && !(r.mensaje && x.mensaje === r.mensaje)); guarda(); return "hecho"; }
    if (r.autor === uid && p_accion === "banea") throw "kiroku_modera: no te puedes banear";
    db.mensajes = db.mensajes.filter((m) => m.id !== r.mensaje);
    let hasta = null;
    if (p_accion === "banea") { hasta = !p_dias || p_dias <= 0 ? "infinity" : new Date(Date.now() + Math.min(p_dias, 3650) * 864e5).toISOString(); perfilDe(r.autor).baneado_hasta = hasta; }
    if (p_accion !== "borra") db.avisos.push({ id: crypto.randomUUID(), para: r.autor, tipo: p_accion === "avisa" ? "mensaje" : "mensaje_baneo", texto: String(p_texto || "").slice(0, 600), titulo: "", hasta, creado: new Date().toISOString() });
    db.reportes_msj = db.reportes_msj.filter((x) => x.id !== p_reporte && !(r.mensaje && x.mensaje === r.mensaje));
    guarda(); return "hecho";
  },
});

async function rpc(nombre, args = {}) {
  if (sinMensajes() && RPC_MSJ.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinBloqueos() && RPC_BLOQ.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinNotas() && ["kiroku_notas", "kiroku_nota_escribe", "kiroku_nota_edita", "kiroku_nota_borra"].includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinPuntua() && (nombre === "kiroku_nota_edita" || (nombre === "kiroku_nota_escribe" && "p_nota" in args) || (nombre === "kiroku_escribe" && "p_cambio" in args))) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinDiario() && nombre === "kiroku_diario") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (localStorage.getItem("fake-sin092") === "1" && nombre === "kiroku_calendario") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (localStorage.getItem("fake-sinapoyo") === "1" && nombre === "kiroku_apoyo") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinEdit() && ["kiroku_edit", "kiroku_eclipses"].includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (localStorage.getItem("fake-sinborrar") === "1" && nombre === "kiroku_borra_cuenta") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sin106() && RPC_106.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (!conPozo() && RPC_POZO.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (localStorage.getItem("fake-cerrado") === "1" && ["kiroku_invoca", "kiroku_adviento"].includes(nombre)) return { data: null, error: { code: "42501", message: `permission denied for function ${nombre}` } };
  if (sinNavidad() && nombre === "kiroku_adviento") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinFoto() && nombre === "kiroku_foto") return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sinRecuerdos() && ["kiroku_emblema", "kiroku_despierta", "kiroku_pule", "kiroku_recibe_regalo", "kiroku_propone", "kiroku_intercambia", "kiroku_retira", "kiroku_busca"].includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  await new Promise((r) => setTimeout(r, 40 + (window.__latencia || 0)));
  window.__peticiones.push(`rpc ${nombre}`);
  if (window.__fallaRed || navigator.onLine === false) return { data: null, error: { message: "Failed to fetch" } };
  const ses = lee(CLAVE_SES);
  if (sinFase2() && ["kiroku_misiones", "kiroku_mision_cobra", "kiroku_cosmeticos", "kiroku_publico"].includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (!ses && nombre === "kiroku_publico") return { data: RPC[nombre](null, args), error: null };
  if (!ses) return { data: null, error: { message: `permission denied for function ${nombre}` } };
  if (!RPC[nombre] || (sinZona() && ["kiroku_funcion", "kiroku_zona_lee"].includes(nombre))) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sin096() && RPC_096.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sin095() && RPC_095.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  if (sin094() && RPC_094.includes(nombre)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${nombre}` } };
  try { return { data: await RPC[nombre](ses.user.id, args), error: null }; }
  catch (m) { return { data: null, error: m && typeof m === "object" ? m : { message: String(m) } }; }
}

// ── Storage de imitación (0.9.3, fotos) ──────────────────────────────────
// Las mismas reglas que las de storage.objects en esquema.sql: cada uno sube a
// su carpeta, como mucho 3, WebP o JPEG de hasta 600 KB; firmar (ver) sigue
// kiroku_ve_fotos. Los ficheros, como data: en localStorage.
const CLAVE_CAJON = "fake-sb-cajon";
const veFotos = (dueno, uid) => {
  if (!uid || !dueno) return false;
  if (dueno === uid) return true;
  if (bloqueoF(dueno, uid)) return false;
  const p = db.perfiles.find((x) => x.id === dueno), modo = p?.fotos_ve || "archivo";
  return modo === "todos" ? Boolean(p) : modo === "archivo" ? Boolean(p) && puedeVerF(dueno, uid) : modo === "amigos" ? sonAmigos(dueno, uid) || legado(dueno, uid) : false;
};
const ficheros = () => lee(CLAVE_CAJON) || {};
window.__fakeCajon = ficheros;
const comoDataUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
function cajon(nombre) {
  const yo = () => { const s = lee(CLAVE_SES); if (!s || window.__fallaRed) throw new Error(s ? "Failed to fetch" : "Unauthorized"); return s.user.id; };
  const espera = () => new Promise((r) => setTimeout(r, 60));
  return {
    async sube(ruta, blob) {
      await espera(); const uid = yo(), f = ficheros();
      if (nombre !== "fotos" || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/.test(ruta) || ruta.split("/")[0] !== uid || Object.keys(f).filter((k) => k.startsWith(uid + "/")).length >= 3)
        throw new Error("new row violates row-level security policy for table \"objects\"");
      if (!["image/webp", "image/jpeg"].includes(blob.type)) throw new Error(`mime type ${blob.type} is not supported`);
      if (blob.size > 614400) throw new Error("The object exceeded the maximum allowed size");
      if (f[ruta]) throw new Error("The resource already exists");
      f[ruta] = await comoDataUrl(blob); localStorage.setItem(CLAVE_CAJON, JSON.stringify(f));
      window.__peticiones.push(`sube ${nombre}`);
      return { Key: `${nombre}/${ruta}` };
    },
    async borra(rutas) {
      await espera(); const uid = yo(), f = ficheros(), out = [];
      for (const r of rutas) if (r.split("/")[0] === uid && f[r]) { delete f[r]; out.push({ name: r }); }
      localStorage.setItem(CLAVE_CAJON, JSON.stringify(f)); window.__peticiones.push(`borra ${nombre}`);
      return out;
    },
    async firma(rutas) {
      await espera(); const uid = yo(), f = ficheros();
      window.__peticiones.push(`firma ${nombre}`);
      return rutas.map((r) => ({ ruta: r, url: veFotos(r.split("/")[0], uid) && f[r] ? f[r] : null }));
    },
    async lista(prefijo) {
      await espera(); const uid = yo();
      return Object.keys(ficheros()).filter((k) => k.startsWith(prefijo + "/") && veFotos(prefijo, uid));
    },
  };
}

export function createClient() {
  // Los proveedores de login «activos» (en la de verdad se leen de /auth/v1/settings)
  return { auth, from: (t) => new Consulta(t), rpc, cajon, proveedores: () => new Set(["discord", "google"]) };
}
