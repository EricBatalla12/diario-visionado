// 07 · OPERADORES — todos los que usan KIROKU: nivel, cifras, afinidad de
// notas contigo y lo último que han registrado.
import { esc, aviso, cartel, siHay, fmtNota, fmtMedia, ESTADOS, apartadosDe, rango, reducido, queFallo } from "../ui.js";
import { yoMismo, propias, coleccionPropia, logrosPropios } from "../almacen.js";
import { directorio, hay094, semana as leeSemana, hay096 } from "../nube.js";
import { calcula } from "../stats.js";
import * as Hitos from "../hitos.js";
import { imagenFiable } from "../sanea.js";
import { afinidad } from "../afinidad.js";
import { claseMarco, tituloPropio, bannerFiable, emblema, insignia, insigniaAnios, aniosDe, insigniaFundador, esFundador } from "../cosmeticos.js";
import { estilos } from "../estilos.js";
import * as amigos from "../amigos.js";
import * as social from "../social.js";
import * as invitar from "../invitar.js";
import * as reac from "../reacciones.js";
import * as votacion from "../votacion.js";

await estilos();

let cache = null, cargado = 0, semanaCache = null;

// De la saga, lo que miran las estadísticas. Sin esto (ni `creado`, `format` y el país), los
// logros salían distintos aquí y en el perfil de cada uno (25-12)
const sagaLigera = (s) => s && Number.isInteger(+s.id) && +s.id > 0 ? { id: +s.id, de: +s.de || 0, p: "cea".includes(s.p || "-") ? s.p : null, a: +s.a || null } : null;
// Las filas ligeras del directorio se rehacen como entradas para reutilizar las estadísticas
const comoEntrada = (f) => ({
  uid: f.id, mediaId: f.media_id, titulo: f.titulo, tipo: f.tipo, estado: f.estado, nota: f.nota == null ? null : +f.nota,
  comentario: f.comentario || "", progreso: f.progreso || 0, anio: f.anio, mes: f.mes, generos: f.generos || [], apartados: apartadosDe(f.apartados),
  editado: Date.parse(f.editado), creado: Date.parse(f.creado) || 0, cover: imagenFiable(f.cover),
  media: f.media_id ? { episodes: f.episodes, duration: f.duration, genres: f.genres || [], studio: f.studio,
    seasonYear: f.seasonYear, season: f.season, status: f.status, averageScore: f.averageScore, format: f.format, countryOfOrigin: f.pais, saga: sagaLigera(f.saga) } : null,
});

const hace = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

export function pinta(raiz) {
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Gente</span><i>仲間</i></h1>
    <button class="btn vista-accion" data-copia ${location.pathname.startsWith("/visita/") ? "hidden" : ""}>⧉ Copiar enlace para invitar</button>
  </header>
  <div id="op-cuerpo"><div class="cargando"><span></span>Cargando a la gente…</div></div>`;
  raiz.querySelector("[data-copia]").addEventListener("click", async () => {
    // 0.9.6: con tu alias, para la invitación (sin la migración no estorba)
    const url = invitar.enlace(yoMismo().alias);
    try { await navigator.clipboard.writeText(url); aviso("Enlace copiado."); } catch { aviso(url); }
  });
  carga(raiz.querySelector("#op-cuerpo"));
}

// 0.9.9 (Eric, 12-12: «que Gente cargue más rápido»): con lo ya leído se pinta
// al momento y, si tiene más de un minuto, se vuelve a leer por detrás y se
// repinta al llegar. La primera vez se empieza a leer al pasar el ratón o
// poner el dedo en la pestaña (precarga, desde app.js).
// La pestaña de Gente en el móvil, mientras dure la sesión. De entrada (Eric,
// 25-12), la actividad de tus amigos; sin amigos, la gente
let zona = null;
let trayendo = null;
const trae = () => trayendo ||= Promise.all([directorio(yoMismo().id), social.SEMANA ? leeSemana().catch(() => null) : null])
  .then(([d, sem]) => { cache = d; semanaCache = sem; cargado = Date.now(); })
  .finally(() => { trayendo = null; });
const viejo = () => !cache || Date.now() - cargado > 60000;
// 1.0 (H): al bloquear o desbloquear, lo leído ya no vale
export function olvida() { cache = null; semanaCache = null; cargado = 0; }
export function precarga() { if (viejo() && yoMismo()) trae().catch(() => {}); }

async function carga(caja) {
  if (cache) {
    pintaGente(caja);
    if (viejo()) trae().then(() => {
      // Si estás escribiendo en el buscador, no se repinta debajo de ti
      if (caja.isConnected && !caja.contains(document.activeElement)) pintaGente(caja);
    }).catch(() => {});
    return;
  }
  try { await trae(); }
  catch (err) {
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo leer el registro.</p><p class="tenue">${esc(queFallo(err))}</p></div>`;
    return;
  }
  if (caja.isConnected) pintaGente(caja);
}

