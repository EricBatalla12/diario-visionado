// 1.0 (H): bloquear a alguien. Desde su perfil (⋮ → Bloquear a @alias) y se
// deshace en Editar perfil → Privacidad y cuenta. Quien manda es la base de datos
// (kiroku_bloquea y las reglas de siempre): ninguno de los dos ve al otro, y se
// borra lo que había entre los dos. Aquí, preguntar, avisar y repintar.
import { esc, aviso, pregunta, queFallo } from "./ui.js";
import * as nube from "./nube.js";
import * as amigos from "./amigos.js";

const avatar = (p) => p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc((p.nombre || "?")[0])}</span>`;

export async function bloquea(p) {
  if (!p?.id) return;
  const si = await pregunta(`¿Bloquear a @${p.alias}?`, { si: "Bloquear", peligro: true, texto: "Ninguno de los dos verá al otro: ni el perfil, ni el archivo, ni la actividad, el ranking, los comentarios, las notas o las reacciones. No os podréis pedir amistad, recomendar ni proponer intercambios. Se rompe vuestra amistad y se borra lo pendiente entre los dos, también vuestra conversación de Mensajes.\nNo se le avisa. Lo puedes deshacer en Editar perfil → Privacidad y cuenta." });
  if (!si) return;
  try {
    const r = await nube.bloquea(p.id);
    if (r === null) { aviso("Bloquear aún no está disponible."); return; }
    amigos.lee().catch(() => {});
    const op = await import("./vistas/operadores.js").catch(() => null);
    op?.olvida?.();
    aviso(`Has bloqueado a @${p.alias}.`);
    location.hash = "#/operadores";
  } catch (err) { aviso(queFallo(err)); }
}

// La lista de bloqueados, al final del panel de Privacidad
export async function panel(nodo) {
  if (!nodo || !nube.hayBloqueos()) return;
  let lista;
  try { lista = await nube.bloqueados(); } catch { return; }
  if (!lista || !nodo.isConnected) { if (nodo.isConnected) nodo.innerHTML = ""; return; }
  nodo.innerHTML = `<div class="bq"><h3><i aria-hidden="true">禁</i>Bloqueados <em>${lista.length}</em></h3>
    ${lista.length ? `<ul class="bq-lista">${lista.map((p) => `<li><span class="bq-av">${avatar(p)}</span><span class="bq-n"><b>${esc(p.nombre)}</b><small>@${esc(p.alias)}</small></span><button class="btn" data-desbloquea="${esc(p.id)}" data-alias="${esc(p.alias)}">Desbloquear</button></li>`).join("")}</ul>`
      : `<p class="tenue">No has bloqueado a nadie. Se hace desde su perfil: ⋮ → Bloquear.</p>`}</div>`;
  nodo.querySelectorAll("[data-desbloquea]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await nube.desbloquea(b.dataset.desbloquea);
      (await import("./vistas/operadores.js").catch(() => null))?.olvida?.();
      aviso(`@${b.dataset.alias} desbloqueado. Para ser amigos, pedidlo otra vez.`);
    } catch (err) { aviso(queFallo(err)); }
    panel(nodo);
  }));
}
