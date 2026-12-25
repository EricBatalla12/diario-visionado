// 02 · ARCHIVO — la colección: cifras del HUD, filtros y cartas holográficas
// (o la vista "dossier", en filas).
import { esc, aviso, cartel, chipQuita, siHay, conservaFoco, rango, fmtNota, ESTADOS, TIPOS, MESES, subtitulo, tinte, genero, formato, totalDe, unidad, seLee, infoTipo } from "../ui.js";
import { entradas, esPropio, sujetoActual, propias } from "../almacen.js";
import { episodios, generosDe, titulos, titulosPorEstado, estadoSaga, resumenSaga } from "../stats.js";
import { esReciente } from "../terminados.js";
import { conectaArrastre } from "../arrastre.js";
import { conectaDeslizar } from "../deslizar.js";
import { sumable } from "../progreso.js";

const CLAVE_F = "kiroku:filtros";
const def = { estado: "todos", tipo: "todos", anio: "todos", genero: "todos", orden: "fecha", texto: "", modo: "cartas", agrupa: true };
let f = { ...def };
// 25-12 (Eric): los filtros son de cada visita al Archivo; solo se recuerda cómo lo ves
// (orden, cartas o lista, y sagas). Antes volvías otro día y parecía vacío.
const recuerda = ({ orden = def.orden, modo = def.modo, agrupa = def.agrupa }) => ({ orden, modo, agrupa });
// Al visitar a otro: solo lo que tú no has terminado (Eric, 3-12). No se guarda:
// es de cada visita
let noVisto = false;
// 1.0 (D): en tu archivo, solo lo que tienes como «Solo yo»
let soloOcultos = false;
try { f = { ...def, ...recuerda(JSON.parse(localStorage.getItem(CLAVE_F) || "{}") || {}) }; } catch {}
const guardaF = () => { try { localStorage.setItem(CLAVE_F, JSON.stringify(recuerda(f))); } catch {} };
// Al salir del Archivo (lo llama app.js; ir al Ranking y volver no es salir)
export function reinicia() { f = { ...def, ...recuerda(f) }; noVisto = soloOcultos = false; }
// 22-12: desde el Ranking (▦ ☰ de su cabecera) se vuelve al Archivo en ese modo
export function ponModo(m) { if (m === "cartas" || m === "dossier") { f.modo = m; guardaF(); } }

// Fase 3 (25-12, Eric): a la vista, solo estado, búsqueda y orden. Tipo, año,
// género y sagas van detrás de «Filtros»; esto recuerda si lo abriste
let filtrosAbiertos = false;
// Lo que ocupa una carta aquí: tres por fila en el móvil
const ANCHO_AQUI = "(max-width: 340px) 50vw, (max-width: 720px) 33vw, 200px";

// Cartas que se montan de cada vez: el resto, al acercarse al final. Con
// archivos grandes, montarlas todas en cada cambio se notaba mucho.
const TANDA = 120;
let tope = TANDA, vigia = null;

// Sagas desplegadas en esta visita (por id de la primera temporada)
const abiertas = new Set();
const sagaDe = (e) => e.media?.saga?.id || null;

// Junta las temporadas de una misma saga en un solo elemento, en la posición
// de la primera que aparezca (con el orden por fecha, la más reciente). Una
// saga de la que solo hay una temporada se pinta como carta normal.
function agrupa(l) {
  const out = [], porSaga = new Map();
  for (const e of l) {
    const id = sagaDe(e);
    if (!id) { out.push({ e }); continue; }
    if (!porSaga.has(id)) { const g = { saga: id, e, miembros: [] }; porSaga.set(id, g); out.push(g); }
    porSaga.get(id).miembros.push(e);
  }
  return out.map((x) => x.saga && x.miembros.length < 2 ? { e: x.e } : x);
}
// Títulos distintos: una saga cuenta como uno (las reglas, en stats.js)
export const cuentaTitulos = (l) => titulos(l).size;

const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Fecha de "cuándo lo viste": año y mes del registro; sin mes va al principio del año
const clave = (e) => (e.anio || 0) * 100 + (e.mes || 0);

