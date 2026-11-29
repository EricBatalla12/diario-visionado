// Deslizar una carta hacia la derecha con el dedo para sumar un episodio o un
// capítulo, sin abrir la ficha.
//
// Convive con lo que ya hay: el desplazamiento vertical lo sigue llevando el
// navegador (touch-action: pan-y en la carta, así el gesto horizontal llega
// aquí), y la pulsación larga de arrastre.js se cancela sola en cuanto el
// dedo se mueve. Solo con el dedo: con el ratón está el botón +1.
import { entrada, esPropio } from "./almacen.js";
import { suma, sumable, porEpisodios } from "./progreso.js";
import { seLee } from "./ui.js";

const EMPIEZA = 14;   // píxeles de lado antes de tomarlo por un deslizamiento
const UMBRAL = 62;    // a partir de aquí, al soltar, cuenta
const TOPE = 92;

export function conectaDeslizar(caja, selector) {
  if (!caja || !esPropio()) return;
  let g = null;             // { el, uid, x0, y0, id, activo }
  let acabaDeDeslizar = false;

  caja.addEventListener("click", (ev) => { if (acabaDeDeslizar) { ev.stopPropagation(); ev.preventDefault(); } }, true);

  caja.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType !== "touch" || !ev.isPrimary || g) return;
    const el = ev.target.closest(selector);
    // Cerca del borde manda el gesto de volver atrás del sistema
    if (!el?.dataset.uid || ev.clientX < 20 || !sumable(entrada(el.dataset.uid))) return;
    g = { el, uid: el.dataset.uid, x0: ev.clientX, y0: ev.clientY, id: ev.pointerId, activo: false };
    addEventListener("pointermove", mueve);
    addEventListener("pointerup", suelta);
    addEventListener("pointercancel", cancela);
  });

  function mueve(ev) {
    if (!g || ev.pointerId !== g.id) return;
    // La pulsación larga ya la ha levantado: es de arrastre.js
    if (document.body.classList.contains("arrastrando")) return cancela();
    const dx = ev.clientX - g.x0, dy = ev.clientY - g.y0;
    if (!g.activo) {
      if (Math.abs(dy) > EMPIEZA || dx < -EMPIEZA) return cancela();
      if (dx < EMPIEZA || dx < Math.abs(dy) * 1.5) return;
      g.activo = true;
      const e = entrada(g.uid);
      g.el.classList.add("deslizando");
      g.el.dataset.mas = !porEpisodios(e) ? "✓" : "+1";
      g.el.dataset.que = !porEpisodios(e) ? "vista" : seLee(e) ? "cap" : "ep";
    }
    const d = Math.max(0, dx - EMPIEZA), x = Math.min(TOPE, d < UMBRAL ? d : UMBRAL + (d - UMBRAL) * 0.35);
    g.el.style.setProperty("--desl", x + "px");
    const listo = d >= UMBRAL;
    if (listo !== g.listo) { g.listo = listo; g.el.classList.toggle("desl-listo", listo); if (listo) navigator.vibrate?.(8); }
  }

  function limpia() {
    removeEventListener("pointermove", mueve);
    removeEventListener("pointerup", suelta);
    removeEventListener("pointercancel", cancela);
    if (!g) return null;
    const x = g;
    g = null;
    x.el.classList.add("desl-vuelve");
    x.el.classList.remove("desl-listo");
    x.el.style.setProperty("--desl", "0px");
    setTimeout(() => { x.el.classList.remove("deslizando", "desl-vuelve"); x.el.style.removeProperty("--desl"); }, 190);
    return x;
  }
  function cancela() { limpia(); }
  function suelta(ev) {
    if (!g || ev.pointerId !== g.id) return;
    const x = limpia();
    if (!x.activo) return;
    acabaDeDeslizar = true;
    setTimeout(() => (acabaDeDeslizar = false), 0);
    // Se suma cuando la carta ha vuelto a su sitio: sumar repinta la vista
    if (x.listo) setTimeout(() => suma(x.uid), 150);
  }
}
