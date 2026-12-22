// Editar perfil → Cuenta (0.9.4, B2): con qué entras. Discord y Google se
// pueden enlazar en la misma cuenta y entrar con cualquiera de los dos.
// Para enlazar, Supabase tiene que tener activado «manual linking» y el
// proveedor configurado; si no, el botón lo dice en vez de fallar.
import { esc, aviso, pregunta, legible, queFallo } from "../ui.js";
import { identidades, enlaza, desenlaza, proveedoresActivos } from "../nube.js";

const PROVEEDORES = [
  { id: "discord", nombre: "Discord", jp: "D" },
  { id: "google", nombre: "Google", jp: "G" },
];
let ocupado = false;

export async function panel(caja) {
  if (!caja) return;
  caja.innerHTML = `<h2 class="p-tit"><span>Cuenta</span><i>鍵</i></h2><div class="cargando"><span></span>Mirando con qué entras…</div>`;
  let ids = [], activos = null;
  try { [ids, activos] = await Promise.all([identidades(), proveedoresActivos()]); }
  catch (err) { caja.innerHTML = `<h2 class="p-tit"><span>Cuenta</span><i>鍵</i></h2><p class="ac-error">▲ No se pudo leer: ${esc(legible(err))}</p>`; return; }
  if (!caja.isConnected) return;
  const pinta = () => {
    caja.innerHTML = `<h2 class="p-tit"><span>Cuenta</span><i>鍵</i><small>${ids.length} forma${ids.length === 1 ? "" : "s"} de entrar</small></h2>
      <p class="priv-nota">Enlaza los dos y entras a <b>esta misma cuenta</b> con cualquiera.</p>
      <details class="pv-mas"><summary>¿Ya tienes otra cuenta con Google?</summary><p class="priv-nota">Enlazarla aquí no se puede: entra con ella y bórrala primero.</p></details>
      <ul class="cu-lista">${PROVEEDORES.map((p) => {
        const i = ids.find((x) => x.provider === p.id), activo = !activos || activos.has(p.id);
        const quien = i?.identity_data?.email || i?.identity_data?.full_name || i?.identity_data?.name || "";
        return `<li class="cu-prov cu-${p.id} ${i ? "on" : ""}"><span class="cu-ic" aria-hidden="true">${p.jp}</span>
          <span class="cu-d"><b>${p.nombre}</b><small>${i ? `Enlazada${quien ? ` · ${esc(quien)}` : ""}` : activo ? "Sin enlazar" : "Aún no disponible en KIROKU"}</small></span>
          ${i ? (ids.length > 1 ? `<button class="btn" data-quita="${esc(p.id)}">Desenlazar</button>` : `<span class="cu-unica" title="Es tu única forma de entrar">Única</span>`)
            : activo ? `<button class="btn primario" data-enlaza="${esc(p.id)}">＋ Enlazar</button>` : ""}</li>`; }).join("")}</ul>`;
  };
  pinta();
  caja.onclick = async (ev) => {
    const e = ev.target.closest("[data-enlaza]"), q = ev.target.closest("[data-quita]");
    if (ocupado || (!e && !q)) return;
    if (e) {
      ocupado = true; e.disabled = true; e.textContent = "Abriendo…";
      // Se va a Discord o Google y vuelve aquí (app.js)
      try { await enlaza(e.dataset.enlaza); } catch (err) { aviso(queFallo(err)); ocupado = false; pinta(); }
      return;
    }
    const p = PROVEEDORES.find((x) => x.id === q.dataset.quita), i = ids.find((x) => x.provider === p.id);
    if (!await pregunta(`¿Desenlazar ${p.nombre}?`, { texto: `Ya no podrás entrar con ${p.nombre} a esta cuenta.`, si: "Desenlazar", peligro: true })) return;
    ocupado = true;
    try { await desenlaza(i); ids = ids.filter((x) => x !== i); aviso(`${p.nombre} desenlazada.`); }
    catch (err) { aviso(queFallo(err)); }
    ocupado = false; pinta();
  };
}
