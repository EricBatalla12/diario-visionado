// 04 · TIER — la tier list sale sola de tus notas. Se puede acotar por año y
// por tipo, y ver por sagas (cada saga, una sola portada con la nota media de
// sus temporadas puntuadas). Al pasar el ratón o con el teclado sale el título
// sobre la portada; con el dedo, el primer toque lo enseña y el segundo abre la
// ficha (fase 3, 25-12). Sin portada, el título está siempre.
import { esc, cartel, RANGOS, fmtNota, TIPOS } from "../ui.js";
import { entradas, esPropio, sujetoActual } from "../almacen.js";
import { ponModo } from "./archivo.js";

const NOMBRES = { "EX": "Obra maestra", "S+": "Leyenda", "S": "Brutal", "A": "Muy bueno", "B": "Bueno", "C": "Cumple", "D": "Flojo", "F": "Basura" };
let anio = "todos", tipo = "todos";
const CLAVE_SAGAS = "kiroku:tier-sagas";
let porSagas = false;
try { porSagas = localStorage.getItem(CLAVE_SAGAS) === "1"; } catch {}

// Junta las temporadas puntuadas de cada saga: nota media, portada y ficha
// de la última temporada. Una saga con una sola temporada puntuada se queda
// como está.
function agrupaSagas(lista) {
  const grupos = new Map(), out = [];
  for (const e of lista) {
    const id = e.media?.saga?.id;
    if (!id) { out.push(e); continue; }
    if (!grupos.has(id)) grupos.set(id, []);
    grupos.get(id).push(e);
  }
  for (const ms of grupos.values()) {
    if (ms.length < 2) { out.push(ms[0]); continue; }
    const ultima = ms.reduce((a, b) => (b.media.saga.n > a.media.saga.n ? b : a));
    const nota = Math.round(ms.reduce((a, e) => a + e.nota, 0) / ms.length * 10) / 10;
    out.push({ ...ultima, nota, titulo: ultima.media.saga.t || ultima.titulo, temporadas: ms.length });
  }
  return out;
}

// Sin nota (Eric, 3-12): solo lo terminado que no tiene nota; con ⧉ Sagas,
// una portada por saga (la última temporada)
function sinNota(lista) {
  const vistos = new Map();
  for (const e of lista) {
    const id = porSagas && e.media?.saga?.id;
    if (!id) { vistos.set(e.uid, e); continue; }
    const ya = vistos.get("s" + id);
    if (!ya || (e.media.saga.n || 0) > (ya.media.saga.n || 0)) vistos.set("s" + id, { ...e, titulo: e.media.saga.t || e.titulo });
  }
  return [...vistos.values()];
}

