// Ficha de un título: datos de AniList arriba y tu registro (estado, nota,
// progreso, fecha, comentario) debajo, que se guarda solo al tocarlo. También
// sirve de vista previa para algo que aún no está en el archivo, y de ficha
// en solo lectura cuando el registro es de otro operador.
import { $, esc, cartel, rango, fmtNota, ESTADOS, TIPOS, MESES, FORMATOS, tituloApi, genero, aviso, reducido,
  tarjetaTitulo, htmlSeguro, cuentaAtras, tinte, formato, nombreTipo, totalDe, unidad, seLee, infoTipo, tipoDe, APARTADOS, MAX_APARTADOS, listaApartados, claveApartado, nombreApartado, mediaApartados, legible } from "./ui.js";
import { entrada, actualiza, borra, anade, anadeLote, porMedia, deshaz, operacion, esMia, sujetoActual, yoMismo, aplicaFichas, guardado as guardadoNube, propias } from "./almacen.js";
import { detalle, sagas, refrescar, marcaSaga, papeles, recomendaciones } from "./anilist.js";
import { escondido } from "./preferencias.js";
import * as AM from "./amigos.js";
import { otrosDe, perfilCorto, haySoloYo, hayApartados } from "./nube.js";
import { boton as botonRecomendar } from "./recos.js";
import * as social from "./social.js";
import { cambiosProgreso, celebra, reglaEstado, emitidos, seEmite } from "./progreso.js";

const dlg = () => $("#ficha");
let actual = null;          // uid abierto (o null en vista previa)
let alAbrirPaleta = null;   // lo inyecta app.js para "vincular con AniList"

export const conectaPaleta = (fn) => (alAbrirPaleta = fn);

const ESTADO_AL = { visto: "Visto", viendo: "Viendo", pausa: "En pausa", pendiente: "Pendiente", revisto: "Revisto", abandonado: "Abandonado" };
const STATUS = { FINISHED: "Finalizado", RELEASING: "En emisión", NOT_YET_RELEASED: "Próximamente", CANCELLED: "Cancelado", HIATUS: "En pausa" };
const SEASON = { WINTER: "Invierno", SPRING: "Primavera", SUMMER: "Verano", FALL: "Otoño" };
const RELACION = { SEQUEL: "Secuela", PREQUEL: "Precuela", SIDE_STORY: "Historia paralela", SPIN_OFF: "Spin-off",
  ADAPTATION: "Adaptación", SOURCE: "Original", ALTERNATIVE: "Alternativa", PARENT: "Principal", SUMMARY: "Resumen", OTHER: "Relacionado", CHARACTER: "Personajes", COMPILATION: "Compilación", CONTAINS: "Contiene" };

const ORDEN_REL = ["PREQUEL", "SEQUEL", "PARENT", "SIDE_STORY", "SPIN_OFF", "ADAPTATION", "SOURCE", "ALTERNATIVE"];
const ordenRel = (r) => { const i = ORDEN_REL.indexOf(r.relationType); return i < 0 ? 99 : i; };

// ── Vuelo de la portada (0.9.7) ──────────────────────────────────────────
// Con View Transitions, la portada que pulsas (en cualquier vista) «vuela»
// hasta el cartel de la ficha, y vuelve a su sitio al cerrarla con ✕, fuera
// o Esc. Sin soporte, con las animaciones quitadas o con la pestaña oculta,
// todo va como antes. Cerrar sin vuelo de vuelta también funde la ficha.
const VUELO = "kiroku-portada";
let toque = null, vuelo = null;   // vuelo = { el, uid, media } de la apertura con vuelo
document.addEventListener("pointerdown", (ev) => { toque = { el: ev.target, t: performance.now() }; }, true);
const conVT = () => Boolean(document.startViewTransition) && !reducido() && document.visibilityState === "visible";
const aLaVista = (el) => { if (!el?.isConnected) return null; const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight ? el : null; };
const PORTADAS = ".carta-img, .vh-img, .cal-img, .qv-img, .kc-arte, img";
function portadaDe(el) {
  const c = el?.closest?.("#vista [data-uid], #vista [data-abre], #vista .carta, #vista .kc");
  return aLaVista(c?.querySelector(PORTADAS));
}
// La portada desde la que se abre: lo último que se tocó o, con el teclado, lo enfocado
function origenAhora() {
  const el = toque && performance.now() - toque.t < 1500 ? toque.el : document.activeElement;
  toque = null;
  return portadaDe(el);
}

// 22-12: «156 mil» en vez de «156.234» (el número entero, en el title)
const redondo = (n) => n >= 1e6 ? `${(n / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} M` : n >= 1e4 ? `${Math.round(n / 1000)} mil` : n.toLocaleString("es-ES");
// 22-12: las últimas fichas tuyas que has abierto, para el buscador vacío (paleta.js)
const CLAVE_RECIENTES = "kiroku:fichas-recientes";
export function recientes() { try { return JSON.parse(localStorage.getItem(CLAVE_RECIENTES) || "[]"); } catch { return []; } }
function apuntaReciente(uid) {
  if (!uid || !esMia(uid)) return;
  try { localStorage.setItem(CLAVE_RECIENTES, JSON.stringify([uid, ...recientes().filter((x) => x !== uid)].slice(0, 5))); } catch {}
}
export function abre(uid, previa = null) {
  apuntaReciente(uid);
  const d = dlg();
  if (!d.open && conVT()) {
    const o = origenAhora();
    if (o && (!uid || entrada(uid))) {
      let destino = null;
      o.style.viewTransitionName = VUELO;
      const vt = document.startViewTransition(() => {
        o.style.viewTransitionName = "";
        d.classList.add("vuela");
        abreYa(uid, previa);
        if (!d.open) { d.classList.remove("vuela"); return; }
        vuelo = { el: o, uid, media: d.dataset.media };
        destino = d.querySelector(".fi-cartel");
        if (destino) destino.style.viewTransitionName = VUELO;
      });
      vt.ready.catch(() => {});   // saltada por otra transición: no es un error
      vt.finished.finally(() => { if (destino) destino.style.viewTransitionName = ""; });
      return;
    }
  }
  abreYa(uid, previa);
}

// Cerrar con ✕, fuera o Esc
function cierraBonito() {
  const d = dlg();
  if (!d.open) return;
  if (!conVT()) return d.close();
  const cartel = d.querySelector(".fi-cartel"), v = vuelo;
  // Si dentro de la ficha abriste otro título, se funde sin vuelo
  const vuelve = v && cartel && v.media === d.dataset.media;
  if (vuelve) cartel.style.viewTransitionName = VUELO;
  let llega = null;
  const vt = document.startViewTransition(async () => {
    if (cartel) cartel.style.viewTransitionName = "";
    d.close();
    if (!vuelve) return;
    await new Promise((r) => setTimeout(r, 0));   // lo de detrás se repinta con el evento close
    const caja = v.uid ? document.querySelector(`#vista [data-uid="${CSS.escape(v.uid)}"]`) : null;
    llega = aLaVista(v.el) || aLaVista(caja?.querySelector(PORTADAS));
    if (llega) llega.style.viewTransitionName = VUELO;
  });
  vt.ready.catch(() => {});
  vt.finished.finally(() => { if (llega) llega.style.viewTransitionName = ""; });
}
let cierreConectado = false;
function conectaCierre(d) {
  if (cierreConectado) return;
  cierreConectado = true;
  d.addEventListener("cancel", (ev) => { if (!conVT()) return; ev.preventDefault(); cierraBonito(); });
  d.addEventListener("close", () => { d.classList.remove("vuela"); vuelo = null; d.style.transform = ""; d.style.transition = ""; });
  deslizaParaCerrar(d);
}

// 22-12: en el móvil, deslizar la ficha hacia abajo desde arriba del todo la
// cierra, como las hojas de las apps (antes había que llegar a la ✕)
function deslizaParaCerrar(d) {
  if (!matchMedia("(pointer: coarse)").matches) return;
  let y0 = null, x0 = 0, dy = 0;
  d.addEventListener("touchstart", (ev) => {
    if (d.scrollTop > 0 || ev.touches.length > 1 || ev.target.closest("input, textarea, select, [contenteditable], .gu-fila, .ep-fila, .eps, input[type=range]")) { y0 = null; return; }
    y0 = ev.touches[0].clientY; x0 = ev.touches[0].clientX; dy = 0;
  }, { passive: true });
  d.addEventListener("touchmove", (ev) => {
    if (y0 == null) return;
    const t = ev.touches[0];
    dy = t.clientY - y0;
    if (dy <= 0 || Math.abs(t.clientX - x0) > dy || d.scrollTop > 0) { if (dy < 0 || d.scrollTop > 0) { y0 = null; d.style.transform = ""; } return; }
    d.style.transition = "none";
    d.style.transform = `translateY(${Math.round(dy * .6)}px)`;
  }, { passive: true });
  const suelta = () => {
    if (y0 == null) return;
    y0 = null;
    if (dy > 120) { d.style.transition = "transform .18s ease-in"; d.style.transform = "translateY(100%)"; setTimeout(() => d.close(), 170); return; }
    d.style.transition = "transform .2s ease-out"; d.style.transform = "";
  };
  d.addEventListener("touchend", suelta, { passive: true });
  d.addEventListener("touchcancel", suelta, { passive: true });
}

function abreYa(uid, previa) {
  const e = uid ? entrada(uid) : null;
  if (uid && !e) return;
  actual = uid;
  const m = e ? e.media : previa;
  const d = dlg();
  conectaCierre(d);
  d.dataset.media = m?.id || "";
  d.innerHTML = plantilla(e, m);
  d.querySelector(".fi-alt")?.addEventListener("click", (ev) => ev.currentTarget.classList.toggle("entera"));   // 22-12: una línea; tocar, entero
  d.style.setProperty("--tinte", e ? tinte(e) : (m?.coverImage?.color || "#ff6b1a"));
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  if (e && esMia(e.uid)) conectaRegistro(d, e);
  else conectaAlta(d, m, e);
  d.querySelector("[data-cierra]").addEventListener("click", cierraBonito);
  // Pulsar fuera (en el velo) también cierra. Cuenta dónde empieza el toque:
  // arrastrar la barra de nota y soltar fuera no debe cerrar nada.
  d.onpointerdown = (ev) => { fueraAlPulsar = ev.target === d && fuera(d, ev); };
  d.onclick = (ev) => { if (fueraAlPulsar && ev.target === d && fuera(d, ev)) cierraBonito(); };
  d.querySelector("[data-mio]")?.addEventListener("click", (ev) => abre(ev.currentTarget.dataset.mio));
  conectaIr(d);
  // 1.0 (F): reacciones. En lo tuyo terminado, quién; en lo de otro, la fila para reaccionar
  if (e && d.querySelector("#fi-reac")) import("./reacciones.js").then((r) => {
    const n = d.querySelector("#fi-reac");
    if (esMia(e.uid)) { const centra = reacAlAbrir === e.uid; reacAlAbrir = null; r.enFichaPropia(n, e.uid, { centra }); }
    else if (r.puede(e.estado)) { n.className = "fi-sec fi-reac-ajeno"; n.innerHTML = `<span class="rx-etq">¿Qué te parece que lo haya terminado?</span>${r.hueco(e.uid)}`; r.monta(n); }
  }).catch(() => {});
  // 1.0 (A): notas por episodio (si lo tienes en tu archivo)
  if (m?.id) { const centra = notasAlAbrir === uid; notasAlAbrir = null; import("./notas.js").then((n) => n.enFicha(d.querySelector("#fi-notas"), m.id, { alCerrar: () => d.close(), centra })).catch(() => {}); }
  if (m?.id) { cargaSaga(d, m.id); cargaDetalle(d, m.id); cargaOtros(d, m.id, e); botonRecomendar(d.querySelector("#fi-recomienda"), m); enListas(d.querySelector("#fi-listas"), m, e); }
  if (e?.recomendadoPor) quienRecomendo(d, e.recomendadoPor);
  if (e) cargaSocial(d, e);
}

// Me gusta y reportes del comentario (0.9.4). En lo tuyo: quién te ha dado me
// gusta, y si está oculto por spoiler. En lo de otro: dar me gusta y reportar.
async function cargaSocial(d, e) {
  const caja = d.querySelector("#fi-com-social");
  if (!caja || !e.comentario?.trim() || e.oculto) return;
  const mia = esMia(e.uid), dueno = mia ? yoMismo().id : sujetoActual()?.id;
  if (!dueno) return;
  const [mapa, rep] = await Promise.all([social.deDueno(dueno), mia ? null : social.yaReportados()]);
  if (!mapa || !caja.isConnected || actual !== e.uid) return;
  const pinta = () => {
    const l = social.deMemoria(dueno, e.uid);
    if (mia) { caja.innerHTML = social.quienes(l); return; }
    caja.innerHTML = social.botonMegusta(dueno, e.uid, l)
      + (rep.has(e.uid) ? `<span class="fa-reportado" title="Ya lo reportaste">⚑ Reportado</span>`
        : `<button class="fa-reporta" data-reporta title="Reportar este comentario como spoiler">⚑ Spoiler</button>`);
    social.conectaMegusta(caja, pinta);
    caja.querySelector("[data-reporta]")?.addEventListener("click", async () => { if (await social.reportaSpoiler(e.uid)) pinta(); });
  };
  pinta();
}

const enListas = (caja, m, e) => import("./vistas/listas.js").then((v) => v.enFicha(caja, m, e && esMia(e.uid) ? e.titulo : "")).catch(() => {});

let fueraAlPulsar = false;
const fuera = (d, ev) => { const r = d.getBoundingClientRect(); return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom; };

export function cierra() { if (dlg().open) dlg().close(); }