function filtra(lista) {
  const q = norm(f.texto);
  // Con ⧉ Sagas, el estado es el de la saga entera (como en los chips): con
  // «Pendiente» sale la saga a la que le falta la siguiente, con todas sus temporadas
  const deSaga = f.estado !== "todos" && f.agrupa && f.modo === "cartas" ? new Set() : null;
  if (deSaga) for (const t of titulos(lista).values()) if (t.estado === f.estado) t.miembros.forEach((e) => deSaga.add(e));
  // Visitando, «No lo he visto»: fuera lo que ya terminaste tú
  const yaVisto = noVisto && !esPropio() ? new Set(propias().filter((e) => e.mediaId && (e.estado === "visto" || e.estado === "revisto")).map((e) => e.mediaId)) : null;
  const ocultos = soloOcultos && esPropio();
  return lista.filter((e) => (!yaVisto || !yaVisto.has(e.mediaId)) && (!ocultos || e.soloYo) &&
    (f.estado === "todos" || (deSaga ? deSaga.has(e) : e.estado === f.estado)) &&
    (f.tipo === "todos" || e.tipo === f.tipo) &&
    (f.anio === "todos" || (f.anio === "sin" ? !e.anio : String(e.anio) === f.anio)) &&
    (f.genero === "todos" || generosDe(e).includes(f.genero)) &&
    (!q || norm(e.titulo + " " + (e.media?.title.romaji || "") + " " + (e.media?.title.english || "") + " " + e.comentario).includes(q)));
}

const ORDENES = {
  fecha:   { nombre: "Más reciente",      fn: (a, b) => clave(b) - clave(a) || b.creado - a.creado },
  nota:    { nombre: "Nota",           fn: (a, b) => (b.nota ?? -1) - (a.nota ?? -1) },
  anilist: { nombre: "Nota de AniList",   fn: (a, b) => (b.media?.averageScore ?? -1) - (a.media?.averageScore ?? -1) },
  delta:   { nombre: "Discrepancia",      fn: (a, b) => dif(b) - dif(a) },
  titulo:  { nombre: "Título (A-Z)",      fn: (a, b) => a.titulo.localeCompare(b.titulo, "es") },
  estreno: { nombre: "Año de estreno",    fn: (a, b) => (b.media?.seasonYear ?? 0) - (a.media?.seasonYear ?? 0) },
  // 1.0 (N, Eric 17-12 y 18-12: «que cuenten siempre todos los caps»): lo largo que
  // es (episodios; en el manga, capítulos), también en lo que estás viendo. Si aún
  // no se sabe el total (en emisión), lo que llevas. Con «⧉ Sagas», la suma.
  episodios: { nombre: "Episodios",       fn: (a, b) => largo(b) - largo(a) || clave(b) - clave(a) },
};
const epsDe = (e) => totalDe(e) || e.progreso || 0;
let sumas = null;   // saga → episodios de todas sus temporadas (las tuyas), solo con «⧉ Sagas»
const largo = (e) => sumas && sagaDe(e) && sumas.has(sagaDe(e)) ? sumas.get(sagaDe(e)) : epsDe(e);
// El comparador del orden elegido (con «Episodios» y sagas, prepara las sumas)
function comparador() {
  sumas = null;
  if (f.orden === "episodios" && f.agrupa && f.modo === "cartas") {
    sumas = new Map();
    for (const e of entradas()) { const s = sagaDe(e); if (s) sumas.set(s, (sumas.get(s) || 0) + epsDe(e)); }
  }
  return (ORDENES[f.orden] || ORDENES.fecha).fn;
}
function dif(e) { return e.nota != null && e.media?.averageScore ? Math.abs(e.nota - e.media.averageScore / 10) : -1; }

// Solo lo que se puede sumar cede el gesto horizontal (en las demás, el dedo hace lo de siempre)
const desliza = (e) => esPropio() && sumable(e);

