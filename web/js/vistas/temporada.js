// 05 · TEMPORADA — lo que sigues en emisión con la cuenta atrás al próximo
// episodio, y el catálogo de la temporada de AniList para apuntarte cosas.
// Desde la 0.9.3 (B14), la pestaña «Explorar»: todo AniList con filtros.
import { esc, cartel, cuentaAtras, FORMATOS, tituloApi, aviso, genero, tipoDe, GENEROS_ES } from "../ui.js";
import { entradas, porMedia, anade, actualiza } from "../almacen.js";
import { recientes, haceDias } from "../terminados.js";
import { abrePrevia } from "../ficha.js";
import { temporada, TEMPORADAS, temporadaActual, sagas, refrescar, explorar, ORDENES } from "../anilist.js";

let sel = temporadaActual();
let cache = new Map();    // "FALL-2026" → { media, hayMas, pagina }
let reloj = null;
// Pestaña y filtros de Explorar, recordados en este navegador
// Desde la 0.9.9 la pestaña se abre siempre en Explorar; «Esta temporada» es un
// filtro rápido que dura mientras no recargues (`modo`)
const CLAVE_EXP = "kiroku:explora";
let modo = "explorar", filtros = {};
try { localStorage.removeItem("kiroku:temporada-modo"); filtros = JSON.parse(localStorage.getItem(CLAVE_EXP) || "{}") || {}; } catch {}