// Vista previa de algo que no tienes, a partir de la ficha corta de una saga
// (título, portada, formato, año…): se abre al momento y, cuando llega la
// completa de AniList (banner, géneros, nota…), se repinta sin mover el
// scroll. Antes se esperaba a la completa y, si AniList iba lento, parecía
// que pulsar no hacía nada.
const CAMPOS_CORTA = ["id", "type", "format", "status", "season", "seasonYear", "episodes", "chapters", "title", "coverImage", "nextAiringEpisode"];
// 1.0 (AK-1): al apuntar algo como Visto desde el buscador, la ficha se abre
// ya en la nota y la señala (en el test no se sabía dónde ponerla)
export function abreEnNota(uid) {
  abre(uid);
  setTimeout(() => {
    const d = dlg(), n = d.querySelector(".reg-dial");
    if (!d.open || actual !== uid || !n) return;
    n.scrollIntoView({ block: "center", behavior: reducido() ? "auto" : "smooth" });
    n.classList.add("pide-nota");
    aviso("¿Qué nota le pones? (Puedes dejarlo sin nota.)");
    const quita = () => n.classList.remove("pide-nota");
    n.addEventListener("pointerdown", quita, { once: true });
    n.addEventListener("keydown", quita, { once: true });
  }, 350);
}

// 22-12: desde «Viendo» de Hoy, la ficha abierta en los episodios (antes, arriba del todo)
export function abreEnEpisodios(uid) {
  abre(uid);
  setTimeout(() => {
    const d = dlg(), n = d.querySelector(".reg-prog");
    if (d.open && actual === uid && n) n.scrollIntoView({ block: "center", behavior: "auto" });
  }, 60);
}

// 1.0 (A): desde el aviso de Hoy, la ficha abierta en las notas
let notasAlAbrir = null;
export function abreEnNotas(uid) { notasAlAbrir = uid; abre(uid); }
// 1.0 (F): desde el aviso de reacciones, la ficha abierta en ellas
let reacAlAbrir = null;
export function abreEnReacciones(uid) { reacAlAbrir = uid; abre(uid); }

export function abrePrevia(nodo) {
  const ya = porMedia(nodo.id);
  if (ya) return abre(ya.uid);
  abre(null, Object.fromEntries(CAMPOS_CORTA.map((k) => [k, nodo[k] ?? null])));
  refrescar([nodo.id]).then(([m]) => {
    const d = dlg();
    if (!m || !d.open || actual !== null || d.dataset.media !== String(nodo.id)) return;
    const y = d.scrollTop;
    abre(null, m);
    d.scrollTop = y;
  }).catch(() => {});
}

function plantilla(e, m) {
  const titulo = e ? e.titulo : tituloApi(m);
  const claveTipo = e ? e.tipo : tipoDe(m);
  const tipo = infoTipo(claveTipo);
  const falso = e || { titulo, media: m, tipo: "anime" };
  // 1.0 (AG, Eric 17-12): formato, temporada, estudio y géneros llevan a Explorar
  // con ese filtro. El estudio, cuando llega su id con el detalle (cargaDetalle).
  const ir = (texto, destino) => destino ? `<button class="fi-ir" data-ir="${esc(JSON.stringify(destino))}" title="Ver más en Explorar">${esc(texto)}</button>` : esc(texto);
  const tipoAl = m?.type === "MANGA" ? "MANGA" : "ANIME";
  const meta = m ? [
    // Manhwa y manhua: el país (en Explorar, el formato es MANGA para los tres)
    formato(m) && ir(formato(m), tipoAl === "MANGA" && ["KR", "CN", "TW"].includes(m.countryOfOrigin) ? { tipo: "MANGA", pais: m.countryOfOrigin }
      : m.format && FORMATOS[m.format] ? { tipo: tipoAl, formato: m.format } : null),
    m.episodes ? `${esc(m.episodes)} ep${m.duration ? `<span class="fi-dura"> × ${esc(m.duration)} min</span>` : ""}` : (m.chapters ? esc(m.chapters + " capítulos") : null),
    m.season ? ir(`${SEASON[m.season]} ${m.seasonYear}`, m.type === "ANIME" && m.seasonYear ? { temporada: { season: m.season, anio: m.seasonYear } } : null) : m.seasonYear ? esc(m.seasonYear) : null,
    m.studio ? `<span data-estudio>${esc(m.studio)}</span>` : null, STATUS[m.status] ? esc(STATUS[m.status]) : null,
  ].filter(Boolean) : [esc(tipo?.nombre || ""), "Sin vincular a AniList"];
  // 1.0 (Eric, 20-12): qué es en su saga. Con lo guardado al momento; cargaSaga lo afina
  if (m?.saga) meta.push(chipPapel(m.saga.p || (["OVA", "SPECIAL", "ONE_SHOT"].includes(m.format) ? "e" : "c")));
  const sig = m?.nextAiringEpisode;
  return `
  <div class="fi-banner" ${m?.bannerImage ? `style="background-image:url('${esc(m.bannerImage)}')"` : ""}></div>
  <button class="fi-cierra" data-cierra aria-label="Cerrar">✕<small>ESC</small></button>
  <header class="fi-cab">
    <div class="fi-cartel holo"><div class="carta-img">${cartel(falso, { grande: true })}</div><div class="carta-brillo"></div></div>
    <div class="fi-tit">
      <span class="etq">${esc(tipo?.jp || "")} · ${esc(nombreTipo(claveTipo, m))}</span>
      <h2>${esc(titulo)}</h2>
      ${m ? `<p class="fi-alt" title="Ver entero">${esc([m.title.romaji !== titulo ? m.title.romaji : null, m.title.native].filter(Boolean).join(" · "))}</p>` : ""}
      <ul class="fi-meta">${meta.map((x) => `<li>${x}</li>`).join("")}</ul>
      <div class="fi-cifras">
        ${m?.averageScore ? `<div title="Nota media en AniList" aria-label="Nota media en AniList: ${(m.averageScore / 10).toFixed(1).replace(".", ",")}"><b><i class="fi-ico">★</i>${(m.averageScore / 10).toFixed(1).replace(".", ",")}</b></div>` : ""}
        ${m?.popularity ? `<div title="La tienen en su lista ${m.popularity.toLocaleString("es-ES")} personas en AniList" aria-label="Popularidad: ${m.popularity.toLocaleString("es-ES")}"><b><i class="fi-ico">♥</i>${redondo(m.popularity)}</b></div>` : ""}
        ${sig ? `<div class="fi-sig"><small>Ep ${sig.episode} en</small><b>${cuentaAtras(sig.airingAt - Date.now() / 1000)}</b></div>` : ""}
      </div>
      ${m?.genres?.length ? `<div class="fi-gen">${m.genres.map((g) => `<button class="fi-ir" data-ir="${esc(JSON.stringify({ tipo: m.type === "MANGA" ? "MANGA" : "ANIME", genero: g }))}" title="Ver más en Explorar">${esc(genero(g))}</button>`).join("")}</div>` : ""}
    </div>
  </header>
  ${m?.id ? `<div id="fi-saga-aviso"></div>` : ""}
  ${e && esMia(e.uid) ? registro(e) : e ? ajeno(e) + alta(m, e) : alta(m)}
  ${e && (e.estado === "visto" || e.estado === "revisto") ? `<div id="fi-reac"></div>` : ""}
  ${m?.id ? `<div id="fi-recomienda"></div><div id="fi-notas"></div>` : ""}
  ${m?.id ? `<div id="fi-saga"></div><div class="fi-sec fi-fila"><div id="fi-listas"></div><div id="fi-trailer"></div>${m.type === "ANIME" ? `<div id="fi-donde" class="fi-donde" data-t="${esc(m.title?.english || m.title?.romaji || "")}"><span class="fd-nada">Buscando dónde verlo…</span></div>` : ""}</div><div id="fi-otros"></div>` : ""}
  <div id="fi-det">${m?.id ? `<div class="cargando"><span></span>Descargando expediente…</div>` : ""}</div>`;
}

