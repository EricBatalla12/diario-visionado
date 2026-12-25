// BUZÓN 受信箱 — Recomendaciones: lo que te mandan y, debajo, lo que has mandado
// tú y aún no han resuelto (se puede cancelar). Las demás pestañas (mensajes,
// intercambios, amigos) solo salen si tienen algo (25-12, Eric).
// No va en la barra de pestañas: se abre desde el icono de la cabecera.
import { esc, aviso, fmtNota, rango, tituloApi, FORMATOS, ESTADOS, genero, legible, queFallo } from "../ui.js";
import { porMedia, coleccionPropia } from "../almacen.js";
import { carta as cartaGacha } from "./gacha.js";
import * as R from "../recos.js";
import * as C from "../cambios.js";
import * as AM from "../amigos.js";
import * as M from "../mensajes.js";
import { hayRecuerdos, hay094, fechaLibre } from "../nube.js";
import { RAREZA } from "../gacha.js";
import { estilos } from "../estilos.js";

await estilos();

let pestana = "recibidas";
let enviadas = null, enviadasT = 0;   // se leen al abrir; en los repintados, como mucho cada minuto
let quitarOyente = null;
let ultimoParam = null;
let paraChat = () => {};    // para el sondeo de la conversación abierta

const cuando = (iso) => {
  const d = (Date.now() - Date.parse(iso)) / 1000;
  if (d < 3600) return `hace ${Math.max(1, Math.round(d / 60))} min`;
  if (d < 86400) return `hace ${Math.round(d / 3600)} h`;
  if (d < 86400 * 30) return `hace ${Math.round(d / 86400)} d`;
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
};
const avatar = (p) => p?.avatar_url
  ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
  : `<span>${esc((p?.nombre?.[0] || "?").toUpperCase())}</span>`;

export function pinta(raiz, { abreFicha, param }) {
  // #/buzon/amigos (desde el aviso de solicitud nueva o Privacidad)
  // (solo al llegar: los repintados de después no deben quitarte la pestaña que elijas)
  if (param !== ultimoParam && ["recibidas", "enviadas", "cambios", "amigos", "mensajes"].includes(param)) pestana = param;
  // #/buzon/mensajes/<alias>: abrir esa conversación, venga de donde venga
  if (param === "mensajes" && location.hash.split("/")[3]) pestana = "mensajes";
  if (pestana === "enviadas") pestana = "recibidas";   // de antes: ahora van juntas
  ultimoParam = param; enviadasT = 0;
  quitarOyente?.();
  // Si el sondeo trae algo mientras miras el buzón, se repinta solo
  // Con una conversación abierta no se repinta (se perdería lo escrito y volvería
  // a leerla): solo los números de las pestañas
  const otra = () => {
    if (!raiz.isConnected || raiz.dataset.vista !== "buzon") return;
    if (pestana === "mensajes" && M.abiertaCon()) numeros(raiz);
    else dibuja(raiz, abreFicha);
  };
  const fuera = [R.escucha(otra), C.escucha(otra), AM.escucha(otra), M.escucha(otra)];
  quitarOyente = () => fuera.forEach((f) => f());
  dibuja(raiz, abreFicha);
  R.lee();
  C.lee();
  AM.lee();
  M.lee();
}

function numeros(raiz) {
  const pon = (k, n) => { const e = raiz.querySelector(`[data-pestana="${k}"] small`); if (e) e.textContent = n; };
  pon("recibidas", R.cuenta() || "");
  pon("cambios", C.cuenta() || "");
  pon("amigos", AM.cuenta() || "");
  pon("mensajes", M.cuenta() || "");
}

