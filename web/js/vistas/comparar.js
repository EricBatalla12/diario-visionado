// COMPARAR — tu archivo frente al del operador que visitas: en qué coincidís,
// dónde discrepáis y qué le gustó que tú aún no has visto. Todo sale de los
// dos archivos que ya están en memoria: no se pide nada.
import { esc, cartel, fmtNota, rango, genero, ESTADOS, listaApartados, formato, infoTipo, totalDe, unidad, reducido } from "../ui.js";
import { propias, entradas, sujetoActual, yoMismo } from "../almacen.js";
import { afinidad } from "../afinidad.js";
import { candidatos, elige } from "../elegir.js";
import { generosDe } from "../stats.js";
import { abrePrevia } from "../ficha.js";
import { claseMarco } from "../cosmeticos.js";
import { estilos } from "../estilos.js";

await estilos();

const HECHO = new Set(["visto", "revisto", "viendo", "pausa", "abandonado"]);
const media = (l) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const n2 = (v) => v == null ? "—" : v.toFixed(2).replace(".", ",");
const nota = (v) => { const r = rango(v); return `<b class="cp-nota ${r ? r.clase : ""}">${fmtNota(v)}</b>`; };

// Parejas de lo que tenéis los dos y, de ellas, las puntuadas por ambos
export function cruza(mias, suyas) {
  const por = new Map(mias.filter((e) => e.mediaId).map((e) => [e.mediaId, e]));
  const vistos = new Set(), pares = [];
  for (const s of suyas) {
    if (!s.mediaId || vistos.has(s.mediaId) || !por.has(s.mediaId)) continue;
    vistos.add(s.mediaId);
    pares.push({ m: por.get(s.mediaId), s });
  }
  const conNota = pares.filter((p) => p.m.nota != null && p.s.nota != null).map((p) => ({ ...p, d: p.m.nota - p.s.nota }));
  return { pares, conNota };
}

// 1.0 (H): lo que os encanta a los dos por apartados (8,5 o más de cada uno),
// un título por fila con los apartados en que coincidís
const FRASE = { historia: "la historia", animacion: "la animación", musica: "la música", personajes: "los personajes", disfrute: "disfrutarlo" };
const juntos = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " y " + l.at(-1);
export function porApartados(pares) {
  return pares.map(({ m, s }) => {
    const ks = listaApartados(m.apartados).filter(([k]) => m.apartados[k] >= 8.5 && s.apartados?.[k] >= 8.5);
    return { m, s, ks, suma: ks.reduce((t, [k]) => t + m.apartados[k] + s.apartados[k], 0) };
  }).filter((x) => x.ks.length).sort((a, b) => b.ks.length - a.ks.length || b.suma - a.suma).slice(0, 8);
}
function aparDe({ m, ks }) {
  const ama = ks.filter(([k]) => k !== "disfrute").map(([k, n]) => FRASE[k] || `«${n}»`);
  const txt = ama.length ? `Os encantó ${juntos(ama)}${ks.some(([k]) => k === "disfrute") ? " (y disfrutarlo)" : ""}` : "Lo disfrutasteis los dos";
  return `<button data-cp="m:${esc(m.uid)}">${cuerpo(m, txt)}<span class="cp-ap">${ks.map(([k, n, jp]) => `<i title="${esc(n)}">${jp}</i>`).join("")}</span></button>`;
}

// Tu nota media por género frente a la suya, en los géneros con 3 notas o más de cada uno
function porGenero(mias, suyas) {
  const de = (l) => { const m = new Map(); for (const e of l) if (e.nota != null) for (const g of generosDe(e)) { if (!m.has(g)) m.set(g, []); m.get(g).push(e.nota); } return m; };
  const a = de(mias), b = de(suyas);
  return [...a].filter(([g, l]) => l.length >= 3 && b.get(g)?.length >= 3).map(([g, l]) => ({ g, yo: media(l), el: media(b.get(g)), n: l.length + b.get(g).length }))
    .sort((x, y) => y.n - x.n).slice(0, 8);
}

