// Panel «Enlace público» (solo en tu perfil): apagado por defecto. Con él
// encendido, quien tenga el enlace ve un resumen de tu perfil sin cuenta.
import { esc, aviso, legible } from "../ui.js";
import { yoMismo, ponPerfil } from "../almacen.js";
import { hayFase2 } from "../nube.js";
import { asegura } from "../imagen-perfil.js";

let ocupado = false;
export function panel(caja) {
  if (!caja) return;
  if (!hayFase2()) { caja.hidden = true; return; }
  const yo = yoMismo(), si = Boolean(yo.publico), url = `${location.origin}/p/${yo.alias}`;   // la sirve el Worker, con tu imagen para Discord y WhatsApp
  caja.innerHTML = `<h2 class="p-tit"><span>Enlace público</span><i>公開リンク</i><small>${si ? "activado" : "apagado"}</small></h2>
    <div class="priv-modo" role="radiogroup" aria-label="Enlace público">
      <button role="radio" aria-checked="${!si}" class="${si ? "" : "on"}" data-pub="0"><i>閉</i><b>Apagado</b><small>Sin cuenta no se ve nada tuyo</small></button>
      <button role="radio" aria-checked="${si}" class="${si ? "on" : ""}" data-pub="1"><i>開</i><b>Activado</b><small>Quien tenga el enlace ve tu resumen, sin cuenta</small></button>
    </div>
    ${si ? `<p class="pb-url"><code>${esc(url)}</code></p><div class="fi-acc"><button class="btn" data-copia>⧉ Copiar enlace</button><a class="btn" href="${esc(`${location.origin}/#/p/${yo.alias}`)}" target="_blank" rel="noopener">Ver cómo se ve ↗</a></div>` : ""}
    <details class="pv-mas"><summary>¿Qué enseña?</summary><p class="priv-nota">Tu nombre y foto, el nivel, las cifras, los géneros, el escaparate y las listas que marques como «Enlace público». <b>No enseña</b> tus comentarios ni tu archivo título a título.${yo.privado ? " Tu archivo sigue siendo privado para los demás operadores." : ""}</p></details>`;
  caja.querySelectorAll("[data-pub]").forEach((b) => b.addEventListener("click", async () => {
    const v = b.dataset.pub === "1";
    if (ocupado || v === si) return;
    ocupado = true;
    try { await ponPerfil({ publico: v }); if (v) asegura({ fuerza: true }); aviso(v ? "Enlace público activado." : "Enlace apagado: ya no se ve sin cuenta."); }
    catch (err) { aviso("No se pudo cambiar: " + legible(err)); }
    ocupado = false;
    panel(caja);
  }));
  caja.querySelector("[data-copia]")?.addEventListener("click", async () => { asegura(); try { await navigator.clipboard.writeText(url); aviso("Enlace copiado."); } catch { aviso(url); } });
}
