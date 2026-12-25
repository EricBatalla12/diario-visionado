// MENSAJES 便り (1.0, O): chat de dos en dos, solo entre amigos.
//
// Quien manda es la base de datos (kiroku_escribe y compañía): quién puede
// escribir a quién, los topes, los baneos y los bloqueos. Aquí se lleva la
// lista de conversaciones para el número del buzón y se pinta la pestaña
// «Mensajes» del Buzón.
//
// Sin tiempo real (el supabase-js propio no lo trae): las conversaciones se
// leen con el sondeo del buzón (al arrancar, al volver a la pestaña y cada 3
// min) y la conversación abierta, cada 6 s mientras está a la vista.
import { esc, aviso, pregunta, queFallo } from "./ui.js";
import * as nube from "./nube.js";
import * as amigos from "./amigos.js";
import * as C from "./cambios.js";

const SONDEO_MS = 6000;
const MAX = 1000;

let convs = null;            // null = sin leer
const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());

export const hay = () => nube.hayMensajes() && amigos.hayAmigos();
// Alguna conversación o algún amigo con quien empezarla: si no, el Buzón no enseña la pestaña
export const conAlgo = () => hay() && ((convs || []).length > 0 || amigos.amigos().length > 0);
export const cuenta = () => (convs || []).reduce((n, c) => n + (c.sin_leer || 0), 0);
export const lista = () => convs || [];

// Con quién está abierta la conversación (id) mientras se mira el Buzón
let abierta = null;
let pendiente = null;        // abrir esta al llegar al Buzón (desde un perfil)
let citado = null;           // y contestando a este intercambio
let esperado = null, esperaHecha = false;   // la dirección que se espera a leer

// ── Lectura ──────────────────────────────────────────────────────────────
let enCurso = null;
export function lee() {
  if (!hay()) return Promise.resolve();
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const antes = convs ? new Map(convs.map((c) => [c.otro?.id, c.sin_leer])) : null;
    try {
      const l = await nube.conversaciones();
      if (l === null) { convs = []; avisa(); return; }
      convs = l.filter((c) => c.otro);
    } catch { return; } finally { enCurso = null; }
    // Aviso de lo nuevo desde la última lectura (no al arrancar ni de la abierta)
    if (antes) {
      const nuevas = convs.filter((c) => c.sin_leer > (antes.get(c.otro.id) || 0) && c.otro.id !== abierta);
      if (nuevas.length === 1) aviso(`${nuevas[0].otro.nombre} te ha escrito.`, { tipo: "logro", accion: "Leer", alPulsar: () => abre(nuevas[0].otro) });
      else if (nuevas.length > 1) aviso(`Tienes mensajes nuevos de ${nuevas.length} amigos.`, { tipo: "logro", accion: "Leer", alPulsar: () => { location.hash = "#/buzon/mensajes"; } });
    }
    avisa();
  })();
  return enCurso;
}

export const abiertaCon = () => abierta;

// Abrir la conversación con `p` ({ id, alias, nombre }) desde donde sea
export function abre(p, { cambio = null } = {}) {
  citado = cambio;
  pendiente = p?.id ? p : null;
  const h = `#/buzon/mensajes/${encodeURIComponent(p.alias || "")}`;
  location.hash = h;
}

// Botón «Escribir» del perfil de un amigo ("" si no toca)
export function boton(p) {
  if (!hay() || !p?.id || !amigos.esAmigo(p.id)) return "";
  return `<button class="btn" data-escribe="${esc(p.id)}" data-alias="${esc(p.alias)}" data-nombre="${esc(p.nombre)}"><i>便</i>Escribir</button>`;
}
export function conectaBoton(raiz) {
  raiz.querySelectorAll("[data-escribe]").forEach((b) => b.addEventListener("click", (ev) => {
    ev.preventDefault();
    abre({ id: b.dataset.escribe, alias: b.dataset.alias, nombre: b.dataset.nombre });
  }));
}

// ── Pintar ───────────────────────────────────────────────────────────────
const avatar = (p) => p?.avatar_url
  ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
  : `<span>${esc((p?.nombre?.[0] || "?").toUpperCase())}</span>`;
const hora = (iso) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
function cuando(iso) {
  const d = new Date(iso), hoy = new Date();
  if (d.toDateString() === hoy.toDateString()) return hora(iso);
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (d.toDateString() === ayer.toDateString()) return "ayer";
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}) });
}
const diaDe = (iso) => new Date(iso).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
// Texto con enlaces (solo http y https), ya escapado
const conEnlaces = (t) => esc(t).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"»]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`);
const AVISO = `<p class="msj-aviso tenue">Solo entre amigos. Los mensajes no van cifrados: quien administra KIROKU podría leerlos. No mandes contraseñas ni datos privados.</p>`;
const MOTIVO = {
  amigos: "Ya no sois amigos: puedes leer lo de antes, pero no escribir.",
  baneado: "Estás baneado: mientras dure, no puedes escribir mensajes.",
  otro_baneado: "Ahora no puede recibir mensajes.",
};