// Tu registro: una consola. Arriba un raíl con los cinco estados y una luz
// que se desliza al elegido; debajo la nota, con una barra recta que se
// arrastra; luego los episodios como segmentos que se encienden y se pulsan
// para saltar a uno.
const MAX_SEGMENTOS = 60;   // con más, una barra continua (también se pulsa)
function registro(e) {
  const r = rango(e.nota);
  const m = e.media;
  const total = totalDe(e);
  const conProg = e.tipo !== "peli";
  const cosa = seLee(e) ? "capítulo" : "episodio";
  const claves = Object.keys(ESTADOS), es = ESTADOS[e.estado];
  const hechos = e.progreso || 0;
  return `<section class="fi-reg reg" style="--ce:${es.color}" data-jp="${esc(es.jp)}">
    <h3 class="p-tit"><span>Tu registro</span><i>記録</i><small class="fi-guardado" aria-live="polite"></small>
      ${haySoloYo() ? `<button class="fi-solo ${e.soloYo ? "on" : ""}" data-solo-yo aria-pressed="${Boolean(e.soloYo)}" title="Solo yo: nadie más lo ve (ni en Gente, ni en tu enlace público, ni en el ranking)">${e.soloYo ? "🔒 Solo yo" : "🔓 Visible"}</button>` : ""}</h3>
    ${haySoloYo() ? `<p class="fi-solo-nota" ${e.soloYo ? "" : "hidden"}><b>🔒 Solo lo ves tú.</b> Nadie más lo ve: ni en Gente, ni en la actividad, ni en tu enlace público, ni en el ranking. Para ti cuenta igual.</p>` : ""}
    ${e.recomendadoPor ? `<p class="fi-recomendado" hidden></p>` : ""}
    <div class="reg-estados" role="radiogroup" aria-label="Estado" style="--i:${claves.indexOf(e.estado)};--c:${es.color}">
      <span class="reg-luz" aria-hidden="true"></span>
      ${claves.map((k) => `<button role="radio" aria-checked="${e.estado === k}" class="${e.estado === k ? "on" : ""}" data-estado="${k}" style="--c:${ESTADOS[k].color}">
        <b>${ESTADO_AL[k]}</b></button>`).join("")}
    </div>
    <div class="reg-cuerpo">
      <div class="reg-dial ${r ? r.clase : "sin-nota"}" style="--nota:${e.nota ?? 0}">
        <div class="dial-lectura">
          <button class="fn-paso" data-paso="-1" aria-label="Bajar una décima" title="Bajar 0,1 (mantén pulsado para seguir)">−</button>
          <span class="dial-centro">
            <input id="fn-num" inputmode="decimal" autocomplete="off" maxlength="4" aria-label="Nota, escríbela, arrastra la barra o usa − y ＋"
              value="${e.nota == null ? "" : fmtNota(e.nota)}" placeholder="—">
            <i id="fn-r">${r ? r.r : ""}</i>
          </span>
          <button class="fn-paso" data-paso="1" aria-label="Subir una décima" title="Subir 0,1 (mantén pulsado para seguir)">＋</button>
        </div>
        <div class="dial-pista">
          <div class="dial" data-dial title="Arrastra para puntuar">
            <span class="dial-aro" aria-hidden="true"></span>
            <span class="dial-aguja" aria-hidden="true"><i></i></span>
          </div>
          <button class="enlace" data-sin-nota>${e.nota == null ? "Sin nota" : "Quitar nota"}</button>
        </div>
        <input type="range" id="fn-rango" class="solo-lector" min="0" max="10" step="0.1" value="${e.nota ?? 7}" aria-label="Nota de 0 a 10" ${e.nota == null ? 'data-vacia="1"' : ""}>
      </div>
      ${conProg ? `<div class="reg-prog">
        <div class="reg-prog-cab">
          <span class="reg-etq solo-lector">${seLee(e) ? "Capítulos" : "Episodios"}</span>
          <button class="reg-aldia" data-aldia ${seEmite(e) && (emitidos(e) ?? 0) > hechos ? "" : "hidden"} title="Hasta el último que ha salido">⏭ Al día</button>
          <div class="reg-paso"><button data-ep="-1" aria-label="Un ${cosa} menos">−</button>
            <input id="fi-prog" type="number" min="0" ${total ? `max="${total}"` : ""} value="${hechos}" style="--d:${String(hechos).length}" aria-label="${seLee(e) ? "Capítulos" : "Episodios"} hechos">
            <em>/ ${total || "?"}</em><button data-ep="1" aria-label="Un ${cosa} más">＋</button></div>
        </div>
        ${total ? (total <= MAX_SEGMENTOS
          ? `<div class="reg-segs" data-segs style="--total:${total}" title="Pulsa un ${cosa} para marcar hasta ahí">${Array.from({ length: total }, (_, i) => `<span data-seg="${i + 1}" class="${i < hechos ? "on" : ""}"></span>`).join("")}</div>`
          : `<div class="reg-segs continua" data-segs title="Pulsa para marcar hasta ahí"><span class="reg-lleno" style="width:${Math.min(100, hechos / total * 100)}%"></span></div>`) : ""}
      </div>` : ""}
    </div>
    <!-- 24-12 (Eric): lo demás, en pestañas; se ve una cada vez -->
    <div class="rgp" role="tablist" aria-label="Tu registro">${[["com", "Comentario"], hayApartados() && ["ap", "Apartados"], ["cu", "Fecha"], ["mas", "Más"]].filter(Boolean).map(([k, n], i) =>
      `<button role="tab" id="rgp-${k}" data-rgp="${k}" aria-controls="rgv-${k}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${n}</button>`).join("")}</div>
    <div class="rgv" id="rgv-cu" role="tabpanel" aria-labelledby="rgp-cu" hidden><div class="reg-cuando">${cuando(e)}</div></div>
    <div class="rgv" id="rgv-mas" role="tabpanel" aria-labelledby="rgp-mas" hidden><div class="reg-mas-c">
      <label class="campo reg-tipo"><span>Tipo</span><select id="fi-tipo">${Object.entries(TIPOS[e.tipo] ? TIPOS : { ...TIPOS, [e.tipo]: infoTipo(e.tipo) }).map(([k, v]) => `<option value="${k}" ${e.tipo === k ? "selected" : ""}>${v.nombre}</option>`).join("")}</select></label>
      <label class="campo reg-titulo"><span>Tu título</span><input id="fi-titulo" value="${esc(e.titulo)}" maxlength="120"></label>
      <button class="fi-borra" data-borra aria-label="Borrar «${esc(e.titulo)}» del archivo">✕ Borrar del archivo</button>
    </div></div>
    ${hayApartados() ? apartadosReg(e) : ""}
    <div class="rgv" id="rgv-com" role="tabpanel" aria-labelledby="rgp-com">
    <label class="reg-log"><span class="reg-etq"><span class="solo-lector">Comentario</span><small class="reg-cuenta" id="fi-com-n" ${(e.comentario || "").length < 500 ? "hidden" : ""}>${(e.comentario || "").length}/600</small></span><textarea id="fi-com" rows="5" maxlength="600" placeholder="Lo que te pareció, sin spoilers." ${social.baneado() ? "readonly" : ""}>${esc(e.comentario || "")}</textarea></label>
    <small class="fi-com-ok" id="fi-com-ok" aria-live="polite"></small>
    ${social.baneado() ? `<p class="fi-com-aviso">禁 Estás baneado ${esc(social.fechaBaneo(social.hastaBaneo()))}: no puedes escribir comentarios.</p>`
      : e.oculto ? `<p class="fi-com-aviso" id="fi-com-oculto">隠 Este comentario está <b>oculto por spoiler</b>: solo lo ves tú. Si lo reescribes sin destripar nada, vuelve a verse.</p>` : ""}
    <div class="fi-com-social" id="fi-com-social"></div>
    </div>
    <div class="fi-acc">
      <button class="btn" data-vincula>${m ? `↺ <span class="largo">Cambiar vínculo de AniList</span><span class="corto">Vínculo</span>` : `⌁ <span class="largo">Vincular con AniList</span><span class="corto">Vincular</span>`}</button>
      ${m?.siteUrl ? `<a class="btn" href="${esc(m.siteUrl)}" target="_blank" rel="noopener"><span class="largo">Abrir en AniList</span><span class="corto">AniList</span> ↗</a>` : ""}
      <button class="btn" data-comparte-t title="Una imagen para historias con la portada y tu nota"><span class="largo">共有 Compartir como imagen</span><span class="corto">共有 Imagen</span></button>
    </div>
  </section>`;
}

// 1.0 (H): nota por apartados, en su pestaña del registro. Cada apartado de 0 a 10 en medios puntos; la nota
// sigue a la media mientras no la cambies a mano.
const fmtAp = (n) => n == null ? "—" : String(n).replace(".", ",");
// Las filas: los cuatro de serie siempre; los demás, los que tiene puntuados y los
// recién añadidos (aún sin nota: siguen mientras la ficha está abierta; no se guardan)
function filasAp(a, nuevos = []) {
  a = a || {};
  const filas = [...APARTADOS, ...listaApartados(a).filter(([k]) => !APARTADOS.some(([s]) => s === k)),
    ...nuevos.filter((k) => a[k] == null).map((k) => [k, nombreApartado(k), "◇"])];
  return filas.map(([k, n, jp]) => `<div class="ap-fila ${a[k] == null ? "vacia" : ""} ${k.startsWith("x:") || k === "disfrute" ? "propio" : ""}" data-ap="${esc(k)}">
        <i aria-hidden="true">${jp}</i><span title="${esc(n)}">${esc(n)}</span>
        <input type="range" min="0" max="10" step="0.5" value="${a[k] ?? 5}" aria-label="${esc(n)}, de 0 a 10" style="--v:${a[k] ?? 0}">
        <b data-ap-val>${fmtAp(a[k])}</b>
        <button class="ap-quita" data-ap-quita ${a[k] == null && !k.startsWith("x:") && k !== "disfrute" ? "hidden" : ""} aria-label="Quitar ${esc(n)}" title="Quitar">✕</button>
      </div>`).join("");
}
// Sugerencias para «Añadir»: los que ya usas en otros títulos y unos cuantos de ejemplo
const AP_IDEAS = ["Construcción de mundo", "Relaciones", "Opening", "Final", "Doblaje", "Disfrute", "Ritmo", "Romance"];
function ideasAp(a) {
  const vistos = new Map();
  for (const x of propias()) for (const k of Object.keys(x.apartados || {})) if (!APARTADOS.some(([s]) => s === k)) vistos.set(k, (vistos.get(k) || 0) + 1);
  const mios = [...vistos].sort((p, q) => q[1] - p[1]).map(([k]) => nombreApartado(k));
  return [...new Set([...mios, ...AP_IDEAS])].filter((n) => (a || {})[claveApartado(n)] == null).slice(0, 12);
}
function apartadosReg(e) {
  const media = mediaApartados(e.apartados);
  return `<div class="rgv reg-apart" id="rgv-ap" role="tabpanel" aria-labelledby="rgp-ap" data-apart hidden>
    <div class="ap-filas" data-ap-filas>${filasAp(e.apartados)}</div>
    <form class="ap-nuevo" data-ap-nuevo>
      <input type="text" maxlength="30" list="ap-ideas" placeholder="Otro apartado: Construcción de mundo…" aria-label="Nombre de un apartado tuyo" autocomplete="off">
      <datalist id="ap-ideas">${ideasAp(e.apartados).map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      <button class="btn" type="submit">＋ Añadir</button>
    </form>
    <p class="ap-pie"><span>Media <b data-ap-media>${fmtAp(media)}</b></span>
      <button class="enlace" data-ap-nota ${media == null || media === e.nota ? "hidden" : ""}>Ponerla como nota</button>
      <small>La nota sigue a la media mientras no la cambies a mano. Puedes añadir los tuyos (hasta ${MAX_APARTADOS}).</small></p>
  </div>`;
}
function apartadosAjeno(a) {
  if (!a) return "";
  return `<div class="fa-apart" aria-label="Nota por apartados">${listaApartados(a).map(([k, n, jp]) =>
    `<div class="fa-ap"><i aria-hidden="true">${jp}</i><span>${esc(n)}</span><span class="fa-ap-barra" style="--v:${a[k]}"></span><b>${fmtAp(a[k])}</b></div>`).join("")}</div>`;
}

// Cuándo lo viste: año con ◀ ▶ (o escrito), el mes en un desplegable (22-12:
// antes, doce botones que ocupaban media pantalla en el móvil) y
// "Atemporal" para lo que no tiene fecha (lo de la infancia, lo que ya ni
// recuerdas). Atemporal es simplemente no tener año: va al final del archivo.
function cuando(e) {
  const sin = !e.anio;
  return `<div class="campo campo-ancho"><span class="solo-lector">Cuándo</span>
    <div class="cuando ${sin ? "atemporal" : ""}" id="fi-cuando">
      <div class="cu-cab">
        <div class="cu-anio">
          <button data-cu-anio="-1" aria-label="Año anterior">◀</button>
          <input id="fi-anio" inputmode="numeric" maxlength="4" autocomplete="off" value="${e.anio || ""}" placeholder="∞" aria-label="Año">
          <button data-cu-anio="1" aria-label="Año siguiente">▶</button>
        </div>
        <select id="fi-mes" class="cu-mes" aria-label="Mes">${[`<option value="">Sin mes</option>`, ...MESES.map((n, i) => `<option value="${i + 1}" ${!sin && e.mes === i + 1 ? "selected" : ""}>${n}</option>`)].join("")}</select>
        <button class="cu-atemporal ${sin ? "on" : ""}" data-atemporal aria-pressed="${sin}" title="Sin fecha: no importa cuándo lo viste">∞ Atemporal</button>
        <a class="cu-que" href="#/ayuda/atemporal" title="¿Qué es Atemporal?" aria-label="¿Qué es Atemporal?">?</a>
      </div>
    </div></div>`;
}

// Registro de otro operador, en solo lectura
function ajeno(e) {
  const r = rango(e.nota), es = ESTADOS[e.estado], dueno = sujetoActual();
  const total = totalDe(e);
  return `<section class="fi-reg panel esquinas fi-ajeno">
    <h3 class="p-tit"><span>Registro de ${esc(dueno?.nombre || "otra persona")}</span><i>記録</i><small>@${esc(dueno?.alias || "")} · solo lectura</small></h3>
    <div class="fa-fila">
      <div class="fa-nota ${r ? r.clase : "sin-nota"}"><b>${e.nota == null ? "—" : fmtNota(e.nota)}</b><i>${r ? r.r : ""}</i></div>
      <div class="fa-datos">
        <span class="fa-estado" style="--c:${es.color}"><i>${es.jp}</i>${es.nombre}</span>
        <small>${[total ? `${e.progreso || 0}/${total} ${unidad(e)}` : null, e.anio && e.mes ? MESES[e.mes - 1] : null, e.anio || "∞ Atemporal"].filter(Boolean).join(" · ")}</small>
      </div>
    </div>
    ${hayApartados() ? apartadosAjeno(e.apartados) : ""}
    ${e.comentario ? `<blockquote class="fa-com">${esc(e.comentario)}</blockquote><div class="fa-social" id="fi-com-social"></div>` : ""}
  </section>`;
}

function alta(m, ajena = null) {
  const mia = m?.id ? porMedia(m.id) : null;
  if (mia) return `<section class="fi-reg panel esquinas fi-alta"><h3 class="p-tit"><span>Tu archivo</span><i>登録</i></h3>
    <div class="fi-acc"><button class="btn primario" data-mio="${esc(mia.uid)}">Ya lo tienes · abrir tu registro ▸</button></div></section>`;
  return `<section class="fi-reg panel esquinas fi-alta">
    <h3 class="p-tit"><span>${ajena ? "Añadir a tu archivo" : "Añadir al archivo"}</span><i>登録</i></h3>
    <div class="fi-estados">${["pendiente", "viendo", "visto", "abandonado"].map((k) => `<button data-alta="${k}" style="--c:${ESTADOS[k].color}" aria-label="Como ${ESTADO_AL[k].toLowerCase()}"><i>${ESTADOS[k].jp}</i><span><small class="fi-como">Como </small>${ESTADO_AL[k].toLowerCase()}</span></button>`).join("")}</div>
    ${m?.siteUrl ? `<div class="fi-acc"><a class="btn" href="${esc(m.siteUrl)}" target="_blank" rel="noopener">Abrir en AniList ↗</a></div>` : ""}
  </section>`;
}

function conectaAlta(d, m, ajena = null) {
  d.querySelectorAll("[data-alta]").forEach((b) => b.addEventListener("click", () => {
    const ya = m?.id ? porMedia(m.id) : null;
    if (ya) return abre(ya.uid);
    // Visto = todos los episodios; lo que aún se emite entra en Viendo, al día (progreso.js)
    const base = m ? { mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), progreso: 0 } : null;
    const r = base ? reglaEstado(base, { estado: b.dataset.alta }) : { cambios: { estado: b.dataset.alta }, aviso: null };
    if (r.aviso) aviso(r.aviso);
    // Sin ficha de AniList (algo que AniList no tiene) se copia su título y tipo
    const e = m ? anade({ ...base, estado: r.cambios.estado || "viendo", progreso: r.cambios.progreso || 0 })
      : anade({ titulo: ajena.titulo, tipo: TIPOS[ajena.tipo] ? ajena.tipo : "anime", estado: b.dataset.alta });
    // Desde una saga o una carta del Gacha solo se tiene la ficha corta (sin
    // géneros, estudio ni duración): se completa por detrás
    if (m?.id && !m.genres) refrescar([m.id]).then((l) => aplicaFichas(l, { marca: false })).catch(() => {});
    aviso(`«${e.titulo}» entra en el archivo.`);
    abre(e.uid);
  }));
}

// La barra de nota. Con el ratón responde al pulsar y arrastrar; con el dedo,
// solo a un toque (sin moverse) o a un arrastre en horizontal: bajar por la
// ficha pasando por encima ponía nota sin querer (Eric, 3-12). Va con
// `touch-action: pan-y`, así que el desplazamiento vertical lo hace el
// navegador y aquí llega como `pointercancel`.
function gestoDial(dial, { mueve, suelta, cancela }) {
  let ini = null, activo = false;
  const captura = (ev) => { try { dial.setPointerCapture(ev.pointerId); } catch {} };
  dial.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    if (ev.pointerType === "touch") { ini = { x: ev.clientX, y: ev.clientY, id: ev.pointerId }; return; }
    ev.preventDefault(); captura(ev); activo = true; mueve(ev);
  });
  dial.addEventListener("pointermove", (ev) => {
    if (activo) return mueve(ev);
    if (!ini || ev.pointerId !== ini.id) return;
    const dx = Math.abs(ev.clientX - ini.x), dy = Math.abs(ev.clientY - ini.y);
    if (dx > 8 && dx > dy * 1.5) { activo = true; captura(ev); mueve(ev); }
    else if (dy > 8) ini = null;   // está bajando por la ficha
  });
  dial.addEventListener("pointerup", (ev) => {
    if (activo) { activo = false; ini = null; return suelta(ev); }
    if (ini && ev.pointerId === ini.id) { ini = null; mueve(ev); suelta(ev); }   // un toque
  });
  dial.addEventListener("pointercancel", () => { const era = activo; activo = false; ini = null; if (era) cancela(); });
}

function conectaRegistro(d, e0) {
  const uid = e0.uid;
  const e = () => entrada(uid);
  const guardado = d.querySelector(".fi-guardado");
  let t;
  // 22-12: solo el punto (la palabra ya está en el pie); para los lectores, el texto escondido
  const marca = () => { guardado.innerHTML = `<span aria-hidden="true">●</span><span class="solo-lector">guardado</span>`; guardado.title = "Guardado"; clearTimeout(t); t = setTimeout(() => (guardado.textContent = ""), 1400); };
  const pon = (cambios, opc) => { actualiza(uid, cambios, opc); marca(); };

  // Las pestañas del registro (24-12)
  const rgp = [...d.querySelectorAll("[data-rgp]")];
  const verRgp = (b) => rgp.forEach((x) => { const si = x === b; x.setAttribute("aria-selected", si); x.tabIndex = si ? 0 : -1; d.querySelector(`#rgv-${x.dataset.rgp}`).hidden = !si; });
  rgp.forEach((b, i) => {
    b.addEventListener("click", () => verRgp(b));
    b.addEventListener("keydown", (ev) => {
      const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: rgp.length - 1 }[ev.key];
      if (j == null) return;
      ev.preventDefault(); const o = rgp[(j + rgp.length) % rgp.length]; verRgp(o); o.focus();
    });
  });

  // Estado: el botón elegido, la luz del raíl, el color de la consola y el
  // kanji grande de fondo
  const reg = d.querySelector(".reg"), rail = d.querySelector(".reg-estados");
  function pintaEstado(k) {
    d.querySelectorAll("[data-estado]").forEach((o) => { o.classList.toggle("on", o.dataset.estado === k); o.setAttribute("aria-checked", o.dataset.estado === k); });
    rail.style.setProperty("--i", Object.keys(ESTADOS).indexOf(k));
    rail.style.setProperty("--c", ESTADOS[k].color);
    reg.style.setProperty("--ce", ESTADOS[k].color);
    reg.dataset.jp = ESTADOS[k].jp;
  }
  d.querySelectorAll("[data-estado]").forEach((b) => b.addEventListener("click", () => {
    const x = e();
    let cambios = { estado: b.dataset.estado };
    if (cambios.estado === "visto" && x.estado !== "visto") { const h = new Date(); cambios.mes = h.getMonth() + 1; cambios.anio = h.getFullYear(); }
    // Visto = todos los episodios; lo que aún se emite se queda en Viendo (progreso.js)
    const r = reglaEstado(x, cambios);
    cambios = r.cambios;
    if (r.aviso) aviso(r.aviso);
    if (Object.keys(cambios).length) pon(cambios);
    // 22-12: un destello del color del título al terminarlo
    if (cambios.estado === "visto" && x.estado !== "visto" && !reducido()) { b.classList.remove("destello"); void b.offsetWidth; b.classList.add("destello"); }
    pintaEstado(e().estado);
    if (cambios.progreso != null) { const p = d.querySelector("#fi-prog"); if (p) { p.value = cambios.progreso; p.style.setProperty("--d", String(cambios.progreso).length); } }
    pintaBarra();
    if (cambios.mes) pintaCuando();
  }));

  // Nota: la barra para ir rápido; − y ＋ (o escribirla) para afinar la décima,
  // que con la barra cuesta acertar. Mantener − o ＋ pulsado sigue contando y
  // se guarda una sola vez al soltar.
  const rg = d.querySelector("#fn-rango"), num = d.querySelector("#fn-num"), letra = d.querySelector("#fn-r"), caja = d.querySelector(".reg-dial");
  const redondea = (n) => Math.min(10, Math.max(0, Math.round(n * 10) / 10));
  const pintaNota = (n, { tecleando = false } = {}) => {
    const r = rango(n);
    if (!tecleando) num.value = n == null ? "" : fmtNota(n);
    letra.textContent = r ? r.r : "";
    caja.className = "reg-dial " + (r ? r.clase : "sin-nota") + (arrastrando ? " arrastrando" : "");
    caja.style.setProperty("--nota", n ?? 0);
    if (n != null) { rg.value = n; rg.removeAttribute("data-vacia"); } else rg.setAttribute("data-vacia", "1");
    d.querySelector("[data-sin-nota]").textContent = n == null ? "Sin nota" : "Quitar nota";
  };
  let alNota = () => {};   // (los apartados: «Ponerla como nota» según la nota)
  const guardaNota = (n) => {
    const antes = e().nota;
    if (n === antes) return;
    pon({ nota: n });
    alNota();
    if (n >= 10 && (antes == null || antes < 10)) tarjetaTitulo({ jp: "傑作", linea1: "OBRA MAESTRA", linea2: e().titulo, clase: "oro" });
  };
  rg.addEventListener("input", () => pintaNota(+rg.value));
  // La barra de nota: la posición del puntero a lo largo de la barra da la
  // nota (fuera de ella, el extremo más cercano). Se pinta mientras
  // arrastras y se guarda al soltar.
  let arrastrando = false;
  const dial = d.querySelector("[data-dial]");
  const notaDe = (ev) => {
    const c = dial.getBoundingClientRect();
    return redondea(Math.max(0, Math.min(1, (ev.clientX - c.left) / c.width)) * 10);
  };
  gestoDial(dial, {
    mueve: (ev) => { arrastrando = true; pintaNota(notaDe(ev)); },
    suelta: (ev) => { arrastrando = false; const n = notaDe(ev); pintaNota(n); guardaNota(n); },
    cancela: () => { arrastrando = false; pintaNota(e().nota); },
  });
  rg.addEventListener("change", () => guardaNota(redondea(+rg.value)));
  d.querySelector("[data-sin-nota]").addEventListener("click", () => { if (e().nota != null) { pon({ nota: null }); pintaNota(null); alNota(); } });

  // − / ＋
  let enCurso = null, repite = null;
  const paso = (dir) => { enCurso = redondea((enCurso ?? e().nota ?? +rg.value) + dir / 10); pintaNota(enCurso); };
  const suelta = () => {
    clearTimeout(repite); clearInterval(repite);
    if (enCurso != null) { guardaNota(enCurso); enCurso = null; }
  };
  d.querySelectorAll("[data-paso]").forEach((b) => {
    const dir = +b.dataset.paso;
    b.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      b.setPointerCapture(ev.pointerId);
      paso(dir);
      repite = setTimeout(() => { repite = setInterval(() => paso(dir), 80); }, 420);
    });
    b.addEventListener("pointerup", suelta);
    b.addEventListener("pointercancel", suelta);
    // Con teclado (Intro o espacio sobre el botón) llega un clic sin puntero
    b.addEventListener("click", (ev) => { if (ev.detail === 0) { paso(dir); suelta(); } });
  });

  // Escribirla: admite coma o punto; Intro o salir del campo guarda, Esc deshace
  const leeTecleada = () => {
    const t = num.value.trim().replace(",", ".");
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? redondea(n) : undefined;
  };
  num.addEventListener("focus", () => num.select());
  num.addEventListener("input", () => { const n = leeTecleada(); if (n != null) pintaNota(n, { tecleando: true }); });
  num.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); num.blur(); }
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); num.value = ""; pintaNota(e().nota); num.blur(); }
    if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); paso(ev.key === "ArrowUp" ? 1 : -1); suelta(); }
  });
  num.addEventListener("blur", () => {
    const n = leeTecleada();
    // Vacío o algo que no es un número: se queda la nota que había
    if (n == null) { pintaNota(e().nota); return; }
    pintaNota(n);
    guardaNota(n);
  });

  // 1.0 (T): compartir como imagen (el módulo, al pulsar)
  d.querySelector("[data-comparte-t]")?.addEventListener("click", async () => {
    try { (await import("./compartir.js")).abre(e()); } catch (err) { aviso("No se pudo abrir: " + legible(err)); }
  });

  // 1.0 (H): apartados. Mover la barra solo pinta; al soltar se guarda (con la
  // nota, si iba con la media: así se deshace de una vez)
  const ap = d.querySelector("[data-apart]");
  if (ap) {
    let nuevos = [];   // añadidos en esta ficha y aún sin nota
    const caja = ap.querySelector("[data-ap-filas]");
    const pintaAp = () => {
      const a = e().apartados || {}, media = mediaApartados(e().apartados);
      nuevos = nuevos.filter((k) => a[k] == null);
      caja.innerHTML = filasAp(a, nuevos);
      ap.querySelector("[data-ap-media]").textContent = fmtAp(media);
      ap.querySelector("[data-ap-nota]").hidden = media == null || media === e().nota;
      ap.querySelector("#ap-ideas").innerHTML = ideasAp(a).map((n) => `<option value="${esc(n)}">`).join("");
    };
    const guardaAp = (k, v) => {
      const x = e(), antes = x.apartados || {};
      if (v == null) nuevos = nuevos.filter((n) => n !== k);
      if (antes[k] === v || (v == null && antes[k] == null)) return pintaAp();
      const nuevosAp = { ...antes };
      if (v == null) delete nuevosAp[k]; else nuevosAp[k] = v;
      const apartados = Object.keys(nuevosAp).length ? nuevosAp : null;
      const cambios = { apartados };
      // La nota sigue a la media si no tenía o si era la media de antes
      const mediaAntes = mediaApartados(x.apartados), media = mediaApartados(apartados);
      if (media != null && (x.nota == null || x.nota === mediaAntes)) cambios.nota = media;
      pon(cambios);
      if (cambios.nota != null) {
        pintaNota(cambios.nota);
        if (cambios.nota >= 10 && (x.nota == null || x.nota < 10)) tarjetaTitulo({ jp: "傑作", linea1: "OBRA MAESTRA", linea2: x.titulo, clase: "oro" });
      }
      pintaAp();
    };
    // Las filas se repintan: los eventos, en la caja
    caja.addEventListener("input", (ev) => {
      const r = ev.target.closest("input[type=range]"); if (!r) return;
      const f = r.closest("[data-ap]");
      f.classList.remove("vacia"); f.querySelector("[data-ap-val]").textContent = fmtAp(+r.value); r.style.setProperty("--v", +r.value);
    });
    caja.addEventListener("change", (ev) => {
      const r = ev.target.closest("input[type=range]"); if (r) guardaAp(r.closest("[data-ap]").dataset.ap, Math.round(+r.value * 2) / 2);
    });
    caja.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ap-quita]"); if (b) guardaAp(b.closest("[data-ap]").dataset.ap, null);
    });
    ap.querySelector("[data-ap-nuevo]").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const campo = ev.currentTarget.querySelector("input"), k = claveApartado(campo.value);
      if (!k) return campo.focus();
      const a = e().apartados || {};
      const ya = caja.querySelector(`[data-ap="${CSS.escape(k)}"]`);
      if (!ya) {
        const n = Object.keys(a).length + nuevos.filter((x) => a[x] == null).length;
        if (n >= MAX_APARTADOS) return aviso(`Como mucho ${MAX_APARTADOS} apartados por título.`);
        nuevos.push(k); pintaAp();
      }
      campo.value = "";
      const fila = caja.querySelector(`[data-ap="${CSS.escape(k)}"]`);
      fila?.querySelector("input[type=range]")?.focus();
      fila?.classList.add("recien"); setTimeout(() => fila?.classList.remove("recien"), 1200);
    });
    ap.querySelector("[data-ap-nota]").addEventListener("click", () => {
      const m = mediaApartados(e().apartados);
      if (m == null) return;
      guardaNota(m); pintaNota(m); pintaAp();
    });
    alNota = pintaAp;
  }

  // Progreso: los segmentos (o la barra continua) se encienden hasta el
  // episodio en el que vas; pulsar uno marca hasta ahí (pulsar el último
  // encendido lo apaga, para corregir un episodio de más)
  const prog = d.querySelector("#fi-prog"), segs = d.querySelector("[data-segs]");
  function pintaBarra() {
    if (!segs) return;
    const x = e(), total = totalDe(x), v = x.progreso || 0;
    if (segs.classList.contains("continua")) segs.querySelector(".reg-lleno").style.width = Math.min(100, v / total * 100) + "%";
    else segs.querySelectorAll("[data-seg]").forEach((s) => s.classList.toggle("on", +s.dataset.seg <= v));
  }
  segs?.addEventListener("click", (ev) => {
    const total = totalDe(e());
    const s = ev.target.closest("[data-seg]");
    if (s) { const k = +s.dataset.seg; return ponProg(k === (e().progreso || 0) ? k - 1 : k); }
    const c = segs.getBoundingClientRect();
    ponProg(Math.round((ev.clientX - c.left) / c.width * total));
  });
  const ponProg = (v) => {
    const x = e(), { cambios, termina } = cambiosProgreso(x, v);
    prog.value = cambios.progreso;
    prog.style.setProperty("--d", String(cambios.progreso).length);
    if (termina) celebra(x);
    pon(cambios, { agrupa: true });
    pintaBarra();
    if (cambios.mes) pintaCuando();
    if (cambios.estado) pintaEstado(cambios.estado);
    pintaAlDia?.();
  };
  d.querySelectorAll("[data-ep]").forEach((b) => b.addEventListener("click", () => ponProg((+prog.value || 0) + +b.dataset.ep)));
  prog?.addEventListener("change", () => ponProg(+prog.value || 0));
  // Al día: hasta el último episodio emitido (solo se ve si vas por detrás)
  const ad = d.querySelector("[data-aldia]");
  const pintaAlDia = () => { if (ad) ad.hidden = !(seEmite(e()) && (emitidos(e()) ?? 0) > (e().progreso || 0)); };
  ad?.addEventListener("click", () => { const em = emitidos(e()); if (em != null) ponProg(em); pintaAlDia(); });
  // El campo mide lo que el número, para que "12 / 222" quede centrado
  prog?.addEventListener("input", () => prog.style.setProperty("--d", Math.max(1, prog.value.length)));

  // Cuándo
  const cu = d.querySelector("#fi-cuando"), inAnio = d.querySelector("#fi-anio");
  function pintaCuando() {
    const x = e(), sin = !x.anio;
    cu.classList.toggle("atemporal", sin);
    inAnio.value = x.anio || "";
    const at = cu.querySelector("[data-atemporal]");
    at.classList.toggle("on", sin); at.setAttribute("aria-pressed", sin);
    const sm = cu.querySelector("#fi-mes");
    sm.value = !sin && x.mes ? String(x.mes) : "";
    const dsp = sm.nextElementSibling;
    if (dsp?.matches(".dsp-btn")) dsp.querySelector(".dsp-v").textContent = sm.selectedOptions[0]?.textContent || "Sin mes";
  }
  const hoy = () => new Date();
  const ponCuando = (cambios) => { pon(cambios); pintaCuando(); };
  const ponAnio = (a) => ponCuando({ anio: Math.min(hoy().getFullYear() + 1, Math.max(1960, a)) });
  // Desde Atemporal, ◀ ▶ empiezan en el año actual
  cu.querySelectorAll("[data-cu-anio]").forEach((b) => b.addEventListener("click", () => {
    const a = e().anio;
    ponAnio(a ? a + +b.dataset.cuAnio : hoy().getFullYear());
  }));
  inAnio.addEventListener("focus", () => inAnio.select());
  inAnio.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); inAnio.blur(); } });
  inAnio.addEventListener("change", () => {
    const v = inAnio.value.trim();
    if (!v) return ponCuando({ anio: null, mes: null });
    const a = parseInt(v, 10);
    if (a >= 1960) ponAnio(a); else pintaCuando();
  });
  cu.querySelector(".cu-que")?.addEventListener("click", () => cierra());   // el «?» lleva a la ayuda: la ficha se cierra
  cu.querySelector("#fi-mes").addEventListener("change", (ev) => {
    const mes = +ev.target.value || null;
    if (!e().anio) ponCuando(mes ? { anio: hoy().getFullYear(), mes } : {});
    else ponCuando({ mes });
  });
  cu.querySelector("[data-atemporal]").addEventListener("click", () => {
    if (e().anio) ponCuando({ anio: null, mes: null });
    else ponCuando({ anio: hoy().getFullYear(), mes: hoy().getMonth() + 1 });
  });

  // Campos sueltos
  d.querySelector("#fi-tipo").addEventListener("change", (ev) => pon({ tipo: ev.target.value }));
  // Se guardan al rato de dejar de teclear, o al momento al salir del campo
  // (cerrar la ficha o la app justo después de escribir no pierde nada)
  const h2 = d.querySelector(".fi-tit h2");
  const alTeclear = (campo, ms, guarda) => {
    let t = null;
    const ya = () => { if (t == null) return; clearTimeout(t); t = null; if (e()) guarda(campo.value); };
    campo.addEventListener("input", () => { clearTimeout(t); t = setTimeout(ya, ms); });
    campo.addEventListener("change", ya);
    campo.addEventListener("blur", ya);
    d.addEventListener("close", ya, { once: true });
    addEventListener("pagehide", ya, { once: true, capture: true });   // antes que el guardado de almacen.js
  };
  alTeclear(d.querySelector("#fi-titulo"), 400, (v) => { v = v.trim(); if (v) { pon({ titulo: v }, { agrupa: true }); h2.textContent = v; } });
  // El comentario: la caja crece con lo que escribes (hasta media pantalla) y
  // cuenta los caracteres sobre 600, el límite de la base de datos
  const com = d.querySelector("#fi-com"), comN = d.querySelector("#fi-com-n");
  const ajustaCom = () => { com.style.height = "auto"; com.style.height = Math.min(com.scrollHeight + 2, innerHeight * .5) + "px"; comN.textContent = `${com.value.length}/600`; comN.classList.toggle("casi", com.value.length >= 550); comN.hidden = com.value.length < 500; };   // 22-12: solo cerca del límite
  com.addEventListener("input", ajustaCom);
  requestAnimationFrame(ajustaCom);
  // Reescribirlo quita el «oculto por spoiler» (lo hace también la base de datos)
  // 1.0 (AK-3): que se vea que el comentario se guarda solo, justo debajo
  const comOk = d.querySelector("#fi-com-ok");
  let tComOk = null, nCom = 0;
  alTeclear(com, 500, async (v) => {
    pon({ comentario: v, ...(e().oculto ? { oculto: false } : {}) }, { agrupa: true }); d.querySelector("#fi-com-oculto")?.remove();
    if (!comOk) return;
    const n = ++nCom; clearTimeout(tComOk); comOk.className = "fi-com-ok"; comOk.textContent = "Guardando…";
    try { await guardadoNube(); } catch {}
    if (n !== nCom || !comOk.isConnected) return;
    comOk.className = "fi-com-ok si"; comOk.textContent = "✓ Guardado";
    tComOk = setTimeout(() => { comOk.textContent = ""; comOk.className = "fi-com-ok"; }, 2500);
  });

  d.querySelector("[data-vincula]").addEventListener("click", () => alAbrirPaleta?.({ revincula: uid, texto: e().media ? tituloApi(e().media) : e().titulo }));
  // Borrar está arriba, junto al título del registro (Eric, 3-12: abajo no se
  // encontraba). 1.0 (AK-6): borra al momento y deja 8 s para deshacerlo. Antes
  // pedía confirmación durante 3,5 s y, si tardabas, parecía que no hacía nada.
  // 1.0 (D): «Solo yo». Se repinta la ficha (la nota de arriba) y se avisa
  d.querySelector("[data-solo-yo]")?.addEventListener("click", () => {
    const si = !e().soloYo, t = e().titulo;
    actualiza(uid, { soloYo: si });
    const op = operacion();
    pintaSolo(d, si);
    aviso(si ? `«${t}»: solo lo ves tú.` : `«${t}» vuelve a estar a la vista de quien ve tu archivo.`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) pintaSolo(d, Boolean(e()?.soloYo)); } });
  });
  d.querySelector("[data-borra]").addEventListener("click", () => {
    const t = e().titulo;
    borra(uid); d.close();
    const op = operacion();
    aviso(`«${t}» borrado.`, { accion: "Deshacer", dura: 8000, alPulsar: () => { if (deshaz(op)) aviso("Recuperado."); } });
  });
}

