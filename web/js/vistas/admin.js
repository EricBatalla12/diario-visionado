// ADMIN 管理 — solo la ve el admin; a cualquier otro la base de datos no le da
// nada (kiroku_reportes y kiroku_admin_datos fallan con kiroku_admin) y aquí se
// dice tal cual. Tres pestañas (#/admin, #/admin/usuarios, #/admin/uso):
//
//  · Reportes (0.9.4, D3): los comentarios reportados como spoiler y quién está
//    baneado. Con cada comentario: descartar (no era spoiler), ocultar, ocultar
//    y avisar, u ocultar y banear (7 días, 30 días o para siempre). Al dueño le
//    llega un aviso que ve al entrar.
//  · Usuarios (0.9.5): cada cuenta con su actividad, cifras y uso de AniList.
//  · Uso de AniList (0.9.5): peticiones, fallos y caché por día (las manda
//    cada navegador: uso.js), cuántos entran cada día y cifras generales.
import { esc, aviso } from "../ui.js";
import { reportes, modera, desbanea, datosAdmin } from "../nube.js";
import * as social from "../social.js";
import { estilos } from "../estilos.js";

await estilos();

let datos = null, ocupado = false, pestana = "reportes", ultimoParam = null;
let general = null, dias = 14, orden = "visto", filtro = "";
const PESTANAS = { reportes: "Reportes", usuarios: "Usuarios", uso: "Uso de AniList" };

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
  if (pestana === "reportes") carga(raiz); else cargaGeneral(raiz);
}

function cabecera() {
  const sub = {
    reportes: "Comentarios reportados como spoiler. Ocultar quita el comentario a todos menos a su dueño (si lo reescribe, vuelve a verse). Banear, además, le deja sin parte social mientras dure.",
    usuarios: "Cada cuenta con su actividad. «Visto» es la última vez que su navegador mandó datos de uso (como mucho cada 5 minutos con la pestaña abierta).",
    uso: "Peticiones a AniList que salen de los navegadores (las manda cada uno; solo números). Sirve para saber si hace falta la caché compartida.",
  }[pestana];
  return `<header class="vista-cab"><h1 class="vista-tit"><span>Admin</span><i>管理</i></h1>
    <p class="vista-sub">${sub}</p>
    <div class="chips" role="tablist">${Object.entries(PESTANAS).map(([k, t]) => `<button class="chip ${pestana === k ? "on" : ""}" data-adm-p="${k}" role="tab" aria-selected="${pestana === k}">${t}${k === "reportes" && social.reportesSinMirar() ? ` <small>${social.reportesSinMirar()}</small>` : ""}</button>`).join("")}</div></header>`;
}

// ── Reportes ─────────────────────────────────────────────────────────────
async function carga(raiz) {
  const caja = raiz.querySelector("#adm");
  try { datos = await reportes(); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(err.message)}</p></div>`; return; }
  social.ponAbiertos(datos.reportes.length);
  if (caja?.isConnected && pestana === "reportes") dibuja(caja, raiz);
}

function dibuja(caja, raiz) {
  const { reportes: l, baneados } = datos;
  caja.innerHTML = (l.length ? l.map((r) => `<article class="adm-rep panel" data-entrada="${esc(r.entrada)}">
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
    : `<div class="vacio"><div class="vacio-jp">静</div><p>No hay comentarios reportados.</p></div>`)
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
    } catch (err) { aviso(err.message); }
    ocupado = false;
    carga(raiz);
  }));
  caja.querySelectorAll("[data-desbanea]").forEach((b) => b.addEventListener("click", async () => {
    if (ocupado || !confirm(`¿Quitar el baneo a ${b.dataset.nombre}?`)) return;
    ocupado = true;
    try { await desbanea(b.dataset.desbanea); aviso("Baneo quitado."); } catch (err) { aviso(err.message); }
    ocupado = false;
    carga(raiz);
  }));
}

