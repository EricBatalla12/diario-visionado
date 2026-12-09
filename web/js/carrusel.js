// Carrusel 3D de los widgets del escaparate (0.9.2, Eric: «que giren solos,
// tipo carrusel 3D, no una tira con scroll»). Las caras van en un anillo
// (rotateY + translateZ) y el anillo gira una cara cada pocos segundos con una
// transición: entre giro y giro no se anima nada, así que en reposo no gasta.
// Se para con el ratón encima, con el foco dentro, fuera de la pantalla, con
// la pestaña oculta y con las animaciones quitadas (ahí solo gira a mano).
// Tocar una cara de atrás la trae delante en vez de abrirla.
import { reducido } from "./ui.js";

const CADA = 3400;

// `caras`: el HTML de cada una. `clase`: la del widget, para su tamaño.
export function carrusel3d(caras, { clase = "", etiqueta = "Carrusel" } = {}) {
  const n = caras.length;
  if (!n) return "";
  return `<div class="c3 ${clase} ${n < 3 ? "c3-pocos" : ""}" data-c3 style="--n:${n};--k:0" role="group" aria-roledescription="carrusel" aria-label="${etiqueta}">
    <div class="c3-escena"><div class="c3-anillo">${caras.map((h, i) => `<div class="c3-cara ${i ? "" : "delante"}" style="--i:${i};--dist:${Math.min(i, n - i)}" data-c3-i="${i}">${h}</div>`).join("")}</div></div>
    ${n > 1 ? `<button class="c3-flecha ant" data-c3-paso="-1" aria-label="Anterior">‹</button><button class="c3-flecha sig" data-c3-paso="1" aria-label="Siguiente">›</button>` : ""}
  </div>`;
}

const vigia = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { e.target._c3vis = e.isIntersecting; })) : null;

function monta(el) {
  if (el._c3) return;
  const n = +getComputedStyle(el).getPropertyValue("--n") || el.querySelectorAll(".c3-cara").length;
  if (n < 2) return;
  let k = 0, encima = false, toque = null;
  el._c3vis = true;
  vigia?.observe(el);
  const caras = [...el.querySelectorAll(".c3-cara")];
  const ve = (nuevo) => {
    k = nuevo;
    el.style.setProperty("--k", k);
    const i = ((k % n) + n) % n;
    caras.forEach((c, j) => {
      const d = Math.min((j - i + n) % n, (i - j + n) % n);
      c.style.setProperty("--dist", d);
      c.classList.toggle("delante", j === i);
    });
  };
  const reloj = setInterval(() => {
    if (!el.isConnected) { clearInterval(reloj); vigia?.unobserve(el); return; }
    if (reducido() || encima || toque || document.hidden || !el._c3vis || el.matches(":focus-within")) return;
    ve(k + 1);
  }, CADA);
  el._c3 = { ve, reloj };
  el.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") encima = true; });
  el.addEventListener("pointerleave", () => { encima = false; });
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-c3-paso]");
    if (b) { ev.stopPropagation(); return ve(k + +b.dataset.c3Paso); }
    const c = ev.target.closest(".c3-cara");
    // Una cara de atrás: girar hasta ella, por el camino corto
    if (c && !c.classList.contains("delante")) {
      ev.preventDefault(); ev.stopPropagation();
      const i = ((k % n) + n) % n, j = +c.dataset.c3I, adelante = (j - i + n) % n;
      ve(k + (adelante <= n / 2 ? adelante : adelante - n));
    }
  }, true);
  // Deslizar de lado con el dedo
  el.addEventListener("pointerdown", (ev) => { if (ev.pointerType !== "mouse") toque = { x: ev.clientX, y: ev.clientY }; });
  const fin = (ev) => {
    if (!toque) return;
    const dx = ev.clientX - toque.x, dy = ev.clientY - toque.y;
    toque = null;
    if (ev.type === "pointerup" && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) ve(k + (dx < 0 ? 1 : -1));
  };
  el.addEventListener("pointerup", fin);
  el.addEventListener("pointercancel", fin);
  ve(0);
}

export function activa(raiz = document) {
  raiz.querySelectorAll("[data-c3]").forEach(monta);
}
