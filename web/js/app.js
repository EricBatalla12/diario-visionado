// Arranque y orquestación: sesión (login → registro → archivo), navegación
// por pestañas (#/archivo, #/perfil… y #/@alias para visitar a otro operador),
// cabecera con el nivel, teletipo, atajos, refresco de AniList, estado del
// guardado y menú de datos.
import { $, esc, aviso, tarjetaTitulo, activaHolo, reducido, cuentaAtras, ANIMA, animaciones, ponAnimaciones, preguntaAnimaciones, rayas, ponRayas } from "./ui.js";
import * as A from "./almacen.js";
import { calcula } from "./stats.js";
import { refrescar, sagas, marcaSaga } from "./anilist.js";
import { configurado, sesion, miPerfil, sal, alCambiarSesion, borraPerfil, borraTodasFotos, sesionGuardada, esDeRed, guardaLogros } from "./nube.js";
import { pantallaEntrada, pantallaRegistro, pantallaSinConfig, pantallaError, quitaCapa, explicaError } from "./acceso.js";
import * as ficha from "./ficha.js";
import * as paleta from "./paleta.js";
import * as hoy from "./vistas/hoy.js";
import * as archivo from "./vistas/archivo.js";
import * as parches from "./parches.js";
import * as copia from "./copia.js";
import * as misiones from "./misiones.js";
import * as despertar from "./despertar.js";
import * as cambios from "./cambios.js";
import { claseMarco, insignia, insigniaNavidad } from "./cosmeticos.js";
import { recuerdoPendiente } from "./gacha.js";
import * as adviento from "./adviento.js";
import * as recos from "./recos.js";
import * as amigos from "./amigos.js";
import * as social from "./social.js";
import * as invitar from "./invitar.js";
import * as tutorial from "./tutorial.js";
import * as terminados from "./terminados.js";
import { avisaEpisodios } from "./episodios.js";
import * as desplegable from "./desplegable.js";
import * as uso from "./uso.js";
import * as version from "./version.js";
import * as zona from "./zona.js";
// Como espacio de nombres: si a config.js le falta DONAR (copias viejas,
// página de pruebas) no rompe el arranque
import * as config from "./config.js";

// Al arrancar solo se cargan Hoy y Archivo. Las demás (`carga`), justo después,
// con el navegador libre: así arranca antes y, si se abren luego, ya están y
// son de esta misma versión.
// `ic`: el kanji que hace de icono en la barra de abajo del móvil
const VISTAS = {
  hoy:        { n: "01", ic: "今", nombre: "Hoy",        jp: "今日", mod: hoy },
  archivo:    { n: "02", ic: "蔵", nombre: "Archivo",    jp: "アーカイブ", mod: archivo },
  perfil:     { n: "03", ic: "人", nombre: "Perfil",     jp: "プロフィール", carga: () => import("./vistas/perfil.js") },
  tier:       { n: "04", ic: "格", nombre: "Tier",       jp: "ティア", carga: () => import("./vistas/tier.js") },
  // Desde la 0.9.9, Explorar (la temporada es un filtro rápido dentro); la ruta sigue siendo #/temporada
  temporada:  { n: "05", ic: "探", nombre: "Explorar", jp: "探索", carga: () => import("./vistas/temporada.js") },
  gacha:      { n: "06", ic: "運", nombre: "Gacha",      jp: "ガチャ", carga: () => import("./vistas/gacha.js") },
  // «Gente» en el PC y en el móvil (auditoría C1, 3-12: era Operadores en uno y Gente en el otro)
  operadores: { n: "07", ic: "友", nombre: "Gente", jp: "仲間", carga: () => import("./vistas/operadores.js") },
};
// Vistas que no van en la barra de pestañas (se abren desde la cabecera)
const OCULTAS = {
  comparar: { ic: "比", n: "⇄", nombre: "Comparar", jp: "比較", carga: () => import("./vistas/comparar.js") },
  listas: { nombre: "Listas", jp: "名簿", carga: () => import("./vistas/listas.js") },
  buzon: { nombre: "Buzón", jp: "受信箱", carga: () => import("./vistas/buzon.js") },
  novedades: { nombre: "Novedades", jp: "更新", carga: () => import("./vistas/parches.js") },
  ayuda: { nombre: "Preguntas frecuentes", jp: "質問", carga: () => import("./vistas/ayuda.js") },
  apoyar: { nombre: "Apoya KIROKU", jp: "応援", carga: () => import("./vistas/apoyar.js") },
  // Solo para el admin (la base de datos lo impone: a los demás no les da nada)
  admin: { nombre: "Admin", jp: "管理", carga: () => import("./vistas/admin.js") },
  // 0.9.8: la zona +18, solo para quien la tenga (se entra por el menú ⋮)
  zona: { nombre: "Zona +18", jp: "艶", carga: () => import("./vistas/zona.js") },
};
const vistaDe = (k) => VISTAS[k] || OCULTAS[k];
// Lo que se puede mirar del archivo de otro
const VISTAS_AJENAS = ["archivo", "perfil", "tier", "gacha", "comparar"];
// Y sin pestaña, desde su perfil
const AJENAS_OCULTAS = ["listas"];
const REFRESCO_MS = 12 * 3600 * 1000;
const REFRESCO_EMISION_MS = 3 * 3600 * 1000;

let vista = "hoy";
let param = null;        // lo que va detrás de la vista: #/listas/<id>
let stats = null;        // del archivo que se está mirando
let mias = null;         // estadísticas propias (cabecera, niveles, logros)
let primera = true;      // la primera vez las cifras del HUD cuentan hacia arriba

const abreFicha = (uid, previa) => ficha.abre(uid, previa);
const ruta = (v) => A.esPropio() ? `#/${v}` : `#/@${A.sujetoActual().alias}/${v}`;