export function pinta(raiz, { abreFicha }) {
  // «En emisión en tu archivo» se quitó (auditoría R4, 3-12): lo tuyo que se emite está en Hoy
  const acabados = recientes(entradas());
  const t = TEMPORADAS[sel.i], hoy = temporadaActual(), esHoy = sel.i === hoy.i && sel.anio === hoy.anio;

  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Explorar</span><i>探索</i></h1>
  </header>

  ${acabados.length ? `<section class="panel emision terminados">
    <h2 class="p-tit"><span>Ya terminados</span><i>完結</i><small>${acabados.length}</small></h2>
    <p class="tm-nota">Pendientes que esperaban a que acabase la emisión. Ya puedes verlos de tirón.</p>
    <div class="emision-lista">${acabados.map((e) => `
      <div class="em-item cn-item tm-item" style="--tinte:${esc(e.media.coverImage?.color || "var(--verde)")}">
        <button class="cn-abre" data-uid="${esc(e.uid)}">
          <div class="em-img">${cartel(e)}</div>
          <div class="em-t"><b>${esc(e.titulo)}</b><small>Terminó ${haceDias(e)}${e.media.episodes ? ` · ${e.media.episodes} ep` : ""}</small></div>
        </button>
        <button class="cn-anade tm-empieza" data-empieza="${esc(e.uid)}">▶ Empezar</button>
      </div>`).join("")}</div>
  </section>` : ""}

  <div id="continua"></div>

  <!-- Esta temporada (0.9.9, Eric 12-12): un filtro rápido de Explorar, pero
       que se vea mucho -->
  <div class="ex-esta-caja">
    <button class="ex-esta ${modo === "temporada" ? "on" : ""}" data-esta aria-pressed="${modo === "temporada"}">
      <i aria-hidden="true">${t.jp}</i>
      <span><b>${modo === "temporada" && !esHoy ? `${t.nombre} ${sel.anio}` : "Esta temporada"}</b>
        <small>${modo === "temporada" ? "Pulsa para volver a todo AniList" : `${TEMPORADAS[hoy.i].nombre} ${hoy.anio}: lo que se emite ahora`}</small></span>
    </button>
    ${modo === "temporada" ? `<div class="selector-temp">
      <button class="btn-icono" data-mueve="-1" aria-label="Temporada anterior">◀</button>
      <div class="st-actual"><b>${t.nombre}</b><span>${sel.anio}</span></div>
      <button class="btn-icono" data-mueve="1" aria-label="Temporada siguiente">▶</button>
    </div>` : ""}
  </div>

  <div id="ex-cuerpo"></div>`;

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

  continua(raiz.querySelector("#continua"), abreFicha);
  const cuerpo = raiz.querySelector("#ex-cuerpo");
  if (modo === "temporada") {
    cuerpo.innerHTML = `<section id="catalogo"><div class="cargando"><span></span>Consultando AniList…</div></section>`;
    catalogo(cuerpo.querySelector("#catalogo"), abreFicha);
  } else pintaExplorar(cuerpo, { abreFicha });
}

// ── Continúa… ────────────────────────────────────────────────────────────
// La siguiente temporada de las sagas que sigues: lo que está en emisión o
// anunciado, que aún no tienes y que va después de la última que has visto
// (o estás viendo). Sale de las mismas relaciones que agrupan las sagas.
const SIGUES = new Set(["visto", "revisto", "viendo"]);
const PROXIMA = new Set(["RELEASING", "NOT_YET_RELEASED"]);
const SEASON_ES = Object.fromEntries(TEMPORADAS.map((t) => [t.id, t.nombre]));
const tituloNodo = (n) => n.title?.english || n.title?.romaji || n.title?.native || "";
const VISIBLES = 6;
const CLAVE_CONTINUA = "kiroku:continua-plegada";
let continuaPlegada = false, continuaTodas = false;
try { continuaPlegada = localStorage.getItem(CLAVE_CONTINUA) === "1"; } catch {}

async function continua(caja, abreFicha) {
  const mias = entradas().filter((e) => e.mediaId && e.media?.saga);
  if (!mias.length) return;
  let s;
  try { s = await sagas([...new Set(mias.map((e) => e.mediaId))], { fondo: true }); } catch { return; }
  if (!caja.isConnected) return;

  const items = [], hechas = new Set();
  for (const e of mias) {
    const x = s.get(e.mediaId);
    if (!x || hechas.has(x.raiz)) continue;
    hechas.add(x.raiz);
    // La última de la cadena que ya sigues
    let ultima = -1;
    x.cadena.forEach((n, i) => { const m = porMedia(n.id); if (m && SIGUES.has(m.estado)) ultima = i; });
    if (ultima < 0) continue;
    const sig = x.cadena.slice(ultima + 1).find((n) => !porMedia(n.id) && PROXIMA.has(n.status) && n.format !== "MUSIC");
    if (sig) items.push({ n: sig, tras: x.cadena[ultima], cuando: sig.nextAiringEpisode?.airingAt || Infinity });
  }
  if (!items.length) { caja.innerHTML = ""; return; }
  items.sort((a, b) => a.cuando - b.cuando || a.n.inicio - b.n.inicio);

  const ahora = Date.now() / 1000;
  const estado = (n) => {
    const p = n.nextAiringEpisode;
    if (n.status === "RELEASING") return p ? `En emisión · EP ${p.episode} en ${cuentaAtras(p.airingAt - ahora)}` : "En emisión";
    if (p) return `Empieza en ${cuentaAtras(p.airingAt - ahora)}`;
    const anio = n.seasonYear || (n.inicio < 99990000 ? Math.floor(n.inicio / 10000) : null);
    return n.season && n.seasonYear ? `Próximamente · ${SEASON_ES[n.season]} ${n.seasonYear}` : anio ? `Próximamente · ${anio}` : "Anunciada, sin fecha";
  };
  const vistos = continuaTodas ? items : items.slice(0, VISIBLES);
  caja.innerHTML = `<section class="panel emision continua ${continuaPlegada ? "plegada" : ""}">
    <h2 class="p-tit"><button class="em-pliega" data-pliega-cn aria-expanded="${!continuaPlegada}" aria-controls="continua-lista">
      <span>Continúa</span><i>続き</i><small>${items.length}</small><b aria-hidden="true">▾</b></button></h2>
    <div class="emision-lista" id="continua-lista" ${continuaPlegada ? "hidden" : ""}>${vistos.map(({ n, tras }) => `
      <div class="em-item cn-item" style="--tinte:${esc(n.coverImage?.color || "var(--naranja)")}">
        <button class="cn-abre" data-cn="${n.id}">
          <div class="em-img">${n.coverImage?.large ? `<img src="${esc(n.coverImage.large)}" alt="" loading="lazy">` : ""}</div>
          <div class="em-t"><b>${esc(tituloNodo(n))}</b><small>${esc(estado(n))}</small><small class="cn-tras">Sigue a «${esc(tituloNodo(tras))}»</small></div>
        </button>
        <button class="cn-anade" data-cn-anade="${n.id}" title="Añadir a pendientes">＋ Pendiente</button>
      </div>`).join("")}
      ${items.length > VISIBLES ? `<button class="enlace cn-mas" data-cn-mas>${continuaTodas ? "Ver menos" : `Ver las ${items.length}`}</button>` : ""}</div>
  </section>`;

  // La ficha de la saga es corta: para abrirla o añadirla se pide la completa
  const completa = async (id) => (await refrescar([id]))[0];
  caja.onclick = async (ev) => {
    if (ev.target.closest("[data-pliega-cn]")) {
      continuaPlegada = !continuaPlegada;
      try { localStorage.setItem(CLAVE_CONTINUA, continuaPlegada ? "1" : "0"); } catch {}
      return continua(caja, abreFicha);
    }
    if (ev.target.closest("[data-cn-mas]")) { continuaTodas = !continuaTodas; return continua(caja, abreFicha); }
    const a = ev.target.closest("[data-cn]"), b = ev.target.closest("[data-cn-anade]");
    if (!a && !b) return;
    const id = +(a || b).dataset[a ? "cn" : "cnAnade"];
    const ya = porMedia(id);
    if (ya) return abreFicha(ya.uid);
    if (a) return abrePrevia(items.find((x) => x.n.id === id).n);
    (a || b).disabled = true;
    let m;
    try { m = await completa(id); } catch (err) { aviso("AniList no responde: " + err.message); (a || b).disabled = false; return; }
    if (!m) { aviso("AniList no lo encuentra."); return; }
    const e = porMedia(id) || anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
    aviso(`«${e.titulo}» a pendientes.`);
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
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo hablar con AniList.</p><p class="tenue">${esc(err.message)}</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => {
      caja.innerHTML = `<div class="cargando"><span></span>Consultando AniList…</div>`;
      catalogo(caja, abreFicha);
    });
    return;
  }
  if (!caja.isConnected) return;
  const c = cache.get(k);
  caja.innerHTML = `<div class="rejilla temp">${c.media.map(tarjeta).join("")}</div>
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
        if (caja.isConnected) anadeCartas(caja, nuevas, c.hayMas);
      } catch (err) { aviso("AniList no respondió: " + err.message); mas.disabled = false; mas.textContent = "Cargar más"; }
      return;
    }
    const b = ev.target.closest("[data-anade]");
    if (b) {
      const m = c.media.find((x) => x.id === +b.dataset.anade);
      const ya = porMedia(m.id);
      if (ya) return abreFicha(ya.uid);
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      aviso(`«${e.titulo}» a pendientes.`);
      b.outerHTML = `<button class="t-ya" data-anade="${m.id}">✓ En el archivo</button>`;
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
  rej?.insertAdjacentHTML("beforeend", nuevas.map(tarjeta).join(""));
  const cm = caja.querySelector(".cargar-mas");
  if (!hayMas) cm?.remove();
  else if (cm) { const b = cm.querySelector("[data-mas]"); b.disabled = false; b.textContent = "Cargar más"; }
}