function pintaGente(caja) {
  const yo = yoMismo();
  const porUsuario = new Map(cache.perfiles.map((p) => [p.id, []]));
  for (const f of cache.filas) porUsuario.get(f.usuario)?.push(comoEntrada(f));
  // Lo tuyo se toma de memoria, que va al día aunque la cola no haya guardado aún
  porUsuario.set(yo.id, propias());
  // Ojo clínico: entradas con 9+ que vienen de una recomendación de cada uno
  const aciertos = new Map();
  // (las tuyas, de memoria: puntuar algo que te recomendaron cuenta al momento)
  const suma = (por, nota) => { if (por && nota != null && +nota >= 9) aciertos.set(por, (aciertos.get(por) || 0) + 1); };
  for (const f of cache.filas) if (f.usuario !== yo.id) suma(f.recomendado_por, f.nota);
  for (const e of propias()) suma(e.recomendadoPor, e.nota);

  // Colección del Gacha de cada uno (la tuya, de memoria)
  const colec = new Map(cache.perfiles.map((p) => [p.id, { cartas: [], premios: [] }]));
  for (const c of cache.cartas) colec.get(c.usuario)?.cartas.push({ mediaId: c.media_id, eclipse: Boolean(c.eclipse) });
  for (const g of cache.gachas) if (colec.has(g.usuario)) colec.get(g.usuario).premios = g.premios || [];
  const mia = coleccionPropia();
  colec.set(yo.id, { cartas: mia.cartas, premios: mia.gacha?.premios || [] });

  const logros = new Map(cache.perfiles.map((p) => [p.id, new Set()]));
  for (const l of cache.logros || []) logros.get(l.usuario)?.add(l.logro);
  if (logrosPropios()) logros.set(yo.id, logrosPropios());

  const ops = cache.perfiles.map((p) => {
    const lista = porUsuario.get(p.id) || [];
    const s = calcula(lista, { aciertos: aciertos.get(p.id) || 0, coleccion: colec.get(p.id), logros: logros.get(p.id), hitos: p.id === yo.id ? Hitos.de(yo.id) : {} });
    const ultima = lista.reduce((a, e) => Math.max(a, e.editado || 0), 0);
    const viendo = lista.filter((e) => e.estado === "viendo").sort((a, b) => b.editado - a.editado).slice(0, 4);
    // Privado y sin permiso: la base de datos no ha mandado sus entradas
    // (0.9.4: «nadie» = cerrado también a los amigos)
    const bloqueado = p.id !== yo.id && p.privado && (p.ve_archivo === "nadie" || !cache.recibidos.has(p.id));
    // Vistos (decisión de Eric, 3-12): títulos terminados, cada saga como uno
    const eclipse = (p.id === yo.id ? coleccionPropia() : colec.get(p.id))?.cartas.some((c) => c.eclipse) || false;
    return { p, s, eclipse, titulos: s.titulosVistos, ultima, viendo, bloqueado, af: p.id === yo.id || bloqueado ? null : afinidad(propias(), lista), soyYo: p.id === yo.id };
  }).sort(porAfinidad);

  const nombres = new Map(cache.perfiles.map((p) => [p.id, p]));
  const conAmigos = amigos.hayAmigos();
  if (!conAmigos) filtro.solo = "todos";
  const sabe = !conAmigos || amigos.leido();   // si no, aún no se sabe quién es amigo
  if (sabe) zona ||= amigos.amigos().length ? ".ops-feed" : ".ops-lista";
  const z = zona || ".ops-feed";

  caja.innerHTML = `
  <!-- 0.9.9: índice en el móvil. 22-12 (Eric: «haz todo lo que has dicho»): son
       pestañas, una cosa cada vez en vez de seis pantallas seguidas. En ancho,
       las dos columnas de siempre (CSS) -->
  <nav class="ops-indice chips" aria-label="Qué se ve">
    ${[[".ops-feed", "Actividad"], [".ops-lista", "Gente"], ...(social.SEMANA && hay096() && semanaCache ? [[".ops-sem", "Semana"]] : []), [".ops-voto", "Temporada"]].map(([s, t]) =>
      `<button class="chip ${s === z ? "on" : ""}" data-ir="${s}" aria-pressed="${s === z}" ${s === ".ops-voto" ? "data-ir-voto hidden" : ""}>${t}</button>`).join("")}
  </nav>
  <div class="ops" data-zona="${z.slice(5)}">
    <!-- Fase 4 (Eric, 25-12): lo principal, lo que hacen tus amigos (solo ellos) -->
    <section class="panel ops-feed"></section>
    <aside class="ops-lado">
    <!-- 1.0 (AB): el anime de la temporada; sin la migración, no sale -->
    <section class="panel ops-voto" hidden></section>
    ${social.SEMANA && hay096() && semanaCache ? `<div class="ops-sem"></div>` : ""}
    <section class="ops-gente" aria-label="Gente">
      <h2 class="p-tit"><span>Gente</span><small>por afinidad</small></h2>
      <div class="ops-filtros">
        ${conAmigos ? `<div class="chips" role="group" aria-label="Quién sale">${[["todos", "Todos"], ["amigos", "Amigos"]].map(([k, t]) => `<button class="chip ${filtro.solo === k ? "on" : ""}" data-solo="${k}" aria-pressed="${filtro.solo === k}">${t}${k === "amigos" ? siHay(amigos.amigos().length) : ""}</button>`).join("")}</div>` : ""}
        <label class="campo-busca ops-busca"><span>@</span><input type="search" data-ops-busca placeholder="Alias o nombre" value="${esc(filtro.q)}" autocomplete="off" aria-label="Buscar por alias o nombre"></label>
      </div>
      <div class="ops-lista"></div>
    </section>
    ${hay096() ? `<div class="ops-inv"></div>` : ""}
    </aside>
  </div>`;
  pintaFeed(caja.querySelector(".ops-feed"), sabe, nombres);
  // Solo se repinta la lista: el campo no pierde el foco al escribir
  const lista = caja.querySelector(".ops-lista");
  const pintaLista = () => {
    const q = norm(filtro.q.trim().replace(/^@/, ""));
    const base = filtro.solo === "amigos" ? ops.filter((o) => o.soyYo || amigos.esAmigo(o.p.id)) : ops;
    const vis = base.filter((o) => !q || norm(o.p.alias).includes(q) || norm(o.p.nombre).includes(q));
    lista.innerHTML = vis.map(tarjeta).join("")
      || `<div class="vacio"><div class="vacio-jp">${q ? "無" : "友"}</div><p>${q ? `Nadie con «${esc(filtro.q.trim())}»${filtro.solo === "amigos" ? " entre tus amigos" : ""}.` : "Aún no tienes amigos en KIROKU."}</p>
        ${!q && filtro.solo === "amigos" ? `<button class="btn" data-solo-todos>Ver a todos ▸</button>` : ""}</div>`;
  };
  // La semana (0.9.6): sigue al filtro de Todos / Amigos
  const cajaSem = caja.querySelector(".ops-sem"), cajaInv = caja.querySelector(".ops-inv");
  const pintaSemana = () => { if (cajaSem) { cajaSem.innerHTML = semanaHTML(semanaCache, filtro.solo, cajaSem.dataset.cat); conectaSemana(cajaSem); } };
  const pintaInv = () => { if (!cajaInv?.isConnected) return; cajaInv.innerHTML = invitar.panel(); invitar.conectaPanel(cajaInv, pintaInv); };
  pintaLista();
  pintaSemana();
  votacion.panel(caja.querySelector(".ops-voto")).then(() => { const v = caja.querySelector(".ops-voto"), c = caja.querySelector("[data-ir-voto]"); if (c && v) { c.hidden = v.hidden; if (v.hidden && zona === ".ops-voto") ponZona(".ops-lista"); } });
  if (cajaInv) {
    // El panel ya tiene su «Copiar»: el de la cabecera sobra
    caja.parentElement?.querySelector("[data-copia]")?.remove();
    pintaInv();
    // (sin la migración 0.9.6 se sabe al leerlas: el hueco se va)
    const fuera = invitar.escucha(() => { if (cajaInv.isConnected) pintaInv(); else fuera(); });
    invitar.lee().then(() => { if (!hay096()) cajaInv.remove(); });
  }
  // Si aún no se han leído los amigos, se pinta otra vez al llegar (y si no se
  // pueden leer, se dice)
  if (!sabe) amigos.lee().catch(() => {}).then(() => {
    if (!lista.isConnected) return;
    pintaLista(); pintaSemana();
    if (!zona && amigos.leido()) ponZona(amigos.amigos().length ? ".ops-feed" : ".ops-lista");
    const n = caja.querySelector('[data-solo="amigos"] small'); if (n) n.textContent = amigos.amigos().length;
    pintaFeed(caja.querySelector(".ops-feed"), true, nombres);
  });
  const ponZona = (z) => {
    zona = z;
    caja.querySelector(".ops").dataset.zona = z.slice(5);
    caja.querySelectorAll("[data-ir]").forEach((x) => { x.classList.toggle("on", x.dataset.ir === z); x.setAttribute("aria-pressed", x.dataset.ir === z); });
  };
  caja.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => {
    ponZona(b.dataset.ir);
    const y = caja.querySelector(".ops-indice").getBoundingClientRect().top;
    if (y < 0) scrollBy({ top: y - 80, behavior: "auto" });
  }));
  caja.querySelectorAll("[data-solo]").forEach((b) => b.addEventListener("click", () => {
    filtro.solo = b.dataset.solo; guardaFiltro();
    caja.querySelectorAll("[data-solo]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    pintaLista(); pintaSemana();
  }));
  caja.querySelector("[data-ops-busca]").addEventListener("input", (ev) => { filtro.q = ev.target.value; guardaFiltro(); pintaLista(); });
  // 22-12: los vacíos llevan su botón
  // (solo una vez por caja: al repintar sigue siendo la misma)
  if (!caja.dataset.lista) { caja.dataset.lista = "1"; caja.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-ve-gente]")) {
      const b = caja.querySelector('[data-ir=".ops-lista"]');
      if (b.getClientRects().length) b.click();
      caja.querySelector('[data-solo="todos"]')?.click();
      caja.querySelector("[data-ops-busca]").focus();
    }
    if (ev.target.closest("[data-solo-todos]")) caja.querySelector('[data-solo="todos"]')?.click(); }); }
  // Tocar una insignia dice cuál es (el ratón ya lo ve en su título)
  caja.querySelector(".ops-lista").addEventListener("click", (ev) => {
    const i = ev.target.closest(".insignia");
    if (!i || !matchMedia("(pointer: coarse)").matches) return;
    ev.preventDefault();
    aviso(`${i.title}.`);
  });
}