// ── Pintado ──────────────────────────────────────────────────────────────
// Con el Recuerdo del día sin usar, la pestaña del Gacha lleva una exclamación. Solo en lo tuyo, y si se ha podido leer.
let exclamaPintada = null;
function exclama() {
  const c = A.coleccionPropia();
  if (!A.esPropio() || !c.listo) return "";
  return recuerdoPendiente(c.gacha) ? "Recuerdo de hoy sin usar" : "";
}
// Navidad (0.9.10): con una casilla del adviento sin abrir, la de Hoy
function exclamaHoy() {
  const c = A.coleccionPropia();
  if (!A.esPropio() || !c.listo) return "";
  return adviento.pendiente(c.gacha) ? "Casilla del adviento sin abrir" : "";
}
const exclamaciones = () => exclama() + "|" + exclamaHoy();

function pintaNav() {
  const ajeno = !A.esPropio(), ex = exclama(), exHoy = exclamaHoy();
  exclamaPintada = ex + "|" + exHoy;
  const claves = ajeno ? VISTAS_AJENAS : Object.keys(VISTAS);
  const s = A.sujetoActual();
  // De quién es el archivo: en escritorio va dentro de la barra; en el móvil,
  // con la barra abajo, en una franja aparte encima de la vista
  const visita = ajeno ? `<div class="visita">${s.avatar_url ? `<img src="${esc(s.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<span><small>Archivo de</small><b>${esc(s.nombre)}</b><em>@${esc(s.alias)}</em></span></div>` : "";
  $("#nav").innerHTML = (ajeno ? `<a href="#/operadores" class="pestana volver" title="Volver"><span class="pe-ic" aria-hidden="true">◀</span><span class="pe-n">◀</span><span class="pe-t">Volver</span><span class="pe-jp">戻る</span></a>
      ${visita}` : "") +
    claves.map((k) => { const v = ajeno && k === "gacha" ? { ...vistaDe(k), nombre: "Cartas", jp: "札" } : vistaDe(k);
      return `<a href="${ruta(k)}" class="pestana ${k === vista ? "on" : ""}" ${k === vista ? 'aria-current="page"' : ""}>
        <span class="pe-ic" aria-hidden="true">${v.ic}</span><span class="pe-n">${v.n}</span><span class="pe-t">${v.corto ? `<span class="pe-largo">${v.nombre}</span><span class="pe-corto" aria-hidden="true">${v.corto}</span>` : v.nombre}</span><span class="pe-jp">${v.jp}</span>${(k === "gacha" && ex) || (k === "hoy" && exHoy) ? `<span class="exclama" title="${k === "hoy" ? exHoy : ex}"><span aria-hidden="true">!</span><span class="solo-lector">${k === "hoy" ? exHoy : ex}</span></span>` : ""}</a>`; }).join("");
  $("#visita-movil").innerHTML = visita;
  document.body.classList.toggle("visitando", ajeno);
}

function pintaCabecera() {
  const op = mias.op, yo = A.yoMismo();
  $("#op").innerHTML = `
    <a class="op-enlace" href="#/perfil" title="Tu perfil">
    <div class="op-nv ${claseMarco(yo)}">${yo.avatar_url ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<small>NV</small><b>${op.nivel}</b></div>
    <div class="op-d"><span class="op-nombre">${esc(yo.nombre)}${insignia(A.coleccionPropia().cartas.some((c) => c.eclipse))}${insigniaNavidad(adviento.insignia(A.coleccionPropia().gacha))}</span><span class="op-rango">${esc(op.rango.nombre)} <i>${op.rango.jp}</i></span>
      <div class="op-xp" title="${op.xp.toLocaleString("es-ES")} / ${op.hasta.toLocaleString("es-ES")} XP">${Array.from({ length: 20 }, (_, i) => `<i class="${i < Math.round(op.k * 20) ? "on" : ""}"></i>`).join("")}</div></div>
    <span class="op-pct" aria-hidden="true">${Math.floor(op.k * 100)}<small>%</small></span></a>`;
}

// Icono del buzón con el número de recomendaciones sin resolver
function pintaBuzon() {
  const n = recos.cuenta() + cambios.cuenta() + amigos.cuenta(), b = $("#btn-buzon");
  b.querySelector(".buzon-n").textContent = n > 99 ? "99+" : String(n);
  b.classList.toggle("con", n > 0);
  b.classList.toggle("on", vista === "buzon");
  b.setAttribute("aria-label", n ? `Buzón: ${n} por contestar` : "Buzón");
}

// Marca de parche sin ver en el botón ⋮ y en "Novedades" del menú. Se pinta
// después de la vista: abrir Novedades acaba de marcarlo como visto.
function pintaNovedades() {
  queueMicrotask(() => {
    const nuevo = parches.hayNuevo(), rep = social.reportesSinMirar();
    $("#btn-menu").classList.toggle("con-nuevo", nuevo || rep > 0);
    const b = document.querySelector("#menu .menu-nuevo");
    if (b) b.hidden = !nuevo;
    // El admin: «Admin» en el menú, con los comentarios reportados sin mirar
    const zn = document.querySelector('#menu [data-acc="zona"]');
    if (zn) zn.hidden = !zona.tengo();
    const adm = document.querySelector('#menu [data-acc="admin"]');
    if (adm) {
      adm.hidden = !social.esAdmin();
      const m = adm.querySelector(".menu-admin");
      if (m) { m.hidden = !rep; m.textContent = String(rep); }
    }
  });
}