export function carta(e, { indice = 0, clase = "" } = {}) {
  const r = rango(e.nota);
  const es = ESTADOS[e.estado];
  const m = e.media;
  const total = totalDe(e);
  // Con tres por fila en el móvil no cabe el total: ahí se quita por CSS (.cp-mas)
  const meta = [m ? formato(m) : infoTipo(e.tipo).nombre, m?.seasonYear].filter(Boolean).map(esc).join(" · ") + (total ? `<span class="cp-mas"> · ${total} ${unidad(e)}</span>` : "");
  const prog = e.estado === "viendo" && total ? Math.min(1, (e.progreso || 0) / total) : null;
  const sig = e.estado !== "visto" && m?.nextAiringEpisode;
  return `<article class="carta holo ${r ? r.clase : "sin-nota"} ${clase} ${desliza(e) ? "desliza" : ""}" data-uid="${esc(e.uid)}" tabindex="0" role="button"
      aria-label="${esc(e.titulo)}" style="--tinte:${esc(tinte(e))};--i:${indice}">
    <div class="carta-marco">
      <div class="carta-img">${cartel(e, { sizes: ANCHO_AQUI })}</div>
      <div class="carta-brillo"></div>
      <span class="carta-estado" style="--c:${es.color}"><i>${es.jp}</i>${es.nombre}</span>
      ${e.soloYo && esPropio() ? `<span class="carta-solo" title="Solo yo: nadie más lo ve" aria-label="Solo yo">🔒</span>` : ""}
      ${r ? `<span class="carta-rango"><b>${fmtNota(e.nota)}</b><i>${r.r}</i></span>` : ""}
      ${sig ? `<span class="carta-emision">EP ${sig.episode} · ${diasA(sig.airingAt)}</span>`
        : esReciente(e) ? `<span class="carta-emision completo" title="Terminó de emitirse: ya puedes verlo de tirón">✓ Completo</span>` : ""}
      <div class="carta-pie">
        <h3>${esc(e.titulo)}</h3>
        <p>${meta}</p>
        ${prog != null ? `<div class="carta-prog"><span style="width:${(prog * 100).toFixed(1)}%"></span></div>` : ""}
      </div>
    </div>
  </article>`;
}
// Carta de una saga: la portada de la temporada que va primero, la nota
// media de las puntuadas y cuántas tienes de cuántas hay
function cartaSaga(g, indice) {
  const ms = g.miembros, rep = ms[0], sg = rep.media.saga;
  const notas = ms.filter((e) => e.nota != null).map((e) => e.nota);
  const media = notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length * 10) / 10 : null;
  const r = rango(media);
  // 1.0: solo las que cuentan (sin especiales; una versión alternativa vale por la suya)
  const { tiene, vistas, especiales } = resumenSaga(ms);
  // El mismo estado con el que cuenta en los chips (stats.js)
  const estado = estadoSaga(ms);
  const es = ESTADOS[estado];
  const abierta = abiertas.has(g.saga);
  const titulo = sg.t || rep.titulo;
  return `<article class="carta holo carta-saga ${abierta ? "abierta" : ""} ${r ? r.clase : "sin-nota"}" data-saga="${g.saga}" tabindex="0" role="button"
      aria-expanded="${abierta}" aria-label="${esc(titulo)}: ${ms.length} temporadas en tu archivo" style="--tinte:${esc(tinte(rep))};--i:${indice}">
    <div class="carta-marco">
      <div class="carta-img">${cartel(rep, { sizes: ANCHO_AQUI })}</div>
      <div class="carta-brillo"></div>
      <span class="carta-estado" style="--c:${es.color}"><i>${es.jp}</i>${es.nombre}</span>
      ${r ? `<span class="carta-rango" title="Nota media de la saga"><b>${fmtNota(media)}</b><i>${r.r}</i></span>` : ""}
      ${esPropio() && ms.some((e) => e.soloYo) ? `<span class="carta-solo" title="${ms.every((e) => e.soloYo) ? "Solo yo: nadie más la ve" : "Alguna temporada es «Solo yo»"}" aria-label="Solo yo">🔒</span>` : ""}
      <span class="carta-saga-n">${ms.length}<small>${abierta ? "▴" : "▾"}</small></span>
      <div class="carta-pie">
        <h3>${esc(titulo)}</h3>
        <p>Saga · ${tiene} de ${sg.de}<span class="cp-mas"> · ${vistas} vista${vistas === 1 ? "" : "s"}${especiales ? ` · +${especiales} especial${especiales === 1 ? "" : "es"}` : ""}</span></p>
      </div>
    </div>
  </article>`;
}

const diasA = (t) => { const s = t - Date.now() / 1000; const d = Math.floor(s / 86400); return d > 0 ? `${d}d` : `${Math.max(0, Math.floor(s / 3600))}h`; };