// Por afinidad (Eric, 25-12): primero quien más se te parece; luego los que no
// tienen notas bastantes en común (por títulos en común), los archivos cerrados
// y, al final, tú
const grupo = (o) => o.soyYo ? 3 : o.bloqueado ? 2 : o.af?.pct == null ? 1 : 0;
function porAfinidad(a, b) {
  return grupo(a) - grupo(b) || (b.af?.pct ?? 0) - (a.af?.pct ?? 0) || (b.af?.enComun ?? 0) - (a.af?.enComun ?? 0) || b.ultima - a.ultima || a.p.alias.localeCompare(b.p.alias);
}

// ── Actividad: solo la de tus amigos (Eric, 25-12) ───────────────────────
const MAX_FEED = 24;
function pintaFeed(sec, sabe, nombres) {
  const cab = `<h2 class="p-tit"><span>Actividad de tus amigos</span></h2>`;
  if (!sabe) { sec.innerHTML = cab + `<div class="cargando"><span></span>Mirando qué hacen…</div>`; return; }
  const hay = amigos.hayAmigos() && amigos.leido(), n = amigos.amigos().length;
  const feed = cache.filas.filter((f) => f.estado !== "pendiente" && amigos.esAmigo(f.usuario) && nombres.has(f.usuario)).slice(0, MAX_FEED);
  const vacio = !hay ? "<p>No se pudo leer la lista de tus amigos.</p>"
    : n ? "<p>Tus amigos aún no han apuntado nada.</p>" : "<p>Aquí verás lo que van viendo tus amigos.</p>";
  sec.innerHTML = cab + (feed.length ? `<ol class="feed">${feed.map((f) => { const p = nombres.get(f.usuario), es = ESTADOS[f.estado], e = comoEntrada(f);
    return `<li><div class="feed-img">${cartel({ titulo: f.titulo, tipo: f.tipo, media: { coverImage: e.cover && { large: e.cover } } }, { sizes: "56px" })}</div>
      <div><p class="feed-q"><a href="#/@${esc(p.alias)}"><span class="feed-av">${avatar(p)}</span>${esc(p.nombre)}</a> <span style="color:${es.color}">${es.nombre.toLowerCase()}</span>
        ${f.nota != null ? `<b class="${rango(+f.nota).clase}">${fmtNota(+f.nota)}</b>` : ""}</p>
        <p class="feed-t">${esc(f.titulo)}</p>${f.comentario ? `<p class="feed-c">«${esc(f.comentario.slice(0, 120))}»</p>` : ""}
        <div class="feed-pie">${f.comentario ? `<span class="feed-mg" data-feed-mg="${esc(f.id)}" data-dueno="${esc(f.usuario)}"></span>` : ""}
        ${reac.puede(f.estado) ? reac.hueco(f.id) : ""}
        <small>${hace(Date.parse(f.editado))}</small></div></div></li>`; }).join("")}</ol>`
    : `<div class="vacio"><div class="vacio-jp">友</div>${vacio}<button class="btn" data-ve-gente>${n ? "Ver a la gente" : "Buscar amigos"}</button></div>`);
  megustaFeed(sec);
  reac.monta(sec);
}