function pintaTeletipo() {
  const s = mias, lista = A.propias();
  const prox = lista.filter((e) => e.estado === "viendo" && e.media?.nextAiringEpisode)
    .sort((a, b) => a.media.nextAiringEpisode.airingAt - b.media.nextAiringEpisode.airingAt);
  const diez = lista.filter((e) => e.nota >= 10).sort((a, b) => b.editado - a.editado)[0];
  const top = [...s.generos.entries()].sort((a, b) => b[1] - a[1])[0];
  const items = [
    ...prox.slice(0, 3).map((e) => `PRÓXIMO EPISODIO ▸ ${esc(e.titulo)} #${e.media.nextAiringEpisode.episode} en ${cuentaAtras(e.media.nextAiringEpisode.airingAt - Date.now() / 1000)}`),
    `HORAS DE VIDA INVERTIDAS ▸ ${Math.round(s.horas).toLocaleString("es-ES")}`,
    `PENDIENTES ▸ ${s.porEstado.pendiente || 0}`,
    recos.cuenta() ? `BUZÓN 受信箱 ▸ ${recos.cuenta()} recomendaci${recos.cuenta() === 1 ? "ón" : "ones"} sin resolver` : null,
    diez ? `ÚLTIMA OBRA MAESTRA ▸ ${esc(diez.titulo)}` : null,
    top ? `GÉNERO DOMINANTE ▸ ${esc(top[0]).toUpperCase()} ×${top[1]}` : null,
    `RANGO DEL OPERADOR ▸ ${esc(s.op.rango.nombre).toUpperCase()} ${s.op.rango.jp}`,
    `OPERADOR ▸ @${esc(A.yoMismo().alias)}`,
    `PULSA / PARA BUSCAR`,
  ].filter(Boolean);
  const pista = items.map((t) => `<span>${t}</span><b>◆</b>`).join("");
  $("#teletipo").innerHTML = `<div class="tt-pista">${pista}${pista}</div>`;
}

const col = (c) => ({ cartas: c.cartas, premios: c.gacha?.premios || [] });

// `anima` solo al entrar en una vista: repintar por un cambio guardado no
// vuelve a lanzar la entrada escalonada de las cartas.
function pinta(anima = false) {
  document.title = `${A.esPropio() ? "" : `@${A.sujetoActual().alias} · `}${vistaDe(vista).nombre} · KIROKU 記録`;
  // En la zona +18, KIROKU se aparta (zona.css) y la pestaña del navegador no dice dónde estás
  document.documentElement.toggleAttribute("data-zona", vista === "zona");
  if (vista === "zona") document.title = "KIROKU 記録";
  const foco = anima ? null : guardaFoco();
  mias = calcula(A.propias(), { aciertos: A.aciertosPropios(), coleccion: col(A.coleccionPropia()), logros: A.logrosPropios() });
  stats = A.esPropio() ? mias : calcula(A.entradas(), { aciertos: A.aciertosSujeto(), coleccion: col(A.coleccionSujeto()), logros: A.logrosSujeto() });
  pintaNav();
  pintaCabecera();
  pintaTeletipo();
  pintaBuzon();
  pintaNovedades();
  const raiz = $("#vista");
  raiz.dataset.vista = vista;
  raiz.classList.toggle("anima", anima);
  if (A.sujetoBloqueado()) pintaBloqueado(raiz);
  else pintaVista(raiz, anima);
  if (anima) primera = false;
  foco?.();
}


