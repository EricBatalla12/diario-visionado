// 05 · TEMPORADA — lo que sigues en emisión con la cuenta atrás al próximo
// episodio, y el catálogo de la temporada de AniList para apuntarte cosas.
// Desde la 0.9.3 (B14), la pestaña «Explorar»: todo AniList con filtros.
import { esc, cartel, chipQuita, conservaFoco, ANCHO_CARTA, cuentaAtras, FORMATOS, tituloApi, aviso, genero, tipoDe, GENEROS_ES, ESTADOS, legible, queFallo } from "../ui.js";
import { entradas, porMedia, anade, actualiza, yoMismo, sinSaga } from "../almacen.js";
import { recientes, haceDias, quitados, quita } from "../terminados.js";
import { abrePrevia } from "../ficha.js";
import { generosFuera, escondido, ponGenerosFuera, alCambiar as alCambiarPrefs, hayPreferencias } from "../preferencias.js";
import { reglaEstado } from "../progreso.js";
import * as Verlo from "../verlo.js";
import { paraTi, paraTiYa, semillas } from "../para-ti.js";
import { temporada, TEMPORADAS, temporadaActual, sagas, refrescar, explorar, ORDENES, papeles, recomendaciones } from "../anilist.js";

let sel = temporadaActual();
let cache = new Map();    // "FALL-2026" → { media, hayMas, pagina }
let reloj = null;
// Pestaña y filtros de Explorar, recordados en este navegador
// Desde la 0.9.9 la pestaña se abre siempre en Explorar; «Esta temporada» es un
// filtro rápido que dura mientras no recargues (`modo`)
const CLAVE_EXP = "kiroku:explora";
let modo = "explorar", filtros = {};
// Se llega desde la ficha (un género, un estudio…): lo primero es lo que se busca
let desdeFicha = false;
try { localStorage.removeItem("kiroku:temporada-modo"); filtros = JSON.parse(localStorage.getItem(CLAVE_EXP) || "{}") || {}; } catch {}