// «Para ver juntos» (24-12): lo pendiente de los dos, y uno al azar. El sorteo
// tira hacia lo que os gusta a ambos; un manga solo sale si no hay otra cosa.
const SE_VEN = 8;
let sorteo = { con: null, uid: null, salidos: [], todo: false };
function poolJuntos(pend) {
  const l = candidatos(pend.map((p) => p.m)), ver = l.filter((e) => e.tipo !== "manga");
  return ver.length ? ver : l;
}
function juntosHtml(pend) {
  const e = pend.find((p) => p.m.uid === sorteo.uid)?.m, m = e?.media, total = e && totalDe(e), n = poolJuntos(pend).length;
  return `<h2 class="p-tit"><span>Para ver juntos</span><i>一緒</i><small>${pend.length}</small></h2>
    ${n > 1 ? `<button class="btn primario cp-azar" data-cp-azar>${e ? "Otro ↻" : "Elegir uno al azar"}</button>` : ""}
    ${e ? `<button class="qv-carta cp-toca" data-cp="m:${esc(e.uid)}" style="--tinte:${esc(m?.coverImage?.color || "var(--naranja)")}"><span class="qv-img">${cartel(e)}</span>
      <span class="qv-d"><b>${esc(e.titulo)}</b><small>${esc([formato(m) || infoTipo(e.tipo).nombre, m?.seasonYear, total ? `${total} ${unidad(e)}` : null, m?.averageScore ? `★ ${fmtNota(m.averageScore / 10)}` : null].filter(Boolean).join(" · "))}</small></span></button>` : ""}
    <ul class="cp-lista">${(sorteo.todo ? pend : pend.slice(0, SE_VEN)).map((p) => `<li>${suelto(p.m, "m", false, true)}</li>`).join("")}</ul>
    ${pend.length > SE_VEN && !sorteo.todo ? `<button class="btn cp-todos" data-cp-todos>Ver los ${pend.length}</button>` : ""}`;
}

