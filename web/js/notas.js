// 1.0 (A): notas por episodio. Una nota corta pegada a un episodio (o capítulo)
// que solo lee quien ya ha llegado hasta ahí. Lo impone la base de datos con tu
// propio progreso (kiroku_notas), no la web: aquí solo se pinta lo que llega.
// En la ficha, la sección «Notas por episodio» (escribir, leer, contestar,
// borrar); en Hoy, al sumar un episodio que tiene notas de otros, un aviso.
import * as Hitos from "./hitos.js";
import { esc, aviso, seLee, totalDe, reducido, queFallo, fmtNota, rango } from "./ui.js";
import { porMedia, pendientes, escuchaCola } from "./almacen.js";
import * as nube from "./nube.js";
import * as social from "./social.js";

const terminado = (e) => e && (e.estado === "visto" || e.estado === "revisto");
// Hasta dónde has llegado (el episodio más alto en el que puedes leer y escribir)
export function llegado(e) {
  if (!e) return 0;
  if (terminado(e)) return Math.max(totalDe(e) || 0, e.progreso || 0) || 100000;
  return e.progreso || 0;
}
const corta = (e) => seLee(e) ? "cap." : "ep.";
const larga = (e) => seLee(e) ? "capítulo" : "episodio";
const cuando = (iso) => {
  const d = new Date(iso), hoy = new Date();
  if (d.toDateString() === hoy.toDateString()) return "hoy";
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (d.toDateString() === ayer.toDateString()) return "ayer";
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}) });
};
const avatar = (p) => p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc((p.nombre || "?")[0])}</span>`;

// Puntuación opcional del episodio: 0 a 10, de medio en medio; vacía, sin puntuar
const leePuntos = (v) => { const t = String(v || "").trim().replace(",", "."); if (!t) return null; const n = Math.round(+t * 2) / 2; return n >= 0 && n <= 10 ? n : NaN; };
const casillaPuntos = (n) => `<label class="nt-ep-in"><span>Tu nota</span><input type="text" name="nota" inputmode="decimal" maxlength="4" placeholder="–" value="${n == null ? "" : fmtNota(+n)}" title="De 0 a 10, si quieres"></label>`;
// Lo escrito en un formulario: { texto, puntos } o null (ya avisado)
function lo(f) {
  const texto = f.querySelector("textarea").value.trim(), puntos = f.nota ? leePuntos(f.nota.value) : null;
  if (Number.isNaN(puntos)) { aviso("La puntuación va de 0 a 10, de medio en medio."); return null; }
  return texto || puntos != null ? { texto, puntos } : null;
}
// Las letras, solo cerca del límite
const cuentaLetras = (f) => { const t = f.querySelector("textarea"), n = f.querySelector(".nt-cuenta"); const pon = () => { n.hidden = t.value.length < 420; n.textContent = `${t.value.length}/500`; }; t.addEventListener("input", pon); pon(); };

function nota(n, e, { respuesta = false, puntua = false } = {}) {
  const p = n.autor, puedeBorrar = n.mia || social.esAdmin();
  return `<article class="nt-n${respuesta ? " nt-r" : ""}${n.mia ? " nt-mia" : ""}" data-nota="${esc(n.id)}">
    <a class="nt-av" href="#/@${esc(p.alias)}" data-cierra-ficha>${avatar(p)}</a>
    <div class="nt-c"><div class="nt-cab"><a href="#/@${esc(p.alias)}" data-cierra-ficha><b>${esc(p.nombre)}</b></a><small>${cuando(n.creado)}${n.editado ? " · editada" : ""}</small>${n.nota == null ? "" : `<em class="nt-pts ${rango(+n.nota).clase}" title="Su nota al ${larga(e)}">${fmtNota(+n.nota)}</em>`}</div>
      ${n.texto ? `<p class="nt-t">${esc(n.texto)}</p>` : ""}
      <div class="nt-acc">${!respuesta && !social.baneado() ? `<button type="button" data-contesta="${esc(n.id)}">Contestar</button>` : ""}${n.mia && puntua && !social.baneado() ? `<button type="button" data-edita-nota="${esc(n.id)}">Editar</button>` : ""}${puedeBorrar ? `<button type="button" class="nt-borra" data-borra-nota="${esc(n.id)}">${n.mia ? "Borrar" : "Borrar (admin)"}</button>` : ""}</div>
    </div></article>`;
}

function html(datos, e) {
  const raices = datos.notas.filter((n) => !n.responde_a), resp = datos.notas.filter((n) => n.responde_a);
  const porEp = new Map();
  for (const n of raices) porEp.set(n.episodio, [...(porEp.get(n.episodio) || []), n]);
  const nBloq = datos.bloqueadas.reduce((a, b) => a + b.n, 0), hasta = llegado(e), total = totalDe(e);
  const max = terminado(e) && !total ? 100000 : hasta;
  const pie = [raices.length ? `${raices.length} ${raices.length === 1 ? "nota" : "notas"}` : "", nBloq ? `${nBloq} más adelante` : ""].filter(Boolean).join(" · ");
  const form = social.baneado()
    ? `<p class="nt-aviso">禁 Estás baneado: mientras dure, no puedes dejar notas.</p>`
    : hasta < 1 ? ""
    : `<form class="nt-form" data-nt-form hidden>
        <div class="nt-datos"><label class="nt-ep-in"><span>${seLee(e) ? "Capítulo" : "Episodio"}</span><input type="number" name="ep" min="1" max="${max}" value="${Math.min(Math.max(e.progreso || 1, 1), max)}" inputmode="numeric" required></label>${datos.puntua ? casillaPuntos(null) : ""}</div>
        <textarea name="texto" rows="2" maxlength="500" ${datos.puntua ? "" : "required"} placeholder="Lo que te pareció" title="Solo la lee quien haya llegado a ese ${larga(e)}"></textarea>
        <div class="nt-form-pie"><small class="nt-cuenta" hidden></small><button type="button" class="enlace" data-nt-cierra>Cancelar</button><button class="btn primario" type="submit">Guardar</button></div>
      </form>`;
  // Sin empezar y sin notas de nadie, no hay nada que enseñar ni que hacer
  if (hasta < 1 && !raices.length && !nBloq && !social.baneado()) return "";
  return `<section class="fi-sec nt"><h3 class="p-tit"><span>Notas por ${larga(e)}</span><i>話</i>${pie ? `<small>${pie}</small>` : ""}${form.startsWith("<form") ? `<button type="button" class="btn nt-abre" data-nt-abre>Dejar nota</button>` : ""}</h3>
    ${form}
    ${raices.length ? `<div class="nt-lista">${[...porEp].map(([ep, l]) => `<div class="nt-ep"><h4>${corta(e)} ${ep}</h4>${l.map((n) => `${nota(n, e, datos)}${resp.filter((r) => r.responde_a === n.id).map((r) => nota(r, e, { ...datos, respuesta: true })).join("")}`).join("")}</div>`).join("")}</div>`
      : ""}
    ${nBloq ? `<p class="nt-bloq"><span aria-hidden="true">鍵</span> ${nBloq === 1 ? "Hay 1 nota" : `Hay ${nBloq} notas`} más adelante (${datos.bloqueadas.map((b) => `${corta(e)} ${b.episodio}`).join(", ")}): se abren al llegar.</p>` : ""}
  </section>`;
}

// Monta la sección en `caja` (#fi-notas de la ficha) para el título `mediaId`,
// si lo tienes en tu archivo. Sin la migración, no sale nada.
export async function enFicha(caja, mediaId, { alCerrar, centra = false } = {}) {
  if (!caja || !mediaId || !nube.hayNotas()) return;
  const e = porMedia(mediaId);
  if (!e) return;
  let datos;
  try { datos = await nube.notas(mediaId); } catch { return; }
  if (!datos || !caja.isConnected) return;
  pinta(caja, mediaId, datos, { alCerrar });
  marcaSegmentos(caja, datos);
  if (centra) caja.scrollIntoView({ block: "start", behavior: reducido() ? "auto" : "smooth" });
  // Al guardarse un cambio de tu progreso, puede que se abran notas nuevas
  const visto = () => { const x = porMedia(mediaId); return x ? `${x.progreso}|${x.estado}` : ""; };
  let ultimo = visto();
  const quita = escuchaCola((estado) => {
    if (!caja.isConnected) { quita(); return; }
    if (estado !== "guardado" || visto() === ultimo) return;
    ultimo = visto();
    nube.notas(mediaId).then((d) => { if (d && caja.isConnected) { pinta(caja, mediaId, d, { alCerrar }); marcaSegmentos(caja, d); } }).catch(() => {});
  });
}

// Los episodios con notas que puedes leer, marcados en la fila de segmentos
function marcaSegmentos(caja, datos) {
  const d = caja.closest("dialog") || document;
  const eps = new Set(datos.notas.filter((n) => !n.responde_a).map((n) => n.episodio));
  d.querySelectorAll(".reg-segs [data-seg]").forEach((s) => s.classList.toggle("nt-con", eps.has(+s.dataset.seg)));
}

function pinta(caja, mediaId, datos, { alCerrar }) {
  const e = porMedia(mediaId);
  if (!e) { caja.innerHTML = ""; return; }
  caja.innerHTML = html(datos, e);
  const recarga = async (aviso1) => {
    try { const d = await nube.notas(mediaId); if (d && caja.isConnected) { pinta(caja, mediaId, d, { alCerrar }); marcaSegmentos(caja, d); } } catch {}
    if (aviso1) aviso(aviso1);
  };
  const f = caja.querySelector("[data-nt-form]");
  if (f) {
    cuentaLetras(f);
    // 25-12: el formulario, plegado hasta pulsar «Dejar nota»
    const abre = caja.querySelector("[data-nt-abre]"), pon = (si) => { f.hidden = !si; abre.hidden = si; (si ? f.texto : abre).focus(); };
    abre.addEventListener("click", () => pon(true));
    f.querySelector("[data-nt-cierra]").addEventListener("click", () => pon(false));
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const ep = Math.trunc(+f.ep.value), b = f.querySelector("button[type=submit]");
      const x = lo(f);
      if (!x) return;
      if (!(ep >= 1) || ep > +f.ep.max) { aviso(`Solo en un ${larga(e)} al que ya has llegado (hasta el ${llegado(e)}).`); return; }
      b.disabled = true;
      try { await nube.escribeNota(mediaId, ep, x.texto, null, x.puntos); Hitos.marca("notas"); await recarga(`Nota guardada en el ${larga(e)} ${ep}.`); }
      catch (err) { aviso(queFallo(err)); b.disabled = false; }
    });
  }
  // Uno solo para la caja (se repinta dentro): onclick, no addEventListener
  caja.onclick = async (ev) => {
    const c = ev.target.closest("[data-contesta]"), bo = ev.target.closest("[data-borra-nota]"), ed = ev.target.closest("[data-edita-nota]"), a = ev.target.closest("[data-cierra-ficha]");
    if (a) { alCerrar?.(); return; }
    if (c) {
      const art = c.closest(".nt-n");
      if (art.nextElementSibling?.matches(".nt-resp-form")) { art.nextElementSibling.remove(); return; }
      art.insertAdjacentHTML("afterend", `<form class="nt-resp-form"><textarea rows="2" maxlength="500" required placeholder="Tu respuesta"></textarea><div class="nt-form-pie"><button type="button" class="enlace" data-cancela>Cancelar</button><button class="btn" type="submit">Contestar</button></div></form>`);
      const rf = art.nextElementSibling;
      rf.querySelector("textarea").focus();
      rf.querySelector("[data-cancela]").addEventListener("click", () => rf.remove());
      rf.addEventListener("submit", async (e2) => {
        e2.preventDefault();
        const tx = rf.querySelector("textarea").value, b = rf.querySelector("button[type=submit]");
        if (!tx.trim()) return;
        b.disabled = true;
        try { await nube.escribeNota(null, null, tx, c.dataset.contesta); await recarga("Respuesta guardada."); }
        catch (err) { aviso(queFallo(err)); b.disabled = false; }
      });
      return;
    }
    if (ed) {
      const n = datos.notas.find((x) => x.id === ed.dataset.editaNota), cuerpo = ed.closest(".nt-c");
      cuerpo.innerHTML = `<form class="nt-form nt-edita">${n.responde_a ? "" : `<div class="nt-datos">${casillaPuntos(n.nota)}</div>`}<textarea rows="3" maxlength="500" aria-label="Tu nota">${esc(n.texto)}</textarea>
        <div class="nt-form-pie"><small class="nt-cuenta" hidden></small><button type="button" class="enlace" data-cancela>Cancelar</button><button class="btn primario" type="submit">Guardar</button></div></form>`;
      const f2 = cuerpo.querySelector("form");
      cuentaLetras(f2);
      f2.querySelector("textarea").focus();
      f2.querySelector("[data-cancela]").addEventListener("click", () => pinta(caja, mediaId, datos, { alCerrar }));
      f2.addEventListener("submit", async (e2) => {
        e2.preventDefault();
        const x = lo(f2), b = f2.querySelector("button[type=submit]");
        if (!x) return;
        b.disabled = true;
        try { await nube.editaNota(n.id, x.texto, x.puntos); await recarga(); }
        catch (err) { aviso(queFallo(err)); b.disabled = false; }
      });
      return;
    }
    if (bo) {
      // Dos toques: el primero pregunta (3 s)
      if (!bo.classList.contains("confirma")) {
        bo.classList.add("confirma"); const antes = bo.textContent; bo.textContent = "¿Seguro? Toca otra vez";
        setTimeout(() => { if (bo.isConnected) { bo.classList.remove("confirma"); bo.textContent = antes; } }, 3000);
        return;
      }
      try { await nube.borraNota(bo.dataset.borraNota); await recarga("Nota borrada."); } catch (err) { aviso(queFallo(err)); }
    }
  };
}

// ── Hoy: al llegar a un episodio con notas de otros, un aviso ────────────
// Espera a que se guarde el progreso (la base de datos lo mira para abrirlas) y
// junta los +1 seguidos del mismo título.
const esperando = new Map();   // uid → { desde, hasta, t }
export function alLlegar(e, desde, hasta) {
  if (!e?.mediaId || !nube.hayNotas() || hasta <= desde) return;
  const ya = esperando.get(e.uid);
  clearTimeout(ya?.t);
  const x = { desde: Math.min(ya?.desde ?? desde, desde), hasta, t: null };
  x.t = setTimeout(() => mira(e.uid, e.mediaId), 1200);
  esperando.set(e.uid, x);
}
function mira(uid, mediaId) {
  if (pendientes() > 0) {
    const quita = escuchaCola((estado) => { if (estado === "guardado") { quita(); mira(uid, mediaId); } });
    return;
  }
  const x = esperando.get(uid);
  esperando.delete(uid);
  if (!x) return;
  nube.notas(mediaId).then((d) => {
    const e = porMedia(mediaId);
    if (!d || !e) return;
    const nuevas = d.notas.filter((n) => !n.responde_a && !n.mia && n.episodio > x.desde && n.episodio <= x.hasta);
    if (!nuevas.length) return;
    const eps = [...new Set(nuevas.map((n) => n.episodio))], quien = [...new Set(nuevas.map((n) => n.autor.nombre))];
    const texto = nuevas.length === 1 ? `${quien[0]} dejó una nota en el ${larga(e)} ${eps[0]}`
      : `${nuevas.length} notas en ${eps.length === 1 ? `el ${larga(e)} ${eps[0]}` : `los ${larga(e)}s ${eps.join(", ")}`} (${quien.slice(0, 2).join(", ")}${quien.length > 2 ? "…" : ""})`;
    aviso(texto, { cabecera: e.titulo, accion: "Leer", alPulsar: () => import("./ficha.js").then((f) => f.abreEnNotas(e.uid)) });
  }).catch(() => {});
}