function pintaVista(raiz, anima) {
  const v = vistaDe(vista);
  if (v.mod) return v.mod.pinta(raiz, { stats, abreFicha, primera: anima && primera, propio: A.esPropio(), param });
  raiz.innerHTML = `<div class="cargando"><span></span>Abriendo…</div>`;
  v.carga().then((m) => { v.mod = m; if (vistaDe(vista) === v) pinta(anima); })
    .catch(() => { if (vistaDe(vista) === v) raiz.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo cargar esta sección.</p><p class="tenue">Recarga la página (puede que KIROKU se haya actualizado).</p></div>`; });
}
// Lo que se carga aparte, ya en segundo plano
const APARTE = [() => import("./resumen.js"), () => import("./importar.js"), () => import("./importar-cuentas.js")];
function cargaAparte() {
  const libre = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  const cola = [...Object.values({ ...VISTAS, ...OCULTAS }).filter((v) => v.carga && !v.mod).map((v) => () => v.carga().then((m) => { v.mod = m; })), ...APARTE];
  const una = () => { const f = cola.shift(); if (f) libre(() => f().catch(() => {}).then(una), { timeout: 4000 }); };
  una();
}

// Un repintado por algo que llega solo (un refresco de AniList, otro
// dispositivo) no debe echarte del campo en el que estás escribiendo: si el
// foco está en un campo de la vista con id, se devuelve con lo escrito.
function guardaFoco() {
  const el = document.activeElement;
  if (!el?.id || !$("#vista").contains(el)) return null;
  const { id } = el, editable = el.isContentEditable;
  const valor = editable ? el.textContent : el.value, ini = el.selectionStart, fin = el.selectionEnd;
  return () => {
    const n = document.getElementById(id);
    if (!n || n === document.activeElement) return;
    if (editable) n.textContent = valor; else if (valor != null && n.value !== valor) n.value = valor;
    n.focus({ preventScroll: true });
    if (ini != null) try { n.setSelectionRange(ini, fin); } catch {}
  };
}

// Perfil privado de otro operador que no te ha dado acceso
function pintaBloqueado(raiz) {
  const s = A.sujetoActual();
  // 0.9.4: solo amigos (con el botón para pedir amistad) o nadie
  const texto = s.ve_archivo === "nadie" ? `<p>Este archivo es <b>solo suyo</b>.</p><p class="tenue">@${esc(s.alias)} no se lo enseña a nadie, ni a sus amigos.</p>`
    : amigos.hayAmigos() ? `<p>Este archivo es <b>solo para sus amigos</b>.</p><p class="tenue">${amigos.relacion(s.id) === "enviada" ? "Ya le has pedido amistad: cuando la acepte, lo verás." : `Pídele amistad: cuando la acepte, verás su archivo.`}</p><div class="fi-acc bloqueo-acc">${amigos.boton(s)}</div>`
    : `<p>Este archivo es <b>privado</b>.</p><p class="tenue">Solo pueden verlo los operadores que @${esc(s.alias)} añada a su lista. Pídele que te dé acceso desde su perfil.</p>`;
  raiz.innerHTML = `<div class="vacio bloqueo">
    <div class="bloqueo-av">${s.avatar_url ? `<img src="${esc(s.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<span>非公開</span></div>
    <h2>${esc(s.nombre)} <small>@${esc(s.alias)}</small></h2>
    ${texto}
    <a class="btn" href="#/operadores">◀ Volver a Gente</a>
  </div>`;
  // Si la acepta mientras miras, o al cancelarla, se vuelve a mirar
  amigos.conecta(raiz, () => { A.vuelve(); desdeHash(); });
}

// ── Subidas de nivel y logros (solo los propios) ─────────────────────────
let nivelPrevio = null;
function vigila() {
  const s = mias, clave = `kiroku:logros:${A.yoMismo().id}`;
  if (nivelPrevio != null && s.op.nivel > nivelPrevio) {
    const cambia = s.op.rango.min === s.op.nivel;
    tarjetaTitulo({ jp: cambia ? s.op.rango.jp : "昇格", linea1: `NIVEL ${s.op.nivel}`, linea2: cambia ? `Nuevo rango: ${s.op.rango.nombre}` : "Ascenso", clase: "nivel" });
  }
  nivelPrevio = s.op.nivel;
  let antes = null;
  try { antes = JSON.parse(localStorage.getItem(clave) || "null"); } catch {}
  const ahora = s.logros.filter((l) => l.hecho).map((l) => l.id);
  // Varios de golpe (p. ej. al llegar logros nuevos con una actualización): un solo aviso
  const nuevos = antes ? s.logros.filter((l) => l.hecho && !antes.includes(l.id)) : [];
  if (nuevos.length > 2) aviso(`${nuevos.length} logros desbloqueados: ${nuevos.map((l) => l.jp).join(" ")}`, { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/perfil"; } });
  else for (const l of nuevos) aviso(`Logro desbloqueado: ${l.jp} ${l.nombre}`, { tipo: "logro" });
  try { localStorage.setItem(clave, JSON.stringify(ahora)); } catch {}
  guardaLuego();
  misiones.revisa();
  despertar.revisa();
}

// Los logros se guardan cuando llevan un rato cumplidos: marcar algo por error
// y deshacerlo no deja un logro para siempre
let tLogros = null;
function guardaLuego(ms = 25000) {
  const ya = A.logrosPropios();
  if (!ya || A.sinRed() || !mias.logros.some((l) => l.ahora && !ya.has(l.id))) return;
  clearTimeout(tLogros);
  tLogros = setTimeout(async () => {
    const guardados = A.logrosPropios(), ids = mias.logros.filter((l) => l.ahora && guardados && !guardados.has(l.id)).map((l) => l.id);
    if (!ids.length) return;
    try { await guardaLogros(ids); A.ponLogros(ids); } catch { /* en el próximo cambio */ }
  }, ms);
}

// ── Navegación ───────────────────────────────────────────────────────────
// #/vista · #/@alias · #/@alias/vista (sin nada, Hoy)
let turno = 0;   // si cambias de dirección mientras llega el archivo de otro, ese ya no se pinta
async function desdeHash() {
  const mio = ++turno;
  const partes = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  let alias = null, v = partes[0] || "hoy";
  // Un perfil público se abre aparte, sin lo demás
  if (v === "p") { location.reload(); return; }
  let resto = partes.slice(1);
  if (v.startsWith("@")) { resto = partes.slice(2); alias = v.slice(1).toLowerCase(); v = partes[1] || "perfil"; }
  if (alias && alias !== A.yoMismo().alias) {
    if (!VISTAS_AJENAS.includes(v) && !AJENAS_OCULTAS.includes(v)) v = "perfil";
    if (A.sujetoActual()?.alias !== alias) {
      $("#vista").innerHTML = `<div class="cargando"><span></span>Abriendo el archivo de @${esc(alias)}…</div>`;
      let ok = false;
      try { ok = await A.visita(alias, () => mio === turno); } catch (err) { if (mio === turno) aviso("No se pudo abrir: " + err.message); }
      if (mio !== turno) return;
      if (!ok) { aviso(`No hay ningún operador @${alias}.`); location.hash = "#/operadores"; return; }
    }
  } else {
    A.vuelve();
    if (alias) { location.replace(`#/${partes[1] && (VISTAS[partes[1]] || partes[1] === "listas") ? [partes[1], ...resto].join("/") : "perfil"}`); return; }
  }
  param = resto[0] || null;
  vista = vistaDe(v) && !(v === "comparar" && A.esPropio()) ? v : "hoy";
  ficha.cierra();
  cambiaVista();
}

// Entre pestañas (0.9.7): con View Transitions, la vista de antes se funde y la
// nueva entra con una subida corta. Sin soporte, con las animaciones quitadas o
// con la pestaña oculta, como antes. La primera pintada no lleva transición.
let pintadaYa = false;
function cambiaVista() {
  const conVT = pintadaYa && document.startViewTransition && !reducido() && document.visibilityState === "visible";
  pintadaYa = true;
  if (!conVT) { pinta(true); scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" }); return; }
  const raiz = document.documentElement;
  raiz.classList.add("vt-vista");
  const vt = document.startViewTransition(() => { pinta(true); scrollTo(0, 0); });
  vt.ready.catch(() => {});   // si otra empieza antes, esta se salta: no es un error
  vt.finished.finally(() => raiz.classList.remove("vt-vista"));
}

// ── Refresco de AniList ──────────────────────────────────────────────────
async function refresca(forzar = false) {
  if (!forzar && Date.now() - A.sincronizado() < REFRESCO_MS) return;
  const ids = [...new Set(A.propias().map((e) => e.mediaId).filter(Boolean))];
  if (!ids.length) return;
  try {
    const fichas = await refrescar(ids, { fondo: true });
    // Guardar una ficha guarda la fila entera: antes se trae lo hecho en otro
    // dispositivo, para no pisarlo con lo que haya aquí en memoria
    await A.recarga().catch(() => {});
    const n = A.aplicaFichas(fichas);
    actualizaSagas(true);
    avisosDeEmision();
    if (forzar) aviso(`${fichas.length} fichas revisadas en AniList, ${n} con cambios.`);
  } catch (err) {
    if (forzar) aviso("AniList no responde: " + err.message);
  }
}

// Lo que tienes en pendiente o viendo y aún se emite se mira cada 3 h (son
// pocos títulos, una petición): así el aviso de "ha terminado" llega pronto.
// También lo que aún no tiene fecha de fin guardada (fichas de antes de pedirla).
async function refrescaEmision() {
  if (document.visibilityState === "hidden") return;   // una pestaña olvidada no escribe nada
  const clave = `kiroku:sinc-emision:${A.yoMismo().id}`;
  let ultima = 0;
  try { ultima = +localStorage.getItem(clave) || 0; } catch {}
  if (Date.now() - ultima < REFRESCO_EMISION_MS) return;
  const ids = [...new Set(A.propias().filter((e) => e.mediaId && (e.estado === "pendiente" || e.estado === "viendo")
    && (e.media?.status === "RELEASING" || e.media?.status === "NOT_YET_RELEASED" || (e.media && !("endDate" in e.media))))
    .map((e) => e.mediaId))];
  try {
    if (ids.length) {
      const fichas = await refrescar(ids, { fondo: true });
      await A.recarga().catch(() => {});
      A.aplicaFichas(fichas, { marca: false });
    }
    localStorage.setItem(clave, String(Date.now()));
  } catch { return; }
  avisosDeEmision();
}

// Episodios nuevos de lo que ves y pendientes que han terminado
function avisosDeEmision() {
  avisaEpisodios(A.propias(), A.yoMismo().id, abreFicha);
  terminados.avisaNuevos(A.propias(), A.yoMismo().id);
}

// ── Sagas ────────────────────────────────────────────────────────────────
// Agrupan las temporadas de un mismo anime. Se calculan al arrancar para lo
// que aún no la tiene (lo recién añadido, o todo la primera vez), y para
// todo en el refresco de 12 h (AniList anuncia temporadas nuevas).
let sagaEnCurso = null, sagaPendiente = false;
async function actualizaSagas(todas = false) {
  if (sagaEnCurso) { sagaPendiente = true; return; }
  const ids = todas ? [...new Set(A.propias().map((e) => e.mediaId).filter(Boolean))] : A.sinSaga();
  if (!ids.length) return;
  sagaEnCurso = (async () => {
    try {
      const s = await sagas(ids, { fondo: true });
      A.ponSagas(new Map(ids.map((id) => [id, marcaSaga(s.get(id))])));
    } catch { /* AniList no responde: se reintenta en el próximo arranque */ }
  })();
  await sagaEnCurso;
  sagaEnCurso = null;
  if (sagaPendiente) { sagaPendiente = false; actualizaSagas(); }
}
let tSaga = null;
const sagaLuego = () => { clearTimeout(tSaga); tSaga = setTimeout(() => actualizaSagas(), 2500); };

// ── Estado del guardado (pie) ────────────────────────────────────────────
function conectaGuardado() {
  const el = $("#estado-guardado"), punto = $("#estado-red");
  let avisado = false;
  A.escuchaCola((estado, detalle) => {
    if (estado === "rechazada") { aviso(`No se pudo guardar ${detalle}`); return; }
    punto.className = "estado-red " + ({ guardado: "ok", guardando: "sinc", pendiente: "sinc", error: "mal", sinred: "mal" }[estado] || "");
    el.textContent = { guardado: "Guardado", guardando: "Guardando…", pendiente: "Guardando…", error: "Sin guardar · reintentando", sinred: "Guardado aquí · sin conexión" }[estado] || "";
    if (estado === "error" && !avisado) { avisado = true; aviso(`No se pudo guardar (${detalle}). Se reintenta solo.`); }
    if (estado === "guardado") avisado = false;
  });
  addEventListener("beforeunload", (ev) => { if (A.pendientes() && !A.sinRed()) { A.vacia(); ev.preventDefault(); ev.returnValue = ""; } });
}

// ── Menú de datos ────────────────────────────────────────────────────────
function conectaMenu() {
  const menu = $("#menu");
  // Donaciones: el enlace sale solo si config.js tiene DONAR
  const donar = typeof config.DONAR === "string" && /^https:\/\//.test(config.DONAR) ? config.DONAR : null;
  const v = $("#pie-version"); if (v) v.textContent = `v${parches.VERSION} β`;
  // 0.9.6: van al apartado #/apoyar (con el mensaje y el objetivo), que lleva al enlace
  for (const a of document.querySelectorAll("[data-donar]")) { a.hidden = !donar; a.href = "#/apoyar"; a.removeAttribute("target"); }
  const btn = $("#btn-menu");
  const abreMenu = (si) => { menu.hidden = !si; btn.setAttribute("aria-expanded", si); };
  abreMenu(false);
  const pintaAnima = () => {
    menu.querySelector('[data-acc="animaciones"] .menu-valor').textContent = ANIMA[animaciones()];
    menu.querySelector('[data-acc="rayas"] .menu-valor').textContent = rayas() ? "Sí" : "No";
  };
  pintaAnima();
  btn.addEventListener("click", (ev) => { ev.stopPropagation(); abreMenu(menu.hidden); });
  document.addEventListener("click", (ev) => { if (!menu.contains(ev.target)) abreMenu(false); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !menu.hidden) { abreMenu(false); btn.focus(); }
  });
  menu.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-acc]");
    if (!b) return;
    const acc = b.dataset.acc;
    // Cambia al momento y el menú sigue abierto: se ve qué ha quedado puesto
    if (acc === "animaciones") {
      const l = Object.keys(ANIMA);
      ponAnimaciones(l[(l.indexOf(animaciones()) + 1) % l.length]);
      return pintaAnima();
    }
    if (acc === "rayas") { ponRayas(!rayas()); return pintaAnima(); }
    abreMenu(false);
    if (acc === "exporta") aviso(`Exportados ${A.exporta()} registros.`);
    if (acc === "importa") $("#fichero").click();
    if (acc === "lista") import("./importar.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir. Recarga la página."));
    if (acc === "cuentas") import("./importar-cuentas.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir. Recarga la página."));
    if (acc === "refresca") refresca(true);
    if (acc === "deshaz") aviso(A.deshaz() ? "Último cambio deshecho." : "No hay nada que deshacer.");
    if (acc === "privacidad") {
      location.hash = "#/perfil/editar-privacidad";
    }
    if (acc === "editar") location.hash = "#/perfil/editar";
    if (acc === "tutorial") tutorial.arranca();
    if (acc === "listas") location.hash = "#/listas";
    if (acc === "novedades") location.hash = "#/novedades";
    if (acc === "ayuda") location.hash = "#/ayuda";
    if (acc === "admin") location.hash = "#/admin";
    if (acc === "zona") location.hash = "#/zona";
    if (acc === "sal") { await A.vacia(); await A.olvida(); await sal(); location.hash = ""; location.reload(); }
    if (acc === "borra-cuenta") borraCuenta();
  });
  $("#fichero").addEventListener("change", async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    // Una lista de texto (.txt) va al importador que busca en AniList
    const texto = await f.text().catch(() => "");
    const importar = await import("./importar.js");
    if (!importar.pareceJson(f.name, texto)) return importar.abre(texto, `Leído de ${f.name}.`);
    try {
      const r = await A.importa(f), op = A.operacion();
      aviso(`Importados ${r.n} registros${r.saltadas ? ` (${r.saltadas} ya los tenías)` : ""}.`, r.n ? { accion: "Deshacer", alPulsar: () => A.deshaz(op) } : {});
      if (r.n) { location.hash = "#/archivo"; refresca(true); }
    } catch (err) { aviso("No se pudo importar: " + err.message); }
  });
}

