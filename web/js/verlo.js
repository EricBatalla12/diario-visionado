// Dónde verlo: las plataformas de cada título (en la ficha) y, desde la 1.0.3,
// «Solo en mis plataformas» (Explorar y ¿Qué veo hoy?). Las tuyas se eligen una vez
// y se guardan en este navegador.
import { esc, aviso } from "./ui.js";
import { enlaces } from "./anilist.js";

// Dónde verlo. Los enlaces vienen en la misma petición que la sinopsis (no
// cuesta ninguna más) y el hueco está puesto desde que se abre la ficha, así
// que al llegar no se mueve nada. AniList no dice en qué países vale cada
// enlace: delante van las plataformas que funcionan en España y el resto
// (Hulu, Bilibili TV, los canales de YouTube para Asia…) se queda tras «＋N».
const EN_ESPANA = new Map([["Crunchyroll", "Crunchyroll"], ["Netflix", "Netflix"], ["Amazon Prime Video", "Prime Video"], ["Prime Video", "Prime Video"],
  ["Disney Plus", "Disney+"], ["Max", "HBO Max"], ["Apple TV+", "Apple TV+"], ["YouTube", "YouTube"]]);
const OTRA_ZONA = /asia|india|\b(?:jp|us|gb|in)\b/i;
export function plataformas(x) {
  const aqui = new Map(), fuera = new Map();
  for (const l of x?.externalLinks || []) {
    if (l.type !== "STREAMING" || l.isDisabled || !l.site) continue;
    const url = String(l.url || "").replace(/^http:/i, "https:");
    if (!/^https:\/\//i.test(url)) continue;
    const nombre = EN_ESPANA.get(l.site), grupo = nombre && !OTRA_ZONA.test(l.notes || "") ? aqui : fuera;
    const clave = nombre || l.site;
    // Un enlace por plataforma; el del canal entero, solo si no hay otro
    const canal = /channel/i.test(l.notes || "");
    if (grupo.has(clave) && (canal || !grupo.get(clave).canal)) continue;
    grupo.set(clave, { nombre: clave, url, nota: l.notes || "", canal, color: /^#[0-9a-f]{6}$/i.test(l.color || "") ? l.color : "" });
  }
  // Las que ya están delante no se repiten detrás
  for (const k of aqui.keys()) fuera.delete(k);
  const orden = [...new Set(EN_ESPANA.values())];
  return { aqui: [...aqui.values()].sort((a, b) => orden.indexOf(a.nombre) - orden.indexOf(b.nombre)), fuera: [...fuera.values()] };
}

// ── Mis plataformas ──────────────────────────────────────────────────────
// Los ids de cada sitio en AniList (ExternalLinkSourceCollection, mirado el 24-12)
const IDS = { "Crunchyroll": [5], "Netflix": [10], "Prime Video": [21, 261], "Disney+": [118], "HBO Max": [211], "Apple TV+": [250], "YouTube": [13] };
const CLAVE = "kiroku:mis-plataformas";
let mias = [];
const limpia = (l) => Object.keys(IDS).filter((k) => Array.isArray(l) && l.includes(k));
try { mias = limpia(JSON.parse(localStorage.getItem(CLAVE) || "[]")); } catch {}
export const misPlataformas = () => mias;
export const idsDe = (l) => l.flatMap((k) => IDS[k] || []);
export const nombresDonde = (x) => plataformas(x).aqui.map((p) => p.nombre);
export const enAlguna = (nombres, l = mias) => (nombres || []).some((n) => l.includes(n));

// Las de tus pendientes, para «¿Qué veo hoy?»: de 50 en 50 y guardadas 14 días
const CLAVE_D = "kiroku:donde", DURA = 14 * 864e5;
let donde = {};
try { donde = JSON.parse(localStorage.getItem(CLAVE_D) || "{}") || {}; } catch {}
const vale = (id) => donde[id] && Date.now() - donde[id].t < DURA;
export const dondeDe = (id) => vale(id) ? donde[id].l : null;
export async function cargaDonde(ids) {
  const faltan = [...new Set(ids)].filter((id) => id && !vale(id));
  if (!faltan.length) return;
  for (const k of Object.keys(donde)) if (!vale(k)) delete donde[k];
  const t = Date.now();
  await enlaces(faltan, (lote, medias) => {
    const m = new Map(medias.map((x) => [x.id, x]));
    for (const id of lote) donde[id] = { t, l: nombresDonde(m.get(id)) };
    try { localStorage.setItem(CLAVE_D, JSON.stringify(donde)); } catch {}
  });
}

// La casilla, igual en los dos sitios. Sin plataformas elegidas, marcarla las pregunta
export const casilla = (on) => `<span class="vl-solo"><label class="ex-ocultar"><input type="checkbox" data-plat ${on ? "checked" : ""}> Solo en mis plataformas</label>${mias.length
  ? `<button class="vl-cambia" data-plat-edita aria-label="Cambiar mis plataformas" title="${esc(mias.join(", "))}">⚙</button>` : ""}</span>`;
let dlg = null;
// `alGuardar(lista)`: también con la lista vacía. Cerrar sin guardar no cambia nada (`alCerrar`)
export function elige(alGuardar, alCerrar) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar fuera-dlg";
    dlg.setAttribute("aria-label", "Mis plataformas");
    document.body.append(dlg);
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  }
  const sel = new Set(mias);
  let guardado = false;
  dlg.innerHTML = `<div class="imp-caja">
    <header class="imp-cab"><h2 class="p-tit"><span>Mis plataformas</span></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <p class="cm-pie">Lo dice AniList: alguna puede no tenerlo en España.</p>
    <div class="chips fuera-chips" role="group" aria-label="Plataformas">${Object.keys(IDS).map((k) => `<button class="chip ${sel.has(k) ? "on" : ""}" data-pl="${esc(k)}" aria-pressed="${sel.has(k)}">${esc(k)}</button>`).join("")}</div>
    <div class="fi-acc"><button class="btn primario" data-si>Guardar</button><button class="btn" data-cierra>Cancelar</button></div></div>`;
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.querySelectorAll("[data-pl]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.pl;
    sel.has(k) ? sel.delete(k) : sel.add(k);
    b.classList.toggle("on", sel.has(k)); b.setAttribute("aria-pressed", sel.has(k));
  }));
  dlg.querySelector("[data-si]").addEventListener("click", () => {
    guardado = true; mias = limpia([...sel]);
    try { localStorage.setItem(CLAVE, JSON.stringify(mias)); } catch { aviso("No se pudieron guardar en este navegador."); }
    dlg.close(); alGuardar(mias);
  });
  dlg.onclose = () => { if (!guardado) alCerrar?.(); };
  dlg.showModal();
}
