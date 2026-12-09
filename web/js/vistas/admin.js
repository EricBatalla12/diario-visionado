// MODERACIÓN 管理 (0.9.4, D3): los comentarios reportados como spoiler y quién
// está baneado. Solo la ve el admin; a cualquier otro la base de datos no le da
// nada (kiroku_reportes falla con kiroku_admin) y aquí se dice tal cual.
//
// Con cada comentario: descartar (no era spoiler), ocultar, ocultar y avisar,
// u ocultar y banear (7 días, 30 días o para siempre). Al dueño le llega un
// aviso que ve al entrar.
import { esc, aviso } from "../ui.js";
import { reportes, modera, desbanea } from "../nube.js";
import * as social from "../social.js";
import { estilos } from "../estilos.js";

await estilos();

let datos = null, ocupado = false;

const cuando = (iso) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const avatar = (p) => p?.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : `<span>${esc((p?.nombre?.[0] || "?").toUpperCase())}</span>`;
const hasta = (h) => h === "infinity" ? "para siempre" : `hasta el ${new Date(h).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}`;

export function pinta(raiz) {
  raiz.innerHTML = cabecera() + `<section class="adm" id="adm"><div class="cargando"><span></span>Leyendo los reportes…</div></section>`;
  carga(raiz);
}

function cabecera() {
  return `<header class="vista-cab"><h1 class="vista-tit"><span>Moderación</span><i>管理</i></h1>
    <p class="vista-sub">Comentarios reportados como spoiler. Ocultar quita el comentario a todos menos a su dueño (si lo reescribe, vuelve a verse). Banear, además, le deja sin parte social mientras dure.</p></header>`;
}

async function carga(raiz) {
  const caja = raiz.querySelector("#adm");
  try { datos = await reportes(); }
  catch (err) { if (caja?.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">禁</div><p>${esc(err.message)}</p></div>`; return; }
  social.ponAbiertos(datos.reportes.length);
  if (caja?.isConnected) dibuja(caja, raiz);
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