function tarjeta(m) {
  const ya = porMedia(m.id);
  const falso = { titulo: tituloApi(m), media: m, tipo: tipoDe(m) };
  const sig = m.nextAiringEpisode;
  // AniList solo da `episodes` cuando el total está anunciado: si no, no se inventa
  const total = m.format !== "MOVIE" ? m.episodes : null;
  return `<article class="carta holo t-carta" style="--tinte:${esc(m.coverImage?.color || "#ff6b1a")}">
    <div class="carta-marco" data-abre="${m.id}" role="button" tabindex="0">
      <div class="carta-img">${cartel(falso)}</div>
      <div class="carta-brillo"></div>
      ${m.averageScore ? `<span class="carta-comunidad">${(m.averageScore / 10).toFixed(1)}</span>` : ""}
      ${sig ? `<span class="carta-emision" title="${total ? `Episodio ${sig.episode} de ${total}` : `Episodio ${sig.episode}; total sin confirmar`}">EP ${sig.episode}${total ? `/${total}` : ""} · ${cuentaAtras(sig.airingAt - Date.now() / 1000)}</span>`
        : total ? `<span class="carta-emision total" title="${total} episodios">${total} EP</span>` : ""}
      <div class="carta-pie"><h3>${esc(falso.titulo)}</h3>
        <p>${esc([FORMATOS[m.format] || m.format, m.studio, m.episodes ? m.episodes + " ep" : null].filter(Boolean).join(" · "))}</p>
        <p class="t-gen">${(m.genres || []).slice(0, 3).map((g) => esc(genero(g))).join(" / ")}</p></div>
    </div>
    ${ya ? `<button class="t-ya" data-anade="${m.id}">✓ En el archivo</button>` : `<button class="t-anade" data-anade="${m.id}">＋ Pendiente</button>`}
  </article>`;
}