// Filtro de Gente (0.9.5): todos o solo amigos, y lo que buscas. Se recuerda
// en este navegador (lo buscado, solo mientras dure la pestaña)
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const filtro = { solo: "todos", q: "" };
try { filtro.solo = localStorage.getItem("kiroku:gente") === "amigos" ? "amigos" : "todos"; filtro.q = sessionStorage.getItem("kiroku:gente-q") || ""; } catch {}
const guardaFiltro = () => { try { localStorage.setItem("kiroku:gente", filtro.solo); sessionStorage.setItem("kiroku:gente-q", filtro.q); } catch {} };

// Me gusta en los comentarios de la actividad (0.9.4): llegan después
async function megustaFeed(caja) {
  const huecos = [...caja.querySelectorAll("[data-feed-mg]")];
  if (!huecos.length || !hay094()) return;
  const mapa = await social.deEntradas(huecos.map((h) => h.dataset.feedMg));
  for (const h of huecos) if (h.isConnected) megustaFeed1(h, mapa);
}
function megustaFeed1(h, mapa) {
  h.innerHTML = social.botonMegusta(h.dataset.dueno, h.dataset.feedMg, mapa.get(h.dataset.feedMg) || []);
  social.conectaMegusta(h, (b, ok, si) => {
    if (!ok) return;
    const l = mapa.get(h.dataset.feedMg) || [], yo = yoMismo();
    mapa.set(h.dataset.feedMg, si ? [{ usuario: yo.id }, ...l] : l.filter((x) => x.usuario !== yo.id));
    megustaFeed1(h, mapa);
  });
}