// ── Usuarios y uso (0.9.5) ───────────────────────────────────────────────
async function cargaGeneral(raiz) {
  const caja = raiz.querySelector("#adm"), p = pestana;
  try { general = await datosAdmin(dias); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(err.message)}</p></div>`; return; }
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
  const vis = l.filter((u) => !f || u.alias.includes(f) || u.nombre.toLowerCase().includes(f)).sort(ORDENES[orden][1]);
  const pct = (a, b) => b ? `${Math.round((a / b) * 100)} %` : "—";
  caja.innerHTML = `<div class="adm-barra">
      <label class="campo-busca"><span>⌕</span><input type="search" data-adm-busca placeholder="@alias o nombre" value="${esc(filtro)}" autocomplete="off" aria-label="Buscar usuario"></label>
      <label class="sel"><span>Orden</span><select data-adm-orden>${Object.entries(ORDENES).map(([k, [t]]) => `<option value="${k}" ${k === orden ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${selDias()}</div>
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
      </dl></li>`).join("") || `<li class="tenue">Nadie con ese nombre.</li>`}</ul>`;
  const inp = caja.querySelector("[data-adm-busca]");
  inp.addEventListener("input", () => { filtro = inp.value; const pos = inp.selectionStart; usuarios(caja, raiz); const n = caja.querySelector("[data-adm-busca]"); n.focus(); n.setSelectionRange(pos, pos); });
  caja.querySelector("[data-adm-orden]").addEventListener("change", (ev) => { orden = ev.target.value; usuarios(caja, raiz); });
  conectaDias(caja, raiz);
}

// Cifras generales y una barra por día (peticiones; en rojo, las que fallaron)
function uso(caja, raiz) {
  const t = general.totales, d = general.por_dia;
  const max = Math.max(1, ...d.map((x) => x.anilist + x.cache)), maxAct = Math.max(1, ...d.map((x) => x.activos));
  const suma = (k) => d.reduce((a, x) => a + (+x[k] || 0), 0);
  const pet = suma("anilist"), fal = suma("fallos"), cac = suma("cache");
  const diaCorto = (s) => new Date(s + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "numeric" });
  const top = [...general.usuarios].filter((u) => u.anilist).sort((a, b) => b.anilist - a.anilist).slice(0, 5);
  caja.innerHTML = `<div class="adm-barra">${selDias()}</div>
    <dl class="adm-cifras">
      ${[["Usuarios", t.usuarios], ["Activos (7 días)", t.activos_7], ["Entradas", t.entradas], ["Cartas", t.cartas], ["Amistades", t.amistades],
         ["Intercambios", t.cambios], ["Propuestas abiertas", t.propuestas], ["Recomendaciones", t.recomendaciones], ["Fotos", t.fotos], ["Reportes abiertos", t.reportes]]
        .map(([k, v]) => `<div class="panel"><dt>${k}</dt><dd>${num(v)}</dd></div>`).join("")}
    </dl>
    <section class="panel esquinas adm-graf">
      <h2 class="p-tit"><span>AniList por día</span><i>通信</i><small>${num(pet)} peticiones · ${pet ? Math.round((fal / pet) * 100) : 0} % fallos · ${pet + cac ? Math.round((cac / (pet + cac)) * 100) : 0} % desde la caché</small></h2>
      <div class="adm-leyenda"><span><i class="ok"></i>Peticiones</span><span><i class="fallo"></i>Fallos (429 o red)</span><span><i class="cache"></i>Ahorradas con la caché</span></div>
      <div class="adm-barras" style="--n:${d.length}">${d.map((x) => {
        const a = +x.anilist || 0, f = Math.min(+x.fallos || 0, a), c = +x.cache || 0;
        return `<div class="adm-b" title="${esc(`${diaCorto(x.dia)}: ${a} peticiones, ${x.fallos} fallos, ${c} desde la caché, ${x.activos} activos${x.altas ? `, ${x.altas} altas` : ""}`)}">
          <div class="adm-b-col"><span class="cache" style="height:${(c / max) * 100}%"></span><span class="ok" style="height:${((a - f) / max) * 100}%"></span><span class="fallo" style="height:${(f / max) * 100}%"></span></div>
          <b>${a ? num(a) : ""}</b><small>${diaCorto(x.dia)}</small></div>`; }).join("")}</div>
    </section>
    <section class="panel esquinas adm-graf">
      <h2 class="p-tit"><span>Quién entra</span><i>出席</i><small>cuentas activas cada día${suma("altas") ? ` · ${suma("altas")} altas en el periodo` : ""}</small></h2>
      <div class="adm-barras act" style="--n:${d.length}">${d.map((x) => `<div class="adm-b" title="${esc(`${diaCorto(x.dia)}: ${x.activos} activos${x.altas ? `, ${x.altas} altas` : ""}`)}"><div class="adm-b-col"><span class="ok" style="height:${(x.activos / maxAct) * 100}%"></span></div><b>${x.activos || ""}${x.altas ? `<em>+${x.altas}</em>` : ""}</b><small>${diaCorto(x.dia)}</small></div>`).join("")}</div>
    </section>
    ${top.length ? `<section class="panel esquinas"><h2 class="p-tit"><span>Quién más pide</span><i>上位</i><small>últimos ${general.dias} días</small></h2>
      <ol class="adm-top">${top.map((u) => `<li><a href="#/@${esc(u.alias)}">@${esc(u.alias)}</a><span style="--p:${(u.anilist / top[0].anilist) * 100}%"></span><b>${num(u.anilist)}</b></li>`).join("")}</ol></section>` : ""}`;
  conectaDias(caja, raiz);
}
