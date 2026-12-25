// ADMIN 管理 — solo la ve el admin; a cualquier otro la base de datos no le da
// nada (kiroku_reportes y kiroku_admin_datos fallan con kiroku_admin) y aquí se
// dice tal cual. Tres pestañas (#/admin, #/admin/usuarios, #/admin/uso):
//
//  · Reportes (0.9.4, D3): los comentarios reportados como spoiler y quién está
//    baneado. Con cada comentario: descartar (no era spoiler), ocultar, ocultar
//    y avisar, u ocultar y banear (7 días, 30 días o para siempre). Al dueño le
//    llega un aviso que ve al entrar.
//  · Usuarios (0.9.5): cada cuenta con su actividad, cifras y uso de AniList.
//    Desde la 0.9.8, con el botón para habilitar o quitar la zona +18 a cada
//    uno (kiroku_funcion; sin la migración de la zona, no sale). Desde el
//    13-12, a quien tiene la Eclipse, el campo para ponerle su edit (un enlace
//    de TikTok o de YouTube; edit.js), y un filtro para ver solo a esos.
//  · Uso de AniList (0.9.5): peticiones, fallos y caché por día (las manda
//    cada navegador: uso.js), cuántos entran cada día y cifras generales.
import { esc, aviso, legible, queFallo } from "../ui.js";
import { reportes, modera, desbanea, datosAdmin, opinionesRanking, reportesMensajes, moderaMensaje, pozoEstado, fallosWeb, quitaFallos } from "../nube.js";
import * as social from "../social.js";
import * as Z from "../zona.js";
import * as E from "../edit.js";
import { yoMismo } from "../almacen.js";
import { estilos } from "../estilos.js";

await estilos();

let datos = null, ocupado = false, pestana = "reportes", ultimoParam = null;
let general = null, dias = 14, orden = "visto", filtro = "", funcs = null, eds = null, soloEcl = false;
const PESTANAS = { reportes: "Reportes", usuarios: "Usuarios", uso: "Uso de AniList", errores: "Errores", opiniones: "Opiniones" };

const cuando = (iso) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const avatar = (p) => p?.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : `<span>${esc((p?.nombre?.[0] || "?").toUpperCase())}</span>`;
const hasta = (h) => h === "infinity" ? "para siempre" : `hasta el ${new Date(h).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}`;
const num = (n) => (+n || 0).toLocaleString("es-ES");
const hace = (t) => {
  if (!t) return "nunca";
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return `hace ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  if (s < 86400 * 60) return `hace ${Math.round(s / 86400)} d`;
  return new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
};

export function pinta(raiz, { param } = {}) {
  // #/admin (el menú, con los reportes sin mirar) es Reportes
  if (param !== ultimoParam) pestana = PESTANAS[param] ? param : "reportes";
  ultimoParam = param;
  raiz.innerHTML = cabecera() + `<section class="adm" id="adm"><div class="cargando"><span></span>${pestana === "reportes" ? "Leyendo los reportes…" : "Leyendo los datos…"}</div></section>`;
  raiz.querySelectorAll("[data-adm-p]").forEach((b) => b.addEventListener("click", () => {
    pestana = b.dataset.admP;
    history.replaceState(null, "", `#/admin${pestana === "reportes" ? "" : `/${pestana}`}`);
    ultimoParam = pestana === "reportes" ? null : pestana;
    pinta(raiz, { param: ultimoParam });
  }));
  if (pestana === "reportes") carga(raiz); else if (pestana === "opiniones") opiniones(raiz); else if (pestana === "errores") errores(raiz); else cargaGeneral(raiz);
}

function cabecera() {
  const sub = {
    reportes: "Comentarios reportados como spoiler. Ocultar quita el comentario a todos menos a su dueño (si lo reescribe, vuelve a verse). Banear, además, le deja sin parte social mientras dure.",
    usuarios: "Cada cuenta con su actividad. «Visto» es la última vez que su navegador mandó datos de uso (como mucho cada 5 minutos con la pestaña abierta).",
    uso: "Peticiones a AniList que salen de los navegadores (las manda cada uno; solo números). Sirve para saber si hace falta la caché compartida.",
    errores: "Lo que se ha roto en el navegador de alguien. Agrupado y sin decir de quién. Se borra solo a los 30 días sin repetirse.",
    opiniones: "Lo que cada uno escribió del ranking de la semana al leer el aviso de honestidad (0.9.9). Es opcional: cuántos lo han leído y quién opinó.",
  }[pestana];
  return `<header class="vista-cab"><h1 class="vista-tit"><span>Admin</span><i>管理</i></h1>
    <details class="pv-mas adm-que"><summary>¿Qué es esto?</summary><p>${sub}</p></details>
    <div class="chips" role="tablist">${Object.entries(PESTANAS).map(([k, t]) => `<button class="chip ${pestana === k ? "on" : ""}" data-adm-p="${k}" role="tab" aria-selected="${pestana === k}">${t}${k === "errores" && social.fallosNuevos() ? ` <small>${social.fallosNuevos()}</small>` : k === "reportes" && social.reportesSinMirar() ? ` <small>${social.reportesSinMirar()}</small>` : ""}</button>`).join("")}</div></header>`;
}

