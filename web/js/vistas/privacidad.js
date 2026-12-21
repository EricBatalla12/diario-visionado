// Panel de privacidad (solo en tu propio perfil): público o privado y, si es
// privado, la lista de operadores que pueden ver tu archivo.
// La lista se guarda aunque vuelvas a público: si después pasas a privado, esas
// personas siguen teniendo acceso.
import { esc, aviso } from "../ui.js";
import { yoMismo, ponPrivado } from "../almacen.js";
import { misPermisos, concede, retira, sb, hay094, hayFotos, fotosVe, ponFotosVe } from "../nube.js";
import { ponPerfil } from "../almacen.js";
import * as amigos from "../amigos.js";

let permitidos = null;   // [{ id, alias, nombre, avatar_url }] — se carga una vez y se mantiene aquí
let operadores = null;   // todos los perfiles, para el desplegable de añadir
let cargadoEn = 0;
let ocupado = false;

async function carga(forzar = false) {
  if (!forzar && permitidos && Date.now() - cargadoEn < 60000) return;
  const yo = yoMismo();
  const [p, { data, error }] = await Promise.all([
    misPermisos(yo.id),
    sb.from("perfiles").select("id, alias, nombre, avatar_url").neq("id", yo.id).order("nombre"),
  ]);
  if (error) throw error;
  permitidos = p; operadores = data; cargadoEn = Date.now();
}

const avatar = (p) => p.avatar_url
  ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
  : `<span>${esc((p.nombre[0] || "?").toUpperCase())}</span>`;

// Pinta el panel dentro de `caja` (un <section> que pone perfil.js)
export async function panel(caja) {
  if (!caja) return;
  if (hay094()) return panel094(caja);
  const yo = yoMismo();
  if (!permitidos) caja.innerHTML = cabecera(yo) + `<div class="cargando"><span></span>Leyendo tu lista…</div>`;
  else pinta(caja);
  try { await carga(); } catch (err) {
    if (caja.isConnected) caja.innerHTML = cabecera(yo) + `<p class="ac-error">▲ No se pudo leer la privacidad: ${esc(err.message)}</p>`;
    return;
  }
  if (caja.isConnected) pinta(caja);
}

function cabecera(yo) {
  return `<h2 class="p-tit"><span>Privacidad</span><i>公開設定</i><small>${yo.privado ? "archivo privado" : "archivo público"}</small></h2>
  <div class="priv-modo" role="radiogroup" aria-label="Quién ve tu archivo">
    <button role="radio" aria-checked="${!yo.privado}" class="${yo.privado ? "" : "on"}" data-privado="0">
      <i>公開</i><b>Público</b><small>Cualquier operador con sesión ve tu archivo</small></button>
    <button role="radio" aria-checked="${yo.privado}" class="${yo.privado ? "on" : ""}" data-privado="1">
      <i>非公開</i><b>Privado</b><small>Solo tú y los operadores de tu lista</small></button>
  </div>`;
}