function pintaSolo(d, si) {
  const b = d.querySelector("[data-solo-yo]"), n = d.querySelector(".fi-solo-nota");
  if (b) { b.classList.toggle("on", si); b.setAttribute("aria-pressed", si); b.textContent = si ? "🔒 Solo yo" : "🔓 Visible"; }
  if (n) n.hidden = !si;
}

async function cargaDetalle(d, id) {
  const caja = d.querySelector("#fi-det"), donde = d.querySelector("#fi-donde");
  let x;
  try { x = await detalle(id); }
  catch (err) { donde?.remove(); if (caja.isConnected) caja.innerHTML = `<p class="tenue fi-error">No se pudo descargar el expediente de AniList (${esc(legible(err))}).</p>`; return; }
  if (!caja.isConnected || !d.open) return;
  if (donde) pintaDonde(donde, x);
  pintaTrailer(d.querySelector("#fi-trailer"), x?.trailer);
  // El estudio, pulsable cuando se sabe su id (AG)
  const est = x?.studios?.nodes?.[0], hueco = d.querySelector("[data-estudio]");
  if (hueco && Number.isInteger(est?.id) && est.id > 0 && est.name) { hueco.outerHTML = `<button class="fi-ir" data-ir="${esc(JSON.stringify({ estudio: { id: est.id, nombre: String(est.name).slice(0, 80) } }))}" title="Ver más de ${esc(est.name)} en Explorar">${esc(hueco.textContent)}</button>`; conectaIr(d); }
  if (!x) { caja.innerHTML = `<p class="tenue fi-error">AniList ya no tiene este título.</p>`; return; }
  const tags = (x.tags || []).filter((t) => !t.isMediaSpoiler && t.rank >= 60).slice(0, 10);
  const ranks = (x.rankings || []).filter((r) => r.allTime || r.rank <= 50).slice(0, 3);
  const rel = (x.relations?.edges || []).filter((r) => r.relationType !== "CHARACTER")
    .sort((a, b) => ordenRel(a) - ordenRel(b)).slice(0, 12);
  const pers = x.characters?.edges || [];
  caja.innerHTML = `
    ${x.description ? `<section class="fi-sec"><h3 class="p-tit"><span>Sinopsis</span><i>あらすじ</i></h3>
      <div class="fi-sinopsis corta">${htmlSeguro(x.description)}</div><button class="enlace fi-sin-mas" type="button" hidden>Ver más</button></section>` : ""}
    ${ranks.length || tags.length ? `<section class="fi-sec"><div class="fi-ranks">${ranks.map((r) => `<span class="rk">#${r.rank}<small>${esc(r.context)}${r.year && !r.allTime ? " " + r.year : ""}</small></span>`).join("")}</div>
      <div class="fi-tags">${tags.map((t) => `<span title="${t.rank}%">${esc(t.name)}</span>`).join("")}</div></section>` : ""}
    ${pers.length ? `<section class="fi-sec"><h3 class="p-tit"><span>Personajes</span><i>登場人物</i></h3>
      <div class="fi-pers">${pers.map((p) => `<figure>${p.node.image?.medium ? `<img src="${esc(p.node.image.medium)}" alt="" loading="lazy">` : ""}<figcaption>${esc(p.node.name.full)}<small>${p.role === "MAIN" ? "Principal" : p.role === "SUPPORTING" ? "Secundario" : "Extra"}</small></figcaption></figure>`).join("")}</div></section>` : ""}
    ${rel.length ? `<section class="fi-sec"><h3 class="p-tit"><span>Relacionados</span><i>関連</i></h3>
      <div class="fi-rel">${rel.map((r) => { const n = r.node; const ya = porMedia(n.id);
        return `<button class="rel ${ya ? "ya" : ""}" data-rel="${n.id}"><div class="rel-img">${n.coverImage ? `<img src="${esc(n.coverImage.large)}" alt="" loading="lazy">` : ""}</div>
          <span class="rel-t"><small>${RELACION[r.relationType] || r.relationType} · ${esc(formato(n) || "")}${n.seasonYear ? " · " + n.seasonYear : ""}</small>${esc(tituloApi(n))}</span>
          <em>${ya ? "✓" : "＋"}</em></button>`; }).join("")}</div></section>` : ""}`;
  // 22-12: la sinopsis, en cuatro líneas; «Ver más» solo si hay más
  const sin = caja.querySelector(".fi-sinopsis"), mas = caja.querySelector(".fi-sin-mas");
  if (sin && mas) {
    const mira = () => { if (sin.classList.contains("corta")) mas.hidden = sin.scrollHeight <= sin.clientHeight + 2; };
    requestAnimationFrame(mira);
    new ResizeObserver(mira).observe(sin);
    mas.addEventListener("click", () => { const corta = sin.classList.toggle("corta"); mas.textContent = corta ? "Ver más" : "Ver menos"; mas.hidden = false; });
  }
  caja.querySelectorAll("[data-rel]").forEach((b) => b.addEventListener("click", () => {
    const n = x.relations.edges.find((r) => r.node.id === +b.dataset.rel).node;
    const ya = porMedia(n.id);
    const { studios, ...resto } = n;
    abre(ya ? ya.uid : null, ya ? null : { ...resto, studio: studios?.nodes?.[0]?.name || null });
  }));
  // 1.0 (AI): «Si te gustó esto», al final
  const gusto = document.createElement("div");
  gusto.id = "fi-gusto";
  caja.append(gusto);
  pintaGusto(d, gusto, x);
}

