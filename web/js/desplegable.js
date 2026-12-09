// Desplegables de la web (Eric, 3-12: los del navegador eran feos y cada
// sistema los pintaba a su manera). No se cambia ningún <select>: se queda en
// su sitio, oculto, con su valor y su evento «change», y al lado se pone un
// botón que abre la lista. Así lo que ya leía o escuchaba el <select> sigue
// igual. Se aplica solo a los que van apareciendo en la página; uno con
// `data-nativo` se deja como está.
import { esc } from "./ui.js";

let abierto = null;   // { sel, btn, lista }

const etiqueta = (sel) => sel.selectedOptions[0]?.textContent.trim() || "—";

function mejora(sel) {
  if (sel.dataset.dsp || sel.dataset.nativo || sel.multiple) return;
  sel.dataset.dsp = "1";
  sel.classList.add("dsp-oculto");
  sel.tabIndex = -1;
  sel.setAttribute("aria-hidden", "true");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dsp-btn";
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  const nombre = sel.getAttribute("aria-label") || sel.closest("label")?.querySelector("span")?.textContent.trim();
  if (nombre) btn.setAttribute("aria-label", `${nombre}: ${etiqueta(sel)}`);
  btn.innerHTML = `<span class="dsp-v">${esc(etiqueta(sel))}</span><i aria-hidden="true">▾</i>`;
  btn.disabled = sel.disabled;
  sel.after(btn);
  const pinta = () => {
    btn.querySelector(".dsp-v").textContent = etiqueta(sel);
    if (nombre) btn.setAttribute("aria-label", `${nombre}: ${etiqueta(sel)}`);
    btn.disabled = sel.disabled;
  };
  sel.addEventListener("change", pinta);
  btn.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); abierto?.sel === sel ? cierra() : abre(sel, btn, pinta); });
  btn.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (abierto?.sel !== sel) abre(sel, btn, pinta); }
  });
}

function abre(sel, btn, pinta) {
  cierra();
  pinta();
  const lista = document.createElement("div");
  lista.className = "dsp-lista";
  lista.setAttribute("role", "listbox");
  lista.tabIndex = -1;
  const ops = [...sel.options];
  // Las opciones con `hidden` no salen (las filtra un buscador, 0.9.5)
  lista.innerHTML = ops.map((o, i) => o.hidden ? "" : `<button type="button" role="option" data-i="${i}" aria-selected="${o.selected}" class="${o.selected ? "on" : ""}" ${o.disabled ? "disabled" : ""}>${esc(o.textContent.trim())}</button>`).join("");
  // Dentro de un <dialog> modal, la lista va en el propio diálogo: lo de fuera
  // queda inerte y por debajo
  (btn.closest("dialog[open]") || document.body).append(lista);
  coloca(btn, lista);
  btn.setAttribute("aria-expanded", "true");
  btn.classList.add("abierto");
  abierto = { sel, btn, lista };
  const elige = (i) => {
    if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }
    pinta();
    cierra();
    btn.focus({ preventScroll: true });
  };
  lista.addEventListener("click", (ev) => { const b = ev.target.closest("[data-i]"); if (b) elige(+b.dataset.i); });
  lista.addEventListener("keydown", (ev) => {
    const bs = [...lista.querySelectorAll("button:not([disabled])")], i = bs.indexOf(document.activeElement);
    if (ev.key === "ArrowDown") { ev.preventDefault(); bs[Math.min(bs.length - 1, i + 1)]?.focus(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); bs[Math.max(0, i - 1)]?.focus(); }
    else if (ev.key === "Home") { ev.preventDefault(); bs[0]?.focus(); }
    else if (ev.key === "End") { ev.preventDefault(); bs.at(-1)?.focus(); }
    else if (ev.key === "Escape" || ev.key === "Tab") { ev.preventDefault(); ev.stopPropagation(); cierra(); btn.focus({ preventScroll: true }); }
    else if (ev.key.length === 1) {   // saltar por la primera letra
      const k = ev.key.toLowerCase(), desde = i + 1;
      const j = [...bs.slice(desde), ...bs.slice(0, desde)].find((b) => b.textContent.trim().toLowerCase().startsWith(k));
      j?.focus();
    }
  });
  (lista.querySelector(".on") || lista.querySelector("button:not([disabled])"))?.focus({ preventScroll: true });
  lista.querySelector(".on")?.scrollIntoView({ block: "nearest" });
}

// Debajo del botón; si no cabe, encima. Nunca más estrecha que el botón
function coloca(btn, lista) {
  const r = btn.getBoundingClientRect(), alto = Math.min(lista.scrollHeight, innerHeight * .5);
  const abajo = innerHeight - r.bottom - 8, arriba = r.top - 8;
  const haciaArriba = abajo < alto && arriba > abajo;
  lista.style.minWidth = r.width + "px";
  lista.style.maxHeight = Math.max(120, Math.min(innerHeight * .5, haciaArriba ? arriba : abajo)) + "px";
  const ancho = lista.getBoundingClientRect().width;
  lista.style.left = Math.max(8, Math.min(r.left, innerWidth - ancho - 8)) + "px";
  lista.style.top = haciaArriba ? "" : r.bottom + 4 + "px";
  lista.style.bottom = haciaArriba ? innerHeight - r.top + 4 + "px" : "";
}

export function cierra() {
  if (!abierto) return;
  abierto.lista.remove();
  abierto.btn.setAttribute("aria-expanded", "false");
  abierto.btn.classList.remove("abierto");
  abierto = null;
}

export function arranca() {
  document.querySelectorAll("select").forEach(mejora);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === "SELECT") mejora(n);
      else n.querySelectorAll?.("select").forEach(mejora);
    }
    // Si el desplegable abierto ya no está en la página (se repintó), se cierra
    if (abierto && !abierto.btn.isConnected) cierra();
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", (ev) => { if (abierto && !abierto.lista.contains(ev.target)) cierra(); });
  addEventListener("resize", cierra);
  addEventListener("scroll", (ev) => { if (abierto && !abierto.lista.contains(ev.target)) cierra(); }, true);
}