function pinta(caja) {
  const yo = yoMismo();
  const ids = new Set(permitidos.map((p) => p.id));
  const libres = operadores.filter((o) => !ids.has(o.id));
  caja.innerHTML = cabecera(yo) + (yo.privado ? `
    <div class="priv-lista">
      <h3>Pueden ver tu archivo <em>${permitidos.length}</em></h3>
      ${permitidos.length ? `<ul>${permitidos.map((p) => `<li>
          <a href="#/@${esc(p.alias)}" class="priv-av">${avatar(p)}</a>
          <span><b>${esc(p.nombre)}</b><small>@${esc(p.alias)}</small></span>
          <button class="btn" data-quita="${esc(p.id)}" aria-label="Quitar a ${esc(p.nombre)}">Quitar</button></li>`).join("")}</ul>`
        : `<p class="tenue">Nadie más. Ahora mismo tu archivo solo lo ves tú.</p>`}
      ${libres.length ? `<form class="priv-anade">
          <label class="sel"><span>Añadir operador</span><select name="op">
            ${libres.map((o) => `<option value="${esc(o.id)}">${esc(o.nombre)} · @${esc(o.alias)}</option>`).join("")}
          </select></label>
          <button class="btn primario" type="submit">＋ Dar acceso</button>
        </form>` : `<p class="tenue">${operadores.length ? "Ya has añadido a todos los operadores." : "Todavía no hay más operadores. Pásales el enlace desde Operadores."}</p>`}
    </div>`
    : `<p class="priv-nota">Ahora tu archivo lo ve cualquier operador con sesión.${permitidos.length
        ? ` Tu lista de ${permitidos.length} operador${permitidos.length === 1 ? "" : "es"} se conserva para cuando vuelvas a privado.` : ""}</p>`);

  caja.querySelectorAll("[data-privado]").forEach((b) => b.addEventListener("click", async () => {
    const privado = b.dataset.privado === "1";
    if (ocupado || privado === Boolean(yo.privado)) return;
    ocupado = true;
    try {
      await ponPrivado(privado);
      aviso(privado ? "Archivo privado: solo lo ven tú y tu lista." : "Archivo público: lo ve cualquier operador con sesión.");
    } catch (err) { aviso("No se pudo cambiar: " + err.message); }
    ocupado = false;
    panel(caja);
  }));
  caja.querySelectorAll("[data-quita]").forEach((b) => b.addEventListener("click", async () => {
    if (ocupado) return;
    ocupado = true; b.disabled = true;
    const p = permitidos.find((x) => x.id === b.dataset.quita);
    try {
      await retira(yo.id, p.id);
      permitidos = permitidos.filter((x) => x.id !== p.id);
      aviso(`${p.nombre} ya no puede ver tu archivo.`);
    } catch (err) { aviso("No se pudo quitar: " + err.message); }
    ocupado = false;
    pinta(caja);
  }));
  caja.querySelector(".priv-anade")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (ocupado) return;
    const id = ev.target.op.value;
    const p = operadores.find((o) => o.id === id);
    if (!p) return;
    ocupado = true;
    try {
      await concede(yo.id, id);
      permitidos = [...permitidos, p];
      aviso(`${p.nombre} ya puede ver tu archivo.`);
    } catch (err) { aviso("No se pudo añadir: " + err.message); }
    ocupado = false;
    pinta(caja);
  });
}

