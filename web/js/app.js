// Arranque y orquestación: sesión (login → registro → archivo), navegación
// por pestañas (#/archivo, #/perfil… y #/@alias para visitar a otro operador),
// cabecera con el nivel, teletipo, atajos, refresco de AniList, estado del
// guardado y menú de datos.
import * as Hitos from "./hitos.js";
import { $, esc, aviso, tarjetaTitulo, activaHolo, reducido, cuentaAtras, ANIMA, animaciones, ponAnimaciones, preguntaAnimaciones, rayas, ponRayas, textoGrande, ponTextoGrande, legible, queFallo } from "./ui.js";
import * as A from "./almacen.js";
import { calcula, titulosPorEstado, RETIRADOS } from "./stats.js";
import { refrescar, sagas, marcaSaga } from "./anilist.js";
import { configurado, sesion, miPerfil, sal, alCambiarSesion, borraCuenta as borraCuentaNube, borraTodasFotos, sesionGuardada, esDeRed, guardaLogros, hayBloqueos } from "./nube.js";
import { pantallaEntrada, pantallaRegistro, pantallaSinConfig, pantallaError, quitaCapa, explicaError } from "./acceso.js";
import * as ficha from "./ficha.js";
import * as paleta from "./paleta.js";
import * as hoy from "./vistas/hoy.js";
import * as archivo from "./vistas/archivo.js";
import * as parches from "./novedad.js";
import * as copia from "./copia.js";
import * as misiones from "./misiones.js";
import * as despertar from "./despertar.js";
import * as siguiente from "./siguiente.js";
import * as cambios from "./cambios.js";
import { claseMarco, insignia, insigniaNavidad, insigniaAnios, aniosDe, insigniaFundador, esFundador } from "./cosmeticos.js";
import { recuerdoPendiente, calendarioPendiente } from "./gacha.js";
import * as adviento from "./adviento.js";
import * as instalar from "./instalar.js";
import * as recos from "./recos.js";
import * as amigos from "./amigos.js";
import * as mensajes from "./mensajes.js";
import * as social from "./social.js";
import * as invitar from "./invitar.js";
import * as tutorial from "./tutorial.js";
import * as terminados from "./terminados.js";
import { avisaEpisodios } from "./episodios.js";
import * as desplegable from "./desplegable.js";
import * as uso from "./uso.js";
import * as fallos from "./fallos.js";
import * as version from "./version.js";
import * as zona from "./zona.js";
import * as preferencias from "./preferencias.js";
import { enVisita, saleDeVisita, monta as montaVisita } from "./visita.js";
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
  // Desde la 0.9.9, Explorar (la temporada es un filtro rápido dentro); la ruta sigue siendo #/temporada
  temporada:  { n: "04", ic: "探", nombre: "Explorar", jp: "探索", carga: () => import("./vistas/temporada.js") },
  gacha:      { n: "05", ic: "運", nombre: "Gacha",      jp: "ガチャ", carga: () => import("./vistas/gacha.js") },
  // «Gente» en el PC y en el móvil (auditoría C1, 3-12: era Operadores en uno y Gente en el otro)
  operadores: { n: "06", ic: "友", nombre: "Gente", jp: "仲間", carga: () => import("./vistas/operadores.js") },
};
// 22-12 (Eric: iconos en las pestañas): en el móvil, un dibujo de línea; el
// kanji, solo en la encendida
const ICONOS = {
  hoy: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  archivo: '<rect x="3.5" y="3.5" width="7" height="9"/><rect x="13.5" y="3.5" width="7" height="9"/><rect x="3.5" y="15.5" width="7" height="5"/><rect x="13.5" y="15.5" width="7" height="5"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  temporada: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  gacha: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7z"/>',
  operadores: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.6c2.6.3 4.3 2.1 5 5.4"/>',
};
// Vistas que no van en la barra de pestañas (se abren desde la cabecera)
const OCULTAS = {
  // 22-12 (Eric: seis pestañas, no siete): el Ranking es una vista más del
  // Archivo (▦ ☰ 格); la ruta sigue siendo #/tier y en la barra se enciende Archivo
  tier: { n: "04", ic: "格", nombre: "Ranking", jp: "格付け", carga: () => import("./vistas/tier.js") },
  comparar: { ic: "比", n: "⇄", nombre: "Comparar", jp: "比較", carga: () => import("./vistas/comparar.js") },
  listas: { nombre: "Listas", jp: "名簿", carga: () => import("./vistas/listas.js") },
  buzon: { nombre: "Buzón", jp: "受信箱", carga: () => import("./vistas/buzon.js") },
  novedades: { nombre: "Novedades", jp: "更新", carga: () => import("./vistas/parches.js") },
  // 1.0 (J): las noticias de anime (las junta el Worker)
  noticias: { nombre: "Noticias", jp: "報道", carga: () => import("./vistas/noticias.js") },
  ayuda: { nombre: "Preguntas frecuentes", jp: "質問", carga: () => import("./vistas/ayuda.js") },
  apoyar: { nombre: "Apoya KIROKU", jp: "応援", carga: () => import("./vistas/apoyar.js") },
  // Solo para el admin (la base de datos lo impone: a los demás no les da nada)
  admin: { nombre: "Admin", jp: "管理", carga: () => import("./vistas/admin.js") },
  // 0.9.8: la zona +18, solo para quien la tenga (se entra por el menú ⋮)
  zona: { nombre: "Zona +18", jp: "艶", carga: () => import("./vistas/zona.js") },
  // 25-12: una dirección que no existe (antes salía Hoy, sin decir nada)
  nada: { nombre: "No encontrado", jp: "無", mod: { pinta: pintaNada } },
};
const vistaDe = (k) => Object.hasOwn(VISTAS, k) ? VISTAS[k] : Object.hasOwn(OCULTAS, k) ? OCULTAS[k] : null;
// La descripción de cada página (la enseñan los buscadores y al guardar el enlace)
const DESCRIPCION = {
  hoy: "Lo que estás viendo, los episodios que salen esta semana y lo que te toca.", archivo: "Todo el anime y manga que has visto, con tus notas, por estado, año o saga.",
  perfil: "Tu escaparate, tus estadísticas y tus logros.", temporada: "Busca anime y manga por temporada, género o estudio, y mezcla tus favoritos.",
  gacha: "Invoca cartas de anime y manga con los tickets que ganas al ver.", operadores: "Tus amigos y lo que han visto.",
  tier: "Tus títulos ordenados por nota, de EX para abajo.", comparar: "Lo que tenéis en común y en qué no os ponéis de acuerdo.", listas: "Tus listas de anime y manga, para ti o para compartir.",
  buzon: "Mensajes, recomendaciones, intercambios y amistades.", novedades: "Lo que cambia en cada versión de KIROKU.", noticias: "Titulares de anime y manga, con lo que sigues destacado.",
  ayuda: "Cómo funciona KIROKU: notas, sagas, Gacha, amigos y privacidad.", apoyar: "Ayuda a pagar lo que cuesta mantener KIROKU.",
};
const DESC_BASE = document.querySelector('meta[name="description"]')?.content || "";
// Lo que se puede mirar del archivo de otro
const VISTAS_AJENAS = ["archivo", "perfil", "gacha", "comparar"];
// Y sin pestaña, desde su perfil (y el Ranking, desde su Archivo)
const AJENAS_OCULTAS = ["listas", "tier"];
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
// Con algo del día sin recoger (Recuerdo, calendario o adviento), la pestaña del Gacha
// lleva una exclamación, si se ha podido leer.
let exclamaPintada = null;
function exclama() {
  const c = A.coleccionPropia();
  if (!c.listo) return "";
  return recuerdoPendiente(c.gacha) || calendarioPendiente(c.gacha) || adviento.pendiente(c.gacha) ? "Tienes algo que recoger hoy" : "";
}

