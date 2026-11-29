// Perfil por enlace público (#/p/alias), sin cuenta. Solo enseña lo que
// devuelve kiroku_publico, que es un resumen de quien lo haya activado. Todo
// lo que llega lo escribió otro: se limpia antes de pintarlo.
import { esc, genero, rango, fmtNota, cartel, formato, tipoDe, aviso } from "../ui.js";
import { publico, sesionGuardada } from "../nube.js";
import { saneaMedia } from "../sanea.js";
import { nivelDe } from "../stats.js";
import { claseMarco, claseFondo, estiloFondo, tituloPropio, emblema } from "../cosmeticos.js";
import { saneaItems, aMedia } from "../listas.js";
import { RAREZA } from "../gacha.js";
import { carta } from "./gacha.js";
import { estilos } from "../estilos.js";

await estilos();

const n = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
const texto = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
const avatarFiable = (v) => typeof v === "string" && /^https:\/\/(cdn\.discordapp\.com|lh\d+\.googleusercontent\.com)\/[^\s"'<>]*$/.test(v) ? v : null;

// Como en stats.js: 10 por episodio, 40 por título terminado, 5 por nota y por
// comentario, 100 por logro
const xpDe = (c) => Math.round(n(c.eps) * 10 + n(c.terminados) * 40 + n(c.notas) * 5 + n(c.comentarios) * 5 + n(c.logros) * 100);

export async function abre(alias, lista = null) {
  document.body.classList.add("en-publico");
  let caja = document.getElementById("publico");
  if (!caja) { caja = document.createElement("div"); caja.id = "publico"; caja.className = "publico"; document.body.append(caja); }
  const marco = (cuerpo) => `<header class="pb-cab"><a class="logo" href="${location.pathname}" aria-label="KIROKU"><span class="logo-kanji">記録</span><span class="logo-t"><b>KIROKU</b><small>Archivo de visionado · 視聴の記録</small></span></a>
    <a class="btn primario" href="${location.pathname}">${sesionGuardada() ? "Ir a mi archivo" : "Entrar"}</a></header><main class="pb-cuerpo">${cuerpo}</main>
    <p class="pb-pie">Datos de anime y manga: <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a></p>`;
  caja.innerHTML = marco(`<div class="cargando"><span></span>Abriendo el perfil de @${esc(alias)}…</div>`);
  let d;
  try { d = await publico(alias); }
  catch (err) { caja.innerHTML = marco(`<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo abrir el perfil.</p><p class="tenue">${esc(err.message)}</p></div>`); return; }
  if (!d?.perfil) { document.title = "KIROKU 記録"; caja.innerHTML = marco(`<div class="vacio"><div class="vacio-jp">非公開</div><p>Este perfil no existe o no es público.</p></div>`); return; }

  const p = { alias: texto(d.perfil.alias, 20), nombre: texto(d.perfil.nombre, 24) || "Operador", avatar: avatarFiable(d.perfil.avatar_url), marco: d.perfil.marco, fondo: d.perfil.fondo, banner: d.perfil.banner, emblema: d.perfil.emblema, titulo: d.perfil.titulo };
  const c = d.cifras || {}, op = nivelDe(xpDe(c)), horas = n(c.minutos) / 60;
  const generos = (Array.isArray(d.generos) ? d.generos : []).filter((x) => Array.isArray(x) && typeof x[0] === "string").map((x) => [x[0].slice(0, 40), n(x[1])]).slice(0, 8);
  const favs = (Array.isArray(d.favoritos) ? d.favoritos : []).map((f) => ({ titulo: texto(f.titulo, 120), nota: f.nota == null ? null : n(+f.nota), tipo: f.tipo, media: saneaMedia(f.media) })).filter((f) => f.titulo).slice(0, 5);
  const cartas = (Array.isArray(d.cartas) ? d.cartas : []).map((x) => ({ mediaId: n(x.media_id), rareza: RAREZA[x.rareza] ? x.rareza : "n", media: saneaMedia(x.media), numero: n(x.numero), veces: n(x.veces) || 1, brillante: x.brillante === true })).filter((x) => x.media).slice(0, 5);
  const listas = (Array.isArray(d.listas) ? d.listas : []).map((l) => ({ id: texto(l.id, 36), nombre: texto(l.nombre, 60), descripcion: texto(l.descripcion, 280), numerada: l.numerada === true, items: saneaItems(l.items) })).slice(0, 20);
  const max = Math.max(1, ...generos.map((g) => g[1]));
  document.title = `${p.nombre} (@${p.alias}) · KIROKU 記録`;

  caja.innerHTML = marco(`
  <section class="id-op panel esquinas ${claseFondo(p)}" ${estiloFondo(p)}>
    <div class="id-avatar ${claseMarco(p)}">${p.avatar ? `<img class="id-foto" src="${esc(p.avatar)}" alt="" referrerpolicy="no-referrer">` : `<div class="id-kanji" style="--n:${[...op.rango.jp].length}">${op.rango.jp}</div>`}<div class="id-nv">NV<b>${op.nivel}</b></div>${emblema(p)}</div>
    <div class="id-datos"><div class="id-cab"><span class="etq"><span class="id-lema">OPERADOR · オペレーター · </span>@${esc(p.alias)}</span>
      <h1 class="id-nombre">${esc(p.nombre)}</h1>
      ${tituloPropio(p) ? `<div class="id-titulo">«${esc(tituloPropio(p))}»</div>` : ""}
      <div class="id-rango">${esc(op.rango.nombre)} <i>${op.rango.jp}</i></div></div>
      <dl class="id-cifras">${[["Títulos", n(c.titulos)], ["Terminados", n(c.terminados)], ["Episodios", n(c.eps)], ["Horas", Math.round(horas)], ["Nota media", c.media == null ? "—" : (+c.media).toFixed(2).replace(".", ",")], ["Logros", n(c.logros)], ["Cartas", n(c.cartas)]]
        .map(([t, v]) => `<div><dt>${t}</dt><dd>${typeof v === "number" ? v.toLocaleString("es-ES") : v}</dd></div>`).join("")}</dl></div>
  </section>
  ${favs.length || cartas.length ? `<section class="panel esquinas escaparate"><h2 class="p-tit"><span>Escaparate</span><i>陳列</i></h2><div class="ep-cuerpo">
    ${favs.length ? `<div class="ep-grupo"><h3>Favoritos</h3><div class="ep-favs">${favs.map((f, i) => { const r = rango(f.nota); return `<div class="ep-fav ${r ? r.clase : ""}" title="${esc(f.titulo)}"><span class="ep-img">${cartel(f)}</span><b class="ep-n">${i + 1}</b>${r ? `<span class="ep-nota">${fmtNota(f.nota)}</span>` : ""}<small>${esc(f.titulo)}</small></div>`; }).join("")}</div></div>` : ""}
    ${cartas.length ? `<div class="ep-grupo"><h3>Cartas</h3><div class="ep-cartas">${cartas.map((x) => `<div>${carta(x, { mini: true })}</div>`).join("")}</div></div>` : ""}</div></section>` : ""}
  <div class="pb-rejilla">
    ${generos.length ? `<section class="panel esquinas pb-panel"><h2 class="p-tit"><span>Géneros</span><i>ジャンル</i></h2><ol class="barras">${generos.map(([g, k]) => `<li><span class="b-n">${esc(genero(g))}</span><span class="b-b"><span style="width:${k / max * 100}%"></span></span><b>${k}</b></li>`).join("")}</ol></section>` : ""}
    ${listas.map((l) => `<section class="panel esquinas pb-panel" data-lista="${esc(l.id)}"><h2 class="p-tit"><span>${esc(l.nombre)}</span><i>名簿</i><small>${l.items.length}</small></h2>
      ${l.descripcion ? `<p class="pb-desc">${esc(l.descripcion)}</p>` : ""}
      <ol class="ls-items ${l.numerada ? "numerada" : ""}">${l.items.map((x, i) => { const m = aMedia(x); return `<li>${l.numerada ? `<span class="ls-n">${i + 1}</span>` : ""}<a class="ls-abre" href="https://anilist.co/${x.m ? "manga" : "anime"}/${x.id}" target="_blank" rel="noopener"><span class="ls-img">${cartel({ titulo: x.t, media: m, tipo: tipoDe(m) })}</span><span class="ls-d"><b>${esc(x.t)}</b><small>${esc([formato(m), x.y].filter(Boolean).join(" · "))}</small>${x.n ? `<em>${esc(x.n)}</em>` : ""}</span></a></li>`; }).join("")}</ol></section>`).join("")}
  </div>
  ${sesionGuardada() ? `<p class="pb-mas"><a class="btn" href="#/@${esc(p.alias)}" data-dentro>Ver su archivo en KIROKU ▸</a></p>` : `<p class="pb-mas">KIROKU es un archivo de anime y manga: notas, niveles, cartas y listas. <a href="${location.pathname}">Crea el tuyo</a>.</p>`}`);
  // El enlace de una lista lleva hasta ella
  if (lista) caja.querySelector(`[data-lista="${CSS.escape(lista)}"]`)?.scrollIntoView({ block: "start" });
}