// ── Reportes ─────────────────────────────────────────────────────────────
async function carga(raiz) {
  const caja = raiz.querySelector("#adm");
  try {
    const [d, m] = await Promise.all([reportes(), reportesMensajes().catch(() => null)]);
    datos = { ...d, mensajes: m || [] };
  }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(queFallo(err))}</p></div>`; return; }
  social.ponAbiertos(datos.reportes.length + datos.mensajes.length);
  if (caja?.isConnected && pestana === "reportes") dibuja(caja, raiz);
}

function dibuja(caja, raiz) {
  const { reportes: l, baneados, mensajes: lm } = datos;
  caja.innerHTML = (l.length || lm.length ? l.map((r) => `<article class="adm-rep panel" data-entrada="${esc(r.entrada)}">
      <p class="bz-de"><a href="#/@${esc(r.autor.alias)}" class="bz-av">${avatar(r.autor)}</a><span><b>${esc(r.autor.nombre)}</b> <small>@${esc(r.autor.alias)}${social.baneado(r.autor) ? ` · baneado ${esc(hasta(r.autor.baneado_hasta))}` : ""}</small></span>
        <em class="adm-n" title="${esc(r.quienes.map((q) => q.nombre).join(", "))}">⚑ ${r.n} reporte${r.n === 1 ? "" : "s"}</em></p>
      <h3>${esc(r.titulo || "Sin título")}</h3>
      <blockquote class="adm-texto">${esc(r.texto)}</blockquote>
      ${r.actual == null ? `<p class="tenue">Ya no existe: lo ha borrado su dueño.</p>` : r.actual !== r.texto ? `<p class="tenue">Ahora dice: «${esc(r.actual || "(vacío)")}»</p>` : ""}
      ${r.oculto ? `<p class="tenue">Ya está oculto.</p>` : ""}
      <p class="adm-quien">Lo reportan: ${r.quienes.map((q) => `@${esc(q.alias)}`).join(", ")} · ${esc(cuando(r.primero))}</p>
      <div class="fi-acc adm-acc">
        <button class="btn" data-acc="descarta">No es spoiler</button>
        <button class="btn" data-acc="oculta">Ocultar</button>
        <button class="btn" data-acc="avisa">Ocultar y avisar</button>
        <span class="adm-ban"><button class="btn peligro" data-acc="banea">Ocultar y banear</button>
          <select data-dias aria-label="Cuánto tiempo"><option value="7">7 días</option><option value="30">30 días</option><option value="0">para siempre</option></select></span>
      </div>
    </article>`).join("")
    + (lm.length ? `<h2 class="p-tit"><span>Mensajes reportados</span><i>便</i><small>${lm.length}</small></h2>` + lm.map((r) => `<article class="adm-rep panel" data-msj="${esc(r.id)}">
      <p class="bz-de"><a href="#/@${esc(r.autor.alias)}" class="bz-av">${avatar(r.autor)}</a><span><b>${esc(r.autor.nombre)}</b> <small>@${esc(r.autor.alias)}${social.baneado(r.autor) ? ` · baneado ${esc(hasta(r.autor.baneado_hasta))}` : ""}</small></span>
        <em class="adm-n">⚑ mensaje privado</em></p>
      <blockquote class="adm-texto">${esc(r.texto)}</blockquote>
      ${r.existe ? "" : `<p class="tenue">Ya no existe: lo ha borrado quien lo escribió.</p>`}
      <p class="adm-quien">Lo reporta quien lo recibió: @${esc(r.reporta.alias)} · ${esc(cuando(r.creado))}. Solo ves este mensaje, no la conversación.</p>
      <div class="fi-acc adm-acc">
        <button class="btn" data-acc-m="descarta">No pasa nada</button>
        <button class="btn" data-acc-m="borra">Borrarlo</button>
        <button class="btn" data-acc-m="avisa">Borrar y avisar</button>
        <span class="adm-ban"><button class="btn peligro" data-acc-m="banea">Borrar y banear</button>
          <select data-dias aria-label="Cuánto tiempo"><option value="7">7 días</option><option value="30">30 días</option><option value="0">para siempre</option></select></span>
      </div>
    </article>`).join("") : "")
    : `<div class="vacio"><div class="vacio-jp">静</div><p>No hay comentarios ni mensajes reportados.</p></div>`)
    + (baneados.length ? `<h2 class="p-tit"><span>Baneados</span><i>禁止</i><small>${baneados.length}</small></h2><ul class="am-lista">${baneados.map((p) => `<li class="am-fila"><a href="#/@${esc(p.alias)}" class="bz-av">${avatar(p)}</a>
        <span class="am-d"><b>${esc(p.nombre)}</b><small>@${esc(p.alias)} · ${esc(hasta(p.hasta))}</small></span><span class="am-acc"><button class="btn" data-desbanea="${esc(p.id)}" data-nombre="${esc(p.nombre)}">Quitar baneo</button></span></li>`).join("")}</ul>` : "");

  caja.querySelectorAll("[data-acc]").forEach((b) => b.addEventListener("click", async () => {
    if (ocupado) return;
    const art = b.closest("[data-entrada]"), entrada = art.dataset.entrada, acc = b.dataset.acc;
    const r = datos.reportes.find((x) => x.entrada === entrada);
    let texto = null, dias = null;
    if (acc === "avisa" || acc === "banea") {
      texto = prompt(acc === "avisa" ? "Mensaje del aviso (lo verá al entrar):" : "Motivo del baneo (lo verá al entrar):", "Spoiler en el comentario. Cuenta qué te pareció sin destripar lo que pasa.");
      if (texto === null) return;
      if (acc === "banea") {
        dias = +art.querySelector("[data-dias]").value;
        if (!confirm(`¿Banear a ${r.autor.nombre} ${dias ? `${dias} días` : "para siempre"}?`)) return;
      }
    }
    ocupado = true;
    art.querySelectorAll("button, select").forEach((x) => (x.disabled = true));
    try {
      await modera(entrada, acc, texto, dias);
      aviso({ descarta: "Reporte descartado.", oculta: "Comentario ocultado.", avisa: "Comentario ocultado y aviso enviado.", banea: `${r.autor.nombre}, baneado.` }[acc]);
    } catch (err) { aviso(queFallo(err)); }
    ocupado = false;
    carga(raiz);
  }));
  caja.querySelectorAll("[data-acc-m]").forEach((b) => b.addEventListener("click", async () => {
    if (ocupado) return;
    const art = b.closest("[data-msj]"), id = art.dataset.msj, acc = b.dataset.accM;
    const r = datos.mensajes.find((x) => x.id === id);
    let texto = null, dias = null;
    if (acc === "avisa" || acc === "banea") {
      texto = prompt(acc === "avisa" ? "Mensaje del aviso (lo verá al entrar):" : "Motivo del baneo (lo verá al entrar):", "Un mensaje que mandaste no respeta las normas.");
      if (texto === null) return;
      if (acc === "banea") {
        dias = +art.querySelector("[data-dias]").value;
        if (!confirm(`¿Banear a ${r.autor.nombre} ${dias ? `${dias} días` : "para siempre"}?`)) return;
      }
    }
    ocupado = true;
    art.querySelectorAll("button, select").forEach((x) => (x.disabled = true));
    try {
      await moderaMensaje(id, acc, texto, dias);
      aviso({ descarta: "Reporte descartado.", borra: "Mensaje borrado.", avisa: "Mensaje borrado y aviso enviado.", banea: `${r.autor.nombre}, baneado.` }[acc]);
    } catch (err) { aviso(queFallo(err)); }
    ocupado = false;
    carga(raiz);
  }));
  caja.querySelectorAll("[data-desbanea]").forEach((b) => b.addEventListener("click", async () => {
    if (ocupado || !confirm(`¿Quitar el baneo a ${b.dataset.nombre}?`)) return;
    ocupado = true;
    try { await desbanea(b.dataset.desbanea); aviso("Baneo quitado."); } catch (err) { aviso(queFallo(err)); }
    ocupado = false;
    carga(raiz);
  }));
}

// ── Opiniones del ranking (0.9.9) ────────────────────────────────────────
// Errores de la web (1.0.3; los manda fallos.js)
async function errores(raiz) {
  const caja = raiz.querySelector("#adm");
  let l;
  try { l = await fallosWeb(); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(queFallo(err))}</p></div>`; return; }
  if (!caja?.isConnected || pestana !== "errores") return;
  if (l === null) { caja.innerHTML = `<div class="vacio"><div class="vacio-jp">障</div><p>Falta ejecutar la migración 2027-01-06-historial-errores-imagen.sql.</p></div>`; return; }
  const visto = +localStorage.getItem("kiroku:fallos-vistos") || 0;
  social.fallosMirados(l);
  const marca = raiz.querySelector('[data-adm-p="errores"] small'); if (marca) marca.remove();
  const quita = async (h) => { try { await quitaFallos(h); errores(raiz); } catch (err) { aviso("No se pudo quitar: " + legible(err)); } };
  caja.innerHTML = l.length ? `<div class="err-cab"><p class="adm-cuenta">${l.length} ${l.length === 1 ? "error" : "errores"}</p><button class="btn" data-err-todos>Quitar todos</button></div>
    <ul class="err-lista">${l.map((f) => `<li class="panel"><div><code>${esc(f.mensaje)}</code>
      <small>${esc([f.donde, f.vista && `en ${f.vista}`, f.version && `v${f.version}`, f.navegador].filter(Boolean).join(" · "))}</small>
      <small>${num(f.veces)} ${+f.veces === 1 ? "vez" : "veces"} · ${esc(cuando(f.ultimo))}${Date.parse(f.primero) > visto ? ` · <b>nuevo</b>` : ""}</small></div>
      <button class="btn" data-err="${esc(f.huella)}" aria-label="Quitar este error">✕</button></li>`).join("")}</ul>`
    : `<div class="vacio"><div class="vacio-jp">無事</div><p>Ningún error.</p></div>`;
  caja.querySelectorAll("[data-err]").forEach((b) => b.addEventListener("click", () => quita(b.dataset.err)));
  caja.querySelector("[data-err-todos]")?.addEventListener("click", () => quita(null));
}