export function pinta(raiz, { abreFicha }) {
  raizVista = raiz; opcionesVista = { abreFicha };
  // «En emisión en tu archivo» se quitó (auditoría R4, 3-12): lo tuyo que se emite está en Hoy
  const yoId = yoMismo()?.id, fuera = quitados(yoId);
  const acabados = recientes(entradas()).filter((e) => !fuera.has(e.mediaId));
  const t = TEMPORADAS[sel.i], hoy = temporadaActual(), esHoy = sel.i === hoy.i && sel.anio === hoy.anio;

  // Fase 3 (25-12, Eric): los dos accesos en una fila; luego, lo que es para ti; y
  // después, lo popular. En «Esta temporada» y en la mezcla, solo lo suyo.
  const filas = modo === "explorar" && !desdeFicha;
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Explorar</span><i>探索</i></h1>
  </header>

  <div class="ex-esta-caja">
    <button class="ex-esta ${modo === "temporada" ? "on" : ""}" data-esta aria-pressed="${modo === "temporada"}">
      <i aria-hidden="true">${t.jp}</i>
      <span><b>${modo === "temporada" && !esHoy ? `${t.nombre} ${sel.anio}` : "Esta temporada"}</b>
        <small>${modo === "temporada" ? "Pulsa para volver a todo" : `${TEMPORADAS[hoy.i].nombre} ${hoy.anio}: lo que se emite ahora`}</small></span>
    </button>
    <button class="ex-esta ${modo === "mezcla" ? "on" : ""}" data-mezcla aria-pressed="${modo === "mezcla"}">
      <i aria-hidden="true">混</i>
      <span><b>Mezcla</b><small>${modo === "mezcla" ? "Pulsa para volver a todo" : "Elige 2 o 3 títulos y te recomienda parecidos"}</small></span>
    </button>
    ${modo === "temporada" ? `<div class="selector-temp">
      <button class="btn-icono" data-mueve="-1" aria-label="Temporada anterior">◀</button>
      <div class="st-actual"><b>${t.nombre}</b><span>${sel.anio}</span></div>
      <button class="btn-icono" data-mueve="1" aria-label="Temporada siguiente">▶</button>
    </div>` : ""}
  </div>

  ${filas ? `<section class="panel fpo" id="para-ti" aria-label="Para ti"></section>
  <section class="panel fpo" id="continua" aria-label="Siguientes temporadas"></section>` : ""}

  ${filas && acabados.length ? `<section class="panel emision terminados">
    <h2 class="p-tit"><span>Ya terminados</span><i>完結</i><small>${acabados.length}</small>${acabados.length > 1 ? `<button type="button" class="enlace tm-quita-todos" data-tm-quita-todos>Quitar todos</button>` : ""}</h2>
    <p class="tm-nota">Pendientes que esperaban a que acabase la emisión. Ya puedes verlos de tirón.</p>
    <div class="emision-lista">${acabados.map((e) => `
      <div class="em-item cn-item tm-item" style="--tinte:${esc(e.media.coverImage?.color || "var(--verde)")}">
        <button class="cn-abre" data-uid="${esc(e.uid)}">
          <div class="em-img">${cartel(e)}</div>
          <div class="em-t"><b>${esc(e.titulo)}</b><small>Terminó ${haceDias(e)}${e.media.episodes ? ` · ${e.media.episodes} ep` : ""}</small></div>
        </button>
        <button class="cn-anade tm-empieza" data-empieza="${esc(e.uid)}">▶ Empezar</button>
        <button type="button" class="tm-quita" data-tm-quita="${+e.mediaId}" aria-label="Quitar «${esc(e.titulo)}» de aquí" title="Quitar de aquí (sigue en Pendiente)">✕</button>
      </div>`).join("")}</div>
  </section>` : ""}

  <div id="ex-cuerpo"></div>`;

  raiz.querySelector("[data-mezcla]").addEventListener("click", () => {
    modo = modo === "mezcla" ? "explorar" : "mezcla";
    pinta(raiz, { abreFicha });
  });
  raiz.querySelector("[data-esta]").addEventListener("click", () => {
    modo = modo === "temporada" ? "explorar" : "temporada";
    if (modo === "temporada") sel = temporadaActual();
    pinta(raiz, { abreFicha });
  });
  raiz.querySelectorAll("[data-mueve]").forEach((b) => b.addEventListener("click", () => {
    let i = sel.i + +b.dataset.mueve, anio = sel.anio;
    if (i < 0) { i = 3; anio--; } if (i > 3) { i = 0; anio++; }
    sel = { i, anio }; pinta(raiz, { abreFicha });
  }));
  raiz.querySelectorAll(".tm-item [data-uid]").forEach((b) => b.addEventListener("click", () => abreFicha(b.dataset.uid)));
  // Quitar de «Ya terminados» (sigue en Pendiente), con Deshacer
  const quitaYAvisa = (ids, texto) => {
    quita(yoId, ids); pinta(raiz, { abreFicha });
    aviso(texto, { accion: "Deshacer", alPulsar: () => { quita(yoId, ids, false); if (raiz.dataset.vista === "temporada") pinta(raiz, { abreFicha }); } });
  };
  raiz.querySelectorAll("[data-tm-quita]").forEach((b) => b.addEventListener("click", () => quitaYAvisa([+b.dataset.tmQuita], "Quitado de «Ya terminados». Sigue en Pendiente.")));
  raiz.querySelector("[data-tm-quita-todos]")?.addEventListener("click", () => quitaYAvisa(acabados.map((e) => +e.mediaId), `${acabados.length} quitados de «Ya terminados». Siguen en Pendiente.`));
  raiz.querySelectorAll("[data-empieza]").forEach((b) => b.addEventListener("click", () => {
    const h = new Date();
    const e = actualiza(b.dataset.empieza, { estado: "viendo", mes: h.getMonth() + 1, anio: h.getFullYear() });
    aviso(`«${e?.titulo || "Título"}» a viendo. ¡A por él!`);
  }));

  clearInterval(reloj);
  reloj = setInterval(() => {
    if (raiz.dataset.vista !== "temporada") return clearInterval(reloj);
    raiz.querySelectorAll("[data-en]").forEach((r) => (r.textContent = cuentaAtras(+r.dataset.en - Date.now() / 1000)));
  }, 30000);

  if (filas) {
    pintaParaTi(raiz.querySelector("#para-ti"), abreFicha);
    continua(raiz.querySelector("#continua"), abreFicha);
  }
  const cuerpo = raiz.querySelector("#ex-cuerpo");
  if (modo === "temporada") {
    cuerpo.innerHTML = `<section id="catalogo">${ESQUELETO}</section>`;
    catalogo(cuerpo.querySelector("#catalogo"), abreFicha);
  } else if (modo === "mezcla") pintaMezcla(cuerpo, { abreFicha });
  else pintaExplorar(cuerpo, { abreFicha });
}

// ── Filas de portadas (fase 3) ───────────────────────────────────────────
// Una fila que se desliza. Mientras carga, sus huecos ya ocupan lo mismo; si no hay
// nada que enseñar, la sección se va; si AniList falla, lo dice y deja reintentar.
const cabFila = (tit, jp, extra = "") => `<h2 class="p-tit"><span>${tit}</span><i>${jp}</i>${extra}</h2>`;
const huecos = (clase) => `<div class="fpo-fila ${clase}" aria-busy="true" aria-label="Cargando">${'<div class="fpo-c esq-carta"><i></i><b></b><b></b></div>'.repeat(9)}</div>`;
function falloFila(caja, cab, err, repite) {
  caja.innerHTML = `${cab}<p class="fpo-fallo">${esc(queFallo(err))} <button class="enlace" data-reintenta>Reintentar</button></p>`;
  caja.querySelector("[data-reintenta]").addEventListener("click", repite);
}

// «Para ti»: el cálculo, en para-ti.js
async function pintaParaTi(caja, abreFicha) {
  if (!semillas()?.mejores.length) return caja.remove();
  const cab = cabFila("Para ti", "おすすめ", "<small>según tus notas</small>");
  let l = paraTiYa(yoMismo().id);
  if (!l) {
    caja.innerHTML = cab + huecos("fpo-g");
    try { l = await paraTi(yoMismo().id); }
    catch (err) { if (caja.isConnected) falloFila(caja, cab, err, () => pintaParaTi(caja, abreFicha)); return; }
    if (!caja.isConnected) return;
  }
  if (!l?.length) return caja.remove();
  caja.innerHTML = cab + `<div class="fpo-fila fpo-g">${l.map(({ media, por }) => `<div class="fpo-c">${tarjeta(media)}<p class="fpo-por" title="${esc(por.join(" · "))}">Porque te gustó ${esc(por[0])}</p></div>`).join("")}</div>`;
  caja.onclick = (ev) => {
    const b = ev.target.closest("[data-anade]"), a = ev.target.closest("[data-abre]");
    const m = l.find((x) => x.media.id === +(b?.dataset.anade || a?.dataset.abre))?.media;
    if (!m) return;
    const ya = porMedia(m.id);
    if (ya) return abreFicha(ya.uid);
    if (!b) return abreFicha(null, m);
    const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
    avisaPendiente(e);
    b.closest(".t-carta").classList.add("t-tuyo"); b.closest(".t-carta").style.setProperty("--c", ESTADOS[e.estado].color);
    b.outerHTML = botonYa(m.id, e);
  };
}

// ── Siguientes temporadas (hasta el 25-12, «Continúa») ───────────────────
// La siguiente temporada de las sagas que sigues: lo que está en emisión o
// anunciado, que aún no tienes y que va después de la última que has visto
// (o estás viendo). Sale de las mismas relaciones que agrupan las sagas.
const SIGUES = new Set(["visto", "revisto", "viendo"]);
// 22-12 (Eric: «cargas en gris»): mientras llega AniList, cartas grises con la
// forma de lo que va a salir, y la página no salta al llegar
const ESQUELETO = `<div class="rejilla temp esqueleto" aria-busy="true" aria-label="Cargando">${'<div class="esq-carta"><i></i><b></b><b></b></div>'.repeat(12)}</div>`;
const PROXIMA = new Set(["RELEASING", "NOT_YET_RELEASED"]);
const SEASON_ES = Object.fromEntries(TEMPORADAS.map((t) => [t.id, t.nombre]));
const tituloNodo = (n) => n.title?.english || n.title?.romaji || n.title?.native || "";
// Cuántas hubo la última vez: si no había ninguna, se busca sin enseñar huecos
const CLAVE_SIG = "kiroku:siguientes";
let sagasDe = null;   // las últimas, en memoria: al volver a la pestaña se pinta sin esperas
const huboSiguientes = () => { try { return localStorage.getItem(CLAVE_SIG) !== "0"; } catch { return true; } };

async function continua(caja, abreFicha) {
  const mias = entradas().filter((e) => e.mediaId && e.media?.saga);
  // Las sagas se calculan tras entrar; al acabar, la app repinta la vista
  const faltan = !mias.length && sinSaga().length;
  if (!mias.length && !faltan) return caja.remove();
  const cab = (n) => cabFila("Siguientes temporadas", "続き", `<small>${n ? `${n}<span class="cp-mas"> de lo que ya has visto</span>` : "buscando…"}</small>`);
  const ids = [...new Set(mias.map((e) => e.mediaId))], firma = ids.join();
  let s = sagasDe?.firma === firma && Date.now() - sagasDe.t < 36e5 ? sagasDe.s : null;
  if (!s) { caja.hidden = !huboSiguientes(); caja.innerHTML = cab(0) + huecos("fpo-p"); }
  if (faltan) return void setTimeout(() => caja.isConnected && caja.remove(), 60000);   // si AniList no contesta, no se queda buscando
  if (!s) {
    try { s = await sagas(ids, { fondo: true }); sagasDe = { firma, s, t: Date.now() }; }
    catch (err) { if (caja.isConnected) falloFila(caja, cabFila("Siguientes temporadas", "続き"), err, () => continua(caja, abreFicha)); return; }
    if (!caja.isConnected) return;
  }

  const items = [], hechas = new Set();
  for (const e of mias) {
    const x = s.get(e.mediaId);
    if (!x || hechas.has(x.raiz)) continue;
    hechas.add(x.raiz);
    // La última de la cadena que ya sigues
    let ultima = -1;
    x.cadena.forEach((n, i) => { const m = porMedia(n.id); if (m && SIGUES.has(m.estado)) ultima = i; });
    if (ultima < 0) continue;
    // 1.0: la siguiente que cuenta (ni especiales ni versiones alternativas)
    const pp = papeles(x.cadena);
    const sig = x.cadena.slice(ultima + 1).find((n) => !porMedia(n.id) && PROXIMA.has(n.status) && n.format !== "MUSIC" && pp.get(n.id)?.p === "c");
    if (sig) items.push({ n: sig, tras: x.cadena[ultima], cuando: sig.nextAiringEpisode?.airingAt || Infinity });
  }
  try { localStorage.setItem(CLAVE_SIG, String(items.length)); } catch {}
  if (!items.length) return caja.remove();
  items.sort((a, b) => a.cuando - b.cuando || a.n.inicio - b.n.inicio);

  const ahora = Date.now() / 1000;
  const falta = (p) => { const d = Math.floor((p.airingAt - ahora) / 86400); return d > 1 ? `en ${d} días` : `en ${cuentaAtras(p.airingAt - ahora)}`; };
  const estado = (n) => {
    const p = n.nextAiringEpisode;
    if (n.status === "RELEASING") return p ? `Ep. ${p.episode} ${falta(p)}` : "En emisión";
    if (p) return falta(p).replace(/^e/, "E");
    const anio = n.seasonYear || (n.inicio < 99990000 ? Math.floor(n.inicio / 10000) : null);
    return n.season && n.seasonYear ? `${SEASON_ES[n.season]} ${n.seasonYear}` : anio ? String(anio) : "Sin fecha aún";
  };
  caja.hidden = false;
  caja.innerHTML = cab(items.length) + `<div class="fpo-fila fpo-p">${items.map(({ n, tras }) => { const tit = esc(tituloNodo(n)); return `
    <div class="fpo-c">
      <button class="fpo-abre" data-cn="${n.id}" title="Sigue a «${esc(tituloNodo(tras))}»">
        <span class="fpo-img">${cartel({ titulo: tituloNodo(n), tipo: "anime", media: n })}</span><b>${tit}</b><small>${esc(estado(n))}</small>
      </button>
      <button class="t-anade" data-cn-anade="${n.id}" title="Añadir a pendientes" aria-label="Añadir «${tit}» a pendientes">＋</button>
    </div>`; }).join("")}</div>`;

  // La ficha de la saga es corta: para abrirla o añadirla se pide la completa
  const completa = async (id) => (await refrescar([id]))[0];
  caja.onclick = async (ev) => {
    const a = ev.target.closest("[data-cn]"), b = ev.target.closest("[data-cn-anade], [data-anade]");
    if (!a && !b) return;
    const id = +(a ? a.dataset.cn : b.dataset.cnAnade || b.dataset.anade);
    const ya = porMedia(id);
    if (ya) return abreFicha(ya.uid);
    if (a) return abrePrevia(items.find((x) => x.n.id === id).n);
    b.disabled = true;
    let m;
    try { m = await completa(id); } catch (err) { aviso("AniList no responde: " + legible(err)); b.disabled = false; return; }
    if (!m) { aviso("AniList no lo encuentra."); b.disabled = false; return; }
    const e = porMedia(id) || anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
    avisaPendiente(e);
    b.outerHTML = botonYa(id, e);
  };
}

async function catalogo(caja, abreFicha) {
  const k = `${TEMPORADAS[sel.i].id}-${sel.anio}`;
  try {
    if (!cache.has(k)) {
      const r = await temporada(TEMPORADAS[sel.i].id, sel.anio, 1);
      cache.set(k, { ...r, pagina: 1 });
    }
  } catch (err) {
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo hablar con AniList.</p><p class="tenue">${esc(queFallo(err))}</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => {
      caja.innerHTML = `${ESQUELETO}`;
      catalogo(caja, abreFicha);
    });
    return;
  }
  if (!caja.isConnected) return;
  const c = cache.get(k), ves = c.media.filter((m) => !escondido(m)), tapadas = c.media.length - ves.length;
  caja.innerHTML = `${franjaFuera(tapadas)}<div class="rejilla temp">${ves.map((m) => tarjeta(m)).join("")}</div>
    ${c.hayMas ? `<div class="cargar-mas"><button class="btn" data-mas>Cargar más</button></div>` : ""}`;

  // onclick (y no addEventListener) para que repintar no acumule manejadores
  caja.onclick = async (ev) => {
    const mas = ev.target.closest("[data-mas]");
    if (mas) {
      mas.disabled = true; mas.textContent = "Cargando…";
      try {
        const r = await temporada(TEMPORADAS[sel.i].id, sel.anio, c.pagina + 1);
        const nuevas = r.media.filter((m) => !c.media.some((x) => x.id === m.id));
        c.media.push(...nuevas); c.hayMas = r.hayMas; c.pagina++;
        if (caja.isConnected) anadeCartas(caja, nuevas.filter((m) => !escondido(m)), c.hayMas);
      } catch (err) { aviso("AniList no respondió: " + legible(err)); mas.disabled = false; mas.textContent = "Cargar más"; }
      return;
    }
    if (ev.target.closest("[data-fuera]")) return editaFuera();
    const b = ev.target.closest("[data-anade]");
    if (b) {
      const m = c.media.find((x) => x.id === +b.dataset.anade);
      const ya = porMedia(m.id);
      if (ya) return abreFicha(ya.uid);
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      avisaPendiente(e);
      const ca = b.closest(".t-carta"); ca?.classList.add("t-tuyo"); ca?.style.setProperty("--c", ESTADOS[e.estado]?.color || "var(--verde)");
      b.outerHTML = botonYa(m.id, e);
      return;
    }
    const t = ev.target.closest("[data-abre]");
    if (t) {
      const ya = porMedia(+t.dataset.abre);
      if (ya) abreFicha(ya.uid);
      else abreFicha(null, c.media.find((x) => x.id === +t.dataset.abre));
    }
  };
}

// «Cargar más» (0.9.9, B7): añade solo lo nuevo al final, sin repintar lo de
// antes. Antes se rehacía la rejilla entera: cada vez tardaba más (de 78 a
// 420 ms con 240 títulos, móvil con la CPU ×4) y Safari volvía a cargar todas
// las portadas.
function anadeCartas(caja, nuevas, hayMas) {
  let rej = caja.querySelector(".rejilla.temp");
  if (!rej && nuevas.length) {
    caja.querySelector(".ex-nada")?.remove();
    caja.insertAdjacentHTML("afterbegin", `<div class="rejilla temp"></div>`);
    rej = caja.querySelector(".rejilla.temp");
  }
  rej?.insertAdjacentHTML("beforeend", nuevas.map((m) => tarjeta(m)).join(""));
  const cm = caja.querySelector(".cargar-mas");
  if (!hayMas) cm?.remove();
  else if (cm) { const b = cm.querySelector("[data-mas]"); b.disabled = false; b.textContent = "Cargar más"; }
}

// 22-12 (Eric): lo que ya tienes, con el borde del color de su estado y el
// estado en el botón (antes, «✓ En el archivo» en todas)
// 25-12: «＋» lo deja en Pendiente; si ya lo habías visto, aquí mismo pasa a
// Visto atemporal, sin abrir la ficha (Eric quería Atemporal de un toque)
function avisaPendiente(e) {
  aviso(`«${e.titulo}» a pendientes.`, { accion: "∞ Ya lo vi", alPulsar: () => {
    const r = reglaEstado(e, { estado: "visto", anio: null, mes: null });
    if (r.aviso) aviso(r.aviso);
    const x = actualiza(e.uid, r.cambios) || e;
    const b = document.querySelector(`.t-ya[data-anade="${e.mediaId}"]`);
    if (!b) return;
    b.closest(".t-carta")?.style.setProperty("--c", ESTADOS[x.estado].color);
    b.outerHTML = botonYa(e.mediaId, x);
  } });
}
const botonYa = (id, e) => `<button class="t-ya" data-anade="${id}" style="--c:${ESTADOS[e.estado]?.color || "var(--verde)"}">✓ ${esc(ESTADOS[e.estado]?.nombre || "En el archivo")}</button>`;
function tarjeta(m, por = null) {
  const ya = porMedia(m.id);
  const falso = { titulo: tituloApi(m), media: m, tipo: tipoDe(m) };
  const sig = m.nextAiringEpisode;
  // AniList solo da `episodes` cuando el total está anunciado: si no, no se inventa
  const total = m.format !== "MOVIE" ? m.episodes : null;
  return `<article class="carta holo t-carta ${ya ? "t-tuyo" : ""}" style="--tinte:${esc(m.coverImage?.color || "#ff6b1a")}${ya ? `;--c:${ESTADOS[ya.estado]?.color || "var(--verde)"}` : ""}">
    <div class="carta-marco" data-abre="${m.id}" role="button" tabindex="0">
      <div class="carta-img">${cartel(falso, { sizes: ANCHO_CARTA })}</div>
      <div class="carta-brillo"></div>
      ${m.averageScore ? `<span class="carta-comunidad">${(m.averageScore / 10).toFixed(1).replace(".", ",")}</span>` : ""}
      ${sig ? `<span class="carta-emision" title="${total ? `Episodio ${sig.episode} de ${total}` : `Episodio ${sig.episode}; total sin confirmar`}">EP ${sig.episode}${total ? `/${total}` : ""} · ${cuentaAtras(sig.airingAt - Date.now() / 1000)}</span>`
        : total ? `<span class="carta-emision total" title="${total} episodios">${total} EP</span>` : ""}
      <div class="carta-pie"><h3>${esc(falso.titulo)}</h3>
        <p title="${esc([m.studio, ...(m.genres || []).slice(0, 3).map((g) => genero(g))].filter(Boolean).join(" · "))}">${esc([FORMATOS[m.format] || m.format, m.seasonYear].filter(Boolean).join(" · "))}</p>
        ${por ? `<p class="mz-por" title="${esc(por)}">${esc(por)}</p>` : ""}</div>
    </div>
    ${ya ? botonYa(m.id, ya) : `<button class="t-anade" data-anade="${m.id}" title="Añadir a pendientes" aria-label="Añadir «${esc(falso.titulo)}» a pendientes">＋</button>`}
  </article>`;
}

// ── La ficha lleva aquí (1.0, AG) ────────────────────────────────────────
// `d`: { temporada: { season, anio } } abre «Esta temporada» en esa; si no, Explorar
// con ese filtro ({ tipo, genero | formato | pais | estudio: { id, nombre } }),
// sin los demás (se queda «Ocultar lo que ya tengo»)
export function ir(d) {
  if (d?.temporada) {
    const i = TEMPORADAS.findIndex((x) => x.id === d.temporada.season), anio = +d.temporada.anio;
    if (i >= 0 && anio > 1900) { sel = { i, anio }; modo = "temporada"; return; }
  }
  const f = { tipo: d?.tipo === "MANGA" ? "MANGA" : "", ocultar: filtros.ocultar };
  if (GENEROS_ES[d?.genero]) f.genero = d.genero;
  if (FORMATOS[d?.formato]) f.formato = d.formato;
  if (PAISES[d?.pais]) f.pais = d.pais;
  if (Number.isInteger(d?.estudio?.id) && d.estudio.id > 0) { f.estudio = `${d.estudio.id}|${String(d.estudio.nombre || "").slice(0, 80)}`; f.tipo = ""; }
  filtros = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  try { localStorage.setItem(CLAVE_EXP, JSON.stringify(filtros)); } catch {}
  modo = "explorar"; desdeFicha = true; sel = temporadaActual();   // si antes se fue a otra temporada, «Esta temporada» vuelve a ser la de ahora
}

// ── Explorar (0.9.3, B14; desde la 0.9.9 es la vista entera) ─────────────
const FORMATOS_DE = { ANIME: ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "TV_SHORT"], MANGA: ["MANGA", "NOVEL", "ONE_SHOT"] };
const ESTADOS_AL = { RELEASING: "En emisión", FINISHED: "Terminado", NOT_YET_RELEASED: "Próximamente", HIATUS: "En pausa" };
const PAISES = { JP: "Japón", KR: "Corea (manhwa)", CN: "China (manhua)", TW: "Taiwán" };
const ANIO_MAX = new Date().getFullYear() + 1;
const opciones = (k, todas, etiqueta, v) => `<label class="sel"><span>${etiqueta}</span><select data-f="${k}"><option value="">${k === "orden" ? "Popularidad" : "Cualquiera"}</option>${
  Object.entries(todas).filter(([x]) => !(k === "orden" && x === "POPULARITY_DESC")).map(([x, t]) => `<option value="${esc(x)}" ${String(v || "") === x ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
let explora = { clave: null, media: [], hayMas: false, pagina: 0 };
// 22-12: en el móvil, los filtros detrás de «Filtros (N)»; en el ordenador, a la vista
let exAbiertos = false;
function pintaExplorar(raiz, { abreFicha }) {
  const tipo = filtros.tipo === "MANGA" ? "MANGA" : "ANIME";
  const anios = Object.fromEntries(Array.from({ length: ANIO_MAX - 1959 }, (_, i) => [String(ANIO_MAX - i), String(ANIO_MAX - i)]));
  // Con un estudio (AG), AniList solo deja ordenar: los demás filtros no se ofrecen
  const estudio = filtros.estudio ? String(filtros.estudio).split("|").slice(1).join("|") || "este estudio" : "";
  // Los filtros puestos, cada uno en un chip que se quita (en el móvil no se veían)
  const puestos = [["genero", filtros.genero && genero(filtros.genero)], ["anio", filtros.anio], ["formato", filtros.formato && (FORMATOS[filtros.formato] || filtros.formato)],
    ["estado", ESTADOS_AL[filtros.estado]], ["pais", PAISES[filtros.pais]], ["orden", filtros.orden && `Orden: ${ORDENES[filtros.orden]}`],
    ["ocultar", filtros.ocultar && "Sin lo que ya tengo"], ["plat", filtros.plat && "En mis plataformas"]].filter(([, x]) => x);
  if (estudio) {
    raiz.innerHTML = `
  <section class="panel ex-filtros ex-con-estudio" aria-label="Filtros">
    <div class="ex-estudio"><span>Estudio</span><b>${esc(estudio)}</b><button class="btn" data-sin-estudio aria-label="Quitar el estudio">✕</button></div>
    ${opciones("orden", ORDENES, "Orden", filtros.orden)}
    <label class="ex-ocultar"><input type="checkbox" data-ocultar ${filtros.ocultar ? "checked" : ""}> Ocultar lo que ya tengo</label>
    ${botonFuera()}
  </section>
  <section id="catalogo" class="ex-res">${ESQUELETO}</section>`;
  } else raiz.innerHTML = `
  <h2 class="p-tit ex-tit"><span>${puestos.length ? "Resultados" : "Populares"}</span>${puestos.length ? "" : "<i>人気</i>"}</h2>
  <section class="panel ex-filtros ${exAbiertos ? "abiertos" : ""}" aria-label="Filtros">
    <div class="chips ex-tipo" role="group" aria-label="Tipo">${[["ANIME", "Anime"], ["MANGA", "Manga"]].map(([k, t]) => `<button class="chip ${tipo === k ? "on" : ""}" data-tipo="${k}" aria-pressed="${tipo === k}">${t}</button>`).join("")}
      <button class="btn-filtros ex-btn-filtros ${exAbiertos ? "on" : ""}" data-ex-filtros aria-expanded="${exAbiertos}">Filtros${puestos.length ? ` <b>${puestos.length}</b>` : ""}</button></div>
    ${opciones("genero", GENEROS_ES, "Género", filtros.genero)}
    ${opciones("anio", anios, "Año", filtros.anio)}
    ${opciones("formato", Object.fromEntries(FORMATOS_DE[tipo].map((f) => [f, FORMATOS[f]])), "Formato", filtros.formato)}
    ${opciones("estado", ESTADOS_AL, "Estado", filtros.estado)}
    ${tipo === "MANGA" ? opciones("pais", PAISES, "País", filtros.pais) : ""}
    ${opciones("orden", ORDENES, "Orden", filtros.orden)}
    <div class="ex-casillas"><label class="ex-ocultar"><input type="checkbox" data-ocultar ${filtros.ocultar ? "checked" : ""}> Ocultar lo que ya tengo</label>
      ${tipo === "ANIME" ? Verlo.casilla(filtros.plat) : ""}</div>
    ${botonFuera()}
  </section>
  <div class="ex-puestos">${puestos.map(([k, x]) => chipQuita(k, x)).join("")}${puestos.length ? `<button class="enlace" data-limpia>Quitar filtros</button>` : ""}</div>
  <section id="catalogo" class="ex-res">${ESQUELETO}</section>`;
  const cambia = (c) => {
    filtros = Object.fromEntries(Object.entries({ ...filtros, ...c }).filter(([, v]) => v));
    try { localStorage.setItem(CLAVE_EXP, JSON.stringify(filtros)); } catch {}
    // Se llegó desde la ficha con un filtro: al tocarlos, vuelve la vista entera
    if (desdeFicha && !Object.keys(filtros).some((k) => k !== "tipo" && k !== "ocultar")) { desdeFicha = false; return pinta(raizVista, opcionesVista); }
    conservaFoco(raiz, ["f", "tipo", "ocultar", "plat", "quita", "limpia"], "[data-ex-filtros], [data-tipo]", () => pintaExplorar(raiz, { abreFicha }));
  };
  raiz.querySelectorAll("[data-quita]").forEach((b) => b.addEventListener("click", () => cambia({ [b.dataset.quita]: "" })));
  raiz.querySelector("[data-sin-estudio]")?.addEventListener("click", () => cambia({ estudio: "" }));
  raiz.querySelector("[data-ex-filtros]")?.addEventListener("click", (ev) => {
    exAbiertos = !exAbiertos;
    raiz.querySelector(".ex-filtros").classList.toggle("abiertos", exAbiertos);
    ev.currentTarget.classList.toggle("on", exAbiertos); ev.currentTarget.setAttribute("aria-expanded", exAbiertos);
  });
  raiz.querySelector(".ex-filtros [data-fuera]")?.addEventListener("click", () => editaFuera());
  raiz.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.tipo === tipo) return;
    // El formato y el país dependen del tipo
    cambia({ tipo: b.dataset.tipo === "MANGA" ? "MANGA" : "", formato: "", pais: "", plat: false });
  }));
  raiz.querySelectorAll("[data-f]").forEach((s) => s.addEventListener("change", () => cambia({ [s.dataset.f]: s.value })));
  raiz.querySelector("[data-ocultar]").addEventListener("change", (ev) => cambia({ ocultar: ev.target.checked }));
  // 1.0.3: solo lo que está en tus plataformas (la primera vez, las pregunta)
  const plat = raiz.querySelector("[data-plat]"), cambiaPlat = () => Verlo.elige((l) => cambia({ plat: l.length > 0 }), () => { if (plat) plat.checked = Boolean(filtros.plat); });
  plat?.addEventListener("change", () => plat.checked && !Verlo.misPlataformas().length ? cambiaPlat() : cambia({ plat: plat.checked }));
  raiz.querySelector("[data-plat-edita]")?.addEventListener("click", cambiaPlat);
  raiz.querySelector("[data-limpia]")?.addEventListener("click", () => cambia({ genero: "", anio: "", formato: "", estado: "", pais: "", orden: "", ocultar: false, plat: false, estudio: "" }));
  resultados(raiz.querySelector("#catalogo"), abreFicha);
}
// 1.0 (AH, error que vio Eric el 17-12): con «Ocultar lo que ya tengo», AniList
// da una tanda de 24 y luego se quita lo tuyo; si tenías las 24 (las más
// populares, muy normal), salía «No hay nada». Ahora se piden tandas seguidas
// hasta tener MIN_VISIBLES que enseñar, como mucho TANDAS_EXTRA más (cupo de
// AniList; cada tanda queda 7 días en la caché de explorar()).
const MIN_VISIBLES = 12, TANDAS_EXTRA = 5;
const conPlat = () => Boolean(filtros.plat && filtros.tipo !== "MANGA" && !filtros.estudio && Verlo.misPlataformas().length);
// AniList también da lo que solo está en otra zona («YouTube, Muse Asia»): eso se quita aquí
const visiblesDe = (l) => l.filter((m) => (!conPlat() || Verlo.enAlguna(Verlo.nombresDonde(m))) && (!filtros.ocultar || !porMedia(m.id)) && !(filtros.estudio && escondido(m)));
async function siguiente(f, yo, ya = 0) {
  const nuevas = [];
  for (let i = 0; i <= TANDAS_EXTRA; i++) {
    const r = await explorar(f, yo.pagina + 1);
    if (explora !== yo) return null;
    const n = r.media.filter((m) => !yo.media.some((x) => x.id === m.id));
    yo.media.push(...n); yo.hayMas = r.hayMas; yo.pagina++;
    nuevas.push(...n);
    if (!(filtros.ocultar || conPlat()) || !yo.hayMas || ya + visiblesDe(nuevas).length >= MIN_VISIBLES) break;
  }
  return nuevas;
}
async function resultados(caja, abreFicha) {
  // Los géneros que no quieres ver van en la consulta (genre_not_in); si eliges uno de ellos en Género, ese sí sale
  const fuera = generosFuera().filter((g) => g !== filtros.genero);
  const f = { ...filtros, ...(fuera.length ? { fuera } : {}), ...(conPlat() ? { sitios: Verlo.idsDe(Verlo.misPlataformas()) } : {}) }, clave = JSON.stringify({ ...f, ocultar: undefined, plat: undefined });
  if (explora.clave !== clave) explora = { clave, media: [], hayMas: false, pagina: 0 };
  const yo = explora;
  try {
    // Lo primero; y si al ocultar lo tuyo quedan pocas, más tandas
    if (!yo.pagina || ((filtros.ocultar || conPlat()) && yo.hayMas && visiblesDe(yo.media).length < MIN_VISIBLES)) {
      if (await siguiente(f, yo, visiblesDe(yo.media).length) === null) return;
    }
  } catch (err) {
    if (!caja.isConnected) return;
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo hablar con AniList.</p><p class="tenue">${esc(queFallo(err))}</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => { caja.innerHTML = `${ESQUELETO}`; resultados(caja, abreFicha); });
    return;
  }
  if (!caja.isConnected) return;
  const l = visiblesDe(explora.media);
  const nada = !explora.media.length || (conPlat() && !filtros.ocultar && !explora.hayMas) ? "AniList no tiene nada con estos filtros."
    : conPlat() && !filtros.ocultar ? "Nada por ahora en tus plataformas. «Cargar más» sigue buscando."
    : explora.hayMas ? `Ya tienes los ${explora.media.length} primeros de aquí. «Cargar más» sigue buscando.` : "Ya tienes todo lo de aquí.";
  caja.innerHTML = `${l.length ? `<div class="rejilla temp">${l.map((m) => tarjeta(m)).join("")}</div>` : `<p class="tenue ex-nada">${nada}</p>`}
    ${explora.hayMas ? `<div class="cargar-mas"><button class="btn" data-mas>Cargar más</button></div>` : ""}`;
  caja.onclick = async (ev) => {
    const mas = ev.target.closest("[data-mas]");
    if (mas) {
      mas.disabled = true; mas.textContent = "Cargando…";
      const yo = explora;
      try {
        const nuevas = await siguiente(f, yo);
        if (nuevas === null) return;
        if (caja.isConnected) anadeCartas(caja, visiblesDe(nuevas), yo.hayMas);
        // Sin nada nuevo que enseñar y sin más: que no quede el «Ya tienes los N primeros»
        if (caja.isConnected && !yo.hayMas && !visiblesDe(yo.media).length) { const p = caja.querySelector(".ex-nada"); if (p) p.textContent = "Ya tienes todo lo de aquí."; }
      } catch (err) { aviso("AniList no respondió: " + legible(err)); mas.disabled = false; mas.textContent = "Cargar más"; }
      return;
    }
    const b = ev.target.closest("[data-anade]");
    if (b) {
      const m = explora.media.find((x) => x.id === +b.dataset.anade), ya = porMedia(m.id);
      if (ya) return abreFicha(ya.uid);
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      avisaPendiente(e);
      const ca = b.closest(".t-carta"); ca?.classList.add("t-tuyo"); ca?.style.setProperty("--c", ESTADOS[e.estado]?.color || "var(--verde)");
      b.outerHTML = botonYa(m.id, e);
      return;
    }
    const t = ev.target.closest("[data-abre]");
    if (t) { const ya = porMedia(+t.dataset.abre); ya ? abreFicha(ya.uid) : abreFicha(null, explora.media.find((x) => x.id === +t.dataset.abre)); }
  };
}

// ── Haz una mezcla (1.0, G) ──────────────────────────────────────────────
// Eliges de 2 a 3 títulos de tu archivo y KIROKU junta lo que la gente de
// AniList recomienda para cada uno (`recomendaciones()`, 7 días en caché): fuera
// lo que ya tienes, y arriba lo que sale en más de uno. Los votos de cada título
// se miden contra los de su primera recomendación, para que uno muy popular
// (Frieren, 1229 votos la primera) no tape a otro menos visto (Mushishi, 370).
// Lo elegido se recuerda en este navegador.
const CLAVE_MZ = "kiroku:mezcla", MZ_MAX = 3, MZ_MIN = 2, MZ_SALEN = 36;
let mzElegidos = [];
// Lo que apuntas desde la mezcla se queda a la vista (con ✓) en vez de desaparecer al repintar
const mzRecien = new Set();
try { mzElegidos = (JSON.parse(localStorage.getItem(CLAVE_MZ) || "[]") || []).filter((x) => Number.isInteger(x)).slice(0, MZ_MAX); } catch {}
const guardaMz = () => { try { localStorage.setItem(CLAVE_MZ, JSON.stringify(mzElegidos)); } catch {} };
const listaY = (l) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`;

// semillas: [{ mediaId, titulo }]; recs: Map mediaId → [{ votos, media }]; tengo(id) → si ya está en tu archivo;
// misma: ids de las sagas de las semillas (otra temporada de lo mismo no es una recomendación)
export function mezclar(semillas, recs, tengo = (id) => Boolean(porMedia(id)), misma = new Set()) {
  const acc = new Map(), ids = new Set([...semillas.map((x) => x.mediaId), ...misma]);
  for (const sm of semillas) {
    const l = recs.get(sm.mediaId) || [], tope = Math.max(1, ...l.map((x) => x.votos));
    for (const { votos, media } of l) {
      if (ids.has(media.id) || tengo(media.id)) continue;
      const x = acc.get(media.id) || { media, por: [], puntos: 0 };
      if (x.por.includes(sm.titulo)) continue;
      x.por.push(sm.titulo); x.puntos += votos / tope;
      acc.set(media.id, x);
    }
  }
  return [...acc.values()].sort((a, b) => b.por.length - a.por.length || b.puntos - a.puntos).slice(0, MZ_SALEN);
}

let mzVez = 0, mzTapadas = 0;
function pintaMezcla(raiz, { abreFicha }) {
  const mias = entradas().filter((e) => e.mediaId && e.media);
  mzElegidos = mzElegidos.filter((id) => mias.some((e) => e.mediaId === id));
  const elegidas = mzElegidos.map((id) => mias.find((e) => e.mediaId === id));
  raiz.innerHTML = `
  <section class="panel mz" aria-label="Haz una mezcla">
    <h2 class="p-tit"><span>Haz una mezcla</span><i>混合</i><small>de ${MZ_MIN} a ${MZ_MAX} títulos de tu archivo</small></h2>
    <div class="mz-elegidos">${Array.from({ length: MZ_MAX }, (_, i) => elegidas[i]
      ? `<button class="mz-el" data-mz-quita="${elegidas[i].mediaId}" title="Quitar de la mezcla"><span class="mz-img">${cartel(elegidas[i])}</span><b>${esc(elegidas[i].titulo)}</b><i aria-hidden="true">✕</i></button>`
      : `<span class="mz-hueco">${i < MZ_MIN ? "＋" : "＋ opcional"}</span>`).join(`<span class="mz-mas" aria-hidden="true">+</span>`)}</div>
    ${elegidas.length < MZ_MAX ? `<label class="campo-busca mz-busca"><span>⌕</span><input data-mz-busca type="search" placeholder="Busca en tu archivo…" autocomplete="off" aria-label="Buscar en tu archivo para la mezcla"></label>
    <small class="mz-sug-t" data-mz-sug-t></small><div class="mz-sug" data-mz-sug></div>` : ""}
  </section>
  <section id="catalogo" class="ex-res mz-res">${elegidas.length < MZ_MIN
    ? `<p class="tenue ex-nada">${mias.length < MZ_MIN ? "Para mezclar hacen falta al menos dos títulos en tu archivo." : `Elige ${elegidas.length ? "uno más" : "dos o tres"} y aquí sale lo que la gente de AniList recomienda para ${elegidas.length ? "los dos" : "todos"} a la vez.`}</p>`
    : `<div class="cargando"><span></span>Mezclando…</div>`}</section>`;
  const caja = raiz.querySelector("#catalogo"), sug = raiz.querySelector("[data-mz-sug]"), busca = raiz.querySelector("[data-mz-busca]");
  const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Sin buscar: lo que mejor has puntuado (de lo terminado); buscando, lo que case con el título
  const pintaSug = () => {
    if (!sug) return;
    const q = norm(busca?.value), vistos = new Set();
    const l = mias.filter((e) => !mzElegidos.includes(e.mediaId) && (q ? norm(`${e.titulo} ${e.media?.title?.romaji || ""} ${e.media?.title?.english || ""}`).includes(q) : ["visto", "revisto"].includes(e.estado) && e.nota != null))
      .sort((a, b) => q ? 0 : (b.nota ?? 0) - (a.nota ?? 0))
      .filter((e) => { const k = e.media?.saga?.id || e.mediaId; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 8);
    raiz.querySelector("[data-mz-sug-t]").textContent = l.length ? (q ? "En tu archivo:" : "Lo que mejor has puntuado:") : "";
    sug.innerHTML = l.length ? `${l.map((e) => `<button class="mz-s" data-mz-pon="${e.mediaId}"><span class="mz-img">${cartel(e)}</span><b>${esc(e.titulo)}</b></button>`).join("")}`
      : `<small class="tenue">${q ? "Nada con ese nombre en tu archivo." : "Busca un título de tu archivo."}</small>`;
  };
  pintaSug();
  busca?.addEventListener("input", pintaSug);
  raiz.querySelector(".mz").addEventListener("click", (ev) => {
    const pon = ev.target.closest("[data-mz-pon]"), quita = ev.target.closest("[data-mz-quita]");
    if (pon && mzElegidos.length < MZ_MAX) { mzElegidos.push(+pon.dataset.mzPon); guardaMz(); pintaMezcla(raiz, { abreFicha }); raiz.querySelector("[data-mz-busca]")?.focus({ preventScroll: true }); }
    if (quita) { mzElegidos = mzElegidos.filter((x) => x !== +quita.dataset.mzQuita); guardaMz(); pintaMezcla(raiz, { abreFicha }); }
  });
  if (elegidas.length >= MZ_MIN) resultadosMezcla(caja, elegidas, abreFicha);
}

async function resultadosMezcla(caja, elegidas, abreFicha) {
  const vez = ++mzVez;
  let l;
  try {
    const ids = elegidas.map((e) => e.mediaId);
    // Las cadenas de saga suelen estar ya en la caché (las usa el Archivo); si no, como mucho 4 s y sin ellas
    const cadenas = Promise.race([sagas(ids, { fondo: true }), new Promise((ok) => setTimeout(() => ok(new Map()), 4000))]).catch(() => new Map());
    const [recs, sg] = await Promise.all([recomendaciones(ids), cadenas]);
    const misma = new Set([...sg.values()].flatMap((x) => x.cadena.map((n) => n.id)));
    l = mezclar(elegidas, recs, (id) => Boolean(porMedia(id)) && !mzRecien.has(id), misma);
    mzTapadas = l.filter(({ media }) => escondido(media)).length;
    l = l.filter(({ media }) => !escondido(media));
  }
  catch (err) {
    if (vez !== mzVez || !caja.isConnected) return;
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo hablar con AniList.</p><p class="tenue">${esc(queFallo(err))}</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => { caja.innerHTML = `<div class="cargando"><span></span>Mezclando…</div>`; resultadosMezcla(caja, elegidas, abreFicha); });
    return;
  }
  if (vez !== mzVez || !caja.isConnected) return;
  const juntos = l.filter((x) => x.por.length > 1).length;
  caja.innerHTML = franjaFuera(mzTapadas) + (l.length ? `<p class="mz-cuenta">${juntos ? `<b>${juntos}</b> ${juntos === 1 ? "sale" : "salen"} en más de uno · ` : "Ninguna sale en más de uno · "}${l.length} en total, sin lo que ya tienes</p>
    <div class="rejilla temp">${l.map((x) => tarjeta(x.media, `Por ${listaY(x.por)}`)).join("")}</div>`
    : `<p class="tenue ex-nada">Nada nuevo con estos.</p>`);
  caja.onclick = (ev) => {
    if (ev.target.closest("[data-fuera]")) return editaFuera();
    const b = ev.target.closest("[data-anade]"), t = ev.target.closest("[data-abre]");
    const m = l.find((x) => x.media.id === +(b || t)?.dataset[b ? "anade" : "abre"])?.media;
    if (!m) return;
    const ya = porMedia(m.id);
    if (b) {
      if (ya) return abreFicha(ya.uid);
      mzRecien.add(m.id);
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      avisaPendiente(e);
      if (b.isConnected) b.outerHTML = botonYa(m.id, e);
      return;
    }
    ya ? abreFicha(ya.uid) : abreFicha(null, m);
  };
}

// ── Géneros que no quiero ver (1.0, H) ──────────────────────────────────
// Se eligen aquí (botón en los filtros de Explorar, o «Cambiar» en la franja de
// «Esta temporada» y la mezcla) y se guardan en tu cuenta (preferencias.js).
// Al cambiarlos se repinta la vista, si sigue abierta.
let raizVista = null, opcionesVista = null;
function botonFuera() {
  const n = generosFuera().length;
  return `<button class="btn ex-fuera ${n ? "on" : ""}" data-fuera aria-label="Géneros que no quiero ver${n ? `: ${n}` : ""}">🚫 Géneros fuera${n ? ` · ${n}` : ""}</button>`;
}
function franjaFuera(tapadas) {
  const l = generosFuera();
  if (!l.length) return "";
  return `<p class="ex-fuera-franja">🚫 Sin ${esc(l.map((g) => genero(g)).join(", "))}${tapadas ? ` · ${tapadas} ${tapadas === 1 ? "escondido" : "escondidos"}` : ""} <button class="ex-fuera-cambia" data-fuera>Cambiar</button></p>`;
}
let dlgFuera = null;
function editaFuera() {
  if (!dlgFuera) {
    dlgFuera = document.createElement("dialog");
    dlgFuera.className = "importar fuera-dlg";
    dlgFuera.setAttribute("aria-label", "Géneros que no quiero ver");
    document.body.append(dlgFuera);
    dlgFuera.addEventListener("click", (ev) => { if (ev.target === dlgFuera) dlgFuera.close(); });
  }
  const d = dlgFuera, sel = new Set(generosFuera());
  d.innerHTML = `<div class="imp-caja">
    <header class="imp-cab"><h2 class="p-tit"><span>Géneros que no quiero ver</span><i>除外</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="cm-pie">Lo que tenga alguno de estos no sale en Explorar, «Esta temporada» ni la mezcla. Tu archivo y el Gacha no cambian.${hayPreferencias() ? " Se guarda en tu cuenta." : " Se guarda en este navegador."}</p>
    <div class="chips fuera-chips" role="group" aria-label="Géneros">${Object.entries(GENEROS_ES).sort((a, b) => a[1].localeCompare(b[1], "es")).map(([k, t]) =>
      `<button class="chip ${sel.has(k) ? "on" : ""}" data-g="${esc(k)}" aria-pressed="${sel.has(k)}">${esc(t)}</button>`).join("")}</div>
    <div class="fi-acc"><button class="btn primario" data-si>Guardar</button><button class="btn" data-quita-todo ${sel.size ? "" : "hidden"}>Quitar todos</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  d.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => d.close()));
  d.querySelector(".fuera-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-g]");
    if (!b) return;
    sel.has(b.dataset.g) ? sel.delete(b.dataset.g) : sel.add(b.dataset.g);
    b.classList.toggle("on", sel.has(b.dataset.g)); b.setAttribute("aria-pressed", sel.has(b.dataset.g));
    d.querySelector("[data-quita-todo]").hidden = !sel.size;
  });
  d.querySelector("[data-quita-todo]").addEventListener("click", () => { sel.clear(); d.querySelectorAll("[data-g]").forEach((b) => { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); }); d.querySelector("[data-quita-todo]").hidden = true; });
  d.querySelector("[data-si]").addEventListener("click", async () => {
    d.close();
    try { await ponGenerosFuera([...sel]); aviso(sel.size ? `No verás ${[...sel].map((g) => genero(g)).join(", ")} en Explorar.` : "Ya no escondes ningún género."); }
    catch (err) { aviso("Se ha cambiado aquí, pero no se pudo guardar en tu cuenta: " + legible(err)); }
  });
  d.showModal();
}
// Si cambian (aquí o al llegar de la base de datos), se repinta lo que esté abierto
alCambiarPrefs(() => { if (raizVista?.isConnected && raizVista.dataset.vista === "temporada") pinta(raizVista, opcionesVista); });
