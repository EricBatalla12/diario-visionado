// «Echar un vistazo» (1.0, AA): KIROKU sin cuenta, con datos de ejemplo. La
// página es /visita/ (la hace herramientas/visita.py): la misma web, pero con
// la imitación de la base de datos y todo guardado en la pestaña (aislar.js).
// Aquí, lo que la web hace distinto: la franja de arriba, salir y empezar de
// nuevo, y saber si se está de visita para esconder lo que no tiene sentido.
import { esc, pregunta } from "./ui.js";

export const enVisita = () => location.pathname.startsWith("/visita/");

// Salir: se borra lo de la pestaña y a la entrada de verdad
export function saleDeVisita(destino = "/") {
  try { sessionStorage.clear(); } catch {}
  location.replace(destino);
}
// Empezar de nuevo: solo cambia la almohadilla, así que hay que recargar; y
// algo de la web podría volver a guardar la base en el último momento: la
// marca hace que supabase.js siembre otra vez pase lo que pase
export function empiezaDeNuevo() {
  try { sessionStorage.clear(); sessionStorage.setItem("visita:nueva", "1"); sessionStorage.setItem("kiroku:arrancado", "1"); } catch {}   // sin la animación de entrada otra vez
  history.replaceState(null, "", "/visita/#/hoy");
  location.reload();
}

export function monta() {
  if (!enVisita() || document.querySelector(".vis-franja")) return;
  const f = document.createElement("div");
  f.className = "vis-franja";
  f.setAttribute("role", "note");
  f.innerHTML = `<b class="vis-k" aria-hidden="true">訪</b>
    <p><b>Estás de visita.</b> <span class="vis-largo">Es una cuenta de ejemplo: toca lo que quieras, nada sale de esta pestaña y se borra al cerrarla.</span><span class="vis-corto">Nada se guarda.</span></p>
    <span class="vis-acc">
      <button type="button" class="vis-crea" data-vis="crea">Crear mi cuenta</button>
    </span>`;
  // Fase 5: «Empezar de nuevo», en el menú ⋮ (en el móvil la franja medía 110 px)
  const otra = Object.assign(document.createElement("button"), { type: "button", innerHTML: "<i>↻</i>Empezar de nuevo" });
  otra.dataset.vis = "otra";
  document.querySelector("#menu .menu-pie")?.before(otra);
  otra.addEventListener("click", async () => { if (await pregunta("¿Volver a los datos de ejemplo del principio?", { texto: "Se pierde lo que hayas cambiado.", si: "Empezar de nuevo" })) empiezaDeNuevo(); });
  f.querySelector('[data-vis="crea"]').addEventListener("click", () => saleDeVisita("/"));
  document.body.prepend(f);
  // El menú ⋮: «Cerrar sesión» es salir de la visita
  const sal = document.querySelector('[data-acc="sal"]');
  if (sal) sal.innerHTML = `<i>⏻</i>${esc("Salir de la visita")}`;
  const borra = document.querySelector('[data-acc="borra-cuenta"]');
  if (borra) borra.hidden = true;
}