export function pinta(raiz, { abreFicha }) {
  const todo = entradas();
  const todas = todo.filter((e) => e.nota != null);
  const anios = [...new Set(todas.map((e) => e.anio).filter(Boolean))].sort((a, b) => b - a);
  if (anio !== "todos" && !anios.includes(+anio)) anio = "todos";   // el año elegido en otro archivo
  const filtradas = todas.filter((e) => (anio === "todos" || String(e.anio) === anio) && (tipo === "todos" || e.tipo === tipo));
  const lista = (porSagas ? agrupaSagas(filtradas) : filtradas).sort((a, b) => b.nota - a.nota);
  // Con nota en alguna temporada, la saga ya está arriba: aquí no se repite
  const conNota = new Set(todas.map((e) => e.media?.saga?.id).filter(Boolean));
  const sin = sinNota(todo.filter((e) => e.nota == null && (e.estado === "visto" || e.estado === "revisto")
    && (anio === "todos" || String(e.anio) === anio) && (tipo === "todos" || e.tipo === tipo)
    && !(porSagas && conNota.has(e.media?.saga?.id))));

  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Ranking</span><i>格付け</i></h1>
    <!-- 22-12: el Ranking es una vista del Archivo: el mismo conmutador -->
    <div class="conmuta tier-conmuta" role="group" aria-label="Vista">
      <a href="${esPropio() ? "#/archivo" : `#/@${esc(sujetoActual().alias)}/archivo`}" data-modo-arch="cartas" title="Cartas" aria-label="Ver en cartas">▦</a>
      <a href="${esPropio() ? "#/archivo" : `#/@${esc(sujetoActual().alias)}/archivo`}" data-modo-arch="dossier" title="Dossier" aria-label="Ver en lista">☰</a>
      <button class="on" aria-pressed="true" title="Ranking" aria-label="Ranking"><svg class="ic-rank" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21v-8h5v8M9.5 21V4h5v17M15 21v-5h5v5"/></svg></button>
    </div>
    <div class="tier-filtros">
      <div class="chips tf-anios" role="group" aria-label="Año">
        ${["todos", ...anios.map(String)].map((a) => `<button class="chip ${anio === a ? "on" : ""}" data-a="${a}">${a === "todos" ? "Siempre" : a}</button>`).join("")}
      </div>
      <div class="chips tf-tipos" role="group" aria-label="Tipo">
        ${["todos", ...Object.keys(TIPOS)].map((t) => `<button class="chip ${tipo === t ? "on" : ""}" data-t="${t}">${t === "todos" ? "Todo" : TIPOS[t].nombre}</button>`).join("")}
        <button class="chip chip-sagas ${porSagas ? "on" : ""}" data-sagas aria-pressed="${porSagas}" title="Una portada por saga, con la nota media de sus temporadas">⧉ Sagas</button>
      </div>
    </div>
  </header>
  <section class="tiers">
    ${RANGOS.map((r, i) => {
      const hasta = i ? RANGOS[i - 1].min : 99;
      const items = lista.filter((e) => e.nota >= r.min && e.nota < hasta);
      return `<div class="tier ${r.clase}">
        <div class="tier-et"><b>${r.r}</b><small>${NOMBRES[r.r]}</small>${items.length ? `<em>${items.length}</em>` : ""}</div>
        <div class="tier-items">${items.map((e) => `<button class="tier-c holo ${e.temporadas ? "tier-saga" : ""}" data-uid="${esc(e.uid)}"
          data-t="${esc(e.titulo)}" data-n="${fmtNota(e.nota)}${e.temporadas ? ` · media de ${e.temporadas} temporadas` : ""}"
          aria-label="${esc(e.titulo)}, nota ${fmtNota(e.nota)}${e.temporadas ? `, media de ${e.temporadas} temporadas` : ""}">
          ${cartel(e)}${e.temporadas ? `<b class="tier-n">×${e.temporadas}</b>` : ""}<span>${fmtNota(e.nota)}</span></button>`).join("") || `<span class="tier-vacio">—</span>`}</div>
      </div>`;
    }).join("")}
    ${sin.length ? `<div class="tier tier-sin">
      <div class="tier-et"><b>—</b><small>Sin nota</small><em>${sin.length}</em></div>
      <div class="tier-items">${sin.map((e) => `<button class="tier-c" data-uid="${esc(e.uid)}" data-t="${esc(e.titulo)}" data-n="sin nota" aria-label="${esc(e.titulo)}, sin nota">${cartel(e)}</button>`).join("")}</div>
    </div>` : ""}
    <div class="tier-globo" id="tier-globo" role="status" hidden></div>
  </section>`;

  raiz.querySelectorAll("[data-modo-arch]").forEach((a) => a.addEventListener("click", () => ponModo(a.dataset.modoArch)));
  raiz.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => { anio = b.dataset.a; pinta(raiz, { abreFicha }); }));
  raiz.querySelectorAll(".tf-tipos [data-t]").forEach((b) => b.addEventListener("click", () => { tipo = b.dataset.t; pinta(raiz, { abreFicha }); }));
  raiz.querySelector("[data-sagas]").addEventListener("click", () => {
    porSagas = !porSagas;
    try { localStorage.setItem(CLAVE_SAGAS, porSagas ? "1" : "0"); } catch {}
    pinta(raiz, { abreFicha });
  });
  conectaTitulos(raiz.querySelector(".tiers"), abreFicha);
}

// Una sola etiqueta para todas las portadas: dentro de la portada (47-64 px) el
// título no se leía.
function conectaTitulos(caja, abreFicha) {
  const globo = caja.querySelector(".tier-globo");
  let dedo = false, tocada = null;
  const quita = () => { globo.hidden = true; tocada = null; };
  const pon = (b) => {
    if (b.querySelector(".cartel-gen")) { quita(); return false; }   // ya lleva el título puesto
    globo.innerHTML = `<b>${esc(b.dataset.t)}</b><small>${esc(b.dataset.n)}${dedo ? " · toca otra vez para abrir" : ""}</small>`;
    globo.hidden = false;
    // Encima de la portada, sin salirse por los lados; en la primera fila, si no cabe, debajo
    const c = caja.getBoundingClientRect(), r = b.getBoundingClientRect(), w = globo.offsetWidth, h = globo.offsetHeight;
    globo.style.left = `${Math.max(0, Math.min(r.left + r.width / 2 - w / 2 - c.left, c.width - w))}px`;
    globo.style.top = `${(r.top - h - 6 > 72 ? r.top - h - 6 : r.bottom + 6) - c.top}px`;
    return true;
  };
  caja.addEventListener("pointerdown", (ev) => { dedo = ev.pointerType === "touch"; });
  caja.addEventListener("keydown", (ev) => { dedo = false; if (ev.key === "Escape") quita(); });
  caja.addEventListener("pointerover", (ev) => { if (ev.pointerType === "touch") return; const b = ev.target.closest("[data-uid]"); b ? pon(b) : quita(); });
  caja.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch") quita(); });
  caja.addEventListener("focusin", (ev) => { const b = ev.target.closest("[data-uid]"); if (b && !dedo) pon(b); });
  caja.addEventListener("focusout", () => { if (!dedo) quita(); });
  caja.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-uid]");
    if (!b) return quita();
    if (dedo && tocada !== b && pon(b)) { tocada = b; return; }
    quita();
    abreFicha(b.dataset.uid);
  });
}