async function borraCuenta() {
  const yo = A.yoMismo();
  const escrito = prompt(`Esto borra tu perfil y TODO tu archivo (${A.propias().length} registros) para siempre. Exporta antes si quieres conservarlo.\n\nEscribe tu alias (${yo.alias}) para confirmar:`);
  if (escrito == null) return;
  if (escrito.trim().toLowerCase() !== yo.alias) { aviso("El alias no coincide; no se ha borrado nada."); return; }
  // Las fotos primero: los ficheros de Storage no se van solos con el perfil (0.9.3)
  try { await borraTodasFotos(yo.id).catch(() => {}); await borraPerfil(yo.id); await A.olvida(); await sal(); location.hash = ""; location.reload(); }
  catch (err) { aviso("No se pudo borrar: " + err.message); }
}

// ── Teclado ──────────────────────────────────────────────────────────────
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let konami = 0;
function conectaTeclado() {
  document.addEventListener("keydown", (ev) => {
    konami = ev.key === KONAMI[konami] ? konami + 1 : (ev.key === KONAMI[0] ? 1 : 0);
    if (konami === KONAMI.length) { konami = 0; berserk(); }
    // En la zona +18 no hay atajos: el buscador y las pestañas de KIROKU no se ven
    if (document.documentElement.hasAttribute("data-zona")) return;
    const escribiendo = ev.target.closest?.("input, textarea, select, [contenteditable]");
    // Cualquier diálogo (también el de importar) o el tutorial se queda con el teclado
    const enDialogo = document.querySelector("dialog[open], .tuto");
    if ((ev.key === "k" && (ev.ctrlKey || ev.metaKey)) || (ev.key === "/" && !escribiendo)) {
      if (document.querySelector(".tuto, dialog[open]:not(#ficha):not(#paleta)")) return;
      ev.preventDefault();
      if (!$("#paleta").open) paleta.abre();
      return;
    }
    if (escribiendo || enDialogo || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const claves = A.esPropio() ? Object.keys(VISTAS) : VISTAS_AJENAS;
    const i = +ev.key;
    if (i >= 1 && i <= claves.length) location.hash = ruta(claves[i - 1]);
    if (ev.key === "Enter" || ev.key === " ") {
      const c = ev.target.closest?.("[data-uid].carta, [data-uid].fila");
      if (c) { ev.preventDefault(); abreFicha(c.dataset.uid); }
      // Lo demás que hace de botón sin serlo (las cartas de Temporada)
      else if (ev.target.matches?.("[data-abre][role=button]")) { ev.preventDefault(); ev.target.click(); }
    }
  });
  // Gente (0.9.9): se empieza a leer al pasar el ratón o poner el dedo en su
  // pestaña, unos cientos de ms antes del clic
  const precargaGente = (ev) => { if (ev.target.closest?.('a[href="#/operadores"]')) VISTAS.operadores.carga().then((m) => m.precarga?.()).catch(() => {}); };
  $("#nav").addEventListener("pointerover", precargaGente, { passive: true });
  $("#nav").addEventListener("pointerdown", precargaGente, { passive: true });
  $("#nav").addEventListener("focusin", precargaGente);
  $("#vista").addEventListener("click", (ev) => {
    const c = ev.target.closest("#coleccion [data-uid]");
    if (c) abreFicha(c.dataset.uid);
  });
}

function berserk() {
  document.body.classList.add("berserk");
  tarjetaTitulo({ jp: "暴走", linea1: "MODO BERSERK", linea2: "El operador ha perdido el control", clase: "rojo" });
  setTimeout(() => document.body.classList.remove("berserk"), 7000);
}

// ── Secuencia de arranque ────────────────────────────────────────────────
// Solo la primera vez en cada sesión del navegador, y se salta con un clic o una tecla.
async function arranque() {
  let visto = false;
  try { visto = sessionStorage.getItem("kiroku:arrancado") === "1"; sessionStorage.setItem("kiroku:arrancado", "1"); } catch {}
  const capa = $("#arranque");
  if (visto || reducido()) { capa.remove(); return; }
  capa.hidden = false;
  const yo = A.yoMismo(), n = A.propias().length;
  const lineas = [
    [`KIROKU OS v${parches.VERSION} β — 記録システム起動`, ""],
    [`> Operador identificado`, "@" + yo.alias],
    [`> Registros en tu archivo`, String(n)],
    ["> Enlace con AniList · graphql.anilist.co", "OK"],
    [`> Sincronía del operador`, `${(80 + (n % 19)).toFixed(1)}%`],
    ["> Acceso concedido", "承認"],
  ];
  const caja = capa.querySelector(".ar-lineas");
  let cancelado = false;
  const salta = () => { cancelado = true; capa.classList.add("fuera"); setTimeout(() => capa.remove(), 400); };
  capa.addEventListener("click", salta);
  addEventListener("keydown", salta, { once: true });
  for (const [t, ok] of lineas) {
    if (cancelado) return;
    const p = document.createElement("p");
    p.innerHTML = `<span>${esc(t)}</span><b>${esc(ok)}</b>`;
    caja.append(p);
    await new Promise((r) => setTimeout(r, 210));
  }
  await new Promise((r) => setTimeout(r, 450));
  if (!cancelado) salta();
}

// La copia de la web para abrir sin conexión (sw.js). En la página de pruebas
// no: el service worker mandaría sobre toda la dirección local.
async function copiaDeLaWeb() {
  if (!("serviceWorker" in navigator) || location.pathname.startsWith("/_prueba/")) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
    const r = await navigator.serviceWorker.ready;
    if (navigator.onLine !== false) r.active?.postMessage("actualiza");
  } catch { /* sin copia: la web va igual con conexión */ }
}

