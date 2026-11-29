// Panel «Aspecto» (solo en tu perfil): marco del avatar, fondo del perfil y
// título propio, según cuántas cartas brillantes tengas.
import { esc, aviso } from "../ui.js";
import { yoMismo, coleccionPropia, ponLocal } from "../almacen.js";
import { cosmeticos, hayFase2 } from "../nube.js";
import { MARCOS, FONDOS, PIDE } from "../cosmeticos.js";
import { estilos } from "../estilos.js";

await estilos();

let ocupado = false;
export function panel(caja) {
  if (!caja) return;
  if (!hayFase2()) { caja.hidden = true; return; }
  const yo = yoMismo(), n = coleccionPropia().cartas.filter((c) => c.brillante).length;
  const falta = (k) => n >= PIDE[k] ? "" : `<em>te falta${PIDE[k] - n === 1 ? "" : "n"} ${PIDE[k] - n} ✦</em>`;
  const cara = yo.avatar_url ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((yo.nombre[0] || "?").toUpperCase())}</span>`;
  const fila = (k, l, muestra) => `<div class="cs-fila ${n >= PIDE[k] ? "" : "cerrada"}"><h3>${k === "marco" ? "Marco del avatar" : "Fondo del perfil"} <small>${PIDE[k]} ✦</small>${falta(k)}</h3>
    <div class="cs-ops">${[{ id: "", nombre: "Ninguno" }, ...l].map((x) => `<button class="cs-op ${(yo[k] || "") === x.id ? "on" : ""}" data-k="${k}" data-v="${x.id}" aria-pressed="${(yo[k] || "") === x.id}" ${n >= PIDE[k] ? "" : "disabled"} title="${esc(x.nombre)}">${muestra(x)}<small>${esc(x.nombre)}</small></button>`).join("")}</div></div>`;
  caja.innerHTML = `<h2 class="p-tit"><span>Aspecto</span><i>装飾</i><small>${n} ✦ brillante${n === 1 ? "" : "s"}</small></h2>
    <p class="priv-nota cs-nota">Se desbloquea con cartas brillantes del Gacha. No se gastan.</p>
    ${fila("marco", MARCOS, (x) => `<span class="opt-av cs-av ${x.id ? `marco marco-${x.id}` : ""}">${cara}</span>`)}
    ${fila("fondo", FONDOS, (x) => `<span class="cs-fondo ${x.id ? `fondo fondo-${x.id}` : ""}"></span>`)}
    <div class="cs-fila ${n >= PIDE.titulo ? "" : "cerrada"}"><h3>Título propio <small>${PIDE.titulo} ✦</small>${falta("titulo")}</h3>
      <form class="cs-titulo"><input name="t" maxlength="28" value="${esc(yo.titulo || "")}" placeholder="p. ej. Guardián del Shinkai" aria-label="Título propio" autocomplete="off" ${n >= PIDE.titulo ? "" : "disabled"}><button class="btn" ${n >= PIDE.titulo ? "" : "disabled"}>Poner</button></form></div>`;

  const pon = async (cambios) => {
    if (ocupado) return;
    ocupado = true;
    const q = { marco: yo.marco || null, fondo: yo.fondo || null, titulo: yo.titulo || null, ...cambios };
    try { ponLocal(await cosmeticos(q.marco, q.fondo, q.titulo)); }
    catch (err) { aviso("No se pudo poner: " + err.message); }
    ocupado = false;
  };
  caja.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { if ((yo[b.dataset.k] || "") !== b.dataset.v) pon({ [b.dataset.k]: b.dataset.v || null }); }));
  caja.querySelector(".cs-titulo").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = ev.target.t.value.trim().replace(/\s+/g, " ").slice(0, 28);
    await pon({ titulo: t || null });
    aviso(t ? `Tu título: «${t}».` : "Sin título propio.");
  });
}