// Pinta la pestaña en `caja`. Devuelve una función para pararla (el sondeo).
export function pinta(caja, { volver } = {}) {
  let parar = () => {};
  const alias = decodeURIComponent((location.hash.split("/")[3] || "").replace(/\?.*/, ""));
  const p = pendiente || (alias && [...lista().map((c) => c.otro), ...amigos.amigos().map((a) => a.otro)].find((x) => x?.alias === alias));
  pendiente = null;
  if (p?.id) parar = conversacion(caja, p, volver);
  // Con la dirección de una conversación y aún sin leer las conversaciones o los
  // amigos, se espera (al llegar, el Buzón repinta y se vuelve a buscar)
  else if (alias && !(esperado === alias && esperaHecha) && (convs === null || !amigos.leido())) {
    // Una vez por dirección: si tras leer sigue sin estar, la lista
    caja.innerHTML = `<div class="cargando"><span></span>Abriendo la conversación…</div>`;
    if (esperado !== alias) {
      esperado = alias; esperaHecha = false;
      Promise.all([amigos.lee(), lee()]).finally(() => { esperaHecha = true; avisa(); });
    }
  }
  else { abierta = null; listaConvs(caja); }
  return () => parar();
}

function listaConvs(caja) {
  if (location.hash.split("/").length > 3) history.replaceState(null, "", "#/buzon/mensajes");
  const l = lista(), conAmigos = amigos.amigos(), sin = conAmigos.filter((a) => !l.some((c) => c.otro.id === a.id));
  if (!conAmigos.length && !l.length) {
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">便</div><p>Solo entre amigos.</p><a class="btn" href="#/operadores">Gente ▸</a></div>${AVISO}`;
    return;
  }
  caja.innerHTML = `${l.length ? `<ul class="msj-convs">${l.map((c) => `<li><button class="msj-conv ${c.sin_leer ? "nuevo" : ""}" data-con="${esc(c.otro.id)}">
      <span class="bz-av">${avatar(c.otro)}</span>
      <span class="msj-cd"><b>${esc(c.otro.nombre)}</b><small>${c.ultimo.de_mi ? "Tú: " : ""}${esc(c.ultimo.texto)}</small></span>
      <span class="msj-cm"><time>${esc(cuando(c.ultimo.creado))}</time>${c.sin_leer ? `<em aria-label="${c.sin_leer} sin leer">${c.sin_leer > 99 ? "99+" : c.sin_leer}</em>` : ""}</span>
    </button></li>`).join("")}</ul>` : `<div class="vacio"><div class="vacio-jp">便</div><p>Aún no le has escrito a nadie.</p></div>`}
    ${sin.length ? `<h3 class="msj-nuevo-t">Escribir a…</h3><div class="msj-amigos">${sin.map((a) => `<button class="chip" data-con="${esc(a.id)}"><span class="bz-av">${avatar(a.otro)}</span>${esc(a.otro.nombre)}</button>`).join("")}</div>` : ""}
    ${AVISO}`;
  caja.querySelectorAll("[data-con]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.con, o = l.find((c) => c.otro.id === id)?.otro || conAmigos.find((a) => a.id === id)?.otro;
    if (o) abre(o);
  }));
}