async function opiniones(raiz) {
  const caja = raiz.querySelector("#adm");
  let l;
  try { l = await opinionesRanking(); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(queFallo(err))}</p></div>`; return; }
  if (!caja?.isConnected || pestana !== "opiniones") return;
  if (l === null) { caja.innerHTML = `<div class="vacio"><div class="vacio-jp">誠</div><p>Falta ejecutar la migración 2026-12-15-ranking-mes.sql.</p></div>`; return; }
  const con = l.filter((x) => x.opinion.trim());
  caja.innerHTML = `<p class="adm-cuenta">${l.length} ${l.length === 1 ? "cuenta ha leído" : "cuentas han leído"} el aviso · ${con.length} con opinión</p>
    ${con.length ? `<ul class="adm-op">${con.map((x) => `<li class="panel">
      <a href="#/@${esc(x.perfil?.alias || "")}" class="bz-av">${avatar(x.perfil)}</a>
      <div><b>${esc(x.perfil?.nombre || "Cuenta borrada")}</b> <small>@${esc(x.perfil?.alias || "?")} · ${esc(cuando(x.leido))}</small>
        <blockquote>${esc(x.opinion)}</blockquote></div></li>`).join("")}</ul>` : `<div class="vacio"><div class="vacio-jp">誠</div><p>Aún nadie ha dejado su opinión.</p></div>`}`;
}

// ── Usuarios y uso (0.9.5) ───────────────────────────────────────────────
async function cargaGeneral(raiz) {
  const caja = raiz.querySelector("#adm"), p = pestana;
  try { [general, funcs, eds] = await Promise.all([datosAdmin(dias), p === "usuarios" ? Z.funcionesDeTodos().catch(() => null) : funcs, p === "usuarios" ? E.paraAdmin().catch(() => null) : eds]); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(queFallo(err))}</p></div>`; return; }
  if (!caja?.isConnected || pestana !== p) return;
  if (p === "usuarios") usuarios(caja, raiz); else uso(caja, raiz);
}

