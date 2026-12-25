// 06 · GACHA — cartas coleccionables de anime y manga de AniList.
//
// Los tickets se ganan viendo (por nivel y por cada título terminado), más
// la tirada del día gratis. Cada invocación saca cartas de un pozo (anime o
// manga): lo que no conoces sale como NUEVA y se puede apuntar a pendientes,
// y lo que ya terminaste sale "despertado". Las repetidas dan fragmentos, y
// 5 fragmentos son un ticket. El álbum enseña lo conseguido y los sets.
//
// La lógica del sorteo vive en ../gacha.js; aquí solo se pinta. Lo guardado
// (cartas, tickets gastados, piedad, racha) está en Supabase: va igual en
// todos los dispositivos.
import { esc, aviso, chipQuita, siHay, conservaFoco, conPlazo, portada, reducido, formato, genero, tituloApi, tipoDe, pista, legible, queFallo } from "../ui.js";
import { coleccionPropia, coleccionSujeto, aplicaGacha, porMedia, entradas, propias, anade, esPropio, sujetoActual, yoMismo, recarga, guardado } from "../almacen.js";
import { tira as tiraNube, abreCasilla, invoca as invocaNube, canjea, premia, pule, historialGacha, hayRecuerdos, calendario as recogeNube, adviento as advientoNube } from "../nube.js";
import * as Adv from "../adviento.js";
import { detalle, refrescar } from "../anilist.js";
import { abrePrevia } from "../ficha.js";
import * as G from "../gacha.js";
import * as cambios from "../cambios.js";
import * as misiones from "../misiones.js";
import { bannerFiable } from "../cosmeticos.js";

// ── Estado de la vista (dura mientras no se recarga la página) ───────────
const CLAVE_VISTA = "kiroku:gacha:vista";
let pref = { modo: "invocar", pozo: "anime", banner: { anime: "todo", manga: "todo" } };
try { pref = { ...pref, ...JSON.parse(localStorage.getItem(CLAVE_VISTA) || "{}") }; } catch {}
const guardaPref = () => { try { localStorage.setItem(CLAVE_VISTA, JSON.stringify(pref)); } catch {} };

let revelado = null;      // { pozo, cartas: [filas con `nueva`], i: índice enfocado o null (rejilla), recogido }
// Lo que te ha salido, lo último primero. Desde la 1.0.3 se lee de la base de datos
// (las 200 últimas); sin esa migración, solo lo de esta sesión
let historial = [], histDe = null, histTodo = false;
const deHist = (c) => ({ media_id: c.media_id, titulo: tituloApi(c.media), rareza: c.rareza, nueva: c.nueva, brilla: c.brilla, eclipse: c.eclipsa, tras: c.tras ?? null, carta: c });
let girando = false;
// Una invocación (o «Recoger todo») que no ha salido bien: se queda en el altar
// con «Reintentar» hasta la siguiente. { que: "tira"|"recoger", n, motivo,
// saldo: "mirando" | "igual" | "gastado" | "nose" }
let fallo = null;
const setsFallo = new Map();      // pozo → por qué no se pudieron leer sus sets
let ctx = null;           // { raiz, stats, abreFicha }
let filtro = { rar: "", ver: "", orden: "numero", q: "" };
let setAbierto = null;
// El álbum, en tres pestañas (Eric, 25-12: las cartas, lo primero) y sus filtros plegados
let seccion = "cartas", filtrosAbiertos = false;
const POR_TANDA = 60;             // cartas del álbum que se pintan de cada vez
let visibles = POR_TANDA;
const setsCargados = new Set();   // pozos cuyos sets ya se han pedido en esta sesión
const premiando = new Set();