function conversacion(caja, otro, volver) {
  abierta = otro.id;
  let datos = null, viejos = [], vivo = true, tSondeo = 0, enviando = false, cita = citado;
  citado = null;
  caja.innerHTML = `<div class="msj-chat">
    <header class="msj-cab"><button class="btn msj-atras" data-atras aria-label="Volver a las conversaciones">‹</button>
      <a class="msj-quien" href="#/@${esc(otro.alias)}"><span class="bz-av">${avatar(otro)}</span><span><b>${esc(otro.nombre)}</b><small>@${esc(otro.alias)}</small></span></a></header>
    <div class="msj-tratos" hidden></div>
    <div class="msj-hilo" role="log" aria-live="polite" aria-label="Conversación con ${esc(otro.nombre)}"><div class="cargando"><span></span>Leyendo la conversación…</div></div>
    <form class="msj-form" autocomplete="off">
      <div class="msj-cita" hidden></div>
      <textarea name="t" rows="1" maxlength="${MAX}" placeholder="Escribe a ${esc(otro.nombre)}…" aria-label="Mensaje"></textarea>
      <button class="btn primario" type="submit">Enviar</button>
      <small class="msj-quedan" hidden></small>
    </form>
    <p class="msj-motivo tenue" hidden></p>
    ${AVISO}</div>`;
  const hilo = caja.querySelector(".msj-hilo"), form = caja.querySelector(".msj-form"), ta = form.t, quedan = form.querySelector(".msj-quedan");
  caja.querySelector("[data-atras]").addEventListener("click", () => { abierta = null; history.replaceState(null, "", "#/buzon/mensajes"); volver?.(); });

  // Los intercambios que tenéis pendientes, arriba: contestar, aceptar o rechazar sin salir (Eric, 24-12)
  const cajaT = caja.querySelector(".msj-tratos"), cajaC = caja.querySelector(".msj-cita");
  function pintaTratos() {
    const l = C.conQuien(otro.id);
    cajaT.hidden = !l.length;
    cajaT.innerHTML = l.map(({ t, mio }) => { const bl = C.bloqueo(t); return `<div class="msj-trato">${C.miniCambio(t.da_media, t.pide_media, mio, t.rareza)}
      <span class="msj-trato-acc"><button class="btn" data-cita="${esc(t.id)}">Responder</button>${mio ? "" : `<button class="btn primario" data-si="${esc(t.id)}" ${bl ? `disabled title="${esc(C.textoBloqueo(bl, otro.nombre))}"` : ""}>Aceptar</button>`}<button class="btn" data-no="${esc(t.id)}">${mio ? "Retirar" : "Rechazar"}</button></span></div>`; }).join("");
    if (cita && !l.some((x) => x.t.id === cita)) cita = null;
    pintaCita();
  }
  function pintaCita() {
    const x = cita && C.conQuien(otro.id).find((y) => y.t.id === cita);
    cajaC.hidden = !x;
    cajaC.innerHTML = x ? `${C.miniCambio(x.t.da_media, x.t.pide_media, x.mio, x.t.rareza)}<button type="button" data-sin-cita aria-label="No citar el intercambio">✕</button>` : "";
  }
  cajaC.addEventListener("click", (ev) => { if (ev.target.closest("[data-sin-cita]")) { cita = null; pintaCita(); } });
  cajaT.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"), id = b && (b.dataset.cita || b.dataset.si || b.dataset.no), t = id && C.conQuien(otro.id).find((x) => x.t.id === id)?.t;
    if (!t) return;
    if (b.dataset.cita) { cita = id; pintaCita(); ta.focus(); return; }
    b.disabled = true;
    try { if (b.dataset.si) { await C.acepta(t); aviso("Intercambio hecho: ya está en tu álbum.", { tipo: "logro" }); } else await C.retira(t); }
    catch (err) { aviso(queFallo(err)); C.lee(); pintaTratos(); }
  });
  const sinTratos = C.escucha(() => { if (vivo && caja.isConnected) pintaTratos(); });
  pintaTratos();

  const abajo = () => hilo.scrollHeight - hilo.scrollTop - hilo.clientHeight < 60;
  function dibuja({ bajar = false, mantener = null } = {}) {
    if (!vivo || !caja.isConnected) return;
    const l = [...viejos, ...(datos?.mensajes || [])];
    let dia = "";
    hilo.innerHTML = (datos?.mas || viejos.mas ? `<button class="btn msj-antes" data-antes>Mensajes anteriores</button>` : "")
      + (l.length ? l.map((m) => {
        const d = diaDe(m.creado), sep = d !== dia ? `<p class="msj-dia"><span>${esc(d)}</span></p>` : "";
        dia = d;
        return `${sep}<div class="msj-m ${m.de_mi ? "mio" : "suyo"}" data-id="${esc(m.id)}">
          ${m.cambio ? `<div class="msj-cambio">${C.miniCambio(m.cambio.da, m.cambio.pide, m.cambio_mio, m.cambio.rareza)}</div>` : ""}<p class="msj-t">${conEnlaces(m.texto)}</p>
          <span class="msj-pie"><time datetime="${esc(m.creado)}">${esc(hora(m.creado))}</time>${m.de_mi && m.leido ? `<i title="Leído">✓✓</i>` : ""}
            ${m.de_mi ? `<button class="msj-acc" data-borra="${esc(m.id)}" aria-label="Borrar el mensaje">Borrar</button>` : `<button class="msj-acc" data-reporta="${esc(m.id)}" aria-label="Reportar el mensaje al admin">⚑</button>`}</span></div>`;
      }).join("") : `<p class="msj-vacio tenue">Aún no os habéis escrito. Saluda.</p>`);
    if (mantener != null) hilo.scrollTop = hilo.scrollHeight - mantener;
    else if (bajar) hilo.scrollTop = hilo.scrollHeight;
    const mot = datos && !datos.puedes ? (MOTIVO[datos.motivo] || "Ahora no puedes escribir aquí.") : "";
    form.hidden = Boolean(mot);
    const pm = caja.querySelector(".msj-motivo");
    pm.hidden = !mot; pm.textContent = mot;
    hilo.querySelector("[data-antes]")?.addEventListener("click", anteriores);
    hilo.querySelectorAll("[data-borra]").forEach((b) => b.addEventListener("click", () => borra(b.dataset.borra)));
    hilo.querySelectorAll("[data-reporta]").forEach((b) => b.addEventListener("click", () => reporta(b.dataset.reporta)));
  }

  async function carga({ bajar = false } = {}) {
    try {
      const d = await nube.mensajes(otro.id);
      if (!vivo) return;
      if (d === null) { hilo.innerHTML = `<p class="tenue">Los mensajes aún no están disponibles.</p>`; form.hidden = true; return; }
      const nuevos = !datos || JSON.stringify(d.mensajes.map((m) => [m.id, m.leido])) !== JSON.stringify(datos.mensajes.map((m) => [m.id, m.leido])) || d.puedes !== datos.puedes;
      const bajo = !datos || abajo() || bajar;
      datos = d;
      if (nuevos) dibuja({ bajar: bajo });
      // Ya leído: que baje el número del buzón
      const c = convs?.find((x) => x.otro.id === otro.id);
      if (c && c.sin_leer) { c.sin_leer = 0; avisa(); }
    } catch (err) {
      if (!datos && vivo) hilo.innerHTML = `<p class="tenue">${esc(queFallo(err))}</p>`;
    }
  }
  async function anteriores() {
    const l = [...viejos, ...(datos?.mensajes || [])];
    if (!l.length) return;
    const desde = hilo.scrollHeight - hilo.scrollTop;
    try {
      const d = await nube.mensajes(otro.id, l[0].creado);
      if (!vivo || !d) return;
      const mas = d.mas;
      viejos = [...d.mensajes, ...viejos];
      viejos.mas = mas;
      if (datos) datos.mas = false;
      dibuja({ mantener: desde });
    } catch (err) { aviso(queFallo(err)); }
  }
  async function borra(id) {
    if (!await pregunta("¿Borrar el mensaje?", { texto: "Desaparece también para tu amigo.", si: "Borrar", peligro: true })) return;
    try {
      await nube.borraMensaje(id);
      viejos = Object.assign(viejos.filter((m) => m.id !== id), { mas: viejos.mas });
      if (datos) datos.mensajes = datos.mensajes.filter((m) => m.id !== id);
      dibuja();
      lee();
    } catch (err) { aviso(queFallo(err)); }
  }
  async function reporta(id) {
    if (!await pregunta("¿Reportar este mensaje al admin?", { si: "Reportar", texto: `Lo verá el admin (solo este mensaje, no la conversación) y decidirá si lo borra o avisa a ${otro.nombre}. No se le dice quién lo ha reportado.\nSi no quieres saber nada de esta persona, también puedes bloquearla desde su perfil.` })) return;
    try {
      const r = await nube.reportaMensaje(id);
      aviso(r === "ya" ? "Ya lo habías reportado." : "Reportado. Gracias: el admin lo mirará.");
    } catch (err) { aviso(queFallo(err)); }
  }

  // Escribir: Intro manda, Mayús+Intro salta de línea
  const ajusta = () => {
    ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
    const n = ta.value.length;
    quedan.hidden = n < MAX - 150; quedan.textContent = `${MAX - n}`;
  };
  ta.addEventListener("input", ajusta);
  ta.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && !matchMedia("(pointer: coarse)").matches) { ev.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = ta.value.trim();
    if (!t || enviando) return;
    enviando = true;
    form.querySelector("[type=submit]").disabled = true;
    try {
      const m = await nube.escribe(otro.id, t, cita);
      cita = null; pintaCita();
      if (m && datos) datos.mensajes = [...datos.mensajes, m].slice(-200);
      ta.value = ""; ajusta();
      dibuja({ bajar: true });
      lee();
    } catch (err) { aviso(queFallo(err)); }
    enviando = false;
    form.querySelector("[type=submit]").disabled = false;
    ta.focus();
  });

  const sondeo = () => {
    if (!caja.isConnected) { para(); return; }
    if (document.visibilityState === "visible" && vivo) carga();
  };
  const para = () => { vivo = false; sinTratos(); if (abierta === otro.id) abierta = null; clearInterval(tSondeo); document.removeEventListener("visibilitychange", sondeo); };
  tSondeo = setInterval(sondeo, SONDEO_MS);
  document.addEventListener("visibilitychange", sondeo);
  carga({ bajar: true });
  // Que se vea entera: la cabecera del Buzón empuja la conversación hacia abajo
  requestAnimationFrame(() => { if (caja.isConnected) caja.querySelector(".msj-chat")?.scrollIntoView({ block: "nearest" }); });
  if (!matchMedia("(pointer: coarse)").matches) ta.focus({ preventScroll: true });
  return para;
}