// ── 0.9.4: todos / amigos / solo yo (B10) ────────────────────────────────
// Cuatro ajustes en lugar de la lista de privacidad y la de «pueden
// recomendarme». Lo de antes se convirtió en solicitudes de amistad.
const NIVELES = [["todos", "全員", "Todos"], ["amigos", "友達", "Amigos"], ["nadie", "自分", "Solo yo"]];
const AJUSTES = [
  { col: "ve_archivo", jp: "蔵", nombre: "Tu archivo", desc: "Lo que ves y lees, con tus notas, tu Gacha y tus listas.", aviso: { todos: "Tu archivo lo ve cualquiera con sesión.", amigos: "Tu archivo lo ven solo tus amigos.", nadie: "Tu archivo ya solo lo ves tú." } },
  { col: "ve_comentarios", jp: "筆", nombre: "Tus comentarios", desc: "Nunca los ve quien no puede ver tu archivo.", aviso: { todos: "Tus comentarios los ve quien ve tu archivo.", amigos: "Tus comentarios los ven solo tus amigos.", nadie: "Tus comentarios ya solo los ves tú." } },
  { col: "recibe_recos", jp: "推", nombre: "Quién te recomienda", desc: "Recomendaciones, cartas regaladas e intercambios.", nombres: { todos: "Cualquiera", nadie: "Nadie" }, aviso: { todos: "Cualquiera puede recomendarte.", amigos: "Solo te recomiendan tus amigos.", nadie: "Ya no recibes recomendaciones." } },
  { col: "fotos_ve", jp: "写", nombre: "Tus fotos", desc: "Las fotos de eventos de tu escaparate.", aviso: { todos: "Tus fotos las ve cualquiera con sesión.", amigos: "Tus fotos las ven solo tus amigos.", nadie: "Tus fotos ya solo las ves tú." } },
];
let fotos = null;   // fotos_ve no viene con el perfil: se lee aparte
const valor = (col) => {
  const yo = yoMismo();
  if (col === "fotos_ve") return fotos === "archivo" ? yo.ve_archivo : fotos;
  if (col === "recibe_recos") return yo.recibe_recos === "lista" ? "amigos" : yo.recibe_recos || "todos";
  return yo[col] || "todos";
};
async function panel094(caja) {
  pinta094(caja);
  if (fotos === null && hayFotos()) { try { fotos = await fotosVe(yoMismo().id); } catch {} if (caja.isConnected) pinta094(caja); }
}
function pinta094(caja) {
  const yo = yoMismo(), n = amigos.amigos().length, r = amigos.cuenta(), max = yo.recos_max || 3;
  const filas = AJUSTES.filter((a) => a.col !== "fotos_ve" || (hayFotos() && fotos !== null));
  caja.innerHTML = `<h2 class="p-tit"><span>Privacidad</span><i>公開設定</i><small>${n} amigo${n === 1 ? "" : "s"}</small></h2>
    <p class="priv-nota">Cada cosa, para <b>todos</b> (cualquiera con sesión), solo para tus <b>amigos</b> o <b>solo para ti</b>. Los amigos se piden desde el perfil de cada uno y hay que aceptarlos.
      <a href="#/buzon/amigos">${r ? `Tienes ${r} solicitud${r === 1 ? "" : "es"} esperando ▸` : "Tus amigos, en el Buzón ▸"}</a></p>
    <div class="pv-ajustes">${filas.map((a) => { const v = valor(a.col);
      return `<div class="pv-fila"><div class="pv-que"><i aria-hidden="true">${a.jp}</i><b>${a.nombre}</b><small>${a.desc}</small></div>
        <div class="pv-niveles" role="radiogroup" aria-label="${esc(a.nombre)}">${NIVELES.map(([k, jp, t]) =>
          `<button role="radio" aria-checked="${v === k}" class="${v === k ? "on" : ""}" data-col="${a.col}" data-v="${k}"><i aria-hidden="true">${jp}</i>${esc(a.nombres?.[k] || t)}</button>`).join("")}</div></div>`; }).join("")}</div>
    ${valor("recibe_recos") !== "nadie" ? `<label class="sel rc-max"><span>Recomendaciones pendientes como máximo de cada operador</span>
      <select data-max>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}" ${max === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label>` : ""}
    ${valor("ve_comentarios") === "todos" && valor("ve_archivo") !== "todos" ? `<p class="priv-nota pv-nota">Tus comentarios siguen a tu archivo: ahora los ven ${valor("ve_archivo") === "amigos" ? "solo tus amigos" : "solo tú"}.</p>` : ""}
    <div data-bloqueados></div>`;
  // 1.0 (H): la lista de bloqueados, aparte (sin la migración no sale)
  import("../bloqueos.js").then((b) => b.panel(caja.querySelector("[data-bloqueados]"))).catch(() => {});
  caja.querySelectorAll("[data-col]").forEach((b) => b.addEventListener("click", async () => {
    const col = b.dataset.col, v = b.dataset.v;
    if (ocupado || valor(col) === v) return;
    ocupado = true;
    try {
      if (col === "fotos_ve") { await ponFotosVe(yoMismo().id, v); fotos = v; }
      else await ponPerfil({ [col]: v });
      aviso(AJUSTES.find((a) => a.col === col).aviso[v]);
    } catch (err) { aviso("No se pudo cambiar: " + err.message); }
    ocupado = false;
    if (caja.isConnected) pinta094(caja);
  }));
  caja.querySelector("[data-max]")?.addEventListener("change", async (ev) => {
    try { await ponPerfil({ recos_max: +ev.target.value }); aviso(`Como mucho ${ev.target.value} pendientes de cada operador.`); }
    catch (err) { aviso("No se pudo cambiar: " + err.message); }
  });
}