function fila(e) {
  const r = rango(e.nota);
  const es = ESTADOS[e.estado];
  const total = totalDe(e);
  const ep = seLee(e) ? e.progreso || 0 : episodios(e);
  const sub = e.media ? subtitulo(e) : "", rom = sub === e.titulo ? "" : sub;
  return `<article class="fila ${r ? r.clase : ""} ${desliza(e) ? "desliza" : ""}" data-uid="${esc(e.uid)}" tabindex="0" role="button" style="--tinte:${esc(tinte(e))}">
    <div class="fila-img">${cartel(e)}</div>
    <div class="fila-t"><h3>${e.soloYo && esPropio() ? `<span class="fila-solo" title="Solo yo: nadie más lo ve">🔒</span> ` : ""}${esc(e.titulo)}</h3>
      <p><span class="fila-es" style="--c:${es.color}">${es.nombre}</span>${esc([e.media ? formato(e.media) : infoTipo(e.tipo).nombre, e.media?.seasonYear].filter(Boolean).join(" · "))}${rom ? `<span class="fila-rom"> · ${esc(rom)}</span>` : ""}</p></div>
    <span class="fila-estado" style="--c:${es.color}">${es.jp} ${es.nombre}</span>
    <div class="fila-ep">${total ? `<div class="barra"><span style="width:${Math.min(100, ep / total * 100)}%"></span></div><small>${ep}/${total}</small>` : ""}</div>
    <p class="fila-com">${esc(e.comentario || "")}</p>
    <span class="fila-nota">${r ? `<b>${fmtNota(e.nota)}</b><i>${r.r}</i>` : "—"}</span>
  </article>`;
}