function dibuja(raiz, abreFicha) {
  paraChat(); paraChat = () => {};
  // Los mensajes salen cuando se sabe que hay amigos (y la migración): mientras, esperando
  const esperaChat = pestana === "mensajes" && !M.hay() && !AM.leido();
  if (pestana === "mensajes" && !M.hay() && AM.leido()) pestana = "recibidas";
  // Una pestaña sin nada no sale, salvo que sea la abierta (se llega por un enlace)
  const hay = {
    mensajes: M.conAlgo(),
    recibidas: true,
    cambios: hayRecuerdos() && (C.recibidos().length + C.enviados().length > 0 || C.cupo()?.yo.n > 0),
    amigos: AM.hayAmigos() && AM.leido() && AM.recibidas().length + AM.enviadas().length + AM.amigos().length > 0,
  };
  const NOMBRES = { mensajes: "Mensajes", recibidas: "Recomendaciones", cambios: "Intercambios", amigos: "Amigos" };
  const cuantos = { mensajes: M.cuenta(), recibidas: R.cuenta(), cambios: C.cuenta(), amigos: AM.cuenta() };
  const pest = Object.keys(NOMBRES).filter((k) => hay[k] || k === pestana);
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Buzón</span><i>受信箱</i></h1>
    <div class="chips bz-pest" role="tablist">
      ${pest.length < 2 ? "" : pest.map((k) => `<button class="chip ${pestana === k ? "on" : ""}" data-pestana="${k}" role="tab" aria-selected="${pestana === k}">${NOMBRES[k]} <small>${cuantos[k] || ""}</small></button>`).join("")}
      <a class="chip" href="#/perfil/editar-${hay094() ? "privacidad" : "recos"}" data-ajustes>Ajustes</a>
    </div>
  </header>
  <section class="buzon" id="buzon-lista">${esperaChat ? `<div class="cargando"><span></span>Leyendo tus mensajes…</div>` : pestana === "mensajes" ? "" : pestana === "recibidas" ? `${recibidas()}<div id="bz-env"></div>` : pestana === "cambios" ? intercambios() : listaAmigos()}</section>`;

  // En el móvil van en una fila que se desliza: la elegida, a la vista
  const tira = raiz.querySelector(".bz-pest"), on = tira.querySelector(".on");
  if (on) tira.scrollLeft = on.offsetLeft - tira.offsetLeft - (tira.clientWidth - on.offsetWidth) / 2;
  raiz.querySelectorAll("[data-pestana]").forEach((b) => b.addEventListener("click", () => {
    pestana = b.dataset.pestana;
    if (pestana !== "mensajes" && location.hash.startsWith("#/buzon/mensajes")) history.replaceState(null, "", "#/buzon");
    if (pestana === "mensajes" && !location.hash.startsWith("#/buzon/mensajes")) history.replaceState(null, "", "#/buzon/mensajes");
    dispatchEvent(new Event("kiroku:cabecera"));   // el botón encendido de arriba: Buzón o Mensajes
    dibuja(raiz, abreFicha);
  }));
  if (pestana === "recibidas") { conectaRecibidas(raiz, abreFicha); cargaEnviadas(raiz, abreFicha); }
  else if (pestana === "cambios") conectaCambios(raiz, abreFicha);
  else if (pestana === "amigos") { AM.conecta(raiz, () => dibuja(raiz, abreFicha)); M.conectaBoton(raiz); }
  else if (pestana === "mensajes" && !esperaChat) paraChat = M.pinta(raiz.querySelector("#buzon-lista"), { volver: () => dibuja(raiz, abreFicha) });
}

// ── Recomendaciones: recibidas ────────────────────────────────────────────────────────────
function carta(r, { pie, extra = "", suya = true }) {
  const m = r.media || {}, cover = R.portadaFiable(m), nota = r.nota == null ? null : +r.nota, rg = rango(nota);
  const meta = [FORMATOS[m.format] || m.format, m.episodes ? `${m.episodes} ep` : m.chapters ? `${m.chapters} cap` : null, m.seasonYear].filter(Boolean);
  return `<article class="bz-carta" style="--tinte:${esc(/^#[0-9a-f]{3,8}$/i.test(m.coverImage?.color || "") ? m.coverImage.color : "var(--naranja)")}">
    <button class="bz-img" data-previa="${esc(r.id)}" aria-label="Ver la ficha de ${esc(tituloApi(m))}">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : `<span>推</span>`}</button>
    <div class="bz-d">
      ${extra}
      <h3>${esc(tituloApi(m) || "Título sin nombre")}</h3>
      <p class="bz-meta">${meta.map(esc).join(" · ")}${(m.genres || []).length ? ` · ${m.genres.slice(0, 3).map((g) => esc(genero(g))).join(", ")}` : ""}</p>
      ${r.mensaje ? `<blockquote class="bz-msg">${esc(r.mensaje)}</blockquote>` : ""}
      ${pie}
    </div>
    ${nota != null ? `<div class="bz-nota ${rg.clase}" title="${suya ? "Nota de quien lo recomienda" : "La nota que mandaste"}"><small>${suya ? "Su nota" : "Tu nota"}</small><b>${fmtNota(nota)}</b><i>${rg.r}</i></div>` : ""}
  </article>`;
}

function recibidas() {
  const l = R.lista();
  if (!l.length) return "";   // el vacío lo pone cargaEnviadas, que sabe si has mandado algo
  return l.map((r) => {
    const ya = porMedia(r.media_id), p = r.remitente;
    const de = `<p class="bz-de"><a href="#/@${esc(p?.alias || "")}" class="bz-av">${avatar(p)}</a><span><b>${esc(p?.nombre || "Operador")}</b> te lo recomienda${r.regalo ? " y te regala su carta 🎁" : ""} <small>${cuando(r.creado)}</small></span></p>`;
    const pie = ya
      ? `<p class="bz-ya" style="--c:${ESTADOS[ya.estado].color}">Ya lo tienes en tu archivo · <b>${esc(ESTADOS[ya.estado].nombre.toLowerCase())}</b></p>
         <div class="fi-acc">${r.regalo ? `<button class="btn primario" data-regalo="${esc(r.id)}">🎁 Quedarme la carta</button>` : ""}<button class="btn" data-mio="${esc(ya.uid)}">Abrir tu registro</button><button class="btn" data-descarta="${esc(r.id)}">Quitar del buzón</button></div>`
      : `<div class="fi-acc"><button class="btn primario" data-acepta="pendiente" data-id="${esc(r.id)}">＋ Añadir a pendientes</button>
         <button class="btn" data-acepta="visto" data-id="${esc(r.id)}">Ya lo he visto</button>
         <button class="btn" data-descarta="${esc(r.id)}">Descartar</button></div>`;
    return carta(r, { pie, extra: de });
  }).join("");
}

function conectaRecibidas(raiz, abreFicha) {
  const busca = (id) => R.lista().find((r) => r.id === id);
  raiz.querySelectorAll("[data-acepta]").forEach((b) => b.addEventListener("click", async () => {
    const r = busca(b.dataset.id);
    if (!r) return;
    raiz.querySelectorAll(`[data-id="${CSS.escape(r.id)}"], [data-descarta="${CSS.escape(r.id)}"]`).forEach((x) => (x.disabled = true));
    const visto = b.dataset.acepta === "visto";
    try {
      const e = await R.acepta(r, visto ? "visto" : "pendiente");
      aviso(visto ? `«${e.titulo}» al archivo como visto: ponle nota.` : `«${e.titulo}» a pendientes.`);
      // "Ya lo he visto" abre la ficha para puntuarlo
      if (visto) abreFicha(e.uid);
    } catch (err) { aviso("No se pudo añadir: " + legible(err)); dibuja(raiz, abreFicha); }
  }));
  raiz.querySelectorAll("[data-regalo]").forEach((b) => b.addEventListener("click", async () => {
    const r = busca(b.dataset.regalo);
    if (!r) return;
    b.disabled = true;
    try { await R.acepta(r, "pendiente"); } catch (err) { aviso(queFallo(err)); dibuja(raiz, abreFicha); }
  }));
  raiz.querySelectorAll("[data-descarta]").forEach((b) => b.addEventListener("click", () => {
    const r = busca(b.dataset.descarta);
    if (r) R.descarta(r);
  }));
  raiz.querySelectorAll("[data-mio]").forEach((b) => b.addEventListener("click", () => abreFicha(b.dataset.mio)));
  raiz.querySelectorAll("[data-previa]").forEach((b) => b.addEventListener("click", () => {
    const r = busca(b.dataset.previa);
    if (!r) return;
    const ya = porMedia(r.media_id);
    abreFicha(ya ? ya.uid : null, ya ? null : previa(r.media));
  }));
}

// La ficha reducida, con la portada solo si es de AniList; la ficha completa
// (sinopsis, personajes…) la descarga la propia ficha por el id
const previa = (m) => { const c = R.portadaFiable(m); return { ...m, coverImage: c ? { ...m.coverImage, large: c } : null }; };

// ── Intercambios ─────────────────────────────────────────────────────────
function intercambios() {
  // 0.9.6 (Eric: «saber si tienes más de 1 de lo que pide y si no tienes lo
  // que recibes», y una interfaz mejor): cada lado con su carta del Gacha y,
  // debajo, cuántas tienes tú de la que das y si la que recibes es nueva.
  // ✦: la carta que viaja es brillante (la única copia de quien la da, 0.9.2).
  const tengo = new Map(coleccionPropia().cartas.map((c) => [c.mediaId, c])), busco = new Set(C.busco().map((x) => x.id));
  const naipe = (m, r, brilla) => { const mia = tengo.get(m.id);
    return `<button class="cm-carta ${brilla ? "brilla" : ""}" data-carta="${m.id || ""}" title="${esc(tituloApi(m))}">${cartaGacha({ mediaId: m.id, media: m, rareza: r, numero: mia?.numero ?? null, brillante: brilla, veces: 1 }, { mini: true })}</button>`; };
  const lado = (et, m, r, brilla, das) => { const mia = tengo.get(m.id), v = mia?.veces || 0;
    const est = das
      ? !v ? [`mal`, "Ya no la tienes"] : v > 1 ? [`bien`, `Tienes ×${v} · te quedan ${v - 1}`] : [`ojo`, brilla ? "Tu única copia: se va (brillante)" : "Tu única copia: sale de tu álbum"]
      : !v ? [`nueva`, `★ Nueva para tu álbum${busco.has(m.id) ? " · la buscabas" : ""}`] : [`ya`, `Ya la tienes ×${v} · tendrás ${v + 1}`];
    return `<div class="cm-pos ${das ? "das" : "recibes"}"><span class="cm-et">${et}${brilla ? " ✦" : ""}</span>${naipe(m, r, brilla)}<p class="cm-est ${est[0]}">${esc(est[1])}</p></div>`; };
  const fila = (t, mio) => { const bl = C.bloqueo(t), nombre = esc(t.otro?.nombre || "Operador");
    const das = mio ? t.da_media : t.pide_media, recibes = mio ? t.pide_media : t.da_media;
    const daBrilla = mio ? t.da_brilla : t.pide_brilla, reBrilla = mio ? t.pide_brilla : t.da_brilla;
    const nueva = !tengo.get(recibes.id);
    return `<article class="cm-trato ${mio ? "mio" : ""}" data-trato="${esc(t.id)}">
    <div class="cm-mesa">${lado("Das", das, t.rareza, daBrilla, true)}<span class="cm-flecha" aria-hidden="true">⇄</span>${lado("Recibes", recibes, t.rareza, reBrilla, false)}</div>
    <div class="cm-info">
      <p class="bz-de"><a href="#/@${esc(t.otro?.alias || "")}/gacha" class="bz-av">${avatar(t.otro)}</a><span>${mio ? `Le propones a <b>${nombre}</b>` : `<b>${nombre}</b> te propone un cambio`} <small>${cuando(t.creado)}</small></span><em class="cm-rz r-${t.rareza}">${RAREZA[t.rareza].nombre}</em></p>
      <p class="cm-res">${mio ? "Le das" : "Te pide"} <b>«${esc(tituloApi(das))}»</b> y ${mio ? "te daría" : "te da"} <b>«${esc(tituloApi(recibes))}»</b>${nueva ? ", que no tienes" : ""}.</p>
      ${bl ? `<p class="cm-espera">⏳ ${esc(C.textoBloqueo(bl, t.otro?.nombre))}${mio ? "" : " Hasta entonces no se puede aceptar."}</p>` : ""}
      <div class="fi-acc cm-acc">${mio ? `<button class="btn" data-retira="${esc(t.id)}">Retirar</button>` : `<button class="btn primario" data-acepta-trato="${esc(t.id)}" ${bl ? "disabled" : ""}>Aceptar</button><button class="btn" data-retira="${esc(t.id)}">Rechazar</button>`}${M.hay() && AM.esAmigo(t.otro?.id) ? `<button class="btn" data-responde-trato="${esc(t.id)}">Responder</button>` : ""}<a class="enlace" href="#/@${esc(t.otro?.alias || "")}/gacha">Su álbum ▸</a></div>
    </div></article>`; };
  const a = C.recibidos(), b = C.enviados(), cupo = C.cupo();
  // 0.9.5: cuántos llevas en 7 días y cuándo se libera el siguiente
  const cab = cupo ? `<p class="cm-cupo ${cupo.yo.n >= C.MAX_SEMANA ? "lleno" : ""}"><span class="cm-puntos" aria-hidden="true">${Array.from({ length: C.MAX_SEMANA }, (_, i) => `<i class="${i < cupo.yo.n ? "on" : ""}"></i>`).join("")}</span><b>${cupo.yo.n} de ${C.MAX_SEMANA}</b> intercambios en estos 7 días${cupo.yo.n && cupo.yo.libre ? ` · se libera uno ${esc(fechaLibre(cupo.yo.libre))}` : ""}</p>` : "";
  const hechosHtml = `<div id="cm-hechos">${hechos ? pintaHechos() : ""}</div>`;
  if (!a.length && !b.length) return cab + `<div class="vacio"><div class="vacio-jp">空</div><p>No hay propuestas de intercambio.</p>
    <p class="tenue">Pulsa ⇄ en una carta de otra persona.</p></div>` + hechosHtml;
  return cab + (a.length ? `<h2 class="p-tit"><span>Te proponen</span><i>受信</i><small>${a.length}</small></h2>` + a.map((t) => fila(t, false)).join("") : "")
    + (b.length ? `<h2 class="p-tit"><span>Tus propuestas</span><i>提案</i><small>${b.length}</small></h2>` + b.map((t) => fila(t, true)).join("") : "") + hechosHtml;
}

// Los hechos en 7 días (se leen al abrir la pestaña): qué diste y qué te llegó
let hechos = null, hechosLeidos = 0, nRecibidos = -1;
function pintaHechos() {
  if (!hechos.length) return "";
  return `<h2 class="p-tit"><span>Hechos</span><i>交換済</i><small>estos 7 días</small></h2><ul class="am-lista cm-hechos">${hechos.map((t) => {
    const das = t.mia ? t.da_media : t.pide_media, recibes = t.mia ? t.pide_media : t.da_media;
    return `<li class="am-fila"><a href="#/@${esc(t.otro?.alias || "")}/gacha" class="bz-av">${avatar(t.otro)}</a>
      <span class="am-d"><b>Con ${esc(t.otro?.nombre || "Operador")}</b><small>Diste «${esc(tituloApi(das))}» · te llegó «${esc(tituloApi(recibes))}» · ${cuando(t.hecho)}</small></span>
      ${R.portadaFiable(recibes) ? `<img class="cm-h-img r-${t.rareza}" src="${esc(R.portadaFiable(recibes))}" alt="" loading="lazy">` : ""}</li>`; }).join("")}</ul>`;
}
async function cargaHechos(raiz) {
  // Cada repintado (sondeo, aceptar…) no vuelve a pedirlos, salvo que cambie lo que hay
  const n = C.recibidos().length + C.enviados().length;
  if (hechos && n === nRecibidos && Date.now() - hechosLeidos < 60000) return;
  nRecibidos = n; hechosLeidos = Date.now();
  try { hechos = await C.hechosSemana(); } catch { return; }
  const caja = raiz.querySelector("#cm-hechos");
  if (caja?.isConnected && pestana === "cambios") caja.innerHTML = pintaHechos();
}

function conectaCambios(raiz, abreFicha) {
  cargaHechos(raiz);
  const de = (id) => [...C.recibidos(), ...C.enviados()].find((t) => t.id === id);
  const haz = (attr, fn) => raiz.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener("click", async () => {
    const t = de(b.getAttribute(attr));
    if (!t) return;
    b.closest(".cm-trato").querySelectorAll(".cm-acc button").forEach((x) => (x.disabled = true));
    try { await fn(t); } catch (err) { aviso(queFallo(err)); C.lee(); dibuja(raiz, abreFicha); }
  }));
  haz("data-acepta-trato", async (t) => { await C.acepta(t); aviso(`Hecho: «${tituloApi(t.da_media)}» está en tu álbum.`, { tipo: "logro" }); });
  haz("data-retira", (t) => C.retira(t));
  raiz.querySelectorAll("[data-responde-trato]").forEach((b) => b.addEventListener("click", () => { const t = de(b.dataset.respondeTrato); if (t?.otro) M.abre(t.otro, { cambio: t.id }); }));
  raiz.querySelectorAll("[data-carta]").forEach((b) => b.addEventListener("click", () => {
    const id = +b.dataset.carta, ya = porMedia(id), t = [...C.recibidos(), ...C.enviados()].flatMap((x) => [x.da_media, x.pide_media]).find((m) => m.id === id);
    if (ya) abreFicha(ya.uid); else if (t) abreFicha(null, previa(t));
  }));
}

// ── Amigos (0.9.4) ───────────────────────────────────────────────────────
function listaAmigos() {
  if (!AM.leido()) return `<div class="cargando"><span></span>Leyendo tus amigos…</div>`;
  const fila = (f, botones, nota) => `<li class="am-fila"><a href="#/@${esc(f.otro.alias)}" class="bz-av">${avatar(f.otro)}</a>
    <span class="am-d"><b>${esc(f.otro.nombre)}</b><small>@${esc(f.otro.alias)} · ${nota}</small></span><span class="am-acc">${botones}</span></li>`;
  const d = (f) => `data-amistad="${esc(f.id)}" data-nombre="${esc(f.otro.nombre)}"`;
  const rec = AM.recibidas(), env = AM.enviadas(), am = AM.amigos();
  const bloque = (tit, jp, l, html) => l.length ? `<h2 class="p-tit"><span>${tit}</span><i>${jp}</i><small>${l.length}</small></h2><ul class="am-lista">${l.map(html).join("")}</ul>` : "";
  const todo = bloque("Te piden amistad", "申請", rec, (f) => fila(f, `<button class="btn primario" ${d(f)} data-que="acepta">Aceptar</button><button class="btn" ${d(f)} data-que="recibida">Rechazar</button>`, cuando(f.creado)))
    + bloque("Amigos", "友達", am, (f) => fila(f, `${M.boton({ id: f.id, alias: f.otro.alias, nombre: f.otro.nombre })}<button class="btn" ${d(f)} data-que="amigos">Quitar</button>`, `desde ${new Date(f.aceptada).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}`))
    + bloque("Has pedido", "送信", env, (f) => fila(f, `<button class="btn" ${d(f)} data-que="enviada">Cancelar</button>`, `${cuando(f.creado)} · sin responder`));
  return todo || `<div class="vacio"><div class="vacio-jp">友</div><p>Aún no tienes amigos en KIROKU.</p>
    <a class="btn" href="#/operadores">Ir a Gente ▸</a></div>`;
}

// ── Enviadas ─────────────────────────────────────────────────────────────
async function cargaEnviadas(raiz, abreFicha) {
  const caja = raiz.querySelector("#bz-env");
  if (enviadas) pintaEnviadas(raiz, caja, abreFicha);
  if (Date.now() - enviadasT < 60000) return;
  enviadasT = Date.now();
  if (!enviadas && !R.lista().length) caja.innerHTML = `<div class="cargando"><span></span>Leyendo tu buzón…</div>`;
  try { enviadas = await R.enviadas(); }
  catch (err) { enviadasT = 0; if (caja.isConnected) caja.innerHTML = `<p class="ac-error">▲ No se pudo leer lo que has mandado: ${esc(legible(err))}</p>`; return; }
  // Puede haberse repintado mientras tanto: la caja de ahora
  const ahora = raiz.querySelector("#bz-env");
  if (ahora && pestana === "recibidas" && raiz.dataset.vista === "buzon") pintaEnviadas(raiz, ahora, abreFicha);
}
function pintaEnviadas(raiz, caja, abreFicha) {
  if (!enviadas.length) {
    caja.innerHTML = R.lista().length ? "" : `<div class="vacio"><div class="vacio-jp">空</div><p>No tienes recomendaciones pendientes.</p></div>`;
    return;
  }
  caja.innerHTML = `<h2 class="p-tit"><span>Has mandado</span><small>${enviadas.length}</small></h2>` + enviadas.map((r) => {
    const p = r.receptor;
    const extra = `<p class="bz-de"><a href="#/@${esc(p?.alias || "")}" class="bz-av">${avatar(p)}</a><span>Para <b>${esc(p?.nombre || "Operador")}</b> <small>${cuando(r.creado)} · sin resolver${r.regalo ? " · con tu carta 🎁" : ""}</small></span></p>`;
    return carta(r, { extra, suya: false, pie: `<div class="fi-acc"><button class="btn" data-cancela="${esc(r.id)}">Cancelar</button></div>` });
  }).join("");
  caja.querySelectorAll("[data-cancela]").forEach((b) => b.addEventListener("click", async () => {
    const r = enviadas.find((x) => x.id === b.dataset.cancela);
    b.disabled = true;
    try {
      await R.cancela(r);
      enviadas = enviadas.filter((x) => x.id !== r.id);
      aviso(`Cancelada la recomendación a ${r.receptor?.nombre || "?"}.`);
    } catch (err) { aviso("No se pudo cancelar: " + legible(err)); }
    if (caja.isConnected) pintaEnviadas(raiz, caja, abreFicha);
  }));
  caja.querySelectorAll("[data-previa]").forEach((b) => b.addEventListener("click", () => {
    const r = enviadas.find((x) => x.id === b.dataset.previa);
    const ya = r && porMedia(r.media_id);
    if (r) abreFicha(ya ? ya.uid : null, ya ? null : previa(r.media));
  }));
}