// ── Inicio ───────────────────────────────────────────────────────────────
// Si no se puede hablar con la base de datos y en este navegador hay sesión y
// copia de tu archivo, se abre con ella. `undefined` = no se ha podido.
async function deLaCopia() {
  const id = sesionGuardada();
  if (!id || copia.ultimo() !== id) return undefined;
  const t = await A.cargaCopia(id).catch(() => null);
  return t ?? undefined;
}
const PLAZO_MS = 9000;   // con cobertura mala: lo que se espera antes de tirar de la copia
const conPlazo = (p) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error("sin respuesta")), PLAZO_MS))]);

function pintaSinRed(t) {
  let el = $("#sin-red");
  if (t === undefined) return el?.remove();
  if (!el) { el = document.createElement("div"); el.id = "sin-red"; el.className = "sin-red"; el.setAttribute("role", "status"); $("#vista").before(el); }
  el.innerHTML = `<i>断</i><span><b>Sin conexión.</b> Tu archivo como estaba el ${esc(new Date(t).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}. Lo que cambies se guarda aquí y se envía al volver.</span>`;
}
// Qué ha pasado con los cambios que quedaron sin enviar
function dePendientes({ aplicados: n, descartados: d }, antes = "") {
  const t = [antes, n ? `${n} ${n === 1 ? "cambio que estaba" : "cambios que estaban"} sin enviar, enviado${n === 1 ? "" : "s"}.` : "", d ? `${d} ${d === 1 ? "se descarta" : "se descartan"}: lo cambiaste después en otro dispositivo.` : ""].filter(Boolean).join(" ");
  if (t) aviso(t);
}
// Abierto desde la copia: en cuanto se puede, se lee lo de verdad y se envía lo pendiente
let reconectando = false;
async function reconecta() {
  if (!A.sinRed() || reconectando || navigator.onLine === false) return;
  reconectando = true;
  try {
    const s = await sesion();
    if (!s) { location.reload(); return; }
    const yo = await miPerfil(s.user.id);
    if (!yo) { location.reload(); return; }
    const r = await A.reconecta(yo, A.lee(s.user.id));
    pintaSinRed();
    dePendientes(r, "Conexión recuperada.");
    refresca(); recos.lee(); misiones.arranca(); vigila();
  } catch { /* se reintenta */ } finally { reconectando = false; }
}