// ── Explorar (0.9.3, B14; desde la 0.9.9 es la vista entera) ─────────────
const FORMATOS_DE = { ANIME: ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "TV_SHORT"], MANGA: ["MANGA", "NOVEL", "ONE_SHOT"] };
const ESTADOS_AL = { RELEASING: "En emisión", FINISHED: "Terminado", NOT_YET_RELEASED: "Próximamente", HIATUS: "En pausa" };
const PAISES = { JP: "Japón", KR: "Corea (manhwa)", CN: "China (manhua)", TW: "Taiwán" };
const ANIO_MAX = new Date().getFullYear() + 1;
const opciones = (k, todas, etiqueta, v) => `<label class="sel"><span>${etiqueta}</span><select data-f="${k}"><option value="">${k === "orden" ? "Popularidad" : "Cualquiera"}</option>${
  Object.entries(todas).filter(([x]) => !(k === "orden" && x === "POPULARITY_DESC")).map(([x, t]) => `<option value="${esc(x)}" ${String(v || "") === x ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
let explora = { clave: null, media: [], hayMas: false, pagina: 0 };
function pintaExplorar(raiz, { abreFicha }) {
  const tipo = filtros.tipo === "MANGA" ? "MANGA" : "ANIME";
  const anios = Object.fromEntries(Array.from({ length: ANIO_MAX - 1959 }, (_, i) => [String(ANIO_MAX - i), String(ANIO_MAX - i)]));
  raiz.innerHTML = `
  <section class="panel ex-filtros" aria-label="Filtros">
    <div class="chips ex-tipo" role="group" aria-label="Tipo">${[["ANIME", "Anime"], ["MANGA", "Manga"]].map(([k, t]) => `<button class="chip ${tipo === k ? "on" : ""}" data-tipo="${k}" aria-pressed="${tipo === k}">${t}</button>`).join("")}</div>
    ${opciones("genero", GENEROS_ES, "Género", filtros.genero)}
    ${opciones("anio", anios, "Año", filtros.anio)}
    ${opciones("formato", Object.fromEntries(FORMATOS_DE[tipo].map((f) => [f, FORMATOS[f]])), "Formato", filtros.formato)}
    ${opciones("estado", ESTADOS_AL, "Estado", filtros.estado)}
    ${tipo === "MANGA" ? opciones("pais", PAISES, "País", filtros.pais) : ""}
    ${opciones("orden", ORDENES, "Orden", filtros.orden)}
    <label class="ex-ocultar"><input type="checkbox" data-ocultar ${filtros.ocultar ? "checked" : ""}> Ocultar lo que ya tengo</label>
    ${Object.keys(filtros).some((k) => k !== "tipo" && filtros[k]) ? `<button class="btn ex-limpia" data-limpia>✕ Quitar filtros</button>` : ""}
  </section>
  <section id="catalogo" class="ex-res"><div class="cargando"><span></span>Consultando AniList…</div></section>`;
  const cambia = (c) => {
    filtros = Object.fromEntries(Object.entries({ ...filtros, ...c }).filter(([, v]) => v));
    try { localStorage.setItem(CLAVE_EXP, JSON.stringify(filtros)); } catch {}
    pintaExplorar(raiz, { abreFicha });
  };
  raiz.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.tipo === tipo) return;
    // El formato y el país dependen del tipo
    cambia({ tipo: b.dataset.tipo === "MANGA" ? "MANGA" : "", formato: "", pais: "" });
  }));
  raiz.querySelectorAll("[data-f]").forEach((s) => s.addEventListener("change", () => cambia({ [s.dataset.f]: s.value })));
  raiz.querySelector("[data-ocultar]").addEventListener("change", (ev) => cambia({ ocultar: ev.target.checked }));
  raiz.querySelector("[data-limpia]")?.addEventListener("click", () => cambia({ genero: "", anio: "", formato: "", estado: "", pais: "", orden: "", ocultar: false }));
  resultados(raiz.querySelector("#catalogo"), abreFicha);
}
async function resultados(caja, abreFicha) {
  const f = { ...filtros }, clave = JSON.stringify({ ...f, ocultar: undefined });
  if (explora.clave !== clave) explora = { clave, media: [], hayMas: false, pagina: 0 };
  try {
    if (!explora.pagina) { const r = await explorar(f, 1); if (explora.clave !== clave) return; explora.media = r.media; explora.hayMas = r.hayMas; explora.pagina = 1; }
  } catch (err) {
    if (!caja.isConnected) return;
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo hablar con AniList.</p><p class="tenue">${esc(err.message)}</p><button class="btn" data-reintenta>Reintentar</button></div>`;
    caja.querySelector("[data-reintenta]").addEventListener("click", () => { caja.innerHTML = `<div class="cargando"><span></span>Consultando AniList…</div>`; resultados(caja, abreFicha); });
    return;
  }
  if (!caja.isConnected) return;
  const l = filtros.ocultar ? explora.media.filter((m) => !porMedia(m.id)) : explora.media;
  caja.innerHTML = `${l.length ? `<div class="rejilla temp">${l.map(tarjeta).join("")}</div>` : `<p class="tenue ex-nada">${explora.media.length ? "Ya tienes todo lo de esta página." : "AniList no tiene nada con estos filtros."}</p>`}
    ${explora.hayMas ? `<div class="cargar-mas"><button class="btn" data-mas>Cargar más</button></div>` : ""}`;
  caja.onclick = async (ev) => {
    const mas = ev.target.closest("[data-mas]");
    if (mas) {
      mas.disabled = true; mas.textContent = "Cargando…";
      const yo = explora;
      try {
        const r = await explorar(f, yo.pagina + 1);
        if (explora !== yo) return;
        const nuevas = r.media.filter((m) => !yo.media.some((x) => x.id === m.id));
        yo.media.push(...nuevas); yo.hayMas = r.hayMas; yo.pagina++;
        if (caja.isConnected) anadeCartas(caja, filtros.ocultar ? nuevas.filter((m) => !porMedia(m.id)) : nuevas, yo.hayMas);
      } catch (err) { aviso("AniList no respondió: " + err.message); mas.disabled = false; mas.textContent = "Cargar más"; }
      return;
    }
    const b = ev.target.closest("[data-anade]");
    if (b) {
      const m = explora.media.find((x) => x.id === +b.dataset.anade), ya = porMedia(m.id);
      if (ya) return abreFicha(ya.uid);
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      aviso(`«${e.titulo}» a pendientes.`);
      b.outerHTML = `<button class="t-ya" data-anade="${m.id}">✓ En el archivo</button>`;
      return;
    }
    const t = ev.target.closest("[data-abre]");
    if (t) { const ya = porMedia(+t.dataset.abre); ya ? abreFicha(ya.uid) : abreFicha(null, explora.media.find((x) => x.id === +t.dataset.abre)); }
  };
}