// El banner que lleve puesto en su perfil; si no lleva, nada
const bannerDe = (p) => p.fondo === "banner" ? bannerFiable(p.banner) : null;
// (del ranking de la semana, que está oculto)
const METAL = ["金", "銀", "銅"];

function avatar(p) {
  return p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((p.nombre[0] || "?").toUpperCase())}</span>`;
}

// Por qué no se ve (0.9.4: amigos; antes, la lista de privacidad)
function privTexto(p) {
  if (p.ve_archivo === "nadie") return `<b>Archivo cerrado</b>@${esc(p.alias)} no enseña su archivo a nadie.`;
  if (!amigos.hayAmigos()) return `<b>Perfil privado</b>Solo puede verlo la gente que @${esc(p.alias)} añada. Pídele acceso.`;
  const r = amigos.relacion(p.id);
  return `<b>Solo sus amigos</b>${r === "enviada" ? "Ya le has pedido amistad: falta que acepte." : r === "recibida" ? "Te ha pedido amistad: acéptala en el Buzón." : "Pídele amistad desde su perfil."}`;
}

function tarjeta({ p, s, eclipse, titulos, ultima, viendo, af, soyYo, bloqueado }, i) {
  if (bloqueado) return `<a class="op-tarjeta panel bloqueado" href="#/@${esc(p.alias)}" style="--i:${i}">
    <div class="opt-av">${avatar(p)}<span class="opt-nv opt-candado">非公開</span></div>
    <div class="opt-d">
      <h3>${esc(p.nombre)}</h3>
      <p class="opt-alias">@${esc(p.alias)}</p>
      <p class="opt-priv">${privTexto(p)}</p>
    </div>
  </a>`;
  const etiqueta = p.privado ? `<small class="opt-privado">${soyYo ? (p.ve_archivo === "nadie" ? "solo tú" : p.ve_archivo === "amigos" ? "solo amigos" : "privado") : amigos.esAmigo(p.id) ? "solo amigos · sois amigos" : "privado · tienes acceso"}</small>` : "";
  return `<a class="op-tarjeta panel ${soyYo ? "soy-yo" : ""} ${eclipse ? "aura-eclipse" : ""} ${bannerDe(p) ? "con-banner" : ""} " href="#/${soyYo ? "perfil" : "@" + esc(p.alias)}" style="--i:${i}">
    ${bannerDe(p) ? `<div class="opt-banner"><img src="${esc(bannerDe(p))}" alt="" loading="lazy"></div>` : ""}
    <div class="opt-av ${claseMarco(p)}">${avatar(p)}<span class="opt-nv">NV ${s.op.nivel}</span>${emblema(p)}</div>
    <div class="opt-d">
      <h3><span class="opt-nom">${esc(p.nombre)}</span> ${insignia(eclipse)}${insigniaFundador(esFundador(p.creado))}${insigniaAnios(aniosDe(p.creado))} ${soyYo ? `<small class="opt-tu">TÚ</small>` : ""}</h3>${etiqueta}
      ${tituloPropio(p) ? `<p class="opt-titulo">«${esc(tituloPropio(p))}»</p>` : ""}
      <p class="opt-alias">@${esc(p.alias)} · ${esc(s.op.rango.nombre)} <i>${s.op.rango.jp}</i></p>
      ${af && (af.pct != null || af.enComun) ? `<div class="opt-af ${af.pct == null ? "sin-pct" : ""}"><span>Afinidad</span>${af.pct == null
        ? `<em>${af.enComun} en común · faltan notas</em>`
        : `<div class="opt-af-b"><span style="width:${af.pct}%"></span></div><b>${af.pct}%</b><em>${af.n} notas en común</em>`}</div>` : ""}
    </div>
    <div class="opt-resto">
      ${!titulos && !s.eps ? "" : `<dl class="opt-cifras"><div><dt>Vistos</dt><dd>${titulos}</dd></div><div><dt>Horas</dt><dd>${Math.round(s.horas)}</dd></div>
        <div><dt>Media</dt><dd>${fmtMedia(s.media)}</dd></div><div><dt>Logros</dt><dd>${s.logros.filter((l) => l.hecho).length}</dd></div></dl>`}
      ${viendo.length ? `<div class="opt-viendo"><span>Viendo</span>${viendo.map((e) => (e.cover || e.media?.coverImage?.large) ? `<img src="${esc(e.cover || e.media.coverImage.large)}" alt="" title="${esc(e.titulo)}" loading="lazy">` : `<i title="${esc(e.titulo)}">${esc(e.titulo[0])}</i>`).join("")}</div>` : ""}
      <small class="opt-ult" title="Última actividad">${ultima ? hace(ultima) : "Sin actividad"}</small>
    </div>
  </a>`;
}

// ── La semana (0.9.6) ────────────────────────────────────────────────────
// Lo cuenta la base de datos al guardar (kiroku_cuenta_semana): episodios y
// capítulos que avanzas y títulos que terminas, de lunes a domingo (hora de
// Madrid). Llega de la gente cuyo archivo ves; con «Amigos», solo ellos y tú.
export const CATEGORIAS = [["episodios", "Episodios", "話"], ["capitulos", "Capítulos", "章"], ["terminados", "Terminados", "完"]];
const TOP_SEMANA = 5;

// Días que faltan para el lunes (en Madrid, como la base de datos)
function quedan(lunes) {
  const fin = Date.parse(`${lunes}T00:00:00Z`) + 7 * 864e5;
  const hoy = Date.parse(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) + "T00:00:00Z");
  return Math.max(1, Math.round((fin - hoy) / 864e5));
}

function semanaHTML(d, solo, catAbierta = "episodios") {
  const yo = yoMismo();
  const vale = (x) => solo !== "amigos" || x.id === yo.id || amigos.esAmigo(x.id);
  const esta = d.esta.filter(vale), pasada = d.pasada.filter(vale);
  const n = quedan(d.lunes);
  const col = ([k, nombre, jp]) => {
    const orden = esta.filter((x) => x[k] > 0).sort((a, b) => b[k] - a[k] || a.alias.localeCompare(b.alias));
    const mio = orden.findIndex((x) => x.id === yo.id);
    const fila = (x, i) => `<li class="${x.id === yo.id ? "yo" : ""} ${i < 3 ? `metal-${i + 1}` : ""}">
      <b class="sem-n">${i < 3 ? METAL[i] : i + 1}</b><a class="sem-av" href="#/${x.id === yo.id ? "perfil" : "@" + esc(x.alias)}">${avatar(x)}</a>
      <a class="sem-nom" href="#/${x.id === yo.id ? "perfil" : "@" + esc(x.alias)}">${esc(x.nombre)}${x.id === yo.id ? ` <small>TÚ</small>` : ""}</a><b class="sem-v">${x[k].toLocaleString("es-ES")}</b></li>`;
    const gana = [...pasada].filter((x) => x[k] > 0).sort((a, b) => b[k] - a[k])[0];
    return `<div class="sem-col ${k === catAbierta ? "on" : ""}" data-cat="${k}" role="tabpanel" aria-label="${nombre}">
      <h3><i>${jp}</i>${nombre}</h3>
      ${orden.length ? `<ol>${orden.slice(0, TOP_SEMANA).map(fila).join("")}${mio >= TOP_social.SEMANA ? `<li class="sem-sep" aria-hidden="true">⋯</li>${fila(orden[mio], mio)}` : ""}</ol>` : `<p class="sem-vacio">Nadie aún esta semana.</p>`}
      ${mio < 0 && orden.length ? `<p class="sem-tu">Tú, 0 esta semana</p>` : ""}
      ${gana ? `<p class="sem-pasada">La semana pasada: <a href="#/${gana.id === yo.id ? "perfil" : "@" + esc(gana.alias)}">${gana.id === yo.id ? "tú" : "@" + esc(gana.alias)}</a> (${gana[k].toLocaleString("es-ES")})</p>` : ""}
    </div>`;
  };
  return `<section class="panel sem" aria-labelledby="sem-tit">
    <header class="sem-cab"><h2 class="p-tit" id="sem-tit"><span>Esta semana</span><i>週</i></h2>
      <small>${solo === "amigos" ? "Entre tus amigos · " : ""}${solo === "amigos" ? "se" : "Se"} reinicia el lunes · ${n === 1 ? "queda 1 día" : `quedan ${n} días`}</small></header>
    <div class="chips sem-chips" role="tablist" aria-label="Qué se cuenta">${CATEGORIAS.map(([k, nombre]) => `<button class="chip ${k === catAbierta ? "on" : ""}" role="tab" aria-selected="${k === catAbierta}" data-sem-cat="${k}">${nombre}</button>`).join("")}</div>
    <div class="sem-cols">${CATEGORIAS.map(col).join("")}</div>
    ${social.entraRanking(yo) > new Date() ? `<p class="sem-nota sem-entras">Tu cuenta entra en el ranking el <b>${esc(social.entraRanking(yo).toLocaleDateString("es-ES", { day: "numeric", month: "long" }))}</b>, un mes después de crearla.</p>` : ""}
    <details class="pv-mas sem-mas"><summary>¿Qué cuenta?</summary><p class="sem-nota">Lo que avanzas y lo que terminas. No cuentan las importaciones, el primer mes de cada cuenta ni lo que marcas como visto «Atemporal».</p></details>
  </section>`;
}

// En el móvil se ve una categoría cada vez
function conectaSemana(caja) {
  caja.querySelectorAll("[data-sem-cat]").forEach((b) => b.addEventListener("click", () => {
    caja.dataset.cat = b.dataset.semCat;
    caja.querySelectorAll("[data-sem-cat]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); });
    caja.querySelectorAll(".sem-col").forEach((c) => c.classList.toggle("on", c.dataset.cat === b.dataset.semCat));
  }));
}