export function pinta(raiz, { stats }) {
  if (raiz.classList.contains("anima")) tope = TANDA;   // al entrar, desde el principio
  // Cada mes (.grupo) lleva content-visibility con una altura estimada de
  // 620 px. Al repintar, los de arriba volvían a esa estimación y la página se
  // movía (más de 1000 px bajando por un archivo grande). Se guarda la altura
  // que tenía cada uno y se le pone de estimación a su sustituto. Sin el relleno
  // (16 px arriba y abajo): la estimación es solo del contenido, y contarlo
  // movía la página 32 px por mes (24-12).
  const alturas = raiz.classList.contains("anima") ? null
    : new Map([...raiz.querySelectorAll("#coleccion .grupo[data-k]")].map((g) => [g.dataset.k, g.getBoundingClientRect().height - 32]));
  const todas = entradas();
  const anios = [...new Set(todas.map((e) => e.anio).filter(Boolean))].sort((a, b) => b - a);
  const generos = [...stats.generos.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  // Un filtro recordado que este archivo no tiene (el de otra persona, o lo
  // último de ese año que borraste) lo dejaba vacío sin que se viera por qué
  if (f.anio !== "todos" && !(f.anio === "sin" ? todas.some((e) => !e.anio) : anios.includes(+f.anio))) f.anio = "todos";
  if (f.genero !== "todos" && !generos.includes(f.genero)) f.genero = "todos";
  if (f.tipo !== "todos" && !TIPOS[f.tipo]) f.tipo = "todos";
  if (f.estado !== "todos" && !ESTADOS[f.estado]) f.estado = "todos";
  if (!ORDENES[f.orden]) f.orden = "fecha";
  const lista = filtra(todas).sort(comparador());
  // Con ⧉ Sagas, los chips cuentan como las cartas: una saga es uno y está en
  // un solo estado (stats.js), así que los estados suman el total
  const porSagas = f.agrupa && f.modo === "cartas";
  const porEstadoSaga = porSagas ? titulosPorEstado(todas) : null;
  const activos = activosDe(), propio = esPropio(), alias = propio ? "" : esc(sujetoActual().alias);
  const cuentaEst = (k) => porSagas ? (k === "todos" ? cuentaTitulos(todas) : porEstadoSaga[k] || 0) : todas.filter((e) => k === "todos" || e.estado === k).length;

  raiz.innerHTML = `
  <header class="vista-cab ar-cab">
    <h1 class="vista-tit"><span>Archivo</span>${propio ? "<i>記録</i>" : `<small>de ${esc(sujetoActual().nombre)}</small>`}</h1>
    <div class="conmuta" role="group" aria-label="Vista">
      <button class="${f.modo === "cartas" ? "on" : ""}" data-f="modo" data-v="cartas" aria-pressed="${f.modo === "cartas"}" title="Cartas" aria-label="Ver en cartas">▦</button>
      <button class="${f.modo === "dossier" ? "on" : ""}" data-f="modo" data-v="dossier" aria-pressed="${f.modo === "dossier"}" title="Lista" aria-label="Ver en lista">☰</button>
      <a href="${propio ? "#/tier" : `#/@${alias}/tier`}" title="Ranking" aria-label="Ver el ranking"><svg class="ic-rank" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21v-8h5v8M9.5 21V4h5v17M15 21v-5h5v5"/></svg></a>
    </div>
  </header>
  <section class="filtros panel ${filtrosAbiertos ? "abiertos" : ""}" aria-label="Buscar y filtrar">
    <div class="chips" role="group" aria-label="Estado">
      ${["todos", ...Object.keys(ESTADOS)].map((k) => `<button class="chip ${f.estado === k ? "on" : ""}" data-f="estado" data-v="${k}" aria-pressed="${f.estado === k}"
        style="--c:${k === "todos" ? "var(--naranja)" : ESTADOS[k].color}">${k === "todos" ? "Todos" : ESTADOS[k].nombre}${siHay(cuentaEst(k))}</button>`).join("")}
    </div>
    <div class="filtros-fila">
      <label class="campo-busca"><span>⌕</span><input id="f-texto" type="search" placeholder="${propio ? "Buscar en mi archivo" : "Buscar en su archivo"}" value="${esc(f.texto)}" autocomplete="off"></label>
      ${sel("orden", "Orden", Object.entries(ORDENES).map(([k, v]) => [k, v.nombre]))}
      <button class="btn-filtros ${filtrosAbiertos ? "on" : ""}" data-filtros aria-expanded="${filtrosAbiertos}" aria-controls="ar-mas" title="Tipo, año, género y sagas">Filtros${activos.length ? ` <b>${activos.length}</b>` : ""}</button>
    </div>
    <div class="ar-mas" id="ar-mas">
      <div class="sel sel-chips"><span>Tipo</span><div class="chips-mini" role="group" aria-label="Tipo">${[["todos", "Todo"], ...Object.entries(TIPOS).map(([k, v]) => [k, v.nombre])]
        .map(([k, n]) => `<button class="${f.tipo === k ? "on" : ""}" data-f="tipo" data-v="${k}" aria-pressed="${f.tipo === k}">${esc(n)}</button>`).join("")}</div></div>
      ${sel("anio", "Año", [["todos", "Siempre"], ...anios.map((a) => [String(a), String(a)]), ...(todas.some((e) => !e.anio) ? [["sin", "∞ Atemporal"]] : [])])}
      ${sel("genero", "Género", [["todos", "Cualquiera"], ...generos.map((g) => [g, genero(g)])])}
      ${f.modo === "cartas" ? `<button class="btn-sagas ${f.agrupa ? "on" : ""}" data-agrupa aria-pressed="${f.agrupa}" title="Las temporadas de un mismo anime, en una carta">⧉ Agrupar sagas</button>` : ""}
      ${propio && (soloOcultos || todas.some((e) => e.soloYo)) ? `<button class="btn-sagas btn-solo ${soloOcultos ? "on" : ""}" data-solo-yo aria-pressed="${soloOcultos}" title="Solo lo que tienes como «Solo yo» (nadie más lo ve)">🔒 Solo yo <small>${todas.filter((e) => e.soloYo).length}</small></button>` : ""}
      ${propio ? "" : `<button class="btn-sagas btn-novisto ${noVisto ? "on" : ""}" data-novisto aria-pressed="${noVisto}" title="Solo lo que tú aún no has terminado">◌ No lo he visto</button>`}
    </div>
  </section>

  <div class="resultado-cuenta" aria-live="polite">${resultado(lista.length, todas.length)}</div>

  <section id="coleccion" class="${f.estado !== "todos" ? "un-estado" : ""}"></section>`;
  const monta = (l) => {
    const c = raiz.querySelector("#coleccion");
    c.innerHTML = l.length ? cuerpo(l) : vacio(todas.length);
    if (alturas?.size) for (const g of c.querySelectorAll(".grupo[data-k]")) { const h = alturas.get(g.dataset.k); if (h) g.style.containIntrinsicSize = `auto ${Math.round(h)}px`; }
    vigila(c, l);
  };
  // El vigía está tras la última carta: cuando se acerca a la pantalla, la
  // tanda siguiente se añade detrás sin tocar lo que ya está
  function vigila(c, l) {
    vigia?.disconnect();
    const fin = c.querySelector(".mas-cartas");
    if (!fin) return;
    vigia = new IntersectionObserver((x) => {
      if (!x.some((y) => y.isIntersecting)) return;
      vigia.disconnect();
      const desde = tope;
      tope += TANDA;
      const trozo = document.createElement("template");
      trozo.innerHTML = cuerpo(l, desde);
      fin.remove();
      // Un mes partido entre dos tandas sigue en su mismo grupo
      const ult = [...c.querySelectorAll(".grupo")].at(-1), pri = trozo.content.querySelector(".grupo");
      if (ult && pri && ult.dataset.k === pri.dataset.k) { ult.querySelector(".rejilla").append(...pri.querySelector(".rejilla").children); pri.remove(); }
      const rej = f.orden !== "fecha" || f.modo === "dossier" ? c.querySelector(".rejilla, .dossier") : null;
      if (rej) { const r2 = trozo.content.querySelector(".rejilla, .dossier"); rej.append(...r2.children); r2.remove(); }
      c.append(trozo.content);
      vigila(c, l);
    }, { rootMargin: "1200px 0px" });
    vigia.observe(fin);
  }
  monta(lista);


  conectaVacio(raiz);

  // Eventos. Repintar por un filtro no relanza la entrada animada de las
  // cartas (la página se quedaba en negro un momento): eso es solo al entrar.
  const repinta = () => conservaFoco(raiz, ["f", "sel", "agrupa", "novisto", "soloYo", "quita", "limpia"], "[data-filtros]", () => { raiz.classList.remove("anima"); tope = TANDA; pinta(raiz, { stats }); });
  raiz.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { f[b.dataset.f] = b.dataset.v; guardaF(); repinta(); }));
  raiz.querySelectorAll("select[data-sel]").forEach((s) => s.addEventListener("change", () => { f[s.dataset.sel] = s.value; guardaF(); repinta(); }));
  raiz.querySelector("[data-filtros]").addEventListener("click", (ev) => {
    filtrosAbiertos = !filtrosAbiertos;
    raiz.querySelector(".filtros").classList.toggle("abiertos", filtrosAbiertos);
    ev.currentTarget.classList.toggle("on", filtrosAbiertos);
    ev.currentTarget.setAttribute("aria-expanded", filtrosAbiertos);
  });
  raiz.querySelector("[data-agrupa]")?.addEventListener("click", () => { f.agrupa = !f.agrupa; guardaF(); repinta(); });
  raiz.querySelector("[data-novisto]")?.addEventListener("click", () => { noVisto = !noVisto; repinta(); });
  raiz.querySelector("[data-solo-yo]")?.addEventListener("click", () => { soloOcultos = !soloOcultos; repinta(); });
  // Desplegar o plegar una saga: sus temporadas salen detrás de la carta
  const col = raiz.querySelector("#coleccion");
  // Se tocan solo esa carta y sus temporadas: repintar la colección entera
  // relanzaba la entrada animada de todas las cartas y la página se quedaba
  // en negro un momento
  const despliega = (c) => {
    const id = +c.dataset.saga, abrir = !abiertas.has(id);
    abrir ? abiertas.add(id) : abiertas.delete(id);
    c.classList.toggle("abierta", abrir);
    c.setAttribute("aria-expanded", abrir);
    const flecha = c.querySelector(".carta-saga-n small");
    if (flecha) flecha.textContent = abrir ? "▴" : "▾";
    if (!abrir) { col.querySelectorAll(`.saga-${id}`).forEach((x) => x.remove()); return; }
    const l = filtra(todas).sort(comparador());
    const g = agrupa(l).find((x) => x.saga === id);
    if (!g) return;
    c.insertAdjacentHTML("afterend", g.miembros.map((e, k) => carta(e, { indice: k, clase: `en-saga saga-${id}` })).join(""));
  };
  // Mantener pulsada una carta para cambiarle el estado (solo en tu archivo)
  conectaArrastre(col, { miembrosSaga: (id) => {
    const l = filtra(todas).sort(comparador());
    return agrupa(l).find((x) => x.saga === id)?.miembros || [];
  } });
  // Deslizarla con el dedo suma un episodio
  conectaDeslizar(col, ".carta[data-uid], .fila[data-uid]");
  col.onkeydown = (ev) => { const c = ev.target.closest?.("[data-saga]"); if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); despliega(c); } };
  // Quitar un filtro (su chip) o todos («Quitar filtros», arriba y en el vacío)
  const quita = (ev) => {
    const uno = ev.target.closest("[data-quita]")?.dataset.quita;
    if (!uno && !ev.target.closest("[data-limpia]")) return false;
    if (uno === "novisto") noVisto = false;
    else if (uno === "soloyo") soloOcultos = false;
    else if (uno) f[uno] = "todos";
    else { f = { ...def, orden: f.orden, modo: f.modo, agrupa: f.agrupa }; noVisto = soloOcultos = false; }
    guardaF(); repinta();
    return true;
  };
  raiz.querySelector(".resultado-cuenta").onclick = quita;
  col.onclick = (ev) => { if (quita(ev)) return; const c = ev.target.closest("[data-saga]"); if (c) despliega(c); };
  const t = raiz.querySelector("#f-texto");
  let espera = null;
  t.addEventListener("input", () => {
    f.texto = t.value;
    raiz.classList.remove("anima");   // sin la entrada animada en cada tecla
    clearTimeout(espera);
    espera = setTimeout(() => {       // al parar de teclear, no en cada letra
      if (!t.isConnected) return;
      tope = TANDA;
      const l = filtra(todas).sort(comparador());
      monta(l);
      raiz.querySelector(".resultado-cuenta").innerHTML = resultado(l.length, todas.length);
    }, 110);
  });

  // De `desde` a `tope`: la primera tanda entera o la siguiente
  function cuerpo(l, desde = 0) {
    const mas = (n) => n > tope ? `<div class="mas-cartas" aria-hidden="true"></div>` : "";
    if (f.modo === "dossier") return `<div class="dossier">${l.slice(desde, tope).map(fila).join("")}</div>` + mas(l.length);
    const todos = f.agrupa ? agrupa(l) : l.map((e) => ({ e }));
    const items = todos.slice(desde, tope);
    let i = 0;
    const pintaItem = (x) => !x.saga ? carta(x.e, { indice: i++ })
      : cartaSaga(x, i++) + (abiertas.has(x.saga) ? x.miembros.map((e) => carta(e, { indice: i++, clase: `en-saga saga-${x.saga}` })).join("") : "");
    // Ordenado por fecha, las cartas se agrupan por mes con un rótulo (una
    // saga va en el mes de su temporada más reciente)
    if (f.orden !== "fecha") return `<div class="rejilla">${items.map(pintaItem).join("")}</div>` + mas(todos.length);
    const tramo = tramos(todos.map((x) => x.e));
    // El total de cada tramo es el de todas sus cartas, aunque falten por montar
    const cuantos = new Map();
    for (const x of todos) { const k = tramo(x.e).k; cuantos.set(k, (cuantos.get(k) || 0) + 1); }
    const grupos = [];
    for (const x of items) {
      const tr = tramo(x.e);
      if (grupos.at(-1)?.tr.k !== tr.k) grupos.push({ tr, items: [] });
      grupos.at(-1).items.push(x);
    }
    return grupos.map(({ tr, items }) => `<div class="grupo" data-k="${tr.k}">
      <h2 class="rotulo">${tr.anio ? `<span class="rotulo-n">${tr.anio}</span>` : ""}<span class="rotulo-m">${tr.nombre}</span>
      <span class="rotulo-jp">${tr.jp}</span><span class="rotulo-c">${cuantos.get(tr.k)}</span></h2>
      <div class="rejilla">${items.map(pintaItem).join("")}</div></div>`).join("") + mas(todos.length);
  }
}

// Fase 3 (25-12, Eric): un mes con menos de cuatro títulos era un rótulo para una
// carta y mucho hueco. Si a un mes del trimestre le pasa, el trimestre va junto; y
// si ni el trimestre llega a cuatro, el año entero. El trimestre en curso se queda
// como trimestre aunque tenga pocos: si no, cada enero, abril, julio y octubre se
// juntaría el año hasta tener cuatro.
const POCOS = 4;
export function tramos(lista, hoy = new Date()) {
  const n = new Map(), suma = (k) => n.set(k, (n.get(k) || 0) + 1);
  const tri = (e) => Math.ceil(e.mes / 3), ahora = `${hoy.getFullYear()}-T${Math.ceil((hoy.getMonth() + 1) / 3)}`;
  for (const e of lista) if (e.anio && e.mes) { suma(`${e.anio}-${e.mes}`); suma(`${e.anio}-T${tri(e)}`); }
  const juntaT = new Set(), juntaA = new Set();
  for (const e of lista) {
    if (!e.anio || !e.mes || n.get(`${e.anio}-${e.mes}`) >= POCOS) continue;
    const t = `${e.anio}-T${tri(e)}`;
    juntaT.add(t);
    if (n.get(t) < POCOS && t !== ahora) juntaA.add(e.anio);
  }
  return (e) => {
    if (!e.anio) return { k: "sin", nombre: "Atemporal", jp: "永遠" };
    if (juntaA.has(e.anio)) return { k: `${e.anio}-A`, nombre: String(e.anio), jp: "年" };
    if (!e.mes) return { k: `${e.anio}-0`, anio: e.anio, nombre: "Sin mes", jp: "年" };
    const t = tri(e), de = t * 3 - 2;
    if (juntaT.has(`${e.anio}-T${t}`)) return { k: `${e.anio}-T${t}`, anio: e.anio, nombre: `${MESES[de - 1].slice(0, 3)} – ${MESES[de + 1].slice(0, 3)}`, jp: `${de}–${de + 2}月` };
    return { k: `${e.anio}-${e.mes}`, anio: e.anio, nombre: MESES[e.mes - 1], jp: `${e.mes}月` };
  };
}

// Los filtros puestos que no se ven (los de detrás de «Filtros»), cada uno en un chip que se quita
function activosDe() {
  return [
    f.tipo !== "todos" && ["tipo", TIPOS[f.tipo].nombre],
    f.anio !== "todos" && ["anio", f.anio === "sin" ? "Atemporal" : f.anio],
    f.genero !== "todos" && ["genero", genero(f.genero)],
    noVisto && !esPropio() && ["novisto", "No lo he visto"],
    soloOcultos && esPropio() && ["soloyo", "🔒 Solo yo"],
  ].filter(Boolean);
}
function resultado(n, total) {
  const activos = activosDe();
  // Sin filtrar no dice nada: ya lo pone «Todos 121»
  if (!f.texto && f.estado === "todos" && !activos.length && n === total) return "";
  return `<b class="rc-n"><span>${n}</span> de ${total}</b>${activos.map(([k, x]) => chipQuita(k, x)).join("")}
    ${n ? `<button class="enlace" data-limpia>Quitar filtros</button>` : ""}`;
}

function sel(k, etiqueta, ops) {
  // «Tu nota» en tu archivo; «Su nota» en el de otro
  const nombre = (v, n) => k === "orden" && v === "nota" ? (esPropio() ? "Tu nota" : "Su nota") : n;
  return `<label class="sel"><span>${etiqueta}</span><select data-sel="${k}">${ops.map(([v, n]) =>
    `<option value="${esc(v)}" ${f[k] === v ? "selected" : ""}>${esc(nombre(v, n))}</option>`).join("")}</select></label>`;
}
export function conectaVacio(raiz) {
  raiz.querySelector("[data-arranque-rapido]")?.addEventListener("click", () => import("../arranque-rapido.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir. Recarga la página.")));
  raiz.querySelectorAll("[data-pulsa]").forEach((b) => b.addEventListener("click", () => document.getElementById(b.dataset.pulsa)?.click()));
  raiz.querySelector("[data-acc-menu]")?.addEventListener("click", (ev) => document.querySelector(`#menu [data-acc="${ev.currentTarget.dataset.accMenu}"]`)?.click());
}
export function vacio(hay) {
  if (hay) return `<div class="vacio"><div class="vacio-jp">無</div><p>Nada coincide con los filtros.</p>
    <div class="vacio-acc"><button class="btn primario" data-limpia>Quitar filtros</button></div></div>`;
  if (!esPropio()) return `<div class="vacio"><div class="vacio-jp">無</div><p>@${esc(sujetoActual().alias)} aún no ha registrado nada.</p></div>`;
  // Archivo propio vacío: lo normal en alguien recién llegado
  return `<div class="vacio vacio-nuevo"><div class="vacio-jp">始</div><p>Tu archivo está vacío. Empieza por aquí:</p>
    <div class="vacio-acc">
      <button class="btn primario" data-arranque-rapido>✓ Marcar los populares que ya has visto</button>
      <button class="btn" data-pulsa="btn-busca">⌕ Buscar anime o manga</button>
      <a class="btn" href="#/temporada">Ver la temporada</a>
      <button class="btn" data-acc-menu="cuentas">⇣ Traer mi lista de AniList o MyAnimeList</button>
      <button class="btn" data-pulsa="fichero">↑ Importar una copia o una lista</button>
    </div>
    </div>`;
}
