// 1.0 (F): reacciones con emoji a lo que termina otro. Cinco fijas, una por
// persona y entrada. En la actividad de Gente y en la ficha de lo que ha
// terminado otro, la fila de emojis (con su número; tocar uno pone el tuyo,
// tocarlo otra vez lo quita); en la ficha de lo tuyo, quién ha reaccionado; al
// entrar, un aviso con lo nuevo. Las reglas las pone la base de datos.
import * as Hitos from "./hitos.js";
import { esc, aviso, reducido, queFallo } from "./ui.js";
import { yoMismo } from "./almacen.js";
import * as nube from "./nube.js";

export const EMOJIS = [["fuego", "🔥", "Fuego"], ["llora", "😭", "Me ha hecho llorar"], ["risa", "😂", "Qué risa"], ["susto", "😱", "Impactante"], ["amor", "❤️", "Me encanta"]];
const glifo = (k) => EMOJIS.find((e) => e[0] === k)?.[1] || "";
const terminado = (estado) => estado === "visto" || estado === "revisto";
export const puede = (estado) => terminado(estado) && nube.hayBloqueos();

// El hueco de una entrada: <div class="rx" data-rx="id"></div>
export const hueco = (entrada) => `<div class="rx" data-rx="${esc(entrada)}"></div>`;

function fila(r, abierta) {
  const cuenta = r?.cuenta || {}, mia = r?.mia || null;
  const visibles = abierta ? EMOJIS : EMOJIS.filter(([k]) => cuenta[k]);
  return `${visibles.map(([k, g, t]) => `<button type="button" class="rx-e${mia === k ? " on" : ""}" data-emoji="${k}" aria-pressed="${mia === k}" title="${esc(t)}"><span aria-hidden="true">${g}</span>${cuenta[k] ? `<b>${cuenta[k]}</b>` : ""}<span class="solo-lector">${esc(t)}</span></button>`).join("")}
    ${abierta ? "" : `<button type="button" class="rx-mas" data-rx-abre title="Reaccionar" aria-label="Reaccionar">${visibles.length ? "＋" : "＋ Reaccionar"}</button>`}`;
}

// Pinta y conecta todos los huecos [data-rx] de `raiz` (una sola petición)
export async function monta(raiz) {
  const huecos = raiz ? [...raiz.querySelectorAll("[data-rx]")] : [];
  if (!huecos.length || !nube.hayBloqueos()) return;
  let datos;
  try { datos = await nube.reacciones(huecos.map((h) => h.dataset.rx)); } catch { return; }
  if (!datos) { huecos.forEach((h) => h.remove()); return; }
  const mapa = new Map(datos.map((r) => [r.entrada, r]));
  for (const h of huecos) if (h.isConnected) conecta(h, mapa.get(h.dataset.rx) || { entrada: h.dataset.rx, cuenta: {}, mia: null });
}

function conecta(h, r, abierta = false) {
  h.innerHTML = fila(r, abierta);
  h.onclick = async (ev) => {
    if (ev.target.closest("[data-rx-abre]")) { conecta(h, r, true); h.querySelector(".rx-e")?.focus(); return; }
    const b = ev.target.closest("[data-emoji]");
    if (!b || h.dataset.ocupado) return;
    const k = b.dataset.emoji, antes = structuredClone(r), nuevo = r.mia === k ? null : k;
    // Al momento; si la base de datos dice que no, se deshace
    const c = { ...r.cuenta };
    if (r.mia) c[r.mia] = Math.max(0, (c[r.mia] || 0) - 1);
    if (nuevo) c[nuevo] = (c[nuevo] || 0) + 1;
    for (const x of Object.keys(c)) if (!c[x]) delete c[x];
    r = { ...r, cuenta: c, mia: nuevo };
    conecta(h, r);
    h.dataset.ocupado = "1";
    try { await nube.reacciona(r.entrada, nuevo); if (nuevo) Hitos.marca("reacciones"); }
    catch (err) { r = antes; conecta(h, r); aviso(queFallo(err)); }
    delete h.dataset.ocupado;
  };
}

// En la ficha de lo tuyo terminado: quién ha reaccionado
export async function enFichaPropia(nodo, entrada, { centra = false } = {}) {
  if (!nodo || !nube.hayBloqueos()) return;
  let datos;
  try { datos = await nube.reacciones([entrada]); } catch { return; }
  const r = datos?.[0];
  if (!r?.quien?.length || !nodo.isConnected) return;
  const resumen = EMOJIS.filter(([k]) => r.cuenta[k]).map(([k, g]) => `<span>${g} <b>${r.cuenta[k]}</b></span>`).join("");
  nodo.innerHTML = `<section class="fi-sec rx-ficha"><h3 class="p-tit"><span>Reacciones</span><i>反応</i><small class="rx-resumen">${resumen}</small></h3>
    <ul class="rx-quien">${r.quien.map((q) => `<li><a href="#/@${esc(q.autor.alias)}" data-cierra-ficha><span class="rx-av">${q.autor.avatar_url ? `<img src="${esc(q.autor.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc((q.autor.nombre || "?")[0])}</span>`}<i aria-hidden="true">${glifo(q.emoji)}</i></span><b>${esc(q.autor.nombre)}</b></a></li>`).join("")}</ul></section>`;
  nodo.querySelectorAll("[data-cierra-ficha]").forEach((a) => a.addEventListener("click", () => nodo.closest("dialog")?.close()));
  if (centra) nodo.scrollIntoView({ block: "center", behavior: reducido() ? "auto" : "smooth" });
}

// Al entrar: lo nuevo desde la última vez (en este navegador; la primera vez, 3 días)
const clave = () => `kiroku:reac-visto:${yoMismo()?.id}`;
export async function avisaNuevas() {
  if (!nube.hayBloqueos() || !yoMismo()) return;
  let desde;
  try { desde = localStorage.getItem(clave()); } catch {}
  desde ||= new Date(Date.now() - 3 * 864e5).toISOString();
  let l;
  try { l = await nube.reaccionesNuevas(desde); } catch { return; }
  if (!l) return;
  try { localStorage.setItem(clave(), new Date().toISOString()); } catch {}
  if (!l.length) return;
  const x = l[0], em = (x.emojis || []).map(glifo).join("");
  const texto = x.n === 1 ? `${x.nombres[0]} reaccionó ${em} a que terminaras «${x.titulo}»`
    : `${x.n} reacciones ${em} a que terminaras «${x.titulo}»${x.nombres?.length ? ` (${x.nombres.slice(0, 2).join(", ")}${x.n > 2 ? "…" : ""})` : ""}`;
  aviso(texto + (l.length > 1 ? `, y a ${l.length - 1} ${l.length === 2 ? "título más" : "títulos más"}` : ""), { accion: "Ver", alPulsar: () => import("./ficha.js").then((f) => f.abreEnReacciones(x.entrada)) });
}