async function inicio() {
  desplegable.arranca();
  invitar.capturaEnlace();
  if (!configurado) return pantallaSinConfig();
  // Perfil por enlace público: no hace falta sesión
  const pub = /^#\/p\/([a-z0-9_]{3,20})(?:\/([0-9a-f-]{36}))?$/i.exec(location.hash);
  if (pub) {
    addEventListener("hashchange", () => location.reload());
    try { await (await import("./vistas/publico.js")).abre(pub[1].toLowerCase(), pub[2]); } catch (err) { pantallaError(err.message); }
    return;
  }
  let s, yo, lectura, nuevo = false, deCopia;
  try {
    if (navigator.onLine === false) throw new Error("sin respuesta");
    const vuelta = new URLSearchParams(location.search), conCodigo = vuelta.has("code");
    // Con sesión y copia en este navegador, la espera tiene un límite
    const p = (x) => !conCodigo && sesionGuardada() && copia.ultimo() ? conPlazo(x) : x;
    s = await p(sesion());
    // El error de la vuelta de Discord se enseña una vez y se quita de la
    // dirección: si no, seguía saliendo al recargar (y al compartir el enlace)
    const error = vuelta.get("error_description");
    if (vuelta.has("error")) history.replaceState(null, "", location.pathname + (/error=/.test(location.hash) ? "" : location.hash));
    if (!s) return pantallaEntrada(error ? explicaError(vuelta.get("error_code"), error) : conCodigo ? explicaError("sin_verificador") : null);
    lectura = A.lee(s.user.id);
    yo = await p(miPerfil(s.user.id));
    if (yo) { await p(lectura); dePendientes(await A.carga(yo, lectura)); }
  } catch (err) {
    if (!esDeRed(err) && navigator.onLine !== false) return pantallaError(err.message);
    deCopia = await deLaCopia();
    if (deCopia === undefined) return pantallaError(navigator.onLine === false ? "No hay conexión a internet, y en este navegador aún no hay una copia de tu archivo." : err.message);
    yo = A.yoMismo();
  }
  if (!yo) {
    yo = await pantallaRegistro(s.user); nuevo = true;
    try { await A.carga(yo); } catch (err) { return pantallaError(err.message); }
  }
  quitaCapa();
  document.body.classList.remove("sin-sesion");

  ficha.conectaPaleta((o) => paleta.abre(o));
  activaHolo();
  conectaMenu();
  conectaTeclado();
  conectaGuardado();
  $("#btn-busca").addEventListener("click", () => paleta.abre());
  addEventListener("hashchange", desdeHash);
  alCambiarSesion((ev) => { if (ev === "SIGNED_OUT") location.reload(); });
  // (0.9.9) Ya no se avisa de que la hora del dispositivo va desfasada (Eric,
  // 12-12): KIROKU lo corrige solo (conReintento y alDesfase en nube.js) y el
  // aviso confundía. Si la sesión caduca por eso, el error ya lo explica.

  // Desde la ficha se repinta la vista de detrás (sin la animación de entrada).
  // Con la ficha abierta no se ve, así que se junta todo en un repintado al
  // parar o al cerrarla: pulsar ＋ episodio repintaba el archivo entero cada vez.
  let luego = null;
  const repinta = (conLogros) => { pinta(); if (conLogros) { vigila(); if (A.sinSaga().length) sagaLuego(); } };
  let debeLogros = false;
  const ponte = () => { if (luego == null) return; clearTimeout(luego); luego = null; const l = debeLogros; debeLogros = false; repinta(l); };
  $("#ficha").addEventListener("close", ponte);
  A.escucha((motivo) => {
    const conLogros = motivo !== "fichas";
    if ($("#ficha").open && (motivo === "cambio" || motivo === "fichas")) {
      debeLogros ||= conLogros;
      clearTimeout(luego);
      luego = setTimeout(ponte, 350);
      return;
    }
    clearTimeout(luego); luego = null;
    const l = conLogros || debeLogros; debeLogros = false;
    repinta(l);
  });

  // Al volver a la pestaña tras un rato, trae lo hecho en otro dispositivo
  let oculto = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") oculto = Date.now();
    else if (oculto && Date.now() - oculto > 60000) A.recarga().catch(() => {});
  });

  // Puede llegar antes del primer pintado (p. ej. al abrir el archivo de otro, que tarda más)
  recos.escucha(() => { if (mias) { pintaBuzon(); pintaTeletipo(); } });
  cambios.escucha(() => { if (mias) pintaBuzon(); });
  recos.alLeer(cambios.lee);
  // 0.9.4: solicitudes de amistad, avisos del admin y, al admin, los reportes
  amigos.escucha(() => { if (mias) pintaBuzon(); });
  social.escucha(() => { if (mias) pintaNovedades(); });
  recos.alLeer(amigos.lee);
  recos.alLeer(() => social.leeAdmin().catch(() => {}));
  recos.alLeer(() => social.avisosDelAdmin());
  // 0.9.8: ¿tiene la zona +18? (el punto del menú ⋮ sale solo entonces)
  zona.alCambiar(() => { if (mias) pintaNovedades(); });
  recos.alLeer(() => zona.lee(A.yoMismo()?.id).catch(() => {}));
  recos.arranca();
  // De vuelta de enlazar una cuenta (Editar perfil → Cuenta)
  try {
    const enl = sessionStorage.getItem("kiroku:enlazando");
    if (enl) { sessionStorage.removeItem("kiroku:enlazando"); history.replaceState(null, "", location.pathname + "#/perfil/editar-cuenta"); }
  } catch {}

  if (deCopia !== undefined) {
    pintaSinRed(deCopia);
    addEventListener("online", reconecta);
    setInterval(reconecta, 20000);
  }

  await desdeHash();
  nivelPrevio = mias.op.nivel;
  vigila();
  if (nuevo) {
    tarjetaTitulo({ jp: "登録", linea1: "EXPEDIENTE CREADO", linea2: `@${yo.alias} · acceso concedido` });
    try { sessionStorage.setItem("kiroku:arrancado", "1"); } catch {}
    $("#arranque")?.remove();
    // Las normas (sin spoilers) y luego el tutorial, cuando se haya ido la
    // tarjeta de bienvenida
    setTimeout(() => social.normas().then(social.avisoRanking).then(() => { if (!tutorial.visto()) tutorial.arranca(); }), 2600);
  } else {
    arranque();
    // Las normas, una vez por cuenta (también a quien ya la tenía: 0.9.4)
    // y el aviso de honestidad del ranking (0.9.9), también una vez por cuenta
    setTimeout(() => social.normas().then(social.avisoRanking), 2200);
  }
  setTimeout(preguntaAnimaciones, 4000);
  refresca();
  setTimeout(() => actualizaSagas(), 3000);
  avisosDeEmision();
  (window.requestIdleCallback || setTimeout)(() => misiones.arranca(), { timeout: 2500 });
  uso.arranca(parches.VERSION);
  adviento.ambiente();   // 0.9.10: nieve y gorro durante la Navidad
  const recargada = version.arranca();
  // 0.9.6: invitaciones (cobra lo cumplido y apunta el enlace con el que entraste)
  setTimeout(() => invitar.arranca().catch(() => {}), nuevo ? 3500 : 2500);
  // Parche nuevo desde la última vez: un aviso con enlace a las notas. A una
  // cuenta recién creada no le hace falta: todo es nuevo para ella.
  if (nuevo) { parches.marcaVisto(); pintaNovedades(); }
  else if (parches.hayNuevo() && vista !== "novedades") {
    setTimeout(() => aviso(`KIROKU se ha actualizado: ${parches.ultimo().titulo}.`, { accion: "Ver novedades", alPulsar: () => { location.hash = "#/novedades"; } }), 1800);
  }
  // Recarga sola con una versión nueva al volver a la pestaña (13-12)
  else if (recargada) setTimeout(version.avisaRecargada, 1500);
  setTimeout(cargaAparte, 1200);
  setTimeout(copiaDeLaWeb, 6000);
  setTimeout(refrescaEmision, 5000);
  setInterval(refrescaEmision, 30 * 60 * 1000);
  setInterval(() => { if (!mias || document.visibilityState === "hidden") return; pintaTeletipo(); if (exclamaciones() !== exclamaPintada) pintaNav(); avisaEpisodios(A.propias(), A.yoMismo().id, abreFicha); }, 60000);
}

inicio();