// 1.0 (AI): «Si te gustó esto». Las recomendaciones de la gente de AniList
// para este título (las mismas que usa «Haz una mezcla», 7 días en la caché):
// 6, sin lo que ya tienes, ni lo de su misma saga, ni los géneros que no
// quieres ver. Se piden al llegar a esa parte de la ficha, no al abrirla: así
// abrir fichas no gasta cupo de AniList de más.
const GUSTO = 6;
// Las temporadas de una misma serie que AniList recomienda por separado
// («K-ON!» y «K-ON!! Season 2»): sale solo la primera. Se mira el nombre sin
// «Season 2», «2nd Season», «II» ni lo que va tras dos puntos. Si junta dos que
// no eran lo mismo, solo se pierde una recomendación.
export const claveSerie = (m) => String(m?.title?.romaji || m?.title?.english || "").toLowerCase()
  .replace(/\b(season|part|cour)\s*\d+\b|\b\d+(st|nd|rd|th)\s+season\b|\bfinal season\b/g, "")
  .replace(/^(.{4,}?):.*$/, "$1").trim().replace(/\s+(iii|ii|iv|\d)$/, "").replace(/[^a-z0-9]/g, "");
function pintaGusto(d, caja, x) {
  const ver = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    ver.disconnect();
    carga();
  }, { root: d, rootMargin: "0px 0px 400px 0px" });   // la ficha se desplaza por dentro: se vigila ella, no la ventana
  caja.classList.add("gu-espera");
  ver.observe(caja);
  async function carga() {
    let l;
    try { l = (await recomendaciones([x.id])).get(x.id) || []; } catch { return; }
    if (!caja.isConnected || !d.open) return;
    caja.classList.remove("gu-espera");
    const fuera = new Set([x.id, ...(x.relations?.edges || []).map((r) => r.node?.id)]);
    const series = new Set([claveSerie(x)]);
    const vale = l.map((r) => r.media).filter((m) => {
      if (!m?.id || fuera.has(m.id) || porMedia(m.id) || escondido(m)) return false;
      const k = claveSerie(m);
      if (k && series.has(k)) return false;
      if (k) series.add(k);
      return true;
    }).slice(0, GUSTO);
    if (!vale.length) { caja.remove(); return; }
    caja.innerHTML = `<section class="fi-sec"><h3 class="p-tit"><span>Si te gustó esto</span><i>おすすめ</i><small>de la gente de AniList</small></h3>
      <div class="gu-fila">${vale.map((m) => `<div class="gu-c" data-gu="${m.id}">
        <button type="button" class="gu-ver" data-gu-ver title="Ver la ficha de ${esc(tituloApi(m))}">
          <span class="gu-img">${m.coverImage?.large ? `<img src="${esc(m.coverImage.large)}" alt="" loading="lazy">` : ""}</span>
          <span class="gu-t">${esc(tituloApi(m))}</span><small>${esc(formato(m) || "")}${m.seasonYear ? " · " + m.seasonYear : ""}</small>
        </button>
        <button type="button" class="gu-anade" data-gu-anade>＋ Pendiente</button>
      </div>`).join("")}</div></section>`;
    caja.addEventListener("click", (ev) => {
      const c = ev.target.closest("[data-gu]");
      if (!c) return;
      const m = vale.find((y) => y.id === +c.dataset.gu);
      if (!m) return;
      if (ev.target.closest("[data-gu-ver]")) { const ya = porMedia(m.id); abre(ya ? ya.uid : null, ya ? null : m); return; }
      const b = ev.target.closest("[data-gu-anade]");
      if (!b || b.disabled) return;
      const e = porMedia(m.id) || anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente", generos: m.genres || [] });
      b.disabled = true; b.textContent = "✓ Pendiente";
      const op = operacion();
      aviso(`«${e.titulo}» → Pendiente.`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) { aviso("Deshecho."); b.disabled = false; b.textContent = "＋ Pendiente"; } } });
    });
  }
}