// Lo que llega tarde (AniList, la nube) solo repinta si el Gacha sigue delante:
// todas las vistas comparten el mismo hueco y se pintaba encima de la otra
const aLaVista = () => ctx?.raiz.dataset.vista === "gacha";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const fecha = G.fechaClave, hoyClave = () => fecha();
const ayerClave = () => { const d = new Date(); d.setDate(d.getDate() - 1); return fecha(d); };
const hastaManana = () => { const m = new Date(); m.setHours(24, 0, 0, 0); const min = Math.ceil((m - Date.now()) / 60000); return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`; };
const plural = (n, uno, varios) => `${n.toLocaleString("es-ES")} ${n === 1 ? uno : varios}`;

// ¿Terminado en el archivo que se mira? (propio o del amigo visitado)
function enArchivo(mediaId) {
  return esPropio() ? porMedia(mediaId) : entradas().find((e) => e.mediaId === mediaId);
}
const terminado = (e) => e && (e.estado === "visto" || e.estado === "revisto");

// ── La carta ─────────────────────────────────────────────────────────────
// Como una carta de monstruos: nombre y "PS" (la nota de AniList) arriba,
// la portada, el tipo (género principal) con su kanji, datos y número de
// colección. Marco del color de la rareza; dorado si la has despertado.
export function carta(c, { mini = false, k = 0 } = {}) {
  const m = c.media, r = G.RAREZA[c.rareza], tp = G.tipoCarta(m);
  const desp = terminado(enArchivo(c.mediaId ?? c.media_id));
  const titulo = tituloApi(m);
  const datos = [m.studio, m.type === "MANGA" ? (m.chapters ? m.chapters + " cap" : null) : (m.episodes ? m.episodes + " ep" : null)].filter(Boolean).join(" · ");
  const num = c.numero == null ? "????" : String(c.numero).padStart(4, "0");   // la de otro que no tienes (buzón)
  return `<article class="kc holo r-${r.id} ${c.brillante ? "brilla" : ""} ${c.eclipse ? "eclipse" : ""} ${desp ? "despierta" : ""} ${mini ? "kc-mini" : ""}"
      style="--tp:${tp.c};--tinte:${esc(m.coverImage?.color || tp.c)};--k:${k}" data-carta="${c.mediaId ?? c.media_id}">
    <div class="kc-marco">
      <header class="kc-cab"><b class="kc-tit">${esc(titulo)}</b><span class="kc-ps"><small>PS</small>${m.averageScore ?? "—"}</span></header>
      <div class="kc-arte">${m.coverImage?.large ? portada(m.coverImage, { grande: !mini, sizes: "(max-width: 720px) 33vw, 180px" }) : ""}
        ${desp ? `<span class="kc-sello" title="Has terminado este título">Despertada</span>` : ""}
        ${c.veces > 1 ? `<span class="kc-veces" title="La tienes ${c.veces} veces">×${c.veces}</span>` : ""}</div>
      <div class="kc-tipo"><i>${tp.jp}</i><span>${esc(tp.nombre)}</span><em>${esc([formato(m), m.seasonYear].filter(Boolean).join(" · "))}</em></div>
      ${mini ? "" : `<p class="kc-datos">${esc(datos || "—")}</p>`}
      <footer class="kc-pie"><span>#${num}</span><span class="kc-est">${"★".repeat(r.estrellas)}</span><b>${r.nombre}</b></footer>
      <div class="carta-brillo"></div>
    </div>
  </article>`;
}

// Cómo se llama su botón para quien no la ve (25-12: en el Álbum no decían nada)
export const nombreCarta = (c) => [tituloApi(c.media), G.RAREZA[c.rareza]?.nombre, c.eclipse && "Eclipse", c.brillante && "brillante",
  terminado(enArchivo(c.mediaId ?? c.media_id)) && "despertada", c.veces > 1 && `la tienes ${c.veces} veces`].filter(Boolean).join(", ");

// ── Pintado ──────────────────────────────────────────────────────────────
export function pinta(raiz, { stats, abreFicha, propio }) {
  ctx = { raiz, stats, abreFicha };
  // Un repintado que llega a mitad de la animación (un refresco de AniList…)
  // la cortaba: se espera a que acabe, que repinta de todos modos
  if (girando && propio && raiz.querySelector("#altar.invocando")) return;
  const col = propio ? coleccionPropia() : coleccionSujeto();
  const modo = propio ? pref.modo : "album", pozo = pref.pozo;
  const dePozo = col.cartas.filter((c) => c.pozo === pozo);
  const cab = `<header class="vista-cab">
    <h1 class="vista-tit"><span>${propio ? "Gacha" : "Cartas"}</span><i>${propio ? "召喚" : "図鑑"}</i></h1>
    ${propio ? "" : `<p class="vista-sub">Las cartas de ${esc(sujetoActual().nombre)}.</p>`}
  </header>`;
  if (propio && !col.listo) {
    raiz.innerHTML = cab + `<div class="vacio"><div class="vacio-jp">断</div><p>El Gacha no está disponible ahora mismo.</p>
      <p class="tenue">No se ha podido leer tu colección. Vuelve a intentarlo en un rato.</p></div>`;
    return;
  }
  const t = propio ? G.tickets(stats, col.gacha) : null;
  const inv = modo === "invocar" ? invocar(pozo, col, t, stats) : null;
  raiz.innerHTML = cab + `
  ${propio ? `<div class="gch-barra">
    <div class="gch-modos" role="tablist" aria-label="Sección del Gacha">
      <button role="tab" class="gch-modo ${modo === "invocar" ? "on" : ""}" aria-selected="${modo === "invocar"}" data-modo="invocar"><i>召喚</i>Invocar${propio && hayGratis() ? EXCLAMA : ""}</button>
      <button role="tab" class="gch-modo ${modo === "album" ? "on" : ""}" aria-selected="${modo === "album"}" data-modo="album"><i>図鑑</i>Álbum ${siHay(col.cartas.length)}</button>
    </div>
    ${cuenta(t, col.gacha)}
  </div>` : ""}
  <div class="gch-pozos">
    <div class="gch-interruptor" role="tablist" aria-label="Cartas de anime o de manga" style="--i:${Object.keys(G.POZOS).indexOf(pozo)}">
      <span class="gch-luz" aria-hidden="true"></span>
      ${Object.values(G.POZOS).map((p) => `<button role="tab" class="gch-pozo ${p.id === pozo ? "on" : ""}" aria-selected="${p.id === pozo}" data-pozo="${p.id}"><i>${p.jp}</i>${p.nombre}
        ${siHay(col.cartas.filter((c) => c.pozo === p.id).length)}</button>`).join("")}
    </div>
    ${inv?.hoy || ""}
  </div>
  ${inv ? inv.html : album(pozo, dePozo, col, propio)}`;
  // La animación de una invocación recién hecha sale una vez: si algo repinta
  // la vista después (apuntar a pendientes, un premio…), las cartas ya están
  // boca arriba
  const estreno = revelado?.estreno && modo === "invocar";
  if (revelado) revelado.estreno = false;
  if (estreno) lanzaEstreno(raiz);
  conecta(raiz, propio);
  if (modo === "album") cargaSets(pozo, propio); else cargaHistorial();
  if (revelado && modo === "invocar") rellenaSinopsis(raiz);
  // «Recoger todo» pedido desde Hoy
  if (propio && Adv.tomaPedido()) {
    if (modo !== "invocar") { pref.modo = "invocar"; guardaPref(); pinta(raiz, { ...ctx, propio }); }
    recogeTodo();
  }
}

// Tickets y fragmentos, con de dónde salen
function cuenta(t, est) {
  const frag = est?.fragmentos || 0;
  return `<div class="gch-cuenta">
    <details class="gch-tk">
      <!-- 22-12: el único contador de tickets; el desglose, al tocarlo («¿De dónde salen?») -->
      <summary title="¿De dónde salen tus tickets?"><b>${t.quedan.toLocaleString("es-ES")}</b><small>${t.quedan === 1 ? "ticket" : "tickets"}</small></summary>
      <div class="gch-tk-det">
        <p class="p-tit"><span>Tus tickets</span></p>
        <dl>
          <div><dt>${G.TICKETS_NIVEL} por nivel</dt><dd>+${t.porNivel}</dd></div>
          <div><dt>${G.TICKETS_TERMINADO} por título terminado</dt><dd>+${t.porTerminados}</dd></div>
          ${t.porSagas ? `<div><dt>${G.TICKETS_SAGA} por saga completa</dt><dd>+${t.porSagas}</dd></div>` : ""}
          ${t.porLogros ? `<div><dt>1 por logro</dt><dd>+${t.porLogros}</dd></div>` : ""}
          ${t.porNotas ? `<div><dt>1 por cada ${G.NOTAS_TICKET} notas</dt><dd>+${t.porNotas}</dd></div>` : ""}
          ${t.porCalendario ? `<div><dt>Calendario</dt><dd>+${t.porCalendario}</dd></div>` : ""}
          ${t.porAdviento ? `<div><dt>Adviento de Navidad</dt><dd>+${t.porAdviento}</dd></div>` : ""}
          ${t.porExtra ? `<div><dt>Votaciones y aniversarios</dt><dd>+${t.porExtra}</dd></div>` : ""}
          ${t.porRegalos ? `<div><dt>Regalos que han terminado</dt><dd>+${t.porRegalos}</dd></div>` : ""}
          ${t.porInvitaciones ? `<div><dt>Invitaciones</dt><dd>+${t.porInvitaciones}</dd></div>` : ""}
          ${t.porCanjes ? `<div><dt>Canjeados con fragmentos</dt><dd>+${t.porCanjes}</dd></div>` : ""}
          ${t.porSets ? `<div><dt>Sets completos (${G.TICKETS_SET} cada uno)</dt><dd>+${t.porSets}</dd></div>` : ""}
          ${t.porMisiones ? `<div><dt>Misiones de la semana</dt><dd>+${t.porMisiones}</dd></div>` : ""}
          <div class="menos"><dt>Gastados</dt><dd>−${t.gastados}</dd></div>
          <div class="total"><dt>Te quedan</dt><dd>${t.quedan}</dd></div>
        </dl>
      </div>
    </details>
    <div class="gch-frag" title="Fragmentos: uno por cada carta repetida">
      <b>${frag}</b><small>${frag === 1 ? "fragmento" : "fragmentos"}</small>
      ${frag >= G.FRAG_TICKET ? `<button class="btn" data-canjea title="Cambiar ${Math.floor(frag / G.FRAG_TICKET) * G.FRAG_TICKET} fragmentos por tickets">Canjear</button>` : ""}
      ${hayRecuerdos() ? `<button class="btn gch-pule ${frag >= G.PULIR ? "listo" : ""}" data-pule style="--k:${Math.min(100, frag / G.PULIR * 100).toFixed(0)}%" title="Con ${G.PULIR} fragmentos, una carta despertada que elijas pasa a brillante">✦ ${frag >= G.PULIR ? "Hacer brillante" : `<span class="gch-pule-t">Brillante </span>${frag}/${G.PULIR}`}</button>` : ""}
    </div>
  </div>`;
}

// ── Invocar ──────────────────────────────────────────────────────────────
function bannerActual(pozo) {
  const sets = G.setsDeLaSemana(pozo);
  const id = pref.banner[pozo];
  return sets.find((s) => s.id === id) || null;
}

const hayGratis = () => loDeHoy(coleccionPropia().gacha || {}).length > 0;

// ── Conseguir tickets ────────────────────────────────────────────────────
// Las misiones de la semana, plegadas (Eric, 25-12: antes tenían panel en Hoy).
// Se siguen cobrando solas al cumplirlas
let conseguirAbierto = false;
function conseguir() {
  const l = misiones.lista(), d = G.diasACambio(), hechas = l ? l.filter((m) => m.cobrada).length : 0;
  return `<summary><b>Conseguir tickets</b>${l ? `<small>${hechas} de ${l.length} misiones</small>` : ""}</summary>
    <p>Sube de nivel, termina títulos y consigue logros.${l ? ` Con las misiones de la semana, ${misiones.TICKETS_MISION} más por cada una; ${d === 1 ? "acaban hoy" : `quedan ${d} días`}.` : ""}</p>
    ${l ? `<ul class="ms-lista">${l.map((m) => `<li class="${m.cobrada ? "hecha" : ""}"><i aria-hidden="true">${m.jp}</i><div><b>${esc(m.nombre)}</b>
      <span class="ms-barra"><span style="width:${m.hecho / m.meta * 100}%"></span></span></div>
      <em>${m.cobrada ? "✓" : `${m.hecho}/${m.meta}`}</em><small>+${misiones.TICKETS_MISION} tickets</small></li>`).join("")}</ul>` : ""}`;
}
misiones.escucha(() => { const caja = aLaVista() && document.getElementById("gch-conseguir"); if (caja) caja.innerHTML = conseguir(); });

const EXCLAMA = `<u class="exclama" aria-label="sin usar">!</u>`;
function invocar(pozo, col, t, stats) {
  const sets = G.setsDeLaSemana(pozo), banner = bannerActual(pozo);
  const est = col.gacha || {};
  const piedad = est[`piedad_${pozo}`] || 0, faltan = G.PIEDAD - Math.min(piedad, G.PIEDAD - 1);
  const diariaHecha = !G.recuerdoPendiente(est), rec = G.recuerdos(pozo, propias());
  const racha = est.diaria === hoyClave() || est.diaria === ayerClave() ? est.racha || 0 : 0;
  const rachaSig = est.diaria === ayerClave() ? (est.racha || 0) + 1 : 1;
  const premioRacha = rachaSig % G.RACHA_PREMIO === 0;
  const tengo = new Set(col.cartas.map((c) => c.mediaId));
  const miembrosDe = (s) => G.miembrosGuardados(s);
  const progreso = (s) => { const l = miembrosDe(s); return l ? `${l.filter((m) => tengo.has(m.id)).length}/${l.length}` : ""; };
  const lb = banner && miembrosDe(banner);
  const conSSR = !banner || !lb || lb.some((m) => G.rarezaDe(m.averageScore).id === "ssr");
  const rev = revelado?.pozo === pozo ? revelado : null;
  const enfocada = rev && rev.i != null ? rev.cartas[rev.i] : null;
  // El Recuerdo del día, en el lado: cómo va. Se coge con «Recoger todo»
  const recuerdo = `<div class="rec-dia"><b>Recuerdo del día</b><small>${diariaHecha ? `Vuelve en ${hastaManana()}` : "Sin recoger"}</small>
        <p>${premioRacha && !diariaHecha ? `Hoy es tu día ${rachaSig} seguido: SR o más segura.` : diariaHecha ? (racha ? `Llevas ${plural(racha, "día seguido", "días seguidos")}. Cada ${G.RACHA_PREMIO}, SR o más segura.` : "")
    : rec.some((m) => !tengo.has(m.id)) ? "Gratis: la carta de algo que ya has terminado, despierta." : rec.length ? "Gratis: ya tienes todas las tuyas, sale con más suerte de SSR." : "Gratis, con más suerte de SSR y brillante."}</p></div>`;
  // Lo del día (Recuerdo, calendario y adviento), en un botón (Eric, 25-12: «un botón
  // "Recoger todo", con un solo aviso»)
  const queda = loDeHoy(est);
  const hoy = !queda.length ? "" : `<div class="gch-hoy"><button class="btn gch-coge" data-recoge ${girando ? "disabled" : ""} title="${esc(queda.map((x) => x.nombre).join(" · "))}">
      <b>${recogiendo ? "Recogiendo…" : "Recoger todo"}</b><small>${esc(cuantoDa(queda.map((x) => x.da), " · "))}</small>${EXCLAMA}</button></div>`;
  return { hoy, html: `<div class="gacha">
    <section class="altar ${rev && !fallo ? "con-carta r-" + (enfocada || mejorDe(rev.cartas)).rareza : ""}" id="altar">
      <div class="portal" aria-hidden="true">
        <div class="pt-anillo a1"></div><div class="pt-anillo a2"></div><div class="pt-anillo a3"></div>
        <svg class="pt-runas" viewBox="0 0 200 200"><defs><path id="circ" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0"/></defs>
          <text><textPath href="#circ">記録召喚 · KIROKU · 視聴の門 · 未視聴の扉を開け · 記録召喚 · KIROKU · 視聴の門 ·</textPath></text></svg>
        <div class="pt-nucleo"></div>
      </div>
      <div class="rayos" aria-hidden="true"></div>
      <div id="revelada">${fallo ? falloHTML() : rev ? (enfocada ? revela(enfocada, rev) : rejilla(rev)) : `${t.quedan ? "" : `<p class="altar-pista">${diariaHecha ? "Sin tickets: sube de nivel o termina algo para ganar más." : "Sin tickets, pero hoy aún tienes algo que recoger."}</p>`}`}</div>
    </section>
    <!-- Justo debajo del portal (Eric, 25-12); si las cartas lo hacen crecer, se queda pegado abajo -->
    <div class="invocar-x">
      <button class="btn-invocar" data-invoca="1" ${t.quedan >= 1 && !girando ? "" : "disabled"}>
        <span class="bi-jp">召喚</span><span class="bi-t">Invocar ×1</span><small>1 ticket</small></button>
      <button class="btn-invocar x10" data-invoca="10" ${t.quedan >= 10 && !girando ? "" : "disabled"}>
        <span class="bi-jp">十連</span><span class="bi-t">Invocar ×10</span><small>10 tickets</small></button>
    </div>

    <aside class="panel gacha-lado">
      <div class="banners" role="tablist" aria-label="Banner">
        <button role="tab" class="banner ${!banner ? "on" : ""}" aria-selected="${!banner}" data-banner="todo" title="Todo el ${G.POZOS[pozo].nombre.toLowerCase()} de AniList">
          <i>全部</i><b>Todo</b><small>${G.POZOS[pozo].nombre}</small></button>
        ${sets.map((s) => `<button role="tab" class="banner ${banner === s ? "on" : ""}" aria-selected="${banner === s}" data-banner="${s.id}" title="${esc(s.desc)}">
          <i>${s.jp}</i><b>${esc(s.nombre)}</b><small>${progreso(s)}</small></button>`).join("")}
      </div>
      <p class="banner-pie ${banner ? "" : "de-todo"}">${banner ? `Set: ${esc(banner.desc)}. Las cartas que te faltan salen más.` : `${G.POZOS[pozo].nombre} con más de ${G.POZOS[pozo].pop.toLocaleString("es-ES")} usuarios en AniList.`} Los sets del banner cambian en ${plural(G.diasACambio(), "día", "días")}.</p>
      <div class="piedad ${conSSR ? "" : "sin-ssr"}" title="Cada carta sin SSR suma; a la ${G.PIEDAD}.ª, SSR segura. Anime y manga llevan cada uno la suya.">
        ${conSSR ? `<span>SSR segura en <b>${faltan}</b> ${faltan === 1 ? "invocación" : "invocaciones"}</span>
          <span class="piedad-barra"><i style="width:${Math.min(piedad, G.PIEDAD - 1) / (G.PIEDAD - 1) * 100}%"></i></span>` : `<span>Este set no tiene SSR</span>`}
      </div>
      <details class="gch-conseguir" id="gch-conseguir" ${conseguirAbierto ? "open" : ""}>${conseguir()}</details>
      ${recuerdo}
      ${Adv.html(est, { donde: "gacha" })}
      ${calendarioHTML(est)}
      ${banner ? "" : `<h2 class="p-tit"><span>Tasas</span><i>確率</i></h2>
      <ul class="tasas">${G.RAREZAS.map((r) => `<li class="r-${r.id}"><b>${r.nombre}</b><span>${"★".repeat(r.estrellas)}</span>
        <small>${r.desc}</small><em>${r.tasa}%</em></li>`).join("")}</ul>`}
      ${historial.length ? `<h2 class="p-tit"><span>Últimas</span><i>履歴</i>${histTodo ? `<small>${historial.length}</small>` : ""}</h2>
        <ol class="historial ${histTodo ? "todo" : ""}" ${histTodo ? `tabindex="0" aria-label="Lo que te ha salido"` : ""}>${historial.slice(0, histTodo ? 200 : 10).map((c, i) => `<li class="r-${c.rareza}"><button data-hist="${i}">${esc(c.titulo || "Sin título")}</button>${c.eclipse ? `<em class="hs-ecl">蝕</em>` : c.brilla ? `<em class="hs-bri">✦</em>` : ""}${c.nueva ? `<em>NUEVA</em>` : ""}${c.tras ? `<em class="hs-tras" title="Salió en la invocación ${c.tras} desde la SSR anterior">a la ${c.tras}</em>` : ""}<b>${G.RAREZA[c.rareza]?.nombre || ""}</b></li>`).join("")}</ol>
        ${historial.length > 10 ? `<button class="btn hs-mas" data-hist-todo>${histTodo ? "Ver menos" : `Ver todas (${historial.length})`}</button>` : ""}` : ""}
    </aside>
  </div>` };
}

// ── Calendario (0.9.2) ───────────────────────────────────────────────────
function calendarioHTML(est) {
  const cal = G.calendarioDe(est);
  if (!cal) return "";
  return `<div class="calendario ${cal.hecho ? "hecho" : ""}">
    <div class="cal-cab"><b>Calendario</b><small>${cal.hecho ? `Vuelve en ${hastaManana()}` : `Día ${cal.dia + 1} de 7`}</small></div>
    <ol class="cal-dias">${G.CALENDARIO.map((t, i) => {
      const cogido = i < cal.dia || (cal.hecho && i === cal.dia);
      return `<li class="${cogido ? "cogido" : ""} ${i === cal.dia ? "cal-hoy" : ""} ${i === 6 ? "gordo" : ""}" title="Día ${i + 1}: ${t} ${t === 1 ? "ticket" : "tickets"}${i === 6 ? " y 10 fragmentos" : ""}">
        <small>${cogido ? "✓" : i + 1}</small><b>${t}</b></li>`; }).join("")}</ol>
    <p class="cal-ley">Tickets de cada día. El séptimo trae además 10 fragmentos.</p>
  </div>`;
}

// ── Recoger todo (Eric, 25-12) ───────────────────────────────────────────
// El calendario, la casilla o el regalo del adviento y el Recuerdo, de una vez: las
// cartas salen juntas y hay un solo aviso. Cada cosa es una petición suya (las de
// siempre, con sus premios), así que si una falla las demás quedan recogidas.
let recogiendo = false;
function loDeHoy(est) {
  const l = [], cal = G.calendarioDe(est);
  if (cal && !cal.hecho) l.push({ id: "calendario", nombre: `Calendario, día ${cal.dia + 1} de 7`, el: "el calendario", da: { tickets: cal.premio, fragmentos: cal.dia === 6 ? 10 : 0 },
    pide: () => aLaBase(recogeNube(G.fechaClave())) });
  // El adviento: la casilla de hoy (tickets) y los regalos del 25 y del 6 (una tirada de
  // anime o manga, lo que tengas elegido, con brillante asegurada)
  if (Adv.disponible(est)) for (const d of Adv.estado(est).puede) l.push(d.esp
    ? { id: `regalo ${d.dia}`, nombre: "Regalo de Navidad", el: "el regalo de Navidad", da: { cartas: 1 },
      pide: async (pozo, col) => await aLaBase(abreCasilla(d.dia, pozo)) || await regaloDeAqui(d.dia, pozo, col) }
    : { id: `casilla ${d.dia}`, nombre: "Adviento", el: "el adviento", da: { tickets: Adv.TICKETS }, pide: () => aLaBase(Adv.abre(d.dia)) });
  if (G.recuerdoPendiente(est)) l.push({ id: "recuerdo", nombre: "Recuerdo del día", el: "el Recuerdo del día", da: { cartas: 1 },
    pide: async (pozo, col) => await aLaBase(tiraNube(pozo, 1, bannerActual(pozo)?.id ?? null, hoyClave())) || await tiraDeAqui(pozo, 1, { banner: bannerActual(pozo), diaria: true, col }) });
  return l;
}
// «2 cartas, 3 tickets y 10 fragmentos»
function cuantoDa(l, sep = null) {
  const n = (k) => l.reduce((a, x) => a + (x[k] || 0), 0);
  const p = [["cartas", "carta"], ["tickets", "ticket"], ["fragmentos", "fragmento"]].filter(([k]) => n(k)).map(([k, uno]) => plural(n(k), uno, k));
  return sep ? p.join(sep) : enLista(p);
}
const enLista = (l) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`;

async function recogeTodo() {
  if (girando || !aLaVista()) return;
  const col = coleccionPropia(), est = col.gacha || {}, pozo = pref.pozo, l = loDeHoy(est);
  if (!l.length) return;
  girando = recogiendo = true;
  fallo = null;
  const antes = gastado({ que: "recoger" }, est);
  ctx.raiz.querySelectorAll("[data-invoca], [data-recoge]").forEach((b) => (b.disabled = true));
  const rotulo = ctx.raiz.querySelector("[data-recoge] b");
  if (rotulo) rotulo.textContent = "Recogiendo…";
  const hecho = [], mal = [], cartas = [];
  let gacha = null, error = null, enviada = false;
  try {
    await guardado();
    for (const x of l) {
      // Si la red no contesta, no se sigue pidiendo: lo que falta, luego
      if (error?.plazo) { mal.push(x); continue; }
      try {
        enviada = true;
        const r = await x.pide(pozo, col);
        gacha = r.gacha || gacha;
        if (x.da.cartas) for (const c of r.cartas || [r.carta]) cartas.push({ ...c, de: x.id.split(" ")[0] });
        hecho.push({ ...x, da: x.da.cartas ? x.da : { tickets: r.tickets ?? x.da.tickets, fragmentos: r.fragmentos ?? x.da.fragmentos } });
      } catch (err) { mal.push(x); error = err; }
    }
  } catch (err) { error = err; }
  recogiendo = false;
  if (!hecho.length) { girando = false; return haFallado({ que: "recoger" }, error, antes, enviada); }
  await ensena(pozo, cartas, gacha, { recogido: true });
  setTimeout(() => cuentaRecogido(hecho, mal, error, cartas, gacha, est), cartas.length && !reducido() ? tiempos(cartas).fin : 0);
}

// El aviso: lo recogido y, si algo ha fallado, qué y si sigue ahí
async function cuentaRecogido(hecho, mal, error, cartas, gacha, est) {
  const p = [`Recogido: ${cuantoDa(hecho.map((x) => x.da))}.`];
  const especial = cartas.filter((c) => c.brilla || (c.rareza === "ssr" && c.nueva));
  if (especial.length) p.push(`${enLista(especial.map((c) => `«${tituloApi(c.media)}» es ${c.brilla ? "brillante" : "SSR"}`))}.`);
  if (hecho.some((x) => x.id === "recuerdo") && gacha?.racha > 1) p.push(`Llevas ${gacha.racha} días seguidos con el Recuerdo.`);
  if (Adv.insignia(gacha) && !Adv.insignia(est)) p.push("¡Insignia «Navidad 2026» conseguida!");
  if (mal.length) {
    // Puede haberse hecho sin que llegara la respuesta: se vuelve a leer
    const leido = await conPlazo(recarga()).catch(() => false);
    const quedan = new Set(loDeHoy(coleccionPropia().gacha || {}).map((x) => x.id));
    const si = leido ? mal.filter((x) => !quedan.has(x.id)) : [], no = mal.filter((x) => !si.includes(x));
    if (si.length) p.push(`También ${enLista(si.map((x) => x.el))}, aunque tardó en contestar.`);
    if (no.length) p.push(`No se pudo recoger ${enLista(no.map((x) => x.el))}: ${legible(error).replace(/\.$/, "")}. ${leido ? "Sigue ahí para recogerlo." : "Recarga antes de repetir."}`);
  }
  aviso(p.join(" "), { tipo: mal.length ? "" : "logro", dura: 9000 });
}

// Mientras la base no sortee: la carta la elige la web
async function regaloDeAqui(dia, pozo, col) {
  const brillan = new Set(col.cartas.filter((c) => c.brillante).map((c) => c.mediaId)), mias = new Set(col.cartas.map((c) => c.mediaId));
  let carta = null;
  for (let i = 0; i < 6 && !carta; i++) {
    const [c] = await G.tira(pozo, 1, { tengo: mias });
    if (c && !brillan.has(c.media_id)) carta = c;
  }
  if (!carta) throw new Error("AniList no ha devuelto cartas.");
  return aLaBase(advientoNube(dia, { media_id: carta.media_id, pozo, rareza: carta.rareza, media: carta.media }));
}

// ── Cuando una invocación falla (25-12) ──────────────────────────────────
// La base de datos hace la tirada entera o nada, pero si se corta la conexión
// puede haberla hecho sin que llegue la respuesta. Así que no se da por hecho:
// se vuelve a leer lo guardado y se dice si se ha gastado algo.
const gastado = (f, g) => f.que === "recoger" ? loDeHoy(g || {}).map((x) => x.id).join() : String(g?.gastados || 0);
function falloHTML() {
  const f = fallo, recoger = f.que === "recoger", cosa = recoger ? "recoger lo de hoy" : "invocar";
  const saldo = {
    mirando: "Comprobando si se ha gastado algo…",
    igual: recoger ? "Sigue todo ahí." : "No se ha gastado ningún ticket.",
    gastado: recoger ? "Pero sí se llegó a recoger: ya lo tienes en tu cuenta." : "Pero sí se llegó a hacer: tus cartas están en el álbum.",
    nose: "No se ha podido comprobar si se gastó algo: compruébalo antes de repetir.",
  }[f.saldo];
  const boton = f.saldo === "igual" ? `<button class="btn primario" data-fallo="otra">Reintentar</button>`
    : f.saldo === "gastado" ? `<button class="btn primario" data-fallo="album">Ver el álbum</button>`
    : f.saldo === "nose" ? `<button class="btn primario" data-fallo="mira">Comprobar</button>` : "";
  return `<div class="altar-fallo" role="alert"><b>No se pudo ${cosa}</b><p>${esc(f.motivo)}</p><p>${saldo}</p>${boton}</div>`;
}
const repintaFallo = () => { if (aLaVista() && esPropio() && pref.modo === "invocar") { ctx.raiz.classList.remove("anima"); pinta(ctx.raiz, { ...ctx, propio: true }); } };
// `antes`: lo gastado antes de pedirla; `enviada`: si llegó a salir hacia la base
// de datos (si falló antes, es seguro que no se ha gastado nada)
function haFallado(f, err, antes, enviada) {
  fallo = { ...f, motivo: queFallo(err), antes, saldo: enviada ? "mirando" : "igual" };
  revelado = null;
  repintaFallo();
  alAltar(true);
  if (enviada) miraSaldo(fallo);
}
async function miraSaldo(f) {
  f.saldo = "mirando"; repintaFallo();
  const leido = await conPlazo(recarga()).catch(() => false);
  if (fallo !== f) return;
  f.saldo = gastado(f, coleccionPropia().gacha) !== f.antes ? "gastado" : leido ? "igual" : "nose";
  if (f.saldo === "gastado") histDe = null;   // que se vuelva a leer el historial
  repintaFallo();
}
// Lo que se pide a la base de datos, con un límite de espera
const aLaBase = (p) => conPlazo(p).catch((err) => { siLlegaTarde(p); throw err; });
// La respuesta que llega cuando ya se había dado por perdida
const siLlegaTarde = (p) => p.then((r) => { if (r) { const f = fallo; if (f) miraSaldo(f); else recarga().catch(() => {}); } }, () => {});

// ── Eclipse (0.9.2) ──────────────────────────────────────────────────────
// 1 de cada 1000 cartas. La luna tapa el sol, sale la corona y aparece la
// carta. Ocupa toda la pantalla; se cierra sola o al tocar. Sin animaciones,
// lo mismo quieto.
function ceremoniaEclipse(c) {
  const m = c.media, img = m?.coverImage?.extraLarge || m?.coverImage?.large;
  const capa = document.createElement("div");
  capa.className = "eclipse-capa" + (reducido() ? " quieto" : "");
  capa.setAttribute("role", "dialog");
  capa.setAttribute("aria-label", `Carta Eclipse: ${tituloApi(m)}`);
  capa.innerHTML = `<div class="ec-cielo">${Array.from({ length: 60 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--t:${Math.round(Math.random() * 2000)}ms"></i>`).join("")}</div>
    <div class="ec-astro"><div class="ec-corona"></div><div class="ec-sol"></div><div class="ec-luna"></div><div class="ec-diamante"></div></div>
    <div class="ec-texto"><b>蝕</b><span>Eclipse</span><small>1 de cada 1000 cartas</small></div>
    <div class="ec-carta">${img ? `<img src="${esc(img)}" alt="">` : ""}<em>${esc(tituloApi(m))}</em></div>
    <p class="ec-pie">Toca para seguir</p>`;
  document.body.append(capa);
  // El aviso, al cerrar: encima de la ceremonia la tapaba
  let cerrada = false;
  const cierra = () => {
    if (cerrada) return;
    cerrada = true;
    capa.classList.add("fuera"); setTimeout(() => capa.remove(), 500);
    aviso(`蝕 ¡Carta Eclipse! «${tituloApi(m)}». Tu perfil ya lo luce.`, { tipo: "logro", dura: 8000 });
  };
  capa.addEventListener("click", cierra);
  addEventListener("keydown", cierra, { once: true });
  setTimeout(cierra, reducido() ? 6000 : 9000);
}

const ORDEN_R = { ssr: 0, sr: 1, r: 2, n: 3 };
const mejorDe = (cartas) => [...cartas].sort((a, b) => ORDEN_R[a.rareza] - ORDEN_R[b.rareza])[0];

// Una carta enfocada: grande, con lo que hace falta para decidir si verla
function revela(c, rev) {
  const m = c.media, e = enArchivo(c.media_id);
  const estado = e ? { visto: "Vista", revisto: "Revista", viendo: "Viéndola", pausa: "En pausa", pendiente: "En pendientes", abandonado: "Abandonada" }[e.estado] : null;
  const etiquetas = [
    c.nueva ? `<span class="gc-etq nueva">NUEVA</span>` : `<span class="gc-etq repe">Repetida · +1 fragmento</span>`,
    c.eclipse ? `<span class="gc-etq eclipse">蝕 Eclipse</span>` : "",
    c.brillante ? `<span class="gc-etq brilla">✦ Brillante</span>` : "",
    terminado(e) ? `<span class="gc-etq desp">Despertada${bannerFiable(e.media?.bannerImage) ? " · banner tuyo" : ""}</span>` : !e ? `<span class="gc-etq descubre">Sin ver</span>` : "",
    c.de === "recuerdo" ? `<span class="gc-etq dia">憶 Recuerdo</span>` : "",
    c.de === "regalo" ? `<span class="gc-etq dia">冬 Regalo de Navidad</span>` : "",
  ].join("");
  const generos = (m.genres || []).map(genero).join(" · ");
  const estreno = estrenoActivo(rev), giro = estreno ? tiempos(rev.cartas).giros[0] : 0;
  // La información, cuando la carta ya ha salido (y tras la fiesta, si es brillante)
  const info = giro + 300 + (c.brilla ? EVENTO_BRILLO - 300 : 0);
  return `<div class="gc-revela ${estreno ? "estreno" : ""}" style="--giro:${giro}ms;--info:${info}ms">
    ${rev.cartas.length > 1 ? `<button class="btn gc-volver" data-rejilla>◀ Las ${rev.cartas.length} cartas</button>` : ""}
    <div class="gc-carta">${entrada(c, carta({ ...c, mediaId: c.media_id }), { estreno })}</div>
    <div class="gc-info">
      <div class="gc-etqs">${etiquetas}</div>
      <h3>${esc(tituloApi(m))}</h3>
      <p class="gc-meta">${esc([formato(m), m.seasonYear, m.studio, generos].filter(Boolean).join(" · "))}</p>
      <p class="gc-sinopsis" id="gc-sinopsis" data-id="${m.id}"><span class="tenue">Leyendo la sinopsis…</span></p>
      <div class="cg-acc">
        ${e ? `<span class="gc-ya">En tu archivo · ${esc(estado)}</span><button class="btn" data-ficha-uid="${esc(e.uid)}">Ficha</button>`
          : `<button class="btn primario" data-pendiente="${m.id}">＋ A pendientes</button><button class="btn" data-previa="${m.id}">Ficha</button>`}
      </div>
    </div>
  </div>`;
}

// Las diez del ×10, que aparecen de una en una
function rejilla(rev) {
  const estreno = estrenoActivo(rev), tt = tiempos(rev.cartas);
  return `<div class="gc-rejilla ${estreno ? "estreno" : ""} ${rev.cartas.length < 5 ? "pocas" : ""}" style="--fin:${tt.fin}ms;--n:${rev.cartas.length}">
    ${rev.cartas.map((c, k) => `<button class="gc-hueco ${c.nueva ? "nueva" : ""} ${c.brillante ? "brilla" : ""}" style="--k:${k};--giro:${estreno ? tt.giros[k] : 0}ms" data-enfoca="${k}" title="${esc(tituloApi(c.media))}">
      ${entrada(c, carta({ ...c, mediaId: c.media_id }, { mini: true, k }), { estreno, mini: true })}${c.nueva ? `<span class="gc-etq nueva">NUEVA</span>` : ""}</button>`).join("")}
    <p class="gc-rejilla-pie">${plural(rev.cartas.filter((c) => c.nueva).length, "nueva", "nuevas")} · pulsa una carta para verla</p>
  </div>`;
}

// ── Animación de la invocación ───────────────────────────────────────────
// Tras el presagio y el destello del portal, cada carta aparece de golpe con
// un estallido de su color (ondas siempre; chispas en SSR y brillante: fase 2).
// Una brillante, además, apaga el altar y lo llena de luz de colores.
// (Se probó que cayeran boca abajo y se voltearan: alargaba mucho y se quitó.)
const estrenoActivo = (rev) => Boolean(rev.estreno) && !reducido();
const EVENTO_BRILLO = 2600;   // lo que dura la fiesta de la brillante
// `giros`: cuándo aparece cada carta (ms); `fin`: cuándo ha acabado todo
function tiempos(cartas) {
  const giros = cartas.map((c, k) => (cartas.length === 1 ? 0 : k * 90));
  const fin = giros.at(-1) + 600 + (cartas.some((c) => c.brilla) ? EVENTO_BRILLO : 0);
  return { giros, fin };
}

// Chispas que salen del centro: ángulo, distancia y retraso al azar
function chispas(n, [min, max], colores = null) {
  return Array.from({ length: n }, (_, i) => {
    const a = Math.round(i * 360 / n + Math.random() * 18), d = Math.round(min + Math.random() * (max - min));
    const c = colores ? `;--rr:${colores[i % colores.length]}` : "";
    return `<i class="chispa" style="--a:${a}deg;--d:${d}px;--t:${Math.round(Math.random() * 140)}ms${c}"></i>`;
  }).join("");
}
const ARCOIRIS = ["#ff4f9a", "#ffd23f", "#37f29a", "#39d8ff", "#a77bff", "#ff8a1f"];

// La carta con su entrada y su estallido (solo en el estreno)
function entrada(c, frente, { estreno = false, mini = false } = {}) {
  const f = mini ? 0.55 : 1;
  const chis = !estreno ? "" : c.brilla ? chispas(mini ? 18 : 30, [110 * f, 250 * f], ARCOIRIS)
    : c.rareza === "ssr" ? chispas(mini ? 16 : 26, [100 * f, 230 * f]) : "";
  return `<div class="aparece r-${c.rareza} ${c.brillante ? "brilla" : ""} ${estreno ? "estreno" : ""}">
    ${frente}
    ${estreno ? `<div class="estallido" aria-hidden="true"><i class="onda"></i><i class="onda o2"></i>${chis}</div>` : ""}
  </div>`;
}

// Tras pintar el estreno: la fiesta de cada brillante y los avisos, cuando
// toca (cuando sale la carta, no antes)
function lanzaEstreno(raiz) {
  const cartas = revelado.cartas, tt = tiempos(cartas), altar = raiz.querySelector("#altar"), callado = revelado.recogido;
  if (reducido()) {
    if (!callado && cartas.some((c) => c.brilla)) aviso("✦ ¡Carta brillante!", { tipo: "logro" });
    return;
  }
  cartas.forEach((c, k) => {
    if (!c.brilla) return;
    const en = tt.giros[k] + 200;
    const ev = document.createElement("div");
    ev.className = "evento-brillo";
    ev.setAttribute("aria-hidden", "true");
    ev.style.setProperty("--en", en + "ms");
    ev.innerHTML = `<div class="eb-velo"></div><div class="eb-prisma"></div>
      <div class="eb-ondas"><i></i><i></i><i></i></div>
      ${Array.from({ length: 28 }, () => `<i class="eb-estrella" style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--t:${Math.round(Math.random() * 900)}ms;--s:${(0.6 + Math.random() * 1.2).toFixed(2)};color:${ARCOIRIS[Math.floor(Math.random() * ARCOIRIS.length)]}">✦</i>`).join("")}
      <div class="eb-texto"><b>輝</b><span>Brillante</span><small>${c.porDespertar ? "al despertarla" : "muy rara"}</small></div>`;
    altar?.appendChild(ev);
    setTimeout(() => ev.remove(), en + EVENTO_BRILLO + 400);
    if (!callado) setTimeout(() => aviso(`✦ ¡Carta brillante! «${tituloApi(c.media)}»`, { tipo: "logro" }), en + 600);
  });
  const ssr = cartas.filter((c) => c.rareza === "ssr" && c.nueva).length;
  if (ssr && !callado) {   // («Recoger todo» lo dice en su aviso)
    const primera = tt.giros[cartas.findIndex((c) => c.rareza === "ssr" && c.nueva)];
    setTimeout(() => aviso(`¡${ssr > 1 ? ssr + " SSR nuevas" : "SSR nueva"}!`, { tipo: "logro" }), primera + 400);
  }
}

// La sinopsis llega aparte (la ficha completa, que se guarda 3 días)
function rellenaSinopsis(raiz) {
  const p = raiz.querySelector("#gc-sinopsis");
  if (!p) return;
  const id = +p.dataset.id;
  detalle(id).then((d) => {
    if (!p.isConnected || +p.dataset.id !== id) return;
    const tmp = document.createElement("div");
    tmp.innerHTML = (d?.description || "").replace(/<br\s*\/?>/gi, " ");
    const texto = tmp.textContent.replace(/\s+/g, " ").trim();
    const corto = texto.length > 170 ? texto.slice(0, 170).replace(/\s+\S*$/, "") + "…" : texto;
    p.textContent = texto ? corto : "Sin sinopsis en AniList.";
  }).catch(() => { if (p.isConnected) p.textContent = "No se pudo leer la sinopsis."; });
}

// Lleva la página al altar si no se ve bien. En el móvil los botones quedan
// debajo: la invocación salía arriba, fuera de la pantalla, y al crecer la
// carta el navegador te dejaba en los botones.
function alAltar(suave = false) {
  const altar = aLaVista() && ctx.raiz.querySelector("#altar");
  if (!altar) return;
  // Lo que tapan la cabecera (móvil) o las pestañas (escritorio), y la barra de abajo
  let techo = 0, suelo = innerHeight;
  for (const el of document.querySelectorAll(".cab, .nav, .pie, .invocar-x")) {
    if (!/sticky|fixed/.test(getComputedStyle(el).position)) continue;
    const r = el.getBoundingClientRect();
    if (el.matches(".invocar-x")) { suelo = Math.min(suelo, r.top); continue; }
    if (r.height && r.top <= 1) techo = Math.max(techo, r.bottom); else if (r.bottom >= innerHeight - 1) suelo = Math.min(suelo, r.top);
  }
  const r = altar.getBoundingClientRect(), hueco = suelo - techo;
  const visto = (Math.min(r.bottom, suelo) - Math.max(r.top, techo)) / Math.min(r.height, hueco);
  if (r.top >= techo - 1 && visto > 0.9) return;
  scrollTo({ top: Math.max(0, scrollY + r.top - techo - 6), behavior: suave && !reducido() ? "smooth" : "instant" });
}

async function invoca(n) {
  if (girando) return;
  const col = coleccionPropia(), est = col.gacha || {}, pozo = pref.pozo, banner = bannerActual(pozo);
  if (G.tickets(ctx.stats, est).quedan < n) return aviso("No tienes tickets suficientes.");
  girando = true;
  const antes = gastado({ que: "tira" }, est);
  let enviada = false;
  fallo = null;
  const raiz = ctx.raiz;
  raiz.querySelectorAll("[data-invoca], [data-recoge]").forEach((b) => (b.disabled = true));
  // Primero se piden las cartas y luego se anima el portal, ya del color de
  // la rareza desde el principio (antes cargaba en naranja y cambiaba de
  // color a mitad). Mientras tanto, solo el botón avisa de que está en ello.
  const boton = raiz.querySelector(`[data-invoca="${n}"]`);
  boton?.classList.add("espera");
  const rotulo = boton?.querySelector("small");
  if (rotulo) rotulo.textContent = "Invocando…";
  alAltar(true);
  try {
    // La base de datos sortea con lo que tiene guardado: lo que acabas de marcar
    // como visto tiene que haber llegado antes
    await guardado();
    enviada = true;
    let res = await aLaBase(tiraNube(pozo, n, banner?.id ?? null, null));
    if (!res) {
      enviada = false;
      res = await tiraDeAqui(pozo, n, { banner, col, alEnviar: () => (enviada = true) });
    }
    await ensena(pozo, res.cartas, res.gacha);
  } catch (err) {
    girando = false;
    haFallado({ que: "tira", n }, err, antes, enviada);
  }
}

// Las cartas que acaban de salir, en el altar. El portal carga ya del color de la
// mejor (de arcoíris si hay una brillante) y espera un poco más cuanto mejor es
async function ensena(pozo, cartas, gacha, { recogido = false } = {}) {
  if (!cartas.length) { girando = false; return aplicaGacha({ gacha }); }
  const raiz = ctx.raiz, altar = aLaVista() && raiz.querySelector("#altar"), anima = !reducido() && altar;
  if (anima) {
    const mejor = mejorDe(cartas).rareza, brillo = cartas.some((c) => c.brilla);
    altar.className = `altar invocando presagio r-${mejor}${brillo ? " presagio-brillo" : ""}`;
    raiz.querySelector("#revelada").innerHTML = "";
    alAltar();
    await espera(1500 + (brillo ? 900 : mejor === "ssr" ? 600 : mejor === "sr" ? 250 : 0));
    altar.classList.add("destello");
    await espera(350);
  }
  revelado = { pozo, cartas, i: cartas.length === 1 ? 0 : null, recogido, estreno: true };
  historial = [...cartas.map(deHist).reverse(), ...historial].slice(0, 200);
  girando = false;
  aplicaGacha({ gacha, cartas });   // repinta la vista
  alAltar();
  // Eclipse (0.9.2): a pantalla completa, cuando ya ha salido la carta
  const ecl = cartas.find((c) => c.eclipsa);
  if (ecl) setTimeout(() => ceremoniaEclipse(ecl), anima ? 900 : 0);
  // Los sets, cuando ya se han visto las cartas
  setTimeout(() => compruebaSets(pozo), anima ? tiempos(cartas).fin : 0);
}

// El sorteo de antes de la 1.0.3, en la web: solo si la base aún no puede
async function tiraDeAqui(pozo, n, { banner, diaria = false, col, alEnviar }) {
  const rachaSig = col.gacha?.diaria === ayerClave() ? (col.gacha.racha || 0) + 1 : 1;
  // El Recuerdo, de lo tuyo mientras te falte alguna carta; luego, del pozo
  const mias = new Set(col.cartas.map((c) => c.mediaId)), rec = diaria ? G.recuerdos(pozo, propias()) : [];
  const cartas = await G.tira(pozo, n, { banner, piedad: col.gacha?.[`piedad_${pozo}`] || 0, diaria, recuerdo: rec.some((m) => !mias.has(m.id)) ? rec : null,
    rachaPremio: diaria && rachaSig % G.RACHA_PREMIO === 0, tengo: mias });
  alEnviar?.();
  const res = await aLaBase(invocaNube(pozo, cartas, diaria ? hoyClave() : null));
  // `brilla`: si ha salido brillante en esta tirada (`brillante` es de la carta
  // y se queda: una repetida normal volvía a montar la fiesta)
  res.cartas.forEach((c, i) => (c.brilla ??= Boolean(cartas[i]?.brillante)));
  return res;
}

// ── Álbum ────────────────────────────────────────────────────────────────
function album(pozo, dePozo, col, propio) {
  const tengo = new Map(dePozo.map((c) => [c.mediaId, c]));
  const premios = col.gacha?.premios || [];
  const porR = Object.fromEntries(G.RAREZAS.map((r) => [r.id, dePozo.filter((c) => c.rareza === r.id).length]));
  const desp = dePozo.filter((c) => terminado(enArchivo(c.mediaId))).length;
  const brillan = dePozo.filter((c) => c.brillante).length;
  const sinVer = dePozo.filter((c) => !enArchivo(c.mediaId)).length;
  // En el álbum de otro: las que no tienes y las que le sobran
  const mias = new Set(coleccionPropia().cartas.map((c) => c.mediaId));
  // 0.9.5: en el de otro, también las que tú buscas (las que te podría cambiar)
  const buscadas = new Set(propio ? [] : cambios.busco().map((x) => x.id));
  const nBuscas = dePozo.filter((c) => buscadas.has(c.mediaId) && cambios.sePuedeDar(c)).length;
  if (propio && (filtro.ver === "faltan" || filtro.ver === "buscas")) filtro.ver = "";
  let lista = dePozo.filter((c) => (!filtro.rar || c.rareza === filtro.rar)
    && (filtro.ver !== "buscas" || (buscadas.has(c.mediaId) && cambios.sePuedeDar(c)))
    && (filtro.ver !== "desp" || terminado(enArchivo(c.mediaId)))
    && (filtro.ver !== "nuevo" || !enArchivo(c.mediaId))
    && (filtro.ver !== "brilla" || c.brillante)
    && (filtro.ver !== "eclipse" || c.eclipse)
    && (filtro.ver !== "repe" || c.veces > 1)
    && (filtro.ver !== "faltan" || !mias.has(c.mediaId))
    && coincide(c, filtro.q));
  const orden = { numero: (a, b) => a.numero - b.numero, rareza: (a, b) => ORDEN_R[a.rareza] - ORDEN_R[b.rareza] || a.numero - b.numero,
    reciente: (a, b) => b.numero - a.numero, nota: (a, b) => (b.media.averageScore || 0) - (a.media.averageScore || 0),
    nombre: (a, b) => tituloApi(a.media).localeCompare(tituloApi(b.media), "es", { sensitivity: "base", numeric: true }) || a.numero - b.numero };
  lista = [...lista].sort(orden[filtro.orden] || orden.numero);
  const sets = G.SETS[pozo];
  const abierto = sets.find((s) => s.id === setAbierto);
  const chip = (k, v, txt, n) => `<button class="chip ${filtro[k] === v ? "on" : ""}" data-f="${k}" data-v="${v}" aria-pressed="${filtro[k] === v}">${txt}${n ? ` <small>${n}</small>` : ""}</button>`;
  // La misma lista para los chips y para decir qué hay puesto: [valor, nombre, cuántas]
  const VER = [["nuevo", "Sin ver", sinVer], ["desp", "Despertadas", desp], ["brilla", "✦ Brillantes", brillan], ["eclipse", "蝕 Eclipse", dePozo.filter((c) => c.eclipse).length],
    ["repe", "⇄ Repetidas", dePozo.filter((c) => c.veces > 1).length], ...(propio ? [] : [["faltan", "Te faltan", dePozo.filter((c) => !mias.has(c.mediaId)).length]]),
    ...(!propio && cambios.busco().length ? [["buscas", "★ Lo buscas", nBuscas]] : [])];
  const puestos = [filtro.rar && ["rar", G.RAREZAS.find((r) => r.id === filtro.rar)?.nombre], filtro.ver && ["ver", VER.find(([k]) => k === filtro.ver)?.[1]]].filter(Boolean);
  const busca = hayRecuerdos() ? cambios.panelBusca(col.gacha?.busca, propio) : "";
  const hechos = sets.filter((s) => setHecho(s, tengo, premios)).length;
  const PEST = [["cartas", "Cartas", dePozo.length], ["sets", "Sets", hechos && hechos + "/" + sets.length], ...(busca ? [["busca", propio ? "La busco" : "Busca", cambios.cuantasBusca(col.gacha?.busca, propio)]] : [])];
  const sec = PEST.some(([k]) => k === seccion) ? seccion : "cartas";
  return `<div class="album">
    <div class="pf-pest al-pest" role="tablist" aria-label="Álbum">${PEST.map(([k, n, c]) => `<button class="ed-pest ${k === sec ? "on" : ""}" role="tab" aria-selected="${k === sec}" data-seccion="${k}">${n} ${siHay(c)}</button>`).join("")}</div>
    ${sec === "sets" ? `<section class="album-sets">
      <p class="tenue">Completar un set da ${G.TICKETS_SET} tickets. Toca uno para ver sus cartas.</p>
      <div class="sets">${sets.map((s) => {
        const l = G.miembrosGuardados(s), n = l ? l.filter((m) => tengo.has(m.id)).length : null;
        const cobrado = premios.includes(s.id), hecho = setHecho(s, tengo, premios);
        return `<button class="set ${hecho ? "hecho" : ""} ${s === abierto ? "on" : ""}" data-set="${s.id}" aria-expanded="${s === abierto}" title="${esc(s.desc)}${cobrado && !hecho ? " · Premio ya cobrado: te falta alguna carta que tenías" : ""}">
          <i>${s.jp}</i><b>${esc(s.nombre)}</b>
          <small>${l ? `${n}/${l.length}` : setsFallo.has(pozo) ? "—" : "…"}${hecho ? " ✓" : ""}</small>
          <span class="set-barra"><span style="width:${l ? n / l.length * 100 : 0}%"></span></span></button>`;
      }).join("")}</div>
      ${setsFallo.has(pozo) ? `<div class="sets-fallo" role="alert"><p>No se pudieron cargar todos los sets.</p><p class="tenue">${esc(setsFallo.get(pozo))}</p><button class="btn" data-reintenta-sets>Reintentar</button></div>` : ""}
      ${abierto ? miembrosSet(abierto, tengo) : ""}
    </section>` : sec === "busca" ? busca : `
    <section class="filtros panel album-filtros ${filtrosAbiertos ? "abiertos" : ""}" aria-label="Buscar y filtrar" ${dePozo.length ? "" : "hidden"}>
      <div class="filtros-fila">
        <label class="campo-busca"><span aria-hidden="true">⌕</span><input type="search" data-filtra-carta value="${esc(filtro.q)}" placeholder="Buscar carta" aria-label="Buscar carta por nombre" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
        <label class="sel"><span>Orden</span><select data-orden>
          ${[["numero", "Número"], ["nombre", "Nombre"], ["rareza", "Rareza"], ["reciente", "Recientes"], ["nota", "Nota de AniList"]].map(([v, t]) => `<option value="${v}" ${filtro.orden === v ? "selected" : ""}>${t}</option>`).join("")}
        </select></label>
        <button class="btn-filtros ${filtrosAbiertos ? "on" : ""}" data-filtros aria-expanded="${filtrosAbiertos}" aria-controls="al-mas">Filtros${puestos.length ? ` <b>${puestos.length}</b>` : ""}</button>
      </div>
      <div class="ar-mas" id="al-mas">
        <div class="sel sel-chips"><span>Rareza</span><div class="chips" role="group" aria-label="Rareza">${chip("rar", "", "Todas")}${G.RAREZAS.map((r) => chip("rar", r.id, r.nombre, porR[r.id])).join("")}</div></div>
        <div class="sel sel-chips"><span>Mostrar</span><div class="chips" role="group" aria-label="Mostrar">${chip("ver", "", "Todo")}${VER.map(([k, n, c]) => chip("ver", k, n, c)).join("")}</div></div>
      </div>
    </section>
    ${puestos.length || filtro.q.trim() ? `<div class="resultado-cuenta" aria-live="polite"><b class="rc-n"><span>${lista.length}</span> de ${dePozo.length}</b>${puestos.map(([k, n]) => chipQuita(k, n)).join("")}</div>` : ""}
    ${lista.length ? `<div class="album-rejilla">${lista.slice(0, visibles).map((c) => celda(c, propio, mias)).join("")}</div>
      ${lista.length > visibles ? `<div class="cargar-mas"><button class="btn" data-mas-cartas>Cargar más <small>(${lista.length - visibles})</small></button></div>` : ""}`
      : `<div class="vacio"><div class="vacio-jp">空</div><p>${dePozo.length && filtro.q.trim() ? `Ninguna carta coincide con «${esc(filtro.q.trim())}».` : dePozo.length && filtro.ver === "eclipse" ? `${propio ? "Aún no tienes" : "No tiene"} ninguna carta Eclipse de ${G.POZOS[pozo].nombre.toLowerCase()}: sale 1 de cada 1000.` : dePozo.length ? "Ninguna carta con estos filtros." : propio ? `Aún no tienes cartas de ${G.POZOS[pozo].nombre.toLowerCase()}.` : `No tiene cartas de ${G.POZOS[pozo].nombre.toLowerCase()}.`}</p>
        ${propio && !dePozo.length ? `<button class="btn primario" data-modo="invocar">Ir a invocar</button>` : ""}</div>`}`}
  </div>`;
}

// Completo es tenerlas todas ahora: si cambias una carta de un set ya completo,
// deja de estarlo (Eric, 12-12). El premio ya cobrado no se devuelve ni se
// vuelve a cobrar al completarlo otra vez.
function setHecho(s, tengo, premios) {
  const l = G.miembrosGuardados(s);
  return l ? l.every((m) => tengo.has(m.id)) : premios.includes(s.id);
}

// Buscar por nombre: el que sale en la carta, los de AniList (romaji, inglés,
// japonés) y el que le pusiste en tu archivo. Sin tildes ni mayúsculas, y
// todas las palabras tienen que estar.
const llano = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function coincide(c, q) {
  const palabras = llano(q).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const t = c.media?.title || {};
  const nombres = llano([tituloApi(c.media), t.romaji, t.english, t.native, enArchivo(c.mediaId)?.titulo].join(" "));
  return palabras.every((p) => nombres.includes(p));
}

// Una carta del álbum. En el de otro, si le sobra y no es de las tuyas, se le
// puede proponer un cambio; y si te falta, apuntarla en «La busco».
function celda(c, propio, mias) {
  const btn = `<button class="album-hueco" data-abre="${c.mediaId}" aria-label="${esc(nombreCarta(c))}">${carta(c, { mini: true })}</button>`;
  if (propio || !hayRecuerdos()) return btn;
  const mia = mias.has(c.mediaId), busco = cambios.laBusco(c.mediaId), tit = esc(tituloApi(c.media));
  return `<div class="album-celda ${mia ? "" : "falta"}">${btn}
    ${mia ? "" : `<button class="kc-busca ${busco ? "on" : ""}" data-busca="${c.mediaId}" aria-pressed="${busco}" title="${busco ? "Dejar de buscarla" : "La busco: los demás lo verán"}" aria-label="La busco: «${tit}»">${busco ? "★" : "☆"}</button>`}
    ${c.eclipse && c.veces < 2 ? "" : `<button class="kc-cambia" data-cambia="${c.mediaId}" title="Proponer un intercambio" aria-label="Proponer un intercambio por «${tit}»">⇄</button>`}</div>`;
}

// Las cartas de un set: las tuyas y, de las que faltan, solo la silueta y la rareza
function miembrosSet(s, tengo) {
  const l = G.miembrosGuardados(s);
  if (!l && setsFallo.has(pref.pozo)) return "";   // el error, con «Reintentar», ya sale arriba
  if (!l) return `<div class="cargando"><span></span>Cargando el set…</div>`;
  return `<div class="set-miembros">${l.map((m, k) => {
    const c = tengo.get(m.id);
    return c ? `<button class="album-hueco" data-abre="${m.id}" aria-label="${esc(nombreCarta(c))}">${carta(c, { mini: true })}</button>`
      : `<div class="kc-falta r-${G.rarezaDe(m.averageScore).id}" title="Te falta"><span>？</span><small>${k + 1}/${l.length}</small><b>${G.rarezaDe(m.averageScore).nombre}</b></div>`;
  }).join("")}</div>`;
}

// Los sets del álbum se piden la primera vez que se abre (una o dos
// peticiones por pozo; luego 7 días en la caché)
function cargaHistorial() {
  const id = yoMismo()?.id;
  if (!id || histDe === id) return;
  if (histDe) historial = [];   // otra cuenta
  histDe = id;
  historialGacha(id).then((l) => {
    if (!l || histDe !== id) return;
    // Si se ha invocado mientras llegaba, lo de la base de datos puede no traerlo
    const nuevas = historial.filter((h) => h.carta && !l.some((x) => x.media_id === h.media_id && Date.now() - Date.parse(x.creado) < 120000));
    historial = [...nuevas, ...l].slice(0, 200);
    if (l.length && aLaVista() && esPropio()) { ctx.raiz.classList.remove("anima"); pinta(ctx.raiz, { ...ctx, propio: true }); }
  }, () => { histDe = null; });
}

function olvidaFallos() {
  for (const p of setsFallo.keys()) setsCargados.delete(p);
  setsFallo.clear();
}
function cargaSets(pozo, propio) {
  if (setsCargados.has(pozo)) return;
  setsCargados.add(pozo);
  G.miembros(G.SETS[pozo]).then(() => {
    if (aLaVista()) pinta(ctx.raiz, { ...ctx, propio: esPropio() });
    if (propio) compruebaSets(pozo);
  }).catch((err) => {
    // Sigue como pedido: el repintado lo volvería a pedir sin parar. Lo suelta
    // «Reintentar», o volver a abrir el álbum
    setsFallo.set(pozo, queFallo(err));
    if (aLaVista()) { ctx.raiz.classList.remove("anima"); pinta(ctx.raiz, { ...ctx, propio: esPropio() }); }
  });
}

// Set completo y sin cobrar → 3 tickets (una vez por set)
async function compruebaSets(pozo) {
  if (!esPropio()) return;
  const col = coleccionPropia(), tengo = new Set(col.cartas.map((c) => c.mediaId)), premios = col.gacha?.premios || [];
  for (const s of G.SETS[pozo]) {
    const l = G.miembrosGuardados(s);
    if (!l?.length || premios.includes(s.id) || premiando.has(s.id) || !l.every((m) => tengo.has(m.id))) continue;
    premiando.add(s.id);
    try {
      const est = await premia(s.id);
      if (!est) { G.olvidaSet(s); continue; }   // la lista ha cambiado: se vuelve a leer
      aplicaGacha({ gacha: est });
      aviso(`Set completo: ${s.nombre}. +${G.TICKETS_SET} tickets${s.id === Adv.SET ? " y el marco Nieve (en Editar perfil → Aspecto)" : ""}`, { tipo: "logro" });
    } catch (err) { aviso("No se pudo cobrar el set: " + legible(err)); }
    finally { premiando.delete(s.id); }
  }
}

// ── Pulir: fragmentos → una despertada pasa a brillante ──────────────────
function pulir() {
  const l = coleccionPropia().cartas.filter((c) => !c.brillante && c.despierta != null && terminado(porMedia(c.mediaId)))
    .sort((a, b) => (porMedia(b.mediaId)?.nota ?? -1) - (porMedia(a.mediaId)?.nota ?? -1));
  cambios.elige({ titulo: "Pulir", jp: "研磨", pie: `${G.PULIR} fragmentos hacen brillante la carta que elijas. Solo las despertadas.`, lista: l, vacio: "No tienes cartas despertadas sin brillo.",
    confirma: (c) => `Pulir «${tituloApi(c.media)}» por ${G.PULIR} fragmentos`,
    async alElegir(c) {
      aplicaGacha(await pule(c.mediaId));
      aviso(`✦ «${tituloApi(c.media)}» ya es brillante. Tienes su minifoto en Aspecto.`, { tipo: "logro" });
    } });
}

// Canjear se lleva todos los que puede de golpe: antes se pregunta, y se dice
// lo que les queda para la brillante a quien esté ahorrando
let dlgCanje = null;
function canjear() {
  const frag = coleccionPropia().gacha?.fragmentos || 0, n = Math.floor(frag / G.FRAG_TICKET), gasta = n * G.FRAG_TICKET, quedan = frag - gasta;
  if (!n) return;
  if (!dlgCanje) {
    dlgCanje = document.createElement("dialog");
    dlgCanje.className = "importar gch-canje";
    dlgCanje.setAttribute("aria-label", "Canjear fragmentos");
    document.body.append(dlgCanje);
    dlgCanje.addEventListener("click", (ev) => { if (ev.target === dlgCanje) dlgCanje.close(); });
  }
  const faltan = (x) => `${G.PULIR - x === 1 ? "te falta" : "te faltan"} ${G.PULIR - x}`, faltaran = (x) => `te faltarán ${G.PULIR - x}`;
  const brillo = !hayRecuerdos() ? "" : frag >= G.PULIR
    ? `Ya tienes los ${G.PULIR} para hacer brillante una carta. Si canjeas, dejarás de tenerlos: ${faltaran(quedan)}.`
    : `Para hacer brillante una carta ahora ${faltan(frag)}; si canjeas, ${faltaran(quedan)}.`;
  dlgCanje.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Canjear</span></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="gch-canje-r"><b>${plural(gasta, "fragmento", "fragmentos")}</b> → <b>${plural(n, "ticket", "tickets")}</b><small>${quedan ? `Te ${quedan === 1 ? "quedará" : "quedarán"} ${plural(quedan, "fragmento", "fragmentos")}.` : "No te quedará ninguno."}</small></p>
    ${brillo ? `<p class="gch-canje-b">✦ ${brillo}</p>` : ""}
    <div class="fi-acc"><button class="btn primario" data-si>Canjear ${n}</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  dlgCanje.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlgCanje.close()));
  dlgCanje.querySelector("[data-si]").addEventListener("click", async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      aplicaGacha({ gacha: await canjea(n) });
      aviso(`${plural(gasta, "fragmento", "fragmentos")} → ${plural(n, "ticket", "tickets")}`);
    } catch (err) { aviso(queFallo(err)); recarga().catch(() => {}); }
    dlgCanje.close();
  });
  dlgCanje.showModal();
}

// ── Eventos ──────────────────────────────────────────────────────────────
function conecta(raiz, propio) {
  const repinta = () => { if (!aLaVista()) return; raiz.classList.remove("anima");
    conservaFoco(raiz, ["f", "quita", "seccion", "modo", "pozo", "set", "banner", "orden"], "[data-filtros]", () => pinta(raiz, { ...ctx, propio: esPropio() })); };
  raiz.querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => { pref.modo = b.dataset.modo; olvidaFallos(); guardaPref(); repinta(); }));
  raiz.querySelector("[data-reintenta-sets]")?.addEventListener("click", () => { olvidaFallos(); repinta(); });
  raiz.querySelector("[data-fallo]")?.addEventListener("click", (ev) => {
    const f = fallo, que = ev.currentTarget.dataset.fallo;
    if (!f) return;
    if (que === "mira") return miraSaldo(f);
    if (que === "album") { fallo = null; pref.modo = "album"; guardaPref(); return repinta(); }
    fallo = null;
    if (f.que === "recoger") recogeTodo(); else invoca(f.n);
  });
  raiz.querySelectorAll("[data-pozo]").forEach((b) => b.addEventListener("click", () => { pref.pozo = b.dataset.pozo; setAbierto = null; visibles = POR_TANDA; guardaPref(); repinta(); }));
  raiz.querySelectorAll("[data-banner]").forEach((b) => b.addEventListener("click", () => {
    pref.banner[pref.pozo] = b.dataset.banner; guardaPref(); repinta();
    const s = bannerActual(pref.pozo);
    if (s && !G.miembrosGuardados(s)) G.miembros([s]).then(repinta).catch(() => {});
  }));
  raiz.querySelectorAll("[data-invoca]").forEach((b) => b.addEventListener("click", () => invoca(+b.dataset.invoca)));
  raiz.querySelector("[data-recoge]")?.addEventListener("click", recogeTodo);
  raiz.querySelector("#gch-conseguir")?.addEventListener("toggle", (ev) => { conseguirAbierto = ev.currentTarget.open; });
  raiz.querySelector("[data-canjea]")?.addEventListener("click", canjear);
  raiz.querySelectorAll("[data-enfoca]").forEach((b) => b.addEventListener("click", () => { revelado.i = +b.dataset.enfoca; repinta(); alAltar(); }));
  raiz.querySelector("[data-rejilla]")?.addEventListener("click", () => { revelado.i = null; repinta(); alAltar(); });
  raiz.querySelectorAll("[data-hist]").forEach((b) => b.addEventListener("click", () => {
    const h = historial[+b.dataset.hist], mia = h?.carta ? null : coleccionPropia().cartas.find((x) => x.mediaId === h?.media_id);
    const c = h?.carta || (mia && { ...mia, media_id: mia.mediaId, nueva: h.nueva });
    if (!c && h) return aviso("Esa carta ya no la tienes.");
    if (c) { revelado = { pozo: c.pozo, cartas: [c], i: 0 }; pref.pozo = c.pozo; repinta(); alAltar(true); }
  }));
  raiz.querySelector("[data-hist-todo]")?.addEventListener("click", () => { histTodo = !histTodo; repinta(); });
  raiz.querySelector("[data-ficha-uid]")?.addEventListener("click", (ev) => ctx.abreFicha(ev.currentTarget.dataset.fichaUid));
  raiz.querySelector("[data-previa]")?.addEventListener("click", (ev) => {
    const c = revelado?.cartas.find((x) => x.media_id === +ev.currentTarget.dataset.previa);
    if (c) abrePrevia(c.media);
  });
  raiz.querySelector("[data-pendiente]")?.addEventListener("click", async (ev) => {
    const id = +ev.currentTarget.dataset.pendiente, b = ev.currentTarget;
    if (porMedia(id)) return repinta();
    b.disabled = true;
    try {
      // La ficha completa (la de la carta es reducida)
      const [m] = await refrescar([id]);
      if (!m) throw new Error("AniList no lo encuentra");
      if (porMedia(id)) return repinta();
      const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "pendiente" });
      aviso(`«${e.titulo}» a pendientes.`);
    } catch (err) { aviso("No se pudo añadir: " + legible(err)); b.disabled = false; }
  });
  raiz.querySelector("[data-pule]")?.addEventListener("click", () => {
    const n = coleccionPropia().gacha?.fragmentos || 0;
    if (n < G.PULIR) return aviso(`✦ Te faltan ${G.PULIR - n} fragmentos para pulir una carta (cada repetida da uno).`);
    pulir();
  });
  raiz.querySelectorAll("[data-cambia]").forEach((b) => b.addEventListener("click", () => {
    const c = coleccionSujeto().cartas.find((x) => x.mediaId === +b.dataset.cambia);
    if (c) cambios.proponer(sujetoActual(), c);
  }));
  cambios.conectaBusca(raiz, repinta);
  raiz.querySelectorAll("[data-busca]").forEach((b) => b.addEventListener("click", async () => {
    const c = coleccionSujeto().cartas.find((x) => x.mediaId === +b.dataset.busca);
    b.disabled = true;
    try { if (c) await cambios.alternaBusca(c); } catch (err) { aviso(queFallo(err)); }
    repinta();
  }));
  // Álbum
  raiz.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { filtro[b.dataset.f] = b.dataset.v; visibles = POR_TANDA; repinta(); }));
  raiz.querySelectorAll("[data-seccion]").forEach((b) => b.addEventListener("click", () => { seccion = b.dataset.seccion; olvidaFallos(); repinta(); }));
  raiz.querySelectorAll("[data-quita]").forEach((b) => b.addEventListener("click", () => { filtro[b.dataset.quita] = ""; visibles = POR_TANDA; repinta(); }));
  raiz.querySelector("[data-filtros]")?.addEventListener("click", (ev) => {
    filtrosAbiertos = !filtrosAbiertos;
    raiz.querySelector(".filtros").classList.toggle("abiertos", filtrosAbiertos);
    ev.currentTarget.classList.toggle("on", filtrosAbiertos);
    ev.currentTarget.setAttribute("aria-expanded", filtrosAbiertos);
  });
  raiz.querySelector("[data-mas-cartas]")?.addEventListener("click", () => { visibles += POR_TANDA; repinta(); });
  raiz.querySelector("[data-orden]")?.addEventListener("change", (ev) => { filtro.orden = ev.target.value; repinta(); });
  // El buscador repinta la vista: se le devuelve el foco y el cursor
  const busca = raiz.querySelector("[data-filtra-carta]");
  let tBusca = null;
  const buscaYa = () => {
    clearTimeout(tBusca);
    if (filtro.q === busca.value) return;
    const pos = busca.selectionStart;
    filtro.q = busca.value; visibles = POR_TANDA; repinta();
    const otra = ctx.raiz.querySelector("[data-filtra-carta]");
    otra?.focus({ preventScroll: true });
    try { otra?.setSelectionRange(pos, pos); } catch {}
  };
  busca?.addEventListener("input", (ev) => { if (ev.isComposing) return; clearTimeout(tBusca); tBusca = setTimeout(buscaYa, 180); });
  busca?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") buscaYa();
    if (ev.key === "Escape" && busca.value) { ev.preventDefault(); ev.stopPropagation(); busca.value = ""; buscaYa(); }
  });
  raiz.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => { setAbierto = setAbierto === b.dataset.set ? null : b.dataset.set; repinta(); }));
  raiz.querySelectorAll("[data-abre]").forEach((b) => b.addEventListener("click", () => {
    const id = +b.dataset.abre, e = enArchivo(id);
    if (e) return ctx.abreFicha(e.uid);
    const c = (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas.find((x) => x.mediaId === id);
    if (c) abrePrevia(c.media);
  }));
}