// 1.0 (K, Eric 17-12): antes, al entrar la primera vez salían las normas, el aviso
// del ranking y el tutorial seguidos, antes de ver nada. Ahora, cada uno cuando
// toca: las normas (sin spoilers), al apuntar tu primer título, que es cuando ya
// puedes comentar. Una vez por cuenta, como antes. Las cuentas que ya los tenían
// pendientes los ven al entrar, si ya les toca.
let tAvisos = null, avisando = false;
// 1.0 (V): true si ha salido la presentación de la 1.0 (entonces sobra el aviso de
// novedades). Una vez por carga; nunca en la visita ni con una cuenta recién creada.
let cuentaNueva = false;
const presentacion = () => enVisita() || cuentaNueva ? Promise.resolve(false)
  : import("./presentacion.js").then((m) => m.siToca()).catch(() => false);
async function avisosEnSuMomento() {
  if (avisando || !A.esPropio() || document.querySelector(".tuto")) return;
  avisando = true;
  try {
    // 22-12 (Eric): como mucho una ventana por entrada; lo demás espera a la
    // siguiente (cada una se apunta como vista solo cuando sale)
    let salio = false;
    // 1.0 (V y M): la presentación de la 1.0 con el regalo de la beta, antes que nada
    if (await presentacion()) { pintaNovedades(); salio = true; }
    if (!salio && A.propias().length && !social.normasVistas()) { await social.normas(); salio = true; }
    // 1.0 (AC): el aniversario de la cuenta. 25-12: sin la ventana de la votación (está
    // en Gente) ni el aviso del ranking de la semana (oculto: SEMANA en operadores.js)
    if (!salio && social.normasVistas()) await import("./aniversario.js").then((m) => m.celebraSiToca()).catch(() => false);
  } finally { avisando = false; }
}