const selDias = () => `<label class="sel adm-dias"><span>Periodo</span><select data-adm-dias>${[7, 14, 30, 90].map((d) => `<option value="${d}" ${d === dias ? "selected" : ""}>Últimos ${d} días</option>`).join("")}</select></label>`;
const conectaDias = (caja, raiz) => caja.querySelector("[data-adm-dias]")?.addEventListener("change", (ev) => { dias = +ev.target.value; pinta(raiz, { param: ultimoParam }); });

// Cada usuario: cuándo se le vio, cuánto usa KIROKU y AniList
const ORDENES = {
  visto: ["Última vez", (a, b) => (b.t || 0) - (a.t || 0)],
  alta: ["Alta", (a, b) => Date.parse(b.creado) - Date.parse(a.creado)],
  anilist: ["Peticiones a AniList", (a, b) => b.anilist - a.anilist],
  entradas: ["Entradas", (a, b) => b.entradas - a.entradas],
  activo: ["Días activo", (a, b) => b.dias_activo - a.dias_activo],
};
function usuarios(caja, raiz) {
  const l = general.usuarios.map((u) => ({ ...u, t: Math.max(Date.parse(u.visto) || 0, Date.parse(u.editado) || 0) || null }));
  const f = filtro.trim().toLowerCase().replace(/^@/, "");
  const conEcl = (u) => eds && (eds.eclipses.has(u.id) || eds.edits.has(u.id)), nEcl = l.filter(conEcl).length;
  if (!nEcl) soloEcl = false;
  const vis = l.filter((u) => (!f || u.alias.includes(f) || u.nombre.toLowerCase().includes(f)) && (!soloEcl || conEcl(u))).sort(ORDENES[orden][1]);
  const pct = (a, b) => b ? `${Math.round((a / b) * 100)} %` : "—";
  caja.innerHTML = `<div class="adm-barra">
      <label class="campo-busca"><span>⌕</span><input type="search" data-adm-busca placeholder="@alias o nombre" value="${esc(filtro)}" autocomplete="off" aria-label="Buscar usuario"></label>
      <label class="sel"><span>Orden</span><select data-adm-orden>${Object.entries(ORDENES).map(([k, [t]]) => `<option value="${k}" ${k === orden ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${selDias()}${nEcl ? `<button class="chip ${soloEcl ? "activo" : ""}" data-adm-ecl aria-pressed="${soloEcl}">蝕 Con Eclipse · ${nEcl}</button>` : ""}</div>
    <p class="adm-cuenta">${vis.length === l.length ? `${l.length} usuarios` : `${vis.length} de ${l.length} usuarios`} · AniList y días activo de los últimos ${general.dias} días</p>
    <ul class="adm-us">${vis.map((u) => `<li class="adm-u panel ${social.baneado(u) ? "baneado" : ""}">
      <a href="#/@${esc(u.alias)}" class="bz-av">${avatar(u)}</a>
      <div class="adm-u-d"><b>${esc(u.nombre)}${u.admin ? ` <small class="adm-et">ADMIN</small>` : ""}${social.baneado(u) ? ` <small class="adm-et rojo">BANEADO</small>` : ""}${u.ve_archivo === "nadie" ? ` <small class="adm-et">ARCHIVO CERRADO</small>` : ""}</b>
        <small>@${esc(u.alias)} · alta ${new Date(u.creado).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })} · visto ${esc(hace(u.t))}${u.version ? ` · v${esc(u.version)}` : ""}</small></div>
      <dl class="adm-u-c">
        <div><dt>Días activo</dt><dd>${u.dias_activo}<small>/${general.dias}</small></dd></div>
        <div><dt>AniList</dt><dd>${num(u.anilist)}<small>${u.hoy ? ` · hoy ${num(u.hoy)}` : ""}</small></dd></div>
        <div><dt>Fallos</dt><dd class="${u.fallos ? "rojo" : ""}">${pct(u.fallos, u.anilist)}</dd></div>
        <div><dt>Caché</dt><dd>${pct(u.cache, u.cache + u.anilist)}</dd></div>
        <div><dt>Entradas</dt><dd>${num(u.entradas)}</dd></div>
        <div><dt>Cartas</dt><dd>${num(u.cartas)}</dd></div>
        <div><dt>Amigos</dt><dd>${num(u.amigos)}</dd></div>
        <div><dt>Intercambios</dt><dd>${num(u.cambios)}</dd></div>
        ${u.reportado ? `<div><dt>Reportes</dt><dd class="rojo">${num(u.reportado)}</dd></div>` : ""}
      </dl>${funcs ? `<div class="adm-u-f">${funcs.get(u.id)?.has("adulto")
        ? `<small class="adm-et">ZONA +18</small><button class="btn" data-zona-f="${esc(u.id)}" data-activa="0" data-nombre="${esc(u.nombre)}">Quitar zona +18</button>`
        : `<button class="btn" data-zona-f="${esc(u.id)}" data-activa="1" data-nombre="${esc(u.nombre)}">Habilitar zona +18</button>`}</div>` : ""}${conEcl(u) ? formEdit(u) : ""}</li>`).join("") || `<li class="tenue">Nadie con ese nombre.</li>`}</ul>`;
  const inp = caja.querySelector("[data-adm-busca]");
  inp.addEventListener("input", () => { filtro = inp.value; const pos = inp.selectionStart; usuarios(caja, raiz); const n = caja.querySelector("[data-adm-busca]"); n.focus(); n.setSelectionRange(pos, pos); });
  caja.querySelector("[data-adm-orden]").addEventListener("change", (ev) => { orden = ev.target.value; usuarios(caja, raiz); });
  caja.querySelector("[data-adm-ecl]")?.addEventListener("click", () => { soloEcl = !soloEcl; usuarios(caja, raiz); });
  caja.querySelectorAll("[data-edit-u]").forEach((fm) => conectaEdit(fm, caja, raiz));
  caja.querySelectorAll("[data-zona-f]").forEach((b) => b.addEventListener("click", async () => {
    const activa = b.dataset.activa === "1";
    b.disabled = true;
    try {
      await Z.ponFuncion(b.dataset.zonaF, activa);
      funcs = await Z.funcionesDeTodos();
      if (b.dataset.zonaF === yoMismo()?.id) Z.lee(yoMismo().id).catch(() => {});   // tu menú ⋮, ya
      usuarios(caja, raiz);
      aviso(activa ? `${b.dataset.nombre} ya tiene la zona +18 (la verá en su menú ⋮ al volver a entrar o en unos minutos).` : `${b.dataset.nombre} ya no tiene la zona +18. Sus datos de la zona se quedan guardados, sin acceso.`);
    } catch (err) { b.disabled = false; aviso("No se pudo: " + legible(err)); }
  }));
  conectaDias(caja, raiz);
}

// El edit de la Eclipse (13-12): se pega el enlace (TikTok, también el corto
// de «Compartir», o YouTube) y se guarda solo la red y el id del vídeo
function formEdit(u) {
  const v = eds.edits.get(u.id), ecl = eds.eclipses.has(u.id);
  return `<form class="adm-u-e" data-edit-u="${esc(u.id)}" data-nombre="${esc(u.nombre)}" novalidate>
    <label><span><b>蝕 Edit de la Eclipse</b>${ecl ? "" : " (ya no tiene la Eclipse)"} · ${v ? `ahora, <a href="${esc(E.enlace(v))}" target="_blank" rel="noopener">uno de ${E.sitio(v)}</a>` : "sin edit"}</span>
      <input type="url" inputmode="url" name="url" placeholder="Enlace de TikTok o de YouTube" autocomplete="off" spellcheck="false" aria-label="Enlace del edit de ${esc(u.nombre)}" value="${v ? esc(E.enlace(v)) : ""}"></label>
    <button class="btn" type="submit">Guardar</button>
    ${v ? `<button class="btn" type="button" data-edit-quita>Quitar</button>` : ""}
    <p class="adm-e-estado" role="status"></p></form>`;
}
function conectaEdit(fm, caja, raiz) {
  const estado = (t, mal = false) => { const e = fm.querySelector(".adm-e-estado"); e.textContent = t; e.classList.toggle("mal", mal); };
  // Lo hecho se dice en el mismo formulario (un aviso abajo taparía los botones de otros)
  const hecho = async (texto) => {
    const id = fm.dataset.editU;
    eds = await E.paraAdmin().catch(() => eds); usuarios(caja, raiz);
    const e = caja.querySelector(`[data-edit-u="${CSS.escape(id)}"] .adm-e-estado`);
    if (e) { e.textContent = texto; e.classList.add("bien"); } else aviso(texto);
  };
  const botones = (si) => fm.querySelectorAll("button").forEach((b) => { b.disabled = !si; });
  fm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const url = fm.elements.url.value.trim();
    if (!url) return estado("Pega el enlace del vídeo.", true);
    botones(false); estado(E.esCorto(url) ? "Abriendo el enlace corto…" : "Guardando…");
    try {
      const v = await E.resuelve(url);
      await E.pon(fm.dataset.editU, v);
      await hecho(`${fm.dataset.nombre} ya tiene su edit de ${E.sitio(v)} en la Eclipse.`);
    } catch (err) { botones(true); estado(queFallo(err), true); }
  });
  fm.querySelector("[data-edit-quita]")?.addEventListener("click", async () => {
    botones(false); estado("Quitando…");
    try { await E.pon(fm.dataset.editU, null); await hecho(`${fm.dataset.nombre} ya no tiene edit en la Eclipse.`); }
    catch (err) { botones(true); estado(queFallo(err), true); }
  });
}

// Uso de AniList (0.9.6, Eric: «desglosar más y mejorar la interfaz»). Todo
// sale de lo mismo que ya daba kiroku_admin_datos (sin migración): el resumen
// del periodo, las dos gráficas (con escala, hoy marcado y los findes en
// sombra), el día a día en tabla, quién pide más (con sus fallos y su caché),
// cuándo se vio por última vez a cada cuenta y qué versión llevan.
// El día llega de Postgres como «2026-12-09T00:00:00+00:00» (generate_series
// da timestamptz): se queda lo de antes de la T. Pegarle «T12:00» a todo eso
// era el «Invalid Date» de debajo de las barras.
const diaDe = (s) => String(s || "").slice(0, 10);
const fechaDia = (s) => new Date(diaDe(s) + "T12:00");
const DSEM = ["do", "lu", "ma", "mi", "ju", "vi", "sá"];
const diaCorto = (s) => { const f = fechaDia(s); return isNaN(f) ? "—" : `${DSEM[f.getDay()]} ${f.getDate()}`; };
const diaLargo = (s) => { const f = fechaDia(s); return isNaN(f) ? "—" : f.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }); };
const pc = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : "—");
const media = (a, b) => (b ? (a / b).toLocaleString("es-ES", { maximumFractionDigits: 1 }) : "—");
// Un tope «redondo» para la escala (1, 2, 5, 10, 20, 50…)
const redondo = (n) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, n))); return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= n); };

// Gráfica de barras: `capas` de abajo arriba [clase, valor]
function barras(d, { capas, etiqueta, titulo, clase = "" }) {
  const tope = redondo(Math.max(1, ...d.map((x) => capas(x).reduce((a, [, v]) => a + v, 0)))), hoy = new Date().toISOString().slice(0, 10);
  // Con más de tres semanas no caben: sin cifras encima (están en el título y
  // en la tabla) y la fecha solo los lunes y hoy
  const muchos = d.length > 21;
  return `<div class="adm-graf-cuerpo"><div class="adm-escala" aria-hidden="true"><span>${num(tope)}</span><span>${tope % 2 ? "" : num(tope / 2)}</span><span>0</span></div>
    <div class="adm-barras ${clase}" style="--n:${d.length}">${d.map((x) => { const c = capas(x), f = fechaDia(x.dia), finde = [0, 6].includes(f.getDay());
      return `<div class="adm-b ${finde ? "adm-finde" : ""} ${diaDe(x.dia) === hoy ? "adm-hoy" : ""}" title="${esc(titulo(x))}">
        <div class="adm-b-col">${c.map(([k, v]) => v ? `<span class="${k}" style="height:${(v / tope) * 100}%"></span>` : "").join("")}</div>
        <b>${muchos ? "" : etiqueta(x)}</b><small>${!muchos || f.getDay() === 1 || diaDe(x.dia) === hoy ? diaCorto(x.dia) : ""}</small></div>`; }).join("")}</div></div>`;
}

// El pozo del Gacha (1.0.3): cuándo se rellenó y cómo va, con un botón para hacerlo ya
async function pozo() {
  const P = await import("../pozo.js"), pinta = async () => {
    const caja = document.querySelector("#adm-pozo");
    if (!caja) return removeEventListener("kiroku:pozo", pinta);
    if (P.marcha) { caja.hidden = false; caja.querySelector(".adm-pozo-t") ? caja.querySelector(".adm-pozo-t").textContent = `${P.marcha.que}: ${num(P.marcha.n)}…` : (caja.innerHTML = plantilla(`${P.marcha.que}: ${num(P.marcha.n)}…`, true)); const b = caja.querySelector("button"); if (b) b.disabled = true; return; }
    const e = await pozoEstado();
    if (!e || !caja.isConnected) return;
    caja.hidden = false;
    caja.innerHTML = plantilla(e.completo ? `Listo: ${num(e.total)} títulos y ${Object.keys(e.sets).length} sets, del ${new Date(e.completo).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}. Se renueva solo cada mes, al entrar tú.` : `Sin rellenar. Empieza solo al poco de entrar tú, o dale al botón: tarda unos minutos; no cierres KIROKU.`, false);
    caja.querySelector("button").addEventListener("click", () => P.revisa({ ya: true }).catch((err) => aviso("No se pudieron rellenar las cartas: " + legible(err))));
  };
  const plantilla = (t, va) => `<h2 class="p-tit"><span>Cartas del Gacha</span></h2><p class="adm-pozo-t" aria-live="polite">${t}</p><button class="btn" ${va ? "disabled" : ""}>↻ Rellenar ahora</button>`;
  removeEventListener("kiroku:pozo", pozo.oye); pozo.oye = pinta; addEventListener("kiroku:pozo", pinta);
  pinta();
}

function uso(caja, raiz) {
  const t = general.totales, d = general.por_dia, us = general.usuarios;
  const suma = (k) => d.reduce((a, x) => a + (+x[k] || 0), 0);
  const pet = suma("anilist"), fal = suma("fallos"), cac = suma("cache"), act = suma("activos"), altas = suma("altas");
  const conDatos = d.filter((x) => +x.anilist || +x.activos);
  const pico = d.reduce((a, x) => (+x.anilist > +(a?.anilist || 0) ? x : a), null);
  const hoy = d.find((x) => diaDe(x.dia) === new Date().toISOString().slice(0, 10)) || d[d.length - 1];
  // Última vez que se vio a cada cuenta (uso o, sin uso, lo último que editó)
  const vistoT = (u) => Math.max(Date.parse(u.visto) || 0, Date.parse(u.editado) || 0) || 0;
  const hace = (u, dias) => vistoT(u) && Date.now() - vistoT(u) < dias * 864e5;
  const tramos = [["Hoy", us.filter((u) => hace(u, 1)).length], ["Esta semana", us.filter((u) => hace(u, 7) && !hace(u, 1)).length],
    ["Este mes", us.filter((u) => hace(u, 30) && !hace(u, 7)).length], ["Hace más", us.filter((u) => vistoT(u) && !hace(u, 30)).length], ["Nunca", us.filter((u) => !vistoT(u)).length]];
  // La versión es la del último día que entró cada uno: quien no ha vuelto desde
  // que salió la nueva sale con la vieja (Eric, 20-12: «¿cómo es posible que haya
  // gente que no tenga la última?»). Por eso, de cada versión vieja, cuándo entró
  // por última vez el último de ellos; y si alguno entró con ella después de que
  // alguien ya estuviera en la nueva (señal de que se ha quedado atascado), aviso.
  // El umbral es la primera «última vez» de los de la nueva: cae después de
  // publicarla, así que no da falsos avisos (aunque puede no ver alguno).
  const versiones = Object.entries(us.filter((u) => u.version && hace(u, general.dias)).reduce((a, u) => ((a[u.version] ||= []).push(u), a), {}))
    .sort(([a], [b]) => b.localeCompare(a, "es", { numeric: true })).map(([v, l]) => [v, l.length, l]);
  const nuevaDesde = versiones.length ? Math.min(...versiones[0][2].map(vistoT)) : 0;
  const diaCorto = (t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  const notaVersion = (l) => {
    const ultima = Math.max(...l.map(vistoT)), tarde = l.filter((u) => vistoT(u) > nuevaDesde);
    return tarde.length ? `<small class="adm-v-nota mal">⚠ ${tarde.length === 1 ? `@${esc(tarde[0].alias)} entró` : `${tarde.length} entraron`} con ella después de salir la v${esc(versiones[0][0])} (el ${diaCorto(Math.max(...tarde.map(vistoT)))})</small>`
      : `<small class="adm-v-nota">No ${l.length === 1 ? "ha" : "han"} vuelto desde el ${diaCorto(ultima)}</small>`;
  };
  const top = [...us].filter((u) => u.anilist || u.cache).sort((a, b) => b.anilist - a.anilist).slice(0, 10), maxTop = Math.max(1, ...top.map((u) => u.anilist + u.cache));
  const tarjeta = (k, v, sub = "", clase = "") => `<div class="panel ${clase}"><dt>${k}</dt><dd>${v}</dd>${sub ? `<small>${sub}</small>` : ""}</div>`;

  caja.innerHTML = `<div class="adm-barra">${selDias()}<p class="adm-cuenta">Del ${esc(diaLargo(d[0]?.dia))} al ${esc(diaLargo(d[d.length - 1]?.dia))}</p></div>
    <h2 class="p-tit"><span>El periodo</span><i>期間</i><small>últimos ${general.dias} días</small></h2>
    <dl class="adm-cifras adm-res">
      ${tarjeta("Peticiones", num(pet), `${media(pet, d.length)} al día · ${media(pet, act)} por persona y día`, "dest")}
      ${tarjeta("Pico", pico && +pico.anilist ? num(pico.anilist) : "—", pico && +pico.anilist ? esc(diaLargo(pico.dia)) : "sin peticiones")}
      ${tarjeta("Fallos", pc(fal, pet), `${num(fal)} (429 o red)`, fal / Math.max(1, pet) > 0.05 ? "mal" : "")}
      ${tarjeta("Desde la caché", pc(cac, pet + cac), `${num(cac)} peticiones ahorradas`)}
      ${tarjeta("Activos hoy", num(hoy?.activos), `${num(hoy?.anilist)} peticiones hoy`)}
      ${tarjeta("Activos (7 días)", num(t.activos_7), `de ${num(t.usuarios)} cuentas`)}
      ${tarjeta("Días con actividad", `${conDatos.length}<small>/${d.length}</small>`, `${media(act, conDatos.length)} de media cada día`)}
      ${tarjeta("Altas", num(altas), "en el periodo")}
    </dl>
    <section class="panel adm-pozo" id="adm-pozo" hidden></section>
    <section class="panel adm-graf">
      <h2 class="p-tit"><span>AniList por día</span><i>通信</i><small>${num(pet)} peticiones · ${pc(fal, pet)} fallos · ${pc(cac, pet + cac)} desde la caché</small></h2>
      <div class="adm-leyenda"><span><i class="ok"></i>Peticiones</span><span><i class="fallo"></i>Fallos (429 o red)</span><span><i class="cache"></i>Ahorradas con la caché</span><span><i class="adm-hoy"></i>Hoy</span><span><i class="adm-finde"></i>Fin de semana</span></div>
      ${barras(d, { capas: (x) => { const a = +x.anilist || 0, f = Math.min(+x.fallos || 0, a); return [["fallo", f], ["ok", a - f], ["cache", +x.cache || 0]]; },
        etiqueta: (x) => (+x.anilist ? num(x.anilist) : ""), titulo: (x) => `${diaLargo(x.dia)}: ${num(x.anilist)} peticiones, ${num(x.fallos)} fallos, ${num(x.cache)} desde la caché, ${num(x.activos)} activos${+x.altas ? `, ${x.altas} altas` : ""}` })}
    </section>
    <section class="panel adm-graf">
      <h2 class="p-tit"><span>Quién entra</span><i>出席</i><small>cuentas activas cada día${altas ? ` · ${altas} altas` : ""}</small></h2>
      <div class="adm-leyenda"><span><i class="act"></i>Activos</span><span><i class="alta"></i>Altas</span></div>
      ${barras(d, { clase: "act", capas: (x) => [["alta", Math.min(+x.altas || 0, +x.activos || 0)], ["act", Math.max(0, (+x.activos || 0) - (+x.altas || 0))]],
        etiqueta: (x) => `${+x.activos || ""}${+x.altas ? `<em>+${x.altas}</em>` : ""}`, titulo: (x) => `${diaLargo(x.dia)}: ${num(x.activos)} activos${+x.altas ? `, ${x.altas} altas` : ""}` })}
    </section>
    <div class="adm-dos">
      <section class="panel adm-graf">
        <h2 class="p-tit"><span>Última vez que entraron</span><i>最終</i><small>${us.length} cuentas</small></h2>
        <ul class="adm-tramos">${tramos.map(([k, v]) => `<li><span>${k}</span><i style="--p:${(v / Math.max(1, us.length)) * 100}%"></i><b>${v}</b></li>`).join("")}</ul>
      </section>
      <section class="panel adm-graf">
        <h2 class="p-tit"><span>Versiones</span><i>版</i><small>la de la última vez que entró cada uno</small></h2>
        ${versiones.length ? `<ul class="adm-tramos">${versiones.map(([v, n, l], i) => `<li class="${i ? "vieja" : ""}"><span>v${esc(v)}${i ? "" : " · la última"}</span><i style="--p:${(n / Math.max(...versiones.map(([, k]) => k))) * 100}%"></i><b>${n}</b>${i ? notaVersion(l) : ""}</li>`).join("")}</ul>`
          : `<p class="tenue">Nadie ha mandado datos de uso en el periodo.</p>`}
      </section>
    </div>
    ${top.length ? `<section class="panel adm-graf"><h2 class="p-tit"><span>Quién más pide</span><i>上位</i><small>los ${top.length} primeros · últimos ${general.dias} días</small></h2>
      <div class="adm-leyenda"><span><i class="ok"></i>Peticiones</span><span><i class="fallo"></i>Fallos</span><span><i class="cache"></i>Caché</span></div>
      <ol class="adm-top">${top.map((u) => { const f = Math.min(u.fallos, u.anilist);
        return `<li><a href="#/@${esc(u.alias)}">@${esc(u.alias)}</a>
          <span class="adm-top-b" title="${esc(`${num(u.anilist)} peticiones, ${num(u.fallos)} fallos, ${num(u.cache)} desde la caché`)}"><i class="fallo" style="width:${(f / maxTop) * 100}%"></i><i class="ok" style="width:${((u.anilist - f) / maxTop) * 100}%"></i><i class="cache" style="width:${(u.cache / maxTop) * 100}%"></i></span>
          <b>${num(u.anilist)}</b><small>${media(u.anilist, u.dias_activo)}/día · ${u.dias_activo} d · ${pc(u.fallos, u.anilist)} fallos · ${pc(u.cache, u.cache + u.anilist)} caché</small></li>`; }).join("")}</ol></section>` : ""}
    <details class="panel adm-graf adm-tabla-caja"><summary class="p-tit"><span>Día a día</span><i>日別</i><small>en tabla</small></summary>
      <div class="adm-tabla-scroll"><table class="adm-tabla"><thead><tr><th>Día</th><th>Activos</th><th>Altas</th><th>Peticiones</th><th>Fallos</th><th>Caché</th><th>Por activo</th></tr></thead>
        <tbody>${[...d].reverse().map((x) => `<tr class="${+x.anilist || +x.activos ? "" : "adm-sin"}"><td>${esc(diaLargo(x.dia))}</td><td>${num(x.activos)}</td><td>${+x.altas ? num(x.altas) : ""}</td><td>${num(x.anilist)}</td>
          <td class="${+x.fallos ? "rojo" : ""}">${+x.fallos ? `${num(x.fallos)} <small>${pc(x.fallos, x.anilist)}</small>` : ""}</td><td>${+x.cache ? `${num(x.cache)} <small>${pc(x.cache, +x.cache + +x.anilist)}</small>` : ""}</td><td>${media(x.anilist, x.activos)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td>Total</td><td>${num(act)}</td><td>${num(altas)}</td><td>${num(pet)}</td><td>${num(fal)}</td><td>${num(cac)}</td><td>${media(pet, act)}</td></tr></tfoot></table></div>
    </details>
    <h2 class="p-tit"><span>Toda la base</span><i>総計</i><small>desde el principio</small></h2>
    <dl class="adm-cifras adm-base">
      ${[["Usuarios", t.usuarios], ["Entradas", t.entradas], ["Cartas", t.cartas], ["Amistades", t.amistades], ["Intercambios", t.cambios],
         ["Propuestas abiertas", t.propuestas], ["Recomendaciones", t.recomendaciones], ["Fotos", t.fotos], ["Reportes abiertos", t.reportes]]
        .map(([k, v]) => tarjeta(k, num(v))).join("")}
    </dl>`;
  conectaDias(caja, raiz);
  pozo();
}
