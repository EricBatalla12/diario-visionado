// Editar perfil → Fotos (0.9.3, punto 29): hasta 3 fotos de eventos con su pie
// y quién las ve. Se reducen en el navegador (fotos.js) antes de subirlas. Al
// subir la primera, el widget «Fotos» se pone solo en el escaparate.
import { esc, aviso, legible } from "../ui.js";
import { yoMismo, ponPerfil } from "../almacen.js";
import { fotosDe, subeFoto, borraFoto, pieFoto, fotosVe, ponFotosVe, limpiaFotos, hayFotos, hayFase2, hay094, MAX_FOTOS } from "../nube.js";
import { reduce } from "../fotos.js";
import { puestos } from "./escaparate.js";

const MODOS_093 = [["todos", "皆", "Todos", "Cualquiera con cuenta, aunque tu archivo sea privado"], ["archivo", "蔵", "Como tu archivo", "Quien puede ver tu archivo"], ["nadie", "秘", "Solo yo", "Nadie más las ve"]];
// 0.9.4: como el resto de la privacidad (todos / amigos / solo yo)
const MODOS_094 = [["todos", "皆", "Todos", "Cualquiera con cuenta, aunque tu archivo no lo sea"], ["amigos", "友", "Amigos", "Solo tus amigos"], ["nadie", "秘", "Solo yo", "Nadie más las ve"]];
let MODOS = MODOS_093;
let ocupado = false;

export async function panel(caja) {
  if (!caja) return;
  const yo = yoMismo();
  caja.innerHTML = `<h2 class="p-tit"><span>Fotos</span><i>写真</i></h2><div class="cargando"><span></span>Leyendo tus fotos…</div>`;
  let fotos = [], ve = "archivo";
  try { [fotos, ve] = await Promise.all([fotosDe(yo.id), fotosVe(yo.id)]); }
  catch (err) { caja.innerHTML = `<h2 class="p-tit"><span>Fotos</span><i>写真</i></h2><p class="tenue">No se pudieron leer: ${esc(legible(err))}</p>`; return; }
  if (!caja.isConnected) return;
  MODOS = hay094() ? MODOS_094 : MODOS_093;
  if (hay094() && ve === "archivo") ve = yo.ve_archivo || "todos";
  if (!hayFotos()) { caja.innerHTML = `<h2 class="p-tit"><span>Fotos</span><i>写真</i></h2><p class="priv-nota">Las fotos aún no están disponibles: falta preparar la base de datos.</p>`; return; }
  // Lo que quedó a medias de otra vez (un fichero sin su fila), fuera
  limpiaFotos(yo.id, fotos).catch(() => {});
  const pinta = () => {
    caja.innerHTML = `<h2 class="p-tit"><span>Fotos</span><i>写真</i><small>${fotos.length} de ${MAX_FOTOS}</small></h2>
      <p class="priv-nota cs-nota">Hasta ${MAX_FOTOS} fotos de eventos (un salón del manga, una quedada, un estreno…), con su pie. Se reducen en tu navegador antes de subirlas y <b>pierden los datos de la cámara</b>, también la ubicación.</p>
      <div class="priv-modo ft-modo" role="radiogroup" aria-label="Quién ve tus fotos">${MODOS.map(([k, jp, t, d]) =>
        `<button role="radio" aria-checked="${ve === k}" class="${ve === k ? "on" : ""}" data-fve="${k}"><i>${jp}</i><b>${t}</b><small>${d}</small></button>`).join("")}</div>
      <div class="ft-ed">${fotos.map((f) => `<figure class="ft-item" data-id="${esc(f.id)}">
          <div class="ft-img">${f.url ? `<img src="${esc(f.url)}" alt="${esc(f.pie)}">` : ""}</div>
          <figcaption><input type="text" maxlength="140" value="${esc(f.pie)}" placeholder="Pie de foto (opcional)" aria-label="Pie de foto" data-pie>
            <button class="btn ft-quita" data-quita>✕ Quitar</button></figcaption></figure>`).join("")}
        ${fotos.length < MAX_FOTOS ? `<label class="ft-sube"><input type="file" accept="image/*" data-sube><span><b>＋</b>Subir foto</span><small>JPEG, PNG, WebP…</small></label>` : ""}
      </div>`;
  };
  pinta();
  caja.onclick = async (ev) => {
    const m = ev.target.closest("[data-fve]");
    if (m && m.dataset.fve !== ve && !ocupado) {
      ocupado = true;
      try { await ponFotosVe(yo.id, m.dataset.fve); ve = m.dataset.fve; aviso(`Tus fotos: ${MODOS.find((x) => x[0] === ve)[2].toLowerCase()}.`); }
      catch (err) { aviso("No se pudo cambiar: " + legible(err)); }
      ocupado = false; pinta();
    }
    const q = ev.target.closest("[data-quita]");
    if (q && !ocupado) {
      // Dos pulsaciones: la primera pregunta
      if (!q.classList.contains("confirma")) { q.classList.add("confirma"); q.textContent = "¿Seguro?"; setTimeout(() => { if (q.isConnected) { q.classList.remove("confirma"); q.textContent = "✕ Quitar"; } }, 3500); return; }
      const f = fotos.find((x) => x.id === q.closest("[data-id]").dataset.id);
      ocupado = true; q.disabled = true; q.textContent = "Quitando…";
      try { await borraFoto(f); fotos = fotos.filter((x) => x !== f); aviso("Foto quitada."); }
      catch (err) { aviso("No se pudo quitar: " + legible(err)); }
      ocupado = false; pinta();
    }
  };
  caja.onchange = async (ev) => {
    if (ev.target.matches("[data-pie]")) {
      const f = fotos.find((x) => x.id === ev.target.closest("[data-id]").dataset.id), pie = ev.target.value.trim();
      if (pie === f.pie) return;
      try { await pieFoto(f.id, pie); f.pie = pie; aviso("Pie guardado."); } catch (err) { aviso("No se pudo guardar el pie: " + legible(err)); }
    }
    if (ev.target.matches("[data-sube]")) {
      const archivo = ev.target.files[0];
      if (!archivo || ocupado) return;
      ocupado = true;
      const lab = ev.target.closest(".ft-sube");
      lab.classList.add("subiendo"); lab.querySelector("span").innerHTML = `<b class="cargando"><span></span></b>Reduciendo…`;
      try {
        const r = await reduce(archivo);
        lab.querySelector("span").innerHTML = `<b class="cargando"><span></span></b>Subiendo ${Math.round(r.blob.size / 1024)} KB…`;
        fotos.push(await subeFoto(yo.id, r));
        aviso("Foto subida.");
        // El widget, al escaparate, si no estaba
        const e = yoMismo().escaparate || {};
        const w = puestos({ escaparate: e });
        if (hayFase2() && !w.includes("fotos")) await ponPerfil({ escaparate: { ...e, w: [...w, "fotos"] } }).catch(() => {});
      } catch (err) { aviso("No se pudo subir: " + legible(err)); }
      ocupado = false;
      if (caja.isConnected) pinta();
    }
  };
}
