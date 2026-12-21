// Recargar sola cuando hay una versión nueva (Eric, 13-12: «que si hay una
// versión nueva al entrar un usuario se le recargue automáticamente»).
//
// Al abrir KIROKU ya llega siempre la última: Cloudflare manda todo con
// max-age=0 y el service worker no se mete si hay red. El hueco es la pestaña
// o la app instalada que se queda abierta (en el móvil, días): al volver a
// ella seguía la versión vieja. Ahora, al volver (y cada 30 min con la
// pestaña a la vista) se mira version.json; si su id cambió:
//   · al volver a la pestaña, se recarga en ese momento si no estás a mitad de
//     nada (ficha o diálogo abiertos, escribiendo, arrastrando, el tutorial o
//     algo sin guardar);
//   · si no, en cuanto cambies de pestaña dentro de KIROKU.
// Con la pestaña a la vista y quieta no se recarga nunca: sería quitarte la
// página mientras la usas. Una sola vez por versión y sesión, por si
// Cloudflare tarda en tener todo nuevo y la versión «vieja» vuelve a salir.
// Eric (21-12): «que le salga que tiene que recargar»: en cuanto se sabe que hay
// una nueva y no se recarga sola, una franja con «↻ Recargar» (y «Luego», que la
// esconde hasta la siguiente versión). Se mira cada 10 min: version.json es un
// archivo estático, gratis.
import * as A from "./almacen.js";
import { aviso } from "./ui.js";

const CADA = 10 * 60 * 1000, ESPERA = 2 * 60 * 1000;
const K_HECHA = "kiroku:version-recargada", K_AVISO = "kiroku:version-aviso", K_LUEGO = "kiroku:version-luego";
// En la página de pruebas, solo si la prueba lo pide (si no, recargaría en
// mitad de las demás pruebas)
const apagado = () => location.pathname.startsWith("/_prueba/") && localStorage.getItem("kiroku:prueba-version") !== "1";

let mia = null, nueva = null, mirada = 0;

async function idPublicado() {
  const r = await fetch("/version.json", { cache: "no-store" });
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).id;
}

// ¿Se puede recargar sin perder nada?
const tranquilo = () => !document.querySelector("dialog[open], .tuto, body.arrastrando")
  && !document.activeElement?.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable]:not([contenteditable=false])")
  && !A.pendientes();

async function recarga() {
  if (!nueva || sessionStorage.getItem(K_HECHA) === nueva) return;
  await A.guardado(4000);
  if (A.pendientes() || !tranquilo()) return;
  sessionStorage.setItem(K_HECHA, nueva);
  sessionStorage.setItem(K_AVISO, "1");
  location.reload();
}

async function mira() {
  if (apagado() || !mia || navigator.onLine === false || Date.now() - mirada < ESPERA) return;
  mirada = Date.now();
  try { const id = await idPublicado(); if (id && id !== mia) { nueva = id; franja(); } } catch { /* sin red: otra vez será */ }
}

// La franja «Hay una versión nueva · ↻ Recargar». Recargar a mano guarda antes lo
// que esté en la cola (si no da tiempo, avisa en vez de perderlo)
function franja() {
  if (!nueva || document.querySelector(".vn-franja") || sessionStorage.getItem(K_LUEGO) === nueva || sessionStorage.getItem(K_HECHA) === nueva) return;
  const f = document.createElement("div");
  f.className = "vn-franja"; f.setAttribute("role", "status");
  f.innerHTML = `<span><b>Hay una versión nueva de KIROKU.</b> Recarga para tenerla.</span>
    <button type="button" class="btn primario" data-vn-recarga>↻ Recargar</button><button type="button" class="enlace" data-vn-luego>Luego</button>`;
  f.querySelector("[data-vn-recarga]").addEventListener("click", async (ev) => {
    ev.currentTarget.disabled = true; ev.currentTarget.textContent = "Guardando…";
    await A.guardado(6000);
    if (A.pendientes()) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = "↻ Recargar"; return aviso("Aún hay cambios sin guardar. Espera a tener conexión y vuelve a probar."); }
    sessionStorage.setItem(K_HECHA, nueva); sessionStorage.setItem(K_AVISO, "1");
    location.reload();
  });
  f.querySelector("[data-vn-luego]").addEventListener("click", () => { sessionStorage.setItem(K_LUEGO, nueva); f.remove(); });
  document.body.append(f);
}

export function arranca() {
  if (apagado()) return;
  idPublicado().then((id) => { mia = id; }).catch(() => {});
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    await mira();
    if (nueva && tranquilo()) recarga();
  });
  setInterval(() => { if (document.visibilityState === "visible") mira(); }, CADA);
  // Al cambiar de pestaña dentro de KIROKU, la vista nueva ya sale de la versión nueva
  addEventListener("hashchange", () => { if (nueva) recarga(); });
  // Tras recargar por esto, un aviso corto (salvo que salga el de las novedades)
  if (sessionStorage.getItem(K_AVISO)) {
    sessionStorage.removeItem(K_AVISO);
    return true;
  }
  return false;
}

export const avisaRecargada = () => aviso("KIROKU se ha puesto al día con la última versión.");

// Para las pruebas
export const _estado = () => ({ mia, nueva });