function pintaNav() {
  const ajeno = !A.esPropio(), ex = exclama(), s = A.sujetoActual();
  exclamaPintada = ex;
  // Tu menú, también cuando miras lo de otro (Eric, 25-12): entonces, «Gente» encendida
  $("#nav").innerHTML = Object.entries(VISTAS).map(([k, v]) => {
    const on = ajeno ? k === "operadores" : k === vista || (k === "archivo" && vista === "tier");
    return `<a href="#/${k}" class="pestana ${on ? "on" : ""}" ${on ? `aria-current="${ajeno ? "true" : "page"}"` : ""}>
        <span class="pe-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONOS[k]}</svg></span><span class="pe-t">${v.nombre}</span>${k === "gacha" && ex ? `<span class="exclama" title="${ex}"><span aria-hidden="true">!</span><span class="solo-lector">${ex}</span></span>` : ""}</a>`; }).join("");
  // De quién es lo que miras, sus cuatro pestañas y la única salida. En el móvil, al
  // bajar se quedan las pestañas y la ✕ (1.0, AK-4: costaba ver cómo salir)
  $("#visita-franja").innerHTML = !ajeno ? "" : `<div class="visita">
    <p class="visita-q">${s.avatar_url ? `<img src="${esc(s.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<small>Estás viendo a</small> <b>${esc(s.nombre)}</b> <em>@${esc(s.alias)}</em></p>
    ${A.sujetoBloqueado() ? "" : `<nav class="visita-pest" aria-label="Lo de ${esc(s.nombre)}">${VISTAS_AJENAS.map((k) => {
      const on = k === vista || (k === "archivo" && vista === "tier") || (k === "perfil" && vista === "listas");
      return `<a href="${ruta(k)}" class="${on ? "on" : ""}" ${on ? 'aria-current="page"' : ""}>${k === "gacha" ? "Cartas" : vistaDe(k).nombre}</a>`; }).join("")}</nav>`}
    <a class="visita-sal" href="#/operadores" aria-label="Salir de lo de ${esc(s.nombre)}" title="Volver a lo tuyo">✕</a></div>`;
  document.body.classList.toggle("visitando", ajeno);
}

function pintaCabecera() {
  const op = mias.op, yo = A.yoMismo();
  $("#op").innerHTML = `
    <a class="op-enlace" href="#/perfil" title="Tu perfil">
    <div class="op-nv ${claseMarco(yo)}">${yo.avatar_url ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<small>NV</small><b>${op.nivel}</b></div>
    <div class="op-d"><span class="op-nombre">${esc(yo.nombre)}${insignia(A.coleccionPropia().cartas.some((c) => c.eclipse))}${insigniaNavidad(adviento.insignia(A.coleccionPropia().gacha))}${insigniaFundador(esFundador(yo.creado))}${insigniaAnios(aniosDe(yo.creado))}</span><span class="op-rango">${esc(op.rango.nombre)} <i>${op.rango.jp}</i></span>
      <div class="op-xp" title="${op.xp.toLocaleString("es-ES")} / ${op.hasta.toLocaleString("es-ES")} XP">${Array.from({ length: 20 }, (_, i) => `<i class="${i < Math.round(op.k * 20) ? "on" : ""}"></i>`).join("")}</div></div>
    <span class="op-pct" aria-hidden="true">${Math.floor(op.k * 100)}<small>%</small></span></a>`;
}

// Icono del buzón con el número de recomendaciones sin resolver
function pintaBuzon() {
  // 22-12 (Eric: «junta el mensaje y buzón»): un solo botón y un solo número; con
  // mensajes sin leer, abre Mensajes (la primera pestaña del Buzón)
  const nm = mensajes.cuenta(), n = recos.cuenta() + cambios.cuenta() + amigos.cuenta() + nm, b = $("#btn-buzon");
  b.querySelector(".buzon-n").textContent = n > 99 ? "99+" : String(n);
  b.classList.toggle("con", n > 0);
  b.classList.toggle("on", vista === "buzon");
  b.setAttribute("href", nm ? "#/buzon/mensajes" : "#/buzon");
  b.setAttribute("aria-label", n ? `Buzón: ${n} por mirar${nm ? ` (${nm} mensaje${nm === 1 ? "" : "s"})` : ""}` : "Buzón");
}

// Marca de parche sin ver en el botón ⋮ y en "Novedades" del menú. Se pinta
// después de la vista: abrir Novedades acaba de marcarlo como visto.
function pintaNovedades() {
  queueMicrotask(() => {
    const nuevo = parches.hayNuevo(), rep = social.reportesSinMirar() + social.fallosNuevos();
    $("#btn-menu").classList.toggle("con-nuevo", nuevo || rep > 0);
    const b = document.querySelector("#menu .menu-nuevo");
    if (b) b.hidden = !nuevo;
    // El admin: «Admin» en el menú, con los comentarios reportados sin mirar
    const zn = document.querySelector('#menu [data-acc="zona"]');
    if (zn) zn.hidden = !zona.tengo();
    // 1.0 (H): en el perfil de otro, «Bloquear a @alias»
    const bq = document.querySelector('#menu [data-acc="bloquea"]');
    if (bq) { const s = A.sujetoActual(); bq.hidden = A.esPropio() || !s || !hayBloqueos(); if (s) bq.querySelector(".menu-quien").textContent = `@${s.alias}`; }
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
    `PENDIENTES ▸ ${titulosPorEstado(lista).pendiente || 0}`,
    recos.cuenta() ? `BUZÓN 受信箱 ▸ ${recos.cuenta()} recomendaci${recos.cuenta() === 1 ? "ón" : "ones"} sin resolver` : null,
    diez ? `ÚLTIMA OBRA MAESTRA ▸ ${esc(diez.titulo)}` : null,
    top ? `GÉNERO DOMINANTE ▸ ${esc(top[0]).toUpperCase()} ×${top[1]}` : null,
    `TU RANGO ▸ ${esc(s.op.rango.nombre).toUpperCase()} ${s.op.rango.jp}`,
    `TU CUENTA ▸ @${esc(A.yoMismo().alias)}`,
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
  document.querySelector('meta[name="description"]')?.setAttribute("content", DESCRIPCION[vista] || DESC_BASE);
  const foco = anima ? null : guardaFoco();
  Hitos.empieza(A.yoMismo().id);
  mias = calcula(A.propias(), { aciertos: A.aciertosPropios(), coleccion: col(A.coleccionPropia()), logros: A.logrosPropios(), hitos: Hitos.de() });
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
  // 22-12: las que casi nadie abre, solo al abrirlas (eran 200 KB en cada visita).
  // Sin conexión salen de la copia igualmente
  const { admin, zona: _z, novedades, ayuda, apoyar, listas, noticias, ...deDiario } = OCULTAS;
  const cola = [...Object.values({ ...VISTAS, ...deDiario }).filter((v) => v.carga && !v.mod).map((v) => () => v.carga().then((m) => { v.mod = m; })), ...APARTE];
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

// Una dirección o un alias que no existen; `perdida.error`, si lo que ha fallado es la red
let perdida = {};
function pintaNada(raiz) {
  const { alias, error } = perdida;
  raiz.innerHTML = `<div class="vacio perdido"><div class="vacio-jp" aria-hidden="true">${error ? "断" : "無"}</div>
    <h1>${error ? "No se pudo abrir" : "No encontrado"}</h1>
    <p>${error ? `El archivo de @${esc(alias)}: ${esc(error)}.` : alias ? `No hay nadie con el alias @${esc(alias)}.` : "Esta página no existe o ha cambiado de sitio."}</p>
    <div class="vacio-acc">${error ? `<button class="btn primario" data-otra-vez>Reintentar</button>` : ""}<a class="btn ${error ? "" : "primario"}" href="#/hoy">Ir a Hoy</a>${alias && !error ? `<a class="btn" href="#/operadores">Ver a la gente</a>` : ""}</div></div>`;
  raiz.querySelector("[data-otra-vez]")?.addEventListener("click", desdeHash);
}

// Perfil privado de otro operador que no te ha dado acceso
function pintaBloqueado(raiz) {
  const s = A.sujetoActual();
  // 0.9.4: solo amigos (con el botón para pedir amistad) o nadie
  const texto = s.ve_archivo === "nadie" ? `<p>Este archivo es <b>solo suyo</b>.</p><p class="tenue">@${esc(s.alias)} no se lo enseña a nadie, ni a sus amigos.</p>`
    : amigos.hayAmigos() ? `<p>Este archivo es <b>solo para sus amigos</b>.</p><p class="tenue">${amigos.relacion(s.id) === "enviada" ? "Ya le has pedido amistad: cuando la acepte, lo verás." : `Pídele amistad: cuando la acepte, verás su archivo.`}</p><div class="fi-acc bloqueo-acc">${amigos.boton(s)}</div>`
    : `<p>Este archivo es <b>privado</b>.</p><p class="tenue">Solo puede verlo la gente que @${esc(s.alias)} añada a su lista. Pídele que te dé acceso desde su perfil.</p>`;
  raiz.innerHTML = `<div class="vacio bloqueo">
    <div class="bloqueo-av">${s.avatar_url ? `<img src="${esc(s.avatar_url)}" alt="" referrerpolicy="no-referrer">` : ""}<span>非公開</span></div>
    <h2>${esc(s.nombre)} <small>@${esc(s.alias)}</small></h2>
    ${texto}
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
  // (los retirados que aún no se han podido guardar, hasta que se guarden: rescata)
  for (const l of RETIRADOS) if (antes?.includes(l.id) && !ahora.includes(l.id)) ahora.push(l.id);
  // Varios de golpe (p. ej. al llegar logros nuevos con una actualización): un solo aviso
  const nuevos = antes ? s.logros.filter((l) => l.hecho && !l.retirado && !antes.includes(l.id)) : [];
  rescata(antes);
  if (nuevos.length > 2) aviso(`${nuevos.length} logros desbloqueados: ${nuevos.slice(0, 3).map((l) => l.nombre).join(", ")}${nuevos.length > 3 ? ` y ${nuevos.length - 3} más` : ""}`, { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/perfil"; } });
  else for (const l of nuevos) aviso(`Logro desbloqueado: ${l.jp} ${l.nombre}`, { tipo: "logro" });
  try { localStorage.setItem(clave, JSON.stringify(ahora)); } catch {}
  guardaLuego();
  misiones.revisa();
  despertar.revisa();
  siguiente.revisa();   // 22-12: «¿La siguiente?» al terminar algo con continuación
}

// Un logro retirado que ya te salía como conseguido y no llegó a guardarse (se
// guardan a los 25 segundos): se guarda ahora, o se perdería
let rescatados = false;
function rescata(antes) {
  const ya = A.logrosPropios();
  if (rescatados || !ya || A.sinRed()) return;
  rescatados = true;
  const ids = RETIRADOS.map((l) => l.id).filter((id) => antes?.includes(id) && !ya.has(id));
  if (ids.length) guardaLogros(ids).then(() => { A.ponLogros(ids); nivelPrevio = null; dispatchEvent(new Event("kiroku:hitos")); }).catch(() => { rescatados = false; });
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
// 22-12: Explorar recuerda dónde estabas al volver de otra pestaña (antes, arriba del
// todo y había que bajar otra vez las tandas). Solo Explorar: en las demás, arriba.
const RECUERDA = new Set(["temporada"]);
const ARCHIVO = new Set(["archivo", "tier"]);
const posiciones = new Map();
let rutaAntes = null, vistaAntes = null, duenoAntes = null;
function vuelveA(y) {
  // Lo de Explorar llega en un momento (de la caché): se espera a que haya sitio
  const t0 = performance.now();
  const prueba = () => {
    if (document.documentElement.scrollHeight - innerHeight >= y - 4 || performance.now() - t0 > 1500) { scrollTo({ top: y, behavior: "auto" }); return; }
    requestAnimationFrame(prueba);
  };
  prueba();
}
async function desdeHash() {
  const mio = ++turno;
  paleta.cierra();
  // Salir del Archivo (o pasar al de otro) quita sus filtros
  const saleDe = () => { if (ARCHIVO.has(vistaAntes) && (!ARCHIVO.has(vista) || A.sujetoActual()?.alias !== duenoAntes)) archivo.reinicia(); duenoAntes = A.sujetoActual()?.alias; };
  if (vistaAntes && RECUERDA.has(vistaAntes) && rutaAntes) posiciones.set(rutaAntes, scrollY);
  rutaAntes = location.hash; 
  const partes = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  let alias = null, v = partes[0] || "hoy";
  // Un perfil público se abre aparte, sin lo demás
  if (v === "p") { location.reload(); return; }
  let resto = partes.slice(1);
  if (v.startsWith("@")) { resto = partes.slice(2); alias = v.slice(1).toLowerCase(); v = partes[1] || "perfil"; }
  if (alias && alias !== A.yoMismo().alias) {
    if (vistaDe(v) && !VISTAS_AJENAS.includes(v) && !AJENAS_OCULTAS.includes(v)) v = "perfil";
    if (A.sujetoActual()?.alias !== alias) {
      $("#vista").innerHTML = `<div class="cargando"><span></span>Abriendo el archivo de @${esc(alias)}…</div>`;
      let ok = false, error = null;
      try { ok = await A.visita(alias, () => mio === turno); } catch (err) { error = legible(err); }
      if (mio !== turno) return;
      if (!ok) { A.vuelve(); return noEsta({ alias, error }); }
    }
  } else {
    A.vuelve();
    if (alias) { location.replace(`#/${partes[1] && (VISTAS[partes[1]] || partes[1] === "listas") ? [partes[1], ...resto].join("/") : "perfil"}`); return; }
  }
  if (!vistaDe(v)) return noEsta({});
  param = resto[0] || null;
  vista = v === "comparar" && A.esPropio() ? "hoy" : v;   // Comparar existe, pero solo mirando a otro
  saleDe();
  vistaAntes = vista;
  ficha.cierra();
  cambiaVista(RECUERDA.has(vista) ? posiciones.get(location.hash) || 0 : 0);

  function noEsta(que) {
    perdida = que; param = null; vista = "nada";
    saleDe();
    vistaAntes = vista;
    ficha.cierra();
    cambiaVista();
  }
}

// Entre pestañas (0.9.7): con View Transitions, la vista de antes se funde y la
// nueva entra con una subida corta. Sin soporte, con las animaciones quitadas o
// con la pestaña oculta, como antes. La primera pintada no lleva transición.
// En el móvil (Eric, 21-12: «lo he notado un poco lento al cambiar de pestaña»;
// medido con CPU ×4: ~500 ms con la transición, 40-145 sin ella, y mientras dura
// no responde a los toques): sin View Transitions; la vista entra con un fundido
// corto en CSS (.vista.entra), que no bloquea nada.
let pintadaYa = false;
const tactil = matchMedia("(pointer: coarse)");
function cambiaVista(y = 0) {
  const conVT = pintadaYa && document.startViewTransition && !reducido() && !tactil.matches && document.visibilityState === "visible";
  const fundido = pintadaYa && !conVT && !reducido();
  pintadaYa = true;
  if (!conVT) {
    pinta(true);
    scrollTo({ top: 0, behavior: "auto" });
    if (y > 0) vuelveA(y);
    if (fundido) { const v = $("#vista"); v.classList.remove("entra"); void v.offsetWidth; v.classList.add("entra"); }
    return;
  }
  const raiz = document.documentElement;
  raiz.classList.add("vt-vista");
  const vt = document.startViewTransition(() => { pinta(true); scrollTo(0, 0); if (y > 0) vuelveA(y); });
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
    if (forzar) aviso("AniList no responde: " + legible(err));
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
  terminados.avisaNuevos(A.propias(), A.yoMismo().id, abreFicha);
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
    document.documentElement.classList.toggle("sin-red", estado === "sinred");   // 22-12: franja fina arriba mientras dure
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
  const v = $("#pie-version"), ver = `v${parches.VERSION}${parches.esBeta() ? " β" : ""}`; if (v) v.textContent = ver;
  const mv = $("#menu-version"); if (mv) mv.textContent = `KIROKU ${ver}`;
  // 0.9.6: van al apartado #/apoyar (con el mensaje y el objetivo), que lleva al enlace
  for (const a of document.querySelectorAll("[data-donar]")) { a.hidden = !donar; a.href = "#/apoyar"; a.removeAttribute("target"); }
  const btn = $("#btn-menu");
  const abreMenu = (si) => { menu.hidden = !si; btn.setAttribute("aria-expanded", si); };
  abreMenu(false);
  const pintaAnima = () => {
    menu.querySelector('[data-acc="animaciones"] .menu-valor').textContent = ANIMA[animaciones()];
    menu.querySelector('[data-acc="rayas"] .menu-valor').textContent = rayas() ? "Sí" : "No";
    const tg = menu.querySelector('[data-acc="texto"] .menu-valor'); if (tg) tg.textContent = textoGrande() ? "Sí" : "No";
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
    if (acc === "texto") { ponTextoGrande(!textoGrande()); return pintaAnima(); }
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
    if (acc === "noticias") location.hash = "#/noticias";
    if (acc === "ayuda") location.hash = "#/ayuda";
    if (acc === "instalar") instalar.abre();
    if (acc === "admin") location.hash = "#/admin";
    if (acc === "zona") location.hash = "#/zona";
    if (acc === "bloquea") { abreMenu(false); import("./bloqueos.js").then((m) => m.bloquea(A.sujetoActual())); return; }
    if (acc === "sal") { if (enVisita()) return saleDeVisita(); await A.vacia(); await A.olvida(); await sal(); location.hash = ""; location.reload(); }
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
    } catch (err) { aviso("No se pudo importar: " + legible(err)); }
  });
}

// 1.0 (H): antes de borrar, «Descarga tu archivo» (el mismo JSON de ⋮ → Exportar,
// que se puede volver a importar); luego el alias para confirmar
let dlgBorra = null;
function borraCuenta() {
  const yo = A.yoMismo(), n = A.propias().length;
  if (!dlgBorra) {
    dlgBorra = document.createElement("dialog");
    dlgBorra.className = "importar borra-dlg";
    dlgBorra.setAttribute("aria-label", "Borrar tu cuenta");
    document.body.append(dlgBorra);
    dlgBorra.addEventListener("click", (ev) => { if (ev.target === dlgBorra && !dlgBorra.dataset.ocupado) dlgBorra.close(); });
  }
  const d = dlgBorra;
  delete d.dataset.ocupado;
  d.innerHTML = `<div class="imp-caja">
    <header class="imp-cab"><h2 class="p-tit"><span>Borrar tu cuenta</span><i>消去</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="bc-aviso">Esto borra tu cuenta, tu perfil y <b>todo tu archivo (${n} ${n === 1 ? "registro" : "registros"})</b> para siempre, con tus cartas, notas, listas y diario. <b>No se puede deshacer.</b></p>
    <ol class="bc-pasos">
      <li><b>Descarga tu archivo</b><span>Un fichero con todo lo que has apuntado. Puedes volver a importarlo en KIROKU (⋮ → Importar) o guardarlo sin más.</span>
        <button class="btn" data-bc-baja>⬇ Descargar mi archivo</button></li>
      <li><b>Escribe tu alias para confirmar</b><span>Es <code>${esc(yo.alias)}</code>.</span>
        <input class="bc-alias" data-bc-alias type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Escribe tu alias para confirmar"></li>
    </ol>
    <p class="bc-sin" data-bc-sin hidden>No has descargado tu archivo: lo perderás todo.</p>
    <div class="fi-acc"><button class="btn peligro" data-bc-si disabled>Borrar mi cuenta para siempre</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  let bajado = false;
  const si = d.querySelector("[data-bc-si]"), alias = d.querySelector("[data-bc-alias]"), sin = d.querySelector("[data-bc-sin]");
  const pinta = () => {
    const vale = alias.value.trim().toLowerCase() === yo.alias;
    si.disabled = !vale || Boolean(d.dataset.ocupado);
    sin.hidden = bajado || !vale;
  };
  d.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => { if (!d.dataset.ocupado) d.close(); }));
  d.querySelector("[data-bc-baja]").addEventListener("click", (ev) => {
    const k = A.exporta();
    bajado = true;
    ev.currentTarget.textContent = `✓ Descargado (${k} ${k === 1 ? "registro" : "registros"})`;
    ev.currentTarget.classList.add("hecho");
    pinta();
  });
  alias.addEventListener("input", pinta);
  si.addEventListener("click", async () => {
    if (si.disabled) return;
    d.dataset.ocupado = "1"; si.disabled = true; si.textContent = "Borrando…";
    // Las fotos primero: los ficheros de Storage no se van solos con el perfil (0.9.3)
    try { await borraTodasFotos(yo.id).catch(() => {}); await borraCuentaNube(yo.id); await A.olvida(); await sal().catch(() => {}); location.hash = ""; location.reload(); }
    catch (err) { delete d.dataset.ocupado; si.textContent = "Borrar mi cuenta para siempre"; pinta(); aviso("No se pudo borrar: " + legible(err)); }
  });
  d.showModal();
  alias.focus({ preventScroll: true });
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
    const claves = Object.keys(VISTAS);
    const i = +ev.key;
    if (i >= 1 && i <= claves.length) location.hash = `#/${claves[i - 1]}`;
    if (ev.key === "Enter" || ev.key === " ") {
      const c = ev.target.closest?.("[data-uid].carta, [data-uid].fila");
      if (c) { ev.preventDefault(); abreFicha(c.dataset.uid); }
      // Lo demás que hace de botón sin serlo (las cartas de Temporada)
      else if (ev.target.matches?.("[data-abre][role=button]")) { ev.preventDefault(); ev.target.click(); }
    }
  });
  // Gente (0.9.9): se empieza a leer al pasar el ratón o poner el dedo en su
  // pestaña, unos cientos de ms antes del clic
  // 22-12: «↑ Arriba» en el Archivo cuando has bajado mucho (con muchos títulos
  // eran 9 pantallas en el móvil)
  const arriba = document.createElement("button");
  arriba.className = "a-arriba"; arriba.hidden = true; arriba.type = "button";
  arriba.setAttribute("aria-label", "Volver arriba"); arriba.textContent = "↑";
  // El brillo de las cartas EX: una vuelta (4 s) cada 16, y al entrar
  const brilla = () => {
    const v = $("#vista");
    if (document.visibilityState !== "visible" || reducido() || !v?.querySelector(".carta.r-ex")) return;
    v.classList.add("brilla-ex"); setTimeout(() => v.classList.remove("brilla-ex"), 4000);
  };
  setTimeout(brilla, 2500); setInterval(brilla, 16000);
  arriba.addEventListener("click", () => scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" }));
  document.body.append(arriba);
  let tArriba = 0;
  addEventListener("scroll", () => {
    if (tArriba) return;
    tArriba = requestAnimationFrame(() => { tArriba = 0; arriba.hidden = !(vista === "archivo" && scrollY > innerHeight * 2.5); });
  }, { passive: true });
  // 22-12: al poner el dedo en cualquier pestaña, su código empieza a cargar ya
  // (si la carga en segundo plano aún no llegó a ella), antes de soltarlo
  const precargaGente = (ev) => {
    const a = ev.target.closest?.("#nav a.pestana, .visita-pest a"), k = a?.getAttribute("href")?.replace(/^#\/(@[^/]+\/)?/, "").split("/")[0];
    const v = k && vistaDe(k);
    if (v?.carga && !v.mod) v.carga().then((m) => { v.mod = m; }).catch(() => {});
    if (a?.getAttribute("href") === "#/operadores") VISTAS.operadores.carga().then((m) => m.precarga?.()).catch(() => {});
  };
  for (const n of [$("#nav"), $("#visita-franja")]) {
    n.addEventListener("pointerover", precargaGente, { passive: true });
    n.addEventListener("pointerdown", precargaGente, { passive: true });
    n.addEventListener("focusin", precargaGente);
  }
  $("#vista").addEventListener("click", (ev) => {
    const c = ev.target.closest("#coleccion [data-uid]");
    if (c) abreFicha(c.dataset.uid);
  });
}

function berserk() {
  document.body.classList.add("berserk");
  tarjetaTitulo({ jp: "暴走", linea1: "MODO BERSERK", linea2: "Has perdido el control", clase: "rojo" });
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
    [`KIROKU OS v${parches.VERSION}${parches.esBeta() ? " β" : ""} — 記録システム起動`, ""],
    [`> Cuenta identificada`, "@" + yo.alias],
    [`> Registros en tu archivo`, String(n)],
    ["> Enlace con AniList · graphql.anilist.co", "OK"],
    [`> Sincronía`, `${(80 + (n % 19)).toFixed(1).replace(".", ",")}%`],
    ["> Acceso concedido", "承認"],
  ];
  const caja = capa.querySelector(".ar-lineas");
  if (matchMedia("(pointer: coarse)").matches) capa.querySelector(".ar-pie").textContent = "Toca para entrar";
  let cancelado = false;
  const salta = () => { cancelado = true; capa.classList.add("fuera"); setTimeout(() => capa.remove(), 400); };
  capa.addEventListener("click", salta);
  addEventListener("keydown", salta, { once: true });
  for (const [t, ok] of lineas) {
    if (cancelado) return;
    const p = document.createElement("p");
    p.innerHTML = `<span>${esc(t).replace(/^&gt;/, "<i>&gt;</i>")}</span><b>${esc(ok)}</b>`;
    caja.append(p);
    await new Promise((r) => setTimeout(r, 210));
  }
  await new Promise((r) => setTimeout(r, 450));
  if (!cancelado) salta();
}

// La copia de la web para abrir sin conexión (sw.js). En la página de pruebas
// no: el service worker mandaría sobre toda la dirección local.
async function copiaDeLaWeb() {
  if (!("serviceWorker" in navigator) || location.pathname.startsWith("/_prueba/") || enVisita()) return;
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
  // Privacidad y aviso legal (1.0, P): sin cuenta, como el enlace público
  const leg = /^#\/(privacidad|legal|terminos)$/.exec(location.hash)?.[1];
  if (leg) {
    addEventListener("hashchange", () => location.reload());
    try { (await import("./vistas/legal.js")).abre(leg); } catch (err) { pantallaError(queFallo(err)); }
    return;
  }
  // Perfil por enlace público: no hace falta sesión
  const pub = /^#\/p\/([a-z0-9_]{3,20})(?:\/([0-9a-f-]{36}))?$/i.exec(location.hash);
  if (pub) {
    addEventListener("hashchange", () => location.reload());
    try { await (await import("./vistas/publico.js")).abre(pub[1].toLowerCase(), pub[2]); } catch (err) { pantallaError(queFallo(err)); }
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
    if (!s && enVisita()) return saleDeVisita();   // en la visita no se entra con nada
    if (!s) return pantallaEntrada(error ? explicaError(vuelta.get("error_code"), error) : conCodigo ? explicaError("sin_verificador") : null);
    lectura = A.lee(s.user.id);
    yo = await p(miPerfil(s.user.id));
    if (yo) { await p(lectura); dePendientes(await A.carga(yo, lectura)); }
  } catch (err) {
    if (!esDeRed(err) && navigator.onLine !== false) return pantallaError(queFallo(err));
    deCopia = await deLaCopia();
    if (deCopia === undefined) return pantallaError(navigator.onLine === false ? "No hay conexión a internet, y en este navegador aún no hay una copia de tu archivo." : queFallo(err));
    yo = A.yoMismo();
  }
  if (!yo) {
    yo = await pantallaRegistro(s.user); nuevo = true; cuentaNueva = true;
    try { await A.carga(yo); } catch (err) { return pantallaError(queFallo(err)); }
  }
  quitaCapa();
  document.body.classList.remove("sin-sesion");
  montaVisita();   // 1.0 (AA): la franja de «Estás de visita» (solo en /visita/)
  // 1.0 (H): los géneros que no quieres ver (la copia de este navegador ya vale mientras llega)
  preferencias.carga(yo.id).catch(() => {});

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
  // 1.0 (O): mensajes entre amigos (después de amigos: sin amigos leídos, no hay chat)
  mensajes.escucha(() => { if (mias) pintaBuzon(); });
  addEventListener("kiroku:cabecera", () => { if (mias) pintaBuzon(); });
  // Un hito nuevo (primera nota por episodio, primera reacción, racha del diario): a
  // recalcular los logros sin repintar la vista (puedes estar escribiendo)
  addEventListener("kiroku:hitos", () => {
    if (!mias) return;
    mias = calcula(A.propias(), { aciertos: A.aciertosPropios(), coleccion: col(A.coleccionPropia()), logros: A.logrosPropios(), hitos: Hitos.de() });
    if (A.esPropio()) stats = mias;
    vigila();
  });
  recos.alLeer(() => amigos.lee().then(() => mensajes.lee()).catch(() => {}));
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
  // 1.0 (Z): la racha del diario para «Constancia», sin prisa
  setTimeout(() => { if (!A.sinRed()) import("./diario.js").then((d) => d.revisaRacha(A.yoMismo().id)).catch(() => {}); }, 9000);
  if (nuevo) {
    tarjetaTitulo({ jp: "登録", linea1: "CUENTA CREADA", linea2: `@${yo.alias} · acceso concedido` });
    try { sessionStorage.setItem("kiroku:arrancado", "1"); } catch {}
    $("#arranque")?.remove();
    // Solo el tutorial, cuando se haya ido la tarjeta de bienvenida: las normas y
    // el aviso del ranking salen en su momento (1.0, K; avisosEnSuMomento)
    // 1.0 (Q): antes, «¿Qué has visto ya?» con los más populares (se puede saltar)
    setTimeout(async () => {
      try { const q = await import("./arranque-rapido.js"); if (!q.visto()) await q.abre(); } catch {}
      if (!tutorial.visto()) tutorial.arranca();
    }, 2600);
  } else {
    arranque();
    setTimeout(avisosEnSuMomento, 2200);
    // 1.0 (F): reacciones nuevas a lo que terminaste
    setTimeout(() => import("./reacciones.js").then((r) => r.avisaNuevas()).catch(() => {}), 5000);
  }
  // Y cada vez que cambia el archivo (el primer título que apuntas)
  A.escucha((motivo) => { if ((motivo === "anade" || motivo === "todo") && !social.normasVistas()) { clearTimeout(tAvisos); tAvisos = setTimeout(avisosEnSuMomento, 1500); } });
  setTimeout(preguntaAnimaciones, 4000);
  refresca();
  setTimeout(() => actualizaSagas(), 3000);
  avisosDeEmision();
  (window.requestIdleCallback || setTimeout)(() => misiones.arranca(), { timeout: 2500 });
  uso.arranca(parches.VERSION);
  fallos.arranca(parches.VERSION);
  // 1.0.3: con el enlace público activado, su imagen al día (una vez por semana)
  if (A.yoMismo()?.publico && !enVisita()) setTimeout(() => import("./imagen-perfil.js").then((m) => m.asegura()).catch(() => {}), 25000);
  adviento.ambiente();   // 0.9.10: nieve y gorro durante la Navidad
  // 1.0 (S): «Instalar KIROKU» en el ⋮, solo si se puede (y no está instalada ya)
  const pintaInstalar = () => { const b = $('#menu [data-acc="instalar"]'); if (b) b.hidden = !instalar.puede(); };
  pintaInstalar(); instalar.alCambiar(pintaInstalar);
  const recargada = version.arranca();
  // 0.9.6: invitaciones (cobra lo cumplido y apunta el enlace con el que entraste)
  setTimeout(() => invitar.arranca().catch(() => {}), nuevo ? 3500 : 2500);
  // Parche nuevo desde la última vez: un aviso con enlace a las notas. A una
  // cuenta recién creada no le hace falta: todo es nuevo para ella.
  if (nuevo) { parches.marcaVisto(); pintaNovedades(); }
  else if (parches.hayNuevo() && vista !== "novedades") {
    setTimeout(async () => {
      if (await presentacion()) { pintaNovedades(); return; }
      if (parches.hayNuevo()) aviso(`KIROKU se ha actualizado: ${parches.ultimo().titulo}.`, { accion: "Ver novedades", alPulsar: () => { location.hash = "#/novedades"; } });
    }, 1800);
  }
  // Recarga sola con una versión nueva al volver a la pestaña (13-12)
  else if (recargada) setTimeout(version.avisaRecargada, 1500);
  setTimeout(cargaAparte, 1200);
  // 1.0.3: el pozo del Gacha lo mantiene al día el navegador del admin
  setTimeout(() => { if (social.esAdmin() && !A.sinRed()) import("./pozo.js").then((z) => z.revisa()).catch((err) => console.warn("Pozo del Gacha:", err)); }, 20000);
  setTimeout(copiaDeLaWeb, 6000);
  setTimeout(refrescaEmision, 5000);
  setInterval(refrescaEmision, 30 * 60 * 1000);
  setInterval(() => { if (!mias || document.visibilityState === "hidden") return; pintaTeletipo(); if (exclama() !== exclamaPintada) pintaNav(); avisaEpisodios(A.propias(), A.yoMismo().id, abreFicha); }, 60000);
}

inicio();