export function pinta(raiz, { abreFicha }) {
  const yo = yoMismo(), el = sujetoActual(), mias = propias(), suyas = entradas();
  const af = afinidad(mias, suyas), { pares, conNota } = cruza(mias, suyas);
  const tengo = new Set(mias.map((e) => e.mediaId).filter(Boolean));
  const suyos = new Set(suyas.map((e) => e.mediaId).filter(Boolean));
  const discrepan = [...conNota].filter((p) => Math.abs(p.d) >= 0.5).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
  const coinciden = [...conNota].filter((p) => Math.abs(p.d) < 0.5 && p.m.nota >= 8).sort((a, b) => (b.m.nota + b.s.nota) - (a.m.nota + a.s.nota)).slice(0, 8);
  const teFalta = suyas.filter((e) => e.mediaId && !tengo.has(e.mediaId) && e.nota >= 8.5).sort((a, b) => b.nota - a.nota).slice(0, 8);
  const leFalta = mias.filter((e) => e.mediaId && !suyos.has(e.mediaId) && e.nota >= 8.5).sort((a, b) => b.nota - a.nota).slice(0, 8);
  const pend = pares.filter((p) => p.m.estado === "pendiente" && p.s.estado === "pendiente");
  if (sorteo.con !== el.id) sorteo = { con: el.id, uid: null, salidos: [], todo: false };
  const gs = porGenero(mias.filter((e) => HECHO.has(e.estado)), suyas.filter((e) => HECHO.has(e.estado)));
  const aps = porApartados(pares);
  const mMia = media(conNota.map((p) => p.m.nota)), mSuya = media(conNota.map((p) => p.s.nota));
  const quien = (p) => `<span class="cp-av ${claseMarco(p)}">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc((p.nombre[0] || "?").toUpperCase())}</span>`}</span><b>${esc(p.nombre)}</b>`;

  raiz.innerHTML = `
  <header class="vista-cab"><h1 class="vista-tit"><span>Comparar</span><i>比較</i></h1></header>
  <section class="panel esquinas cp-cab">
    <div class="cp-op">${quien(yo)}<small>${mias.length} <span>registros</span></small></div>
    <div class="cp-centro"><b>${af.pct == null ? "—" : af.pct}${af.pct == null ? "" : "<small>%</small>"}</b><span>afinidad</span>
      <em title="Si os gustan más las mismas cosas, aunque uno puntúe todo más alto. 50 % = ni fu ni fa; con pocas notas en común se queda cerca del 50 %.">${af.pct == null ? `faltan notas en común (${af.n} de 3)` : `${af.n} notas en común · ${af.pct >= 75 ? "mismos gustos" : af.pct >= 58 ? "gustos parecidos" : af.pct > 42 ? "ni fu ni fa" : af.pct > 25 ? "gustos distintos" : "gustos opuestos"}`}</em></div>
    <div class="cp-op">${quien(el)}<small>${suyas.length} <span>registros</span></small></div>
    <dl class="cp-cifras">
      <div><dt>En común</dt><dd>${pares.length}</dd></div>
      <div><dt>Tu media en lo común</dt><dd>${n2(mMia)}</dd></div>
      <div><dt>La suya</dt><dd>${n2(mSuya)}</dd></div>
      <div><dt>Solo tuyos</dt><dd>${mias.filter((e) => e.mediaId && !suyos.has(e.mediaId)).length}</dd></div>
      <div><dt>Solo suyos</dt><dd>${suyas.filter((e) => e.mediaId && !tengo.has(e.mediaId)).length}</dd></div>
    </dl>
  </section>
  <div class="cp-rejilla">
    ${pend.length ? `<section class="panel cp-panel" id="cp-juntos">${juntosHtml(pend)}</section>` : ""}
    ${panel("Donde más discrepáis", "対立", discrepan, parDe, "Ninguna nota se aleja medio punto.")}
    ${panel("Os gusta a los dos", "共鳴", coinciden, parDe, "Aún no coincidís en ningún 8 o más.")}
    ${panel("Le encantó y no lo tienes", "未見", teFalta, (e) => suelto(e, "s"), "Nada con un 8,5 o más que no tengas.")}
    ${panel("Para recomendarle", "推薦", leFalta, (e) => suelto(e, "m"), "Todo lo que te encantó ya lo tiene.")}
    ${gs.length ? `<section class="panel cp-panel"><h2 class="p-tit"><span>Por géneros</span><i>ジャンル</i><small>nota media</small></h2>
      <ul class="cp-gen">${gs.map((x) => `<li><span>${esc(genero(x.g))}</span>
        <div><i class="tu" style="width:${x.yo * 10}%"></i><em>${n2(x.yo)}</em></div><div><i class="el" style="width:${x.el * 10}%"></i><em>${n2(x.el)}</em></div></li>`).join("")}</ul>
      <p class="cp-ley"><i class="tu"></i>Tú <i class="el"></i>${esc(el.nombre)}</p></section>` : ""}
    ${aps.length ? panel("Os encanta a los dos", "絶賛", aps, aparDe, "") : ""}
  </div>`;

  const caja = raiz.querySelector("#cp-juntos");
  caja?.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-cp-azar]")) {
      const pool = poolJuntos(pend), e = elige([...mias, ...suyas], pool, sorteo.salidos);
      if (!e) return;
      sorteo.uid = e.uid; sorteo.salidos = [...sorteo.salidos, e.uid].slice(-Math.max(1, pool.length - 1));
    } else if (ev.target.closest("[data-cp-todos]")) sorteo.todo = true;
    else return;
    const azar = Boolean(ev.target.closest("[data-cp-azar]"));
    caja.innerHTML = juntosHtml(pend);
    if (!azar) return;
    caja.querySelector("[data-cp-azar]").focus({ preventScroll: true });
    if (!reducido()) caja.querySelector(".qv-carta").classList.add("sale");
  });
  // Delegado: «Para ver juntos» se repinta por dentro
  raiz.querySelector(".cp-rejilla").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-cp]");
    if (!b) return;
    const [de, uid] = b.dataset.cp.split(":");
    const e = (de === "m" ? mias : suyas).find((x) => x.uid === uid);
    if (!e) return;
    // Lo suyo que no tienes se abre como ficha nueva, lista para apuntarla
    if (de === "s" && e.media) return abrePrevia(e.media);
    abreFicha(e.uid);
  });
}

function panel(titulo, jp, l, fila, vacio) {
  return `<section class="panel cp-panel"><h2 class="p-tit"><span>${titulo}</span><i>${jp}</i><small>${l.length || ""}</small></h2>
    ${l.length ? `<ul class="cp-lista">${l.map((x) => `<li>${fila(x)}</li>`).join("")}</ul>` : `<p class="tenue">${vacio}</p>`}</section>`;
}
const cuerpo = (e, pie) => `<span class="cp-img">${cartel(e)}</span><span class="cp-t"><b>${esc(e.titulo)}</b><small>${pie}</small></span>`;
function parDe({ m, s, d }) {
  const txt = Math.abs(d) < 0.05 ? "la misma nota" : d > 0 ? `tú ${fmtNota(+d.toFixed(1)).replace(".", ",")} más` : `tú ${fmtNota(+(-d).toFixed(1)).replace(".", ",")} menos`;
  return `<button data-cp="m:${esc(m.uid)}">${cuerpo(m, txt)}<span class="cp-notas">${nota(m.nota)}<i>vs</i>${nota(s.nota)}</span></button>`;
}
function suelto(e, de, conNota = true, sinEstado = false) {
  return `<button data-cp="${de}:${esc(e.uid)}">${cuerpo(e, esc([sinEstado ? formato(e.media) || infoTipo(e.tipo).nombre : ESTADOS[e.estado]?.nombre, e.media?.seasonYear].filter(Boolean).join(" · ")))}${conNota ? `<span class="cp-notas">${nota(e.nota)}</span>` : ""}</button>`;
}