// Dónde verlo. Los enlaces vienen en la misma petición que la sinopsis (no
// cuesta ninguna más) y el hueco está puesto desde que se abre la ficha, así
// que al llegar no se mueve nada. AniList no dice en qué países vale cada
// enlace: delante van las plataformas que funcionan en España y el resto
// (Hulu, Bilibili TV, los canales de YouTube para Asia…) se queda tras «＋N».
const EN_ESPANA = new Map([["Crunchyroll", "Crunchyroll"], ["Netflix", "Netflix"], ["Amazon Prime Video", "Prime Video"], ["Prime Video", "Prime Video"],
  ["Disney Plus", "Disney+"], ["Max", "HBO Max"], ["Apple TV+", "Apple TV+"], ["YouTube", "YouTube"]]);
const OTRA_ZONA = /asia|india|\b(?:jp|us|gb|in)\b/i;
export function plataformas(x) {
  const aqui = new Map(), fuera = new Map();
  for (const l of x?.externalLinks || []) {
    if (l.type !== "STREAMING" || l.isDisabled || !l.site) continue;
    const url = String(l.url || "").replace(/^http:/i, "https:");
    if (!/^https:\/\//i.test(url)) continue;
    const nombre = EN_ESPANA.get(l.site), grupo = nombre && !OTRA_ZONA.test(l.notes || "") ? aqui : fuera;
    const clave = nombre || l.site;
    // Un enlace por plataforma; el del canal entero, solo si no hay otro
    const canal = /channel/i.test(l.notes || "");
    if (grupo.has(clave) && (canal || !grupo.get(clave).canal)) continue;
    grupo.set(clave, { nombre: clave, url, nota: l.notes || "", canal, color: /^#[0-9a-f]{6}$/i.test(l.color || "") ? l.color : "" });
  }
  // Las que ya están delante no se repiten detrás
  for (const k of aqui.keys()) fuera.delete(k);
  const orden = [...new Set(EN_ESPANA.values())];
  return { aqui: [...aqui.values()].sort((a, b) => orden.indexOf(a.nombre) - orden.indexOf(b.nombre)), fuera: [...fuera.values()] };
}

function pintaDonde(caja, x) {
  const { aqui, fuera } = plataformas(x);
  const chip = (p, oculto) => `<a class="fd-p" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" ${oculto ? "hidden" : ""} title="${esc(`Ver en ${p.nombre}${p.nota ? ` (${p.nota})` : ""}`)}"${p.color ? ` style="--p:${p.color}"` : ""}>${esc(p.nombre)}</a>`;
  // JustWatch (0.9.3, B17) no tiene API pública: un enlace a su buscador de
  // España con el título, que sí dice dónde está aquí (también para lo que
  // AniList no sabe)
  const t = x?.title?.english || x?.title?.romaji || caja.dataset.t || "";
  const jw = t ? `<a class="fd-p fd-jw" href="https://www.justwatch.com/es/buscar?q=${encodeURIComponent(t)}" target="_blank" rel="noopener noreferrer" title="Buscar «${esc(t)}» en JustWatch (España)">JustWatch ↗</a>` : "";
  if (!aqui.length && !fuera.length) { caja.innerHTML = `<span class="fd-nada">AniList no tiene dónde verlo</span>${jw}`; return; }
  caja.innerHTML = `<span class="fd-rot">${aqui.length ? "Ver en" : "Solo fuera de España"}</span>${aqui.map((p) => chip(p)).join("")}${
    fuera.length ? `<button class="fd-mas" aria-expanded="false" title="Otras que da AniList: no suelen funcionar en España">＋${fuera.length}</button>${fuera.map((p) => chip(p, true)).join("")}` : ""}${jw}`;
  caja.querySelector(".fd-mas")?.addEventListener("click", (ev) => {
    ev.currentTarget.remove();
    const otras = [...caja.querySelectorAll(".fd-p[hidden]")];
    otras.forEach((a) => { a.hidden = false; a.classList.add("fuera"); });
    otras[0]?.focus({ preventScroll: true });
  });
}

// La ficha lleva a Explorar (1.0, AG): cierra la ficha y abre Explorar con ese filtro
function conectaIr(d) {
  d.querySelectorAll("[data-ir]:not([data-ir-listo])").forEach((b) => {
    b.dataset.irListo = "1";
    b.addEventListener("click", async () => {
      let destino; try { destino = JSON.parse(b.dataset.ir); } catch { return; }
      const ex = await import("./vistas/temporada.js");
      ex.ir(destino);
      cierra();
      if (location.hash === "#/temporada") window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = "#/temporada";
    });
  });
}

// Tráiler (1.0, AF; Eric 17-12: «dentro de la ficha»). AniList lo da en la
// misma petición que la sinopsis. El reproductor (youtube-nocookie, ya en la
// CSP) se pone solo al pulsar: sin pulsar no se pide nada a YouTube ni deja
// cookies. Dailymotion no está en la CSP: un enlace.
export function trailerDe(tr) {
  if (tr?.site === "youtube" && /^[A-Za-z0-9_-]{11}$/.test(tr.id || "")) return { de: "yt", id: tr.id };
  if (tr?.site === "dailymotion" && /^[A-Za-z0-9]{5,12}$/.test(tr.id || "")) return { de: "dm", id: tr.id };
  return null;
}
function pintaTrailer(caja, tr) {
  const v = trailerDe(tr);
  if (!caja?.isConnected || !v) return;
  if (v.de === "dm") { caja.innerHTML = `<a class="btn fi-tr" href="https://www.dailymotion.com/video/${v.id}" target="_blank" rel="noopener noreferrer">▶ Tráiler ↗</a>`; return; }
  caja.innerHTML = `<button class="btn fi-tr" data-trailer aria-expanded="false">▶ Tráiler</button>`;
  const b = caja.querySelector("[data-trailer]");
  b.addEventListener("click", () => {
    const fila = caja.closest(".fi-fila"), ya = fila.querySelector(".fi-tr-caja");
    if (ya) { ya.remove(); b.textContent = "▶ Tráiler"; b.setAttribute("aria-expanded", "false"); return; }
    fila.insertAdjacentHTML("beforeend", `<div class="fi-tr-caja"><iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0" title="Tráiler" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`);
    b.textContent = "✕ Cerrar tráiler"; b.setAttribute("aria-expanded", "true");
  });
}

// Temporadas: la saga entera en orden, con lo que tienes de cada una. Lo que
// no tienes se abre como vista previa o se apunta como pendiente con ＋.
// 1.0 (Eric, 20-12): qué es cada una en su saga (la regla, en stats.js: papelDe)
const PAPEL = {
  c: { corto: "Canon", largo: "Canon: cuenta para la saga" },
  e: { corto: "Especial", largo: "Especial (OVA o especial): sale en la saga, pero no cuenta para darla por vista" },
  a: { corto: "Alternativa", largo: "Versión alternativa: cuenta como la misma que" },
};
function chipPapel(p, de = null, pos = null) {
  const t = p === "c" ? (pos ? `Canon · temporada ${pos[0]} de ${pos[1]}` : "Canon")
    : p === "e" ? "Especial · no cuenta para la saga" : `Versión alternativa${de ? ` de «${de}»` : ""}`;
  return `<span class="fi-papel fi-papel-${p}" data-papel title="${esc(PAPEL[p].largo)}">${esc(t)}</span>`;
}
const ESTADO_CORTO = { visto: "Vista", viendo: "Viendo", pausa: "En pausa", pendiente: "Pendiente", revisto: "Revista", abandonado: "Abandonada" };
async function cargaSaga(d, id) {
  const caja = d.querySelector("#fi-saga");
  let s;
  // Las sagas largas llegan en varios viajes: en cuanto se sabe que lo es, se
  // avisa y se va diciendo cuántas van
  const alAvanzar = (ids) => { if (caja?.isConnected && d.open && ids.length > 1 && ids.some((x) => !porMedia(x))) avisoBuscando(d, ids.length); };
  try { s = (await sagas([id], { alAvanzar })).get(id); } catch { quitaBuscando(d); return; }
  if (!caja?.isConnected || !d.open) return;
  if (!s || s.cadena.length < 2) return quitaBuscando(d);
  const tiene = s.cadena.filter((n) => porMedia(n.id)).length;
  // 1.0: qué es cada una (canon, especial, versión alternativa) y cuántas de las que cuentan tienes
  const pp = papeles(s.cadena), canon = s.cadena.filter((n) => pp.get(n.id).p === "c");
  const tieneC = canon.filter((n) => porMedia(n.id) || s.cadena.some((x) => pp.get(x.id).a === n.id && porMedia(x.id))).length;
  const nEsp = s.cadena.filter((n) => pp.get(n.id).p === "e").length;
  const titN = (n) => n.title.english || n.title.romaji || n.title.native || "";
  { const yo = pp.get(id), c = d.querySelector("[data-papel]"), nuevo = chipPapel(yo?.p || "c", yo?.p === "a" ? titN(s.cadena.find((x) => x.id === yo.a)) : null, yo?.p === "c" ? [canon.findIndex((x) => x.id === id) + 1, canon.length] : null);
    if (c) c.outerHTML = nuevo; else d.querySelector(".fi-meta")?.insertAdjacentHTML("beforeend", `<li>${nuevo}</li>`); }
  // El botón de la saga: para añadir lo que falta o, si ya está todo, para
  // poner una misma nota a lo que tienes visto
  const conTodo = tiene < s.cadena.length || s.cadena.some((n) => VISTAS.has(porMedia(n.id)?.estado));
  caja.innerHTML = `<section class="fi-sec fi-saga">
    <h3 class="p-tit"><span>Temporadas</span><i>シリーズ</i><small>${tieneC} de ${canon.length} en tu archivo${nEsp ? ` · ${nEsp} especial${nEsp === 1 ? "" : "es"} aparte` : ""}</small>
      ${conTodo ? `<button class="btn sg-todo" data-sg-todo aria-expanded="false">${tiene < s.cadena.length ? "⧉ Añadir la saga" : "⧉ Nota a la saga"}</button>` : ""}</h3>
    <ol class="sg-lista">${s.cadena.map((n, i) => {
      const mia = porMedia(n.id), es = mia ? ESTADOS[mia.estado] : null, r = mia ? rango(mia.nota) : null;
      const t = n.title.english || n.title.romaji || n.title.native || "";
      const extra = n.format && !["TV", "TV_SHORT", "ONA", "MANGA"].includes(n.format) ? FORMATOS[n.format] || n.format : null;
      const pa = pp.get(n.id);
      return `<li class="sg-item ${n.id === id ? "actual" : ""} ${mia ? "mia" : ""} sg-p-${pa.p}" style="--c:${es ? es.color : "var(--linea-2)"}">
        <button class="sg-abre" data-sg="${n.id}" title="${esc(t)}" ${n.id === id ? 'aria-current="true"' : ""}>
          <span class="sg-img">${n.coverImage?.large ? `<img src="${esc(n.coverImage.large)}" alt="" loading="lazy">` : ""}<b>${i + 1}</b></span>
          <span class="sg-t"><span class="sg-papel" title="${esc(PAPEL[pa.p].largo + (pa.p === "a" ? ` «${titN(s.cadena.find((x) => x.id === pa.a))}»` : ""))}">${PAPEL[pa.p].corto}</span><small>${esc([extra, n.seasonYear || (n.status === "NOT_YET_RELEASED" ? "Próx." : null)].filter(Boolean).join(" · "))}</small>
            <em>${mia ? `${ESTADO_CORTO[mia.estado]}${mia.nota != null ? ` · <i class="${r.clase}">${fmtNota(mia.nota)}</i>` : ""}` : "—"}</em></span>
        </button>
        ${mia ? "" : `<button class="sg-anade" data-sg-anade="${n.id}" title="Añadir a pendientes" aria-label="Añadir «${esc(t)}» a pendientes">＋</button>`}
      </li>`; }).join("")}</ol>
    <div class="sg-form" hidden></div>
  </section>`;
  caja.querySelector("[data-sg-todo]")?.addEventListener("click", (ev) => {
    const f = caja.querySelector(".sg-form"), abierto = !f.hidden;
    ev.currentTarget.setAttribute("aria-expanded", !abierto);
    if (abierto) { f.hidden = true; f.innerHTML = ""; return; }
    formSaga(d, id, s, f);
    f.hidden = false;
  });
  avisoSaga(d, s, tieneC, caja, canon.length);
  // La temporada abierta, a la vista dentro de la fila (sin mover la ficha)
  const lista = caja.querySelector(".sg-lista"), act = lista.querySelector(".actual");
  if (act) lista.scrollLeft = act.offsetLeft - lista.offsetLeft - (lista.clientWidth - act.offsetWidth) / 2;
  // Lo que no tienes llega con la ficha corta de la saga: antes de abrirlo o
  // añadirlo se pide la completa, como cualquier otro título
  const completa = async (nid) => (await refrescar([nid]))[0];
  caja.querySelectorAll("[data-sg]").forEach((b) => b.addEventListener("click", () => {
    const nid = +b.dataset.sg;
    if (nid === id) return;   // es la que ya tienes abierta
    abrePrevia(s.cadena.find((n) => n.id === nid));
  }));
  caja.querySelectorAll("[data-sg-anade]").forEach((b) => b.addEventListener("click", async () => {
    const nid = +b.dataset.sgAnade;
    b.disabled = true; b.textContent = "…";
    try {
      const m = await completa(nid);
      const ya = porMedia(nid);
      const e = ya || anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      aviso(`«${e.titulo}» a pendientes.`);
      cargaSaga(d, id);
    } catch (err) { aviso("AniList no responde: " + legible(err)); b.disabled = false; b.textContent = "＋"; }
  }));
}

// Aviso de saga arriba de la ficha, antes de tu registro: la gente no veía el
// botón de la sección Temporadas (más abajo) y no se enteraba de que podía
// añadir todas las temporadas de golpe. Solo si falta alguna.
function avisoBuscando(d, n) {
  const sitio = d.querySelector("#fi-saga-aviso");
  if (!sitio) return;
  const t = sitio.querySelector(".sg-buscando b");
  if (t) { t.lastChild.textContent = ` Saga de ${n} temporadas o más`; return; }
  sitio.innerHTML = `<div class="sg-aviso sg-buscando" role="status"><span class="sg-aviso-t"><b><i>⧉</i> Saga de ${n} temporadas o más</b><small>Buscando el resto…</small></span></div>`;
}
const quitaBuscando = (d) => d.querySelector(".sg-buscando")?.remove();

function avisoSaga(d, s, tiene, caja, n) {
  const sitio = d.querySelector("#fi-saga-aviso");
  if (!sitio) return;
  // 1.0: solo si falta alguna de las que cuentan (los especiales, aparte)
  if (tiene >= n) { sitio.innerHTML = ""; return; }
  const portadas = s.cadena.filter((x) => x.coverImage?.large).slice(0, 4);
  sitio.innerHTML = `<button class="sg-aviso" data-sg-aviso>
    <span class="sg-aviso-pila" style="--n:${portadas.length}" aria-hidden="true">${portadas.map((x, i) => `<img src="${esc(x.coverImage.large)}" alt="" style="--i:${i}">`).join("")}</span>
    <span class="sg-aviso-t"><b><i>⧉</i> Saga de ${n} temporadas</b>
      <small>${tiene ? `Tienes ${tiene}. Añade ${n - tiene === 1 ? "la que falta" : `las ${n - tiene} que faltan`} de una vez` : "Añádelas todas de una vez"}, con una sola nota para la saga entera.</small></span>
    <span class="sg-aviso-btn">Añadir la saga <i>▸</i></span>
  </button>`;
  sitio.querySelector("[data-sg-aviso]").addEventListener("click", () => {
    const f = caja.querySelector(".sg-form");
    if (f.hidden) caja.querySelector("[data-sg-todo]")?.click();
    caja.querySelector(".fi-saga").scrollIntoView({ behavior: reducido() ? "auto" : "smooth", block: "start" });
  });
}

// Añadir la saga entera de una vez: pensado para quien empieza a apuntar desde
// cero todo lo que ha visto. Una nota para toda la saga (y, si quieres, también
// para las temporadas que ya tenías vistas), un año o Atemporal, y todo entra
// en una sola operación que se deshace de golpe.
// Lo que aún no se ha estrenado no se marca de entrada (no puedes haberlo
// visto); si lo marcas, va a pendientes. Lo que está en emisión va a Viendo.
const VISTAS = new Set(["visto", "revisto", "viendo"]);
function formSaga(d, id, s, f) {
  const faltan = s.cadena.filter((n) => !porMedia(n.id));
  const tuyas = s.cadena.map((n) => porMedia(n.id)).filter((e) => e && VISTAS.has(e.estado));
  const titulo = (n) => n.title.english || n.title.romaji || n.title.native || "";
  const hoy = new Date().getFullYear();
  let estado = faltan.length ? "visto" : null, nota = null, anio = null;
  // Nota y comentario de cada temporada (opcional; Eric, 3-12): pisan la de la saga.
  // Con «una a una» abierto (0.9.9, Eric 12-12) no hay nota de saga: cada una
  // lleva su mini portada y su propia barra, y la que no tenga nota entra sin nota.
  const cada = new Map();   // id → { nota, com }
  let unaAUna = false;
  // 1.0: los especiales y las versiones alternativas, sin marcar de entrada (no cuentan para la saga)
  const pp = papeles(s.cadena);
  const marcadas = new Set(faltan.filter((n) => n.status !== "NOT_YET_RELEASED" && pp.get(n.id).p === "c").map((n) => n.id));
  // Cómo entra cada una según lo elegido
  const comoEntra = (n) => estado === "pendiente" || n.status === "NOT_YET_RELEASED" ? "pendiente" : n.status === "RELEASING" ? "viendo" : "visto";

  f.innerHTML = `
    ${faltan.length ? `<div class="sgf-fila">
      <span class="sgf-etq">Entran como</span>
      <div class="sgf-estados" role="radiogroup" aria-label="Estado de las que añades">
        ${["visto", "pendiente"].map((k) => `<button role="radio" data-sgf-estado="${k}" style="--c:${ESTADOS[k].color}"><i>${ESTADOS[k].jp}</i>${k === "visto" ? "Vistas" : "Pendientes"}</button>`).join("")}
      </div></div>
    <div class="sgf-fila">
      <span class="sgf-etq">Temporadas <small data-sgf-n></small></span>
      <div class="sgf-lista">${faltan.map((n) => `<button class="sgf-t" data-sgf-t="${n.id}" title="${esc(titulo(n))}">
        <span class="sgf-caja"></span><b>${s.cadena.indexOf(n) + 1}</b><span class="sgf-nom">${esc(titulo(n))}${pp.get(n.id).p !== "c" ? ` <em class="sgf-papel">${PAPEL[pp.get(n.id).p].corto}</em>` : ""}</span><small data-sgf-como="${n.id}"></small></button>`).join("")}</div>
    </div>` : ""}
    <div class="sgf-fila" data-sgf-solo-visto data-sgf-nota-saga>
      <span class="sgf-etq">Nota para toda la saga</span>
      <div class="reg-dial sin-nota" style="--nota:0">
        <div class="dial-lectura">
          <button class="fn-paso" data-sgf-paso="-1" aria-label="Bajar una décima">−</button>
          <span class="dial-centro"><input id="sgf-num" inputmode="decimal" autocomplete="off" maxlength="4" placeholder="—" aria-label="Nota de la saga, escríbela, arrastra la barra o usa − y ＋"><i></i></span>
          <button class="fn-paso" data-sgf-paso="1" aria-label="Subir una décima">＋</button>
        </div>
        <div class="dial-pista">
          <div class="dial" data-sgf-dial title="Arrastra para puntuar"><span class="dial-aro" aria-hidden="true"></span><span class="dial-aguja" aria-hidden="true"><i></i></span></div>
          <button class="enlace" data-sgf-sin-nota>Sin nota</button>
        </div>
      </div>
      ${tuyas.length ? `<label class="sgf-tambien"><input type="checkbox" data-sgf-tambien ${faltan.length ? "" : "checked"}>
        ${faltan.length ? "También a" : "A"} ${tuyas.length === 1 ? "la que ya tienes vista" : `las ${tuyas.length} que ya tienes vistas`}
        <small>(${tuyas.map((e) => fmtNota(e.nota)).join(" · ")})</small></label>` : ""}
    </div>
    ${faltan.length ? `<div class="sgf-fila" data-sgf-solo-visto>
      <details class="sgf-cada"><summary><i aria-hidden="true">各</i><span>Nota y comentario por temporada<small>Puntúa cada una por separado (si no, vale la de la saga)</small></span></summary>
        <div class="sgf-cada-l" data-sgf-cada></div></details>
    </div>` : ""}
    ${faltan.length ? `<div class="sgf-fila" data-sgf-solo-visto>
      <span class="sgf-etq">Cuándo las viste</span>
      <div class="cuando ${anio ? "" : "atemporal"}"><div class="cu-cab">
        <div class="cu-anio"><button data-sgf-anio="-1" aria-label="Año anterior">◀</button>
          <input id="sgf-anio" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="∞" aria-label="Año"><button data-sgf-anio="1" aria-label="Año siguiente">▶</button></div>
        <button class="cu-atemporal on" data-sgf-atemporal aria-pressed="true" title="Sin fecha: no importa cuándo">∞ Atemporal</button>
      </div></div>
    </div>` : ""}
    <div class="fi-acc"><button class="btn primario" data-sgf-ok></button><button class="btn" data-sgf-cancela>Cancelar</button></div>`;

  const $f = (q) => f.querySelector(q), $$f = (q) => f.querySelectorAll(q);
  const tambien = () => $f("[data-sgf-tambien]")?.checked || false;
  const pinta = () => {
    $$f("[data-sgf-estado]").forEach((b) => { const on = b.dataset.sgfEstado === estado; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    for (const n of faltan) {
      const b = $f(`[data-sgf-t="${n.id}"]`), on = marcadas.has(n.id);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
      const como = comoEntra(n);
      $f(`[data-sgf-como="${n.id}"]`).textContent = n.status === "NOT_YET_RELEASED" ? "Sin estrenar" : como === "viendo" ? "En emisión → Viendo" : "";
    }
    const nSel = marcadas.size;
    if ($f("[data-sgf-n]")) $f("[data-sgf-n]").textContent = `${nSel} de ${faltan.length}`;
    // Nota y fecha solo tienen sentido si entran como vistas (o para las que ya tienes)
    const conVisto = estado === "visto" || !faltan.length;
    $$f("[data-sgf-solo-visto]").forEach((x) => (x.hidden = !conVisto));
    // Una a una: sin la barra de la saga
    const ns = $f("[data-sgf-nota-saga]"); if (ns) ns.hidden = !conVisto || unaAUna;
    // La misma barra de nota que en Tu registro
    const r = rango(nota), caja = $f(".reg-dial");
    caja.className = "reg-dial " + (r ? r.clase : "sin-nota") + (arrastrando ? " arrastrando" : "");
    caja.style.setProperty("--nota", nota ?? 0);
    $f(".dial-centro i").textContent = r ? r.r : "";
    $f("[data-sgf-sin-nota]").textContent = nota == null ? "Sin nota" : "Quitar nota";
    const cu = $f(".cuando");
    if (cu) {
      cu.classList.toggle("atemporal", !anio);
      $f("#sgf-anio").value = anio || "";
      const at = $f("[data-sgf-atemporal]"); at.classList.toggle("on", !anio); at.setAttribute("aria-pressed", !anio);
    }
    pintaCada();
    const ok = $f("[data-sgf-ok]");
    const nTambien = conVisto && nota != null && tambien() && !unaAUna ? tuyas.length : 0;
    ok.disabled = !nSel && !nTambien;
    ok.textContent = nSel ? `Añadir ${nSel === 1 ? "1 temporada" : nSel + " temporadas"}${nTambien ? ` · nota a ${nTambien} más` : ""}` : nTambien ? `Poner ${fmtNota(nota)} a ${nTambien === 1 ? "1 temporada" : nTambien + " temporadas"}` : faltan.length ? "Marca alguna temporada" : "Elige una nota";
  };
  // Una fila por cada temporada marcada que no entra como pendiente. Solo se
  // rehace si cambia cuáles son (si no, se perdería lo que estás escribiendo)
  let firmaCada = "";
  function pintaCada() {
    const caja = $f("[data-sgf-cada]");
    if (!caja) return;
    const l = faltan.filter((n) => marcadas.has(n.id) && comoEntra(n) !== "pendiente");
    const firma = l.map((n) => n.id).join() + "|" + (nota ?? "") + "|" + unaAUna;
    if (firma === firmaCada) return;
    firmaCada = firma;
    caja.innerHTML = l.length ? l.map((n) => { const x = cada.get(n.id) || {}, num = s.cadena.indexOf(n) + 1, img = n.coverImage?.large || n.coverImage?.medium;
      return `<div class="sgf-c">
        <span class="sgf-c-img">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<b>${num}</b>`}</span>
        <span class="sgf-nom"><b>${num}</b> ${esc(titulo(n))}</span>
        <span class="sgf-c-nota">
          <input type="range" data-sgf-cr="${n.id}" min="0" max="10" step="0.1" value="${x.nota ?? 0}" ${x.nota == null ? "data-vacia" : ""} aria-label="Nota de la temporada ${num}">
          <input data-sgf-cn="${n.id}" inputmode="decimal" autocomplete="off" maxlength="4" placeholder="${nota == null || unaAUna ? "—" : fmtNota(nota)}" value="${x.nota == null ? "" : fmtNota(x.nota)}" aria-label="Nota de la temporada ${num} (escrita)">
        </span>
        <textarea data-sgf-cc="${n.id}" rows="2" maxlength="600" placeholder="Comentario (opcional)" aria-label="Comentario de la temporada ${num}">${esc(x.com || "")}</textarea></div>`; }).join("")
      : `<p class="tenue">Marca alguna temporada que entre como vista.</p>`;
    // La barra y la cifra de cada temporada van a la par
    const pon = (id, v) => {
      cada.set(id, { ...cada.get(id), nota: v });
      const r = caja.querySelector(`[data-sgf-cr="${id}"]`), i = caja.querySelector(`[data-sgf-cn="${id}"]`);
      if (r) { r.value = v ?? 0; r.toggleAttribute("data-vacia", v == null); }
      if (i && document.activeElement !== i) i.value = v == null ? "" : fmtNota(v);
    };
    caja.querySelectorAll("[data-sgf-cn]").forEach((i) => i.addEventListener("change", () => {
      const t = i.value.trim().replace(",", "."), v = t && Number.isFinite(+t) ? Math.min(10, Math.max(0, Math.round(+t * 10) / 10)) : null;
      i.value = v == null ? "" : fmtNota(v);
      pon(+i.dataset.sgfCn, v);
    }));
    caja.querySelectorAll("[data-sgf-cr]").forEach((r) => r.addEventListener("input", () => pon(+r.dataset.sgfCr, Math.round(+r.value * 10) / 10)));
    caja.querySelectorAll("[data-sgf-cc]").forEach((t) => t.addEventListener("input", () => cada.set(+t.dataset.sgfCc, { ...cada.get(+t.dataset.sgfCc), com: t.value.slice(0, 600) })));
  }
  const num = $f("#sgf-num");
  let arrastrando = false;
  const redondea = (n) => Math.min(10, Math.max(0, Math.round(n * 10) / 10));
  const ponNota = (n) => { nota = n == null ? null : redondea(n); num.value = nota == null ? "" : fmtNota(nota); pinta(); };

  $$f("[data-sgf-estado]").forEach((b) => b.addEventListener("click", () => {
    estado = b.dataset.sgfEstado;
    // Pendientes: también lo que no se ha estrenado; vistas: lo de antes
    marcadas.clear();
    faltan.filter((n) => estado === "pendiente" || n.status !== "NOT_YET_RELEASED").forEach((n) => marcadas.add(n.id));
    pinta();
  }));
  $$f("[data-sgf-t]").forEach((b) => b.addEventListener("click", () => {
    const nid = +b.dataset.sgfT;
    marcadas.has(nid) ? marcadas.delete(nid) : marcadas.add(nid);
    pinta();
  }));
  $$f("[data-sgf-paso]").forEach((b) => b.addEventListener("click", () => ponNota((nota ?? 7) + +b.dataset.sgfPaso / 10)));
  // Arrastrar la barra: la posición a lo ancho da la nota
  const dial = $f("[data-sgf-dial]");
  const notaDe = (ev) => { const c = dial.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - c.left) / c.width)) * 10; };
  gestoDial(dial, {
    mueve: (ev) => { arrastrando = true; ponNota(notaDe(ev)); },
    suelta: (ev) => { arrastrando = false; ponNota(notaDe(ev)); },
    cancela: () => { arrastrando = false; pinta(); },
  });
  $f("[data-sgf-sin-nota]").addEventListener("click", () => { if (nota != null) ponNota(null); });
  num.addEventListener("focus", () => num.select());
  num.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); num.blur(); } });
  num.addEventListener("change", () => {
    const t = num.value.trim().replace(",", ".");
    ponNota(t && Number.isFinite(+t) ? +t : null);
  });
  $f("[data-sgf-tambien]")?.addEventListener("change", pinta);
  $f(".sgf-cada")?.addEventListener("toggle", (ev) => { unaAUna = ev.currentTarget.open; pinta(); });
  $$f("[data-sgf-anio]").forEach((b) => b.addEventListener("click", () => {
    anio = Math.min(hoy, Math.max(1960, anio ? anio + +b.dataset.sgfAnio : hoy)); pinta();
  }));
  $f("[data-sgf-atemporal]")?.addEventListener("click", () => { anio = anio ? null : hoy; pinta(); });
  const inAnio = $f("#sgf-anio");
  inAnio?.addEventListener("focus", () => inAnio.select());
  inAnio?.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); inAnio.blur(); } });
  inAnio?.addEventListener("change", () => {
    const a = parseInt(inAnio.value, 10);
    anio = a >= 1960 ? Math.min(hoy, a) : null; pinta();
  });
  $f("[data-sgf-cancela]").addEventListener("click", () => d.querySelector("[data-sg-todo]")?.click());

  $f("[data-sgf-ok]").addEventListener("click", async (ev) => {
    const b = ev.currentTarget;
    const conVisto = estado === "visto" || !faltan.length;
    const ids = faltan.filter((n) => marcadas.has(n.id)).map((n) => n.id);
    b.disabled = true; b.textContent = "Consultando AniList…";
    // Lo que no tienes llega con la ficha corta de la saga: se pide la completa
    // de todas en una sola consulta (AniList cuenta peticiones, no títulos)
    let fichas = [];
    try { fichas = ids.length ? await refrescar(ids) : []; }
    catch (err) { aviso("AniList no responde: " + legible(err)); pinta(); return; }
    const porId = new Map(fichas.map((m) => [m.id, m]));
    const lista = [];
    for (const nid of ids) {
      const m = porId.get(nid), n = s.cadena.find((x) => x.id === nid);
      if (!m || porMedia(nid)) continue;   // AniList no la dio, o se añadió mientras tanto
      const como = comoEntra(n);
      const total = (m.type === "MANGA" ? m.chapters : m.episodes) || 0;
      const media = { ...m, saga: marcaSaga({ raiz: s.raiz, n: s.cadena.indexOf(n) + 1, cadena: s.cadena }) };
      const alta = { mediaId: m.id, media, titulo: tituloApi(m), tipo: tipoDe(m), estado: como,
        progreso: como === "visto" ? total : como === "viendo" ? Math.max(0, (m.nextAiringEpisode?.episode || 1) - 1) : 0 };
      // La nota vale para lo visto y lo que estás viendo; el año, solo para lo visto
      if (como !== "pendiente" && conVisto) {
        const x = cada.get(nid);
        alta.nota = unaAUna ? x?.nota ?? null : x?.nota ?? nota;
        if (x?.com?.trim()) alta.comentario = x.com.trim();
      }
      if (como === "visto") Object.assign(alta, { anio, mes: null });
      lista.push(alta);
    }
    const cambios = conVisto && nota != null && tambien() && !unaAUna ? Object.fromEntries(tuyas.map((e) => [e.uid, { nota }])) : {};
    if (!lista.length && !Object.keys(cambios).length) { aviso("No había nada que añadir."); pinta(); return; }
    const nuevas = anadeLote(lista, cambios), op = operacion();
    const nC = Object.keys(cambios).length, serie = s.cadena[0] ? titulo(s.cadena[0]) : "la saga";
    const partes = [nuevas.length ? `${nuevas.length} ${nuevas.length === 1 ? "temporada" : "temporadas"} al archivo` : null,
      nC ? `nota ${fmtNota(nota)} a ${nC === 1 ? "1 que ya tenías" : nC + " que ya tenías"}` : null].filter(Boolean);
    aviso(`«${serie}»: ${partes.join(" y ")}.`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) aviso("Deshecho."); } });
    if (nuevas.some((e) => e.nota >= 10) || nota >= 10 && nC) tarjetaTitulo({ jp: "傑作", linea1: "OBRA MAESTRA", linea2: serie, clase: "oro" });
    // Repinta la ficha: si la que estaba abierta es tuya ahora, con su registro
    const abierta = porMedia(id);
    if (abierta) { const y = d.scrollTop; abre(abierta.uid); d.scrollTop = y; }
    else cargaSaga(d, id);
  });
  pinta();
}

// "Te lo recomendó…": el perfil se pide aparte (puede haber borrado su cuenta)
async function quienRecomendo(d, id) {
  const caja = d.querySelector(".fi-recomendado");
  if (!caja) return;
  let p;
  try { p = await perfilCorto(id); } catch { return; }
  if (!p || !caja.isConnected) return;
  caja.innerHTML = `<span>推</span> Te lo recomendó <a href="#/@${esc(p.alias)}">${esc(p.nombre)}</a>`;
  caja.hidden = false;
  caja.querySelector("a").addEventListener("click", () => d.close());
}

// Lo que el resto de operadores ha registrado de este título: estado y nota.
// Sin sus comentarios (Eric los quitó el 29-11): se leen visitando su archivo.
async function cargaOtros(d, mediaId, e) {
  const caja = d.querySelector("#fi-otros");
  if (!caja) return;
  let filas;
  try { filas = await otrosDe(mediaId, yoMismo().id); } catch { return; }
  if (!caja.isConnected) return;
  // Nadie más lo tiene: que se vea igual que ahí van los comentarios (Eric, 21-12)
  if (!filas.length) { caja.innerHTML = `<div class="fi-sec fo-plegable fo-nadie"><h3 class="p-tit"><span>Qué opina la gente</span><i>仲間</i></h3><p class="tenue">Aún nadie más lo tiene ni lo ha comentado.</p></div>`; return; }
  const conNota = filas.filter((f) => f.nota != null);
  const media = conNota.length ? conNota.reduce((a, f) => a + +f.nota, 0) / conNota.length : null;
  // 1.0 (AD): sus comentarios, con me gusta y ⚑ Spoiler. Primero los que tienen
  // más me gusta; luego el resto, por nota. Si tú no lo has terminado, tapados.
  const conCom = filas.filter((f) => f.comentario?.trim());
  const [mg, rep] = conCom.length ? await Promise.all([social.deEntradas(conCom.map((f) => f.id)), social.yaReportados()]) : [new Map(), new Set()];
  if (!caja.isConnected) return;
  const likes = (f) => (mg.get(f.id) || []).length;
  filas = [...conCom.sort((a, b) => likes(b) - likes(a)), ...filas.filter((f) => !f.comentario?.trim())];
  const mia = porMedia(mediaId), tapar = !(mia && (mia.estado === "visto" || mia.estado === "revisto"));
  const social1 = (f) => `<span class="fo-social" data-fo-social="${esc(f.id)}" data-dueno="${esc(f.usuario)}">${social.botonMegusta(f.usuario, f.id, mg.get(f.id) || [])}${rep.has(f.id)
    ? `<span class="fa-reportado" title="Ya lo reportaste">⚑ Reportado</span>` : `<button class="fa-reporta" data-reporta-otro="${esc(f.id)}" title="Reportar este comentario como spoiler">⚑ Spoiler</button>`}</span>`;
  // 21-12 (Eric): plegado de entrada, y dentro dos pestañas, «Amigos» (la de
  // entrada si alguno lo tiene) y «Todos», en rejilla y no en una sola columna
  if (!AM.leido()) await AM.lee().catch(() => {});
  if (!caja.isConnected) return;
  const amigos = filas.filter((f) => AM.esAmigo(f.usuario));
  let pest = amigos.length ? "amigos" : "todos";
  const fila = (f) => { const r = f.nota != null ? rango(+f.nota) : null; const es = ESTADOS[f.estado]; const p = f.perfiles;
      return `<li class="${f.comentario?.trim() ? "con-com" : ""}"><a href="#/@${esc(p.alias)}" class="fo-av">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(p.nombre[0] || "?")}</span>`}</a>
        <div class="fo-d"><b>${esc(p.nombre)}</b> <span style="color:${es.color}">${es.nombre.toLowerCase()}</span></div>
        <span class="fo-nota ${r ? r.clase : ""}">${r ? `${fmtNota(+f.nota)}<i>${r.r}</i>` : "—"}</span>
        ${f.comentario?.trim() ? `<div class="fo-com">${tapar ? `<button class="fo-tapa" data-destapa aria-label="Leer el comentario (puede tener spoilers)">Aún no lo has terminado: <b>toca para leer</b></button>` : ""}
          <p class="fo-texto" ${tapar ? "hidden" : ""}>${esc(f.comentario.trim())}</p>${social1(f)}</div>` : ""}</li>`; };
  const lista = () => {
    const l = pest === "amigos" ? amigos : filas;
    return l.length ? `<ul class="fi-otros">${l.map(fila).join("")}</ul>` : `<p class="tenue fo-vacio">Ninguno de tus amigos lo tiene todavía.</p>`;
  };
  // Plegado, pero con uno de verdad a la vista (Eric, 21-12: «que se vea bien que
  // es la zona de comentarios»): un amigo que haya comentado; si no, el comentario
  // con más me gusta; si nadie ha comentado, alguien con nota (un amigo antes)
  const asoma = conCom.find((f) => AM.esAmigo(f.usuario)) || conCom[0] || filas.find((f) => f.nota != null && AM.esAmigo(f.usuario)) || filas.find((f) => f.nota != null);
  const asomo = () => {
    if (!asoma) return `<p class="fo-asomo-sin">Aún nadie lo ha comentado.</p>`;
    const f = asoma, p = f.perfiles, r = f.nota != null ? rango(+f.nota) : null, com = f.comentario?.trim();
    return `<div class="fo-asomo">
      <span class="fo-av">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(p.nombre[0] || "?")}</span>`}</span>
      <div class="fo-asomo-d"><b>${esc(p.nombre)}</b>${AM.esAmigo(f.usuario) ? ` <small>amigo</small>` : ""}
        ${com ? (tapar ? `<p class="fo-asomo-t tenue">Tiene un comentario (puede tener spoilers: aún no lo has terminado).</p>` : `<p class="fo-asomo-t">«${esc(com)}»</p>`) : `<p class="fo-asomo-t tenue">Aún nadie lo ha comentado.</p>`}</div>
      <span class="fo-nota ${r ? r.clase : ""}">${r ? `${fmtNota(+f.nota)}<i>${r.r}</i>` : "—"}</span>
    </div>${conCom.length > 1 || filas.length > 1 ? `<span class="fo-asomo-mas">Ver ${conCom.length > 1 ? `los ${conCom.length} comentarios` : `a los ${filas.length}`} ▸</span>` : ""}`;
  };
  caja.innerHTML = `<details class="fi-sec fo-plegable"><summary><h3 class="p-tit"><span>Qué opina la gente</span><i>仲間</i>
      <small>${filas.length} lo tienen${media != null ? ` · media ${fmtNota(+media.toFixed(1))}` : ""}${conCom.length ? ` · ${conCom.length} ${conCom.length === 1 ? "comentario" : "comentarios"}` : ""}</small></h3>
      <div class="fo-asoma">${asomo()}</div></summary>
    <div class="chips fo-pest" role="tablist" aria-label="De quién">
      <button type="button" class="chip ${pest === "amigos" ? "on" : ""}" role="tab" aria-selected="${pest === "amigos"}" data-fo-pest="amigos">Amigos <small>${amigos.length}</small></button>
      <button type="button" class="chip ${pest === "todos" ? "on" : ""}" role="tab" aria-selected="${pest === "todos"}" data-fo-pest="todos">Todos <small>${filas.length}</small></button>
    </div>
    <div class="fo-lista" role="tabpanel">${lista()}</div></details>`;
  const engancha = () => {
    caja.querySelectorAll(".fo-lista a").forEach((a) => a.addEventListener("click", () => d.close()));
    caja.querySelectorAll(".fo-lista [data-destapa]").forEach((b) => b.addEventListener("click", () => { b.nextElementSibling.hidden = false; b.remove(); }));
    caja.querySelectorAll(".fo-lista [data-fo-social]").forEach(conecta1);
  };
  caja.querySelector(".fo-pest").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-fo-pest]");
    if (!b || b.dataset.foPest === pest) return;
    pest = b.dataset.foPest;
    caja.querySelectorAll("[data-fo-pest]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); });
    caja.querySelector(".fo-lista").innerHTML = lista();
    engancha();
  });
  function conecta1(h) {
    social.conectaMegusta(h, (b, ok, si) => {
      if (!ok) return;
      const id = h.dataset.foSocial, l = mg.get(id) || [], yo = yoMismo();
      mg.set(id, si ? [{ usuario: yo.id }, ...l] : l.filter((x) => x.usuario !== yo.id));
      h.outerHTML = social1(filas.find((x) => x.id === id));
      conecta1(caja.querySelector(`[data-fo-social="${CSS.escape(id)}"]`));
    });
    h.querySelector("[data-reporta-otro]")?.addEventListener("click", async (ev) => {
      if (await social.reportaSpoiler(ev.currentTarget.dataset.reportaOtro)) { rep.add(h.dataset.foSocial); h.outerHTML = social1(filas.find((x) => x.id === h.dataset.foSocial)); conecta1(caja.querySelector(`[data-fo-social="${CSS.escape(h.dataset.foSocial)}"]`)); }
    });
  }
  engancha();
}
