// Editar perfil (#/perfil/editar…): aspecto, escaparate y privacidad (que junta
// quién ve tu archivo, quién te recomienda y el enlace público: 0.9.2,
// auditoría C7). Con tu perfil arriba para ver cómo queda. Solo el tuyo.
import { panel as panelPrivacidad } from "./privacidad.js";
import { panel as panelRecos } from "./ajustes-recos.js";
import { panel as panelAspecto } from "./panel-cosmeticos.js";
import { panel as panelPublico } from "./panel-publico.js";
import { panel as panelFotos } from "./panel-fotos.js";
import * as escaparate from "./escaparate.js";
import { panel as panelCuenta } from "./panel-cuenta.js";
import { panel as panelCalendario } from "./panel-calendario.js";
import { enVisita, saleDeVisita } from "../visita.js";
// La pestaña Cuenta en la visita (1.0, AA)
function panelVisita(c) {
  c.innerHTML = `<h2 class="p-tit"><span>Cuenta</span><i>鍵</i></h2>
    <p class="tenue">Estás de visita: esta cuenta de ejemplo no tiene Discord ni Google, ni se puede borrar (se borra sola al cerrar la pestaña). Con tu propia cuenta, aquí eliges con qué entras, creas el calendario para el móvil y puedes borrarla.</p>
    <p><button class="btn primario" type="button" data-vis-crea>Crear mi cuenta</button></p>`;
  c.querySelector("[data-vis-crea]").addEventListener("click", () => saleDeVisita("/"));
}
import { hayFase2, hay094 } from "../nube.js";

// `id`: el de la sección, que usan el tutorial y los enlaces
const PESTANAS = {
  aspecto:    { nombre: "Aspecto", jp: "装飾", id: "ajustes-aspecto", pinta: panelAspecto },
  escaparate: { nombre: "Escaparate", jp: "陳列", id: "ajustes-escaparate", pinta: (c, s) => escaparate.editor(c, s) },
  fotos:      { nombre: "Fotos", jp: "写真", id: "ajustes-fotos", pinta: panelFotos },
  // 21-12 (Eric: «juntar cuenta y privacidad»): una sola pestaña. Primero quién te
  // ve; luego con qué entras (Discord y Google, 0.9.4) y el calendario (1.0, E)
  privacidad: { nombre: "Privacidad y cuenta", jp: "鍵", partes: [["privacidad", panelPrivacidad], ["ajustes-recos", panelRecos], ["ajustes-publico", panelPublico],
    ["ajustes-cuenta", panelCuenta], ["ajustes-calendario", panelCalendario], ["ajustes-visita", panelVisita]] },
};
// Con la 0.9.4, «quién te recomienda» va dentro de Privacidad
const parteVale = (id) => (hayFase2() || !["ajustes-publico", "ajustes-cuenta", "ajustes-calendario"].includes(id)) && !(hay094() && id === "ajustes-recos")
  // En la visita (1.0, AA) no hay cuenta: ni enlace público, ni con qué entras, ni calendario
  && !(enVisita() ? ["ajustes-publico", "ajustes-cuenta", "ajustes-calendario"].includes(id) : id === "ajustes-visita");
// Las pestañas de antes (enlaces guardados, el botón del Buzón): a su apartado
// Índice de la pestaña larga (21-12): a cada apartado de un toque
const NOMBRES = { privacidad: "Quién te ve", "ajustes-recos": "Recomendaciones", "ajustes-publico": "Enlace público", "ajustes-cuenta": "Con qué entras", "ajustes-calendario": "Calendario", "ajustes-visita": "Cuenta" };
const ANTES = { recos: "ajustes-recos", publico: "ajustes-publico", cuenta: "ajustes-cuenta" };
export const esEditar = (param) => /^editar(-|$)/.test(param || "");

export function pinta(raiz, { param, previa, stats }) {
  const lista = Object.entries(PESTANAS).filter(([k]) => hayFase2() || k === "privacidad");
  // `editar-escaparate:favoritos`: el lápiz de un widget (21-12) lleva a su fila
  let [pedida, widget] = param.slice(7).split(":");
  const apartado = pedida === "recos" && hay094() ? "privacidad" : ANTES[pedida];
  if (apartado) pedida = "privacidad";
  const k = lista.some(([x]) => x === pedida) ? pedida : lista[0][0], p = PESTANAS[k];
  raiz.innerHTML = `
  <header class="vista-cab ed-cab"><a class="btn" href="#/perfil">◀ Mi perfil</a><h1 class="vista-tit"><span>Editar perfil</span><i>編集</i></h1></header>
  <nav class="ed-nav" aria-label="Qué editar">${lista.map(([x, t]) => `<a href="#/perfil/editar-${x}" class="ed-pest ${x === k ? "on" : ""}" ${x === k ? 'aria-current="page"' : ""}><span>${t.nombre}</span></a>`).join("")}</nav>
  ${k === "aspecto" ? `<div class="ed-previa">${previa}</div>` : ""}
  ${k === "escaparate" ? `<p class="ed-guia tenue">Así se ve en tu perfil. Toca <b>✎</b> en un recuadro para cambiarlo, o <button type="button" class="enlace" data-ed-ir="ajustes-escaparate">elige abajo</button> qué enseñar y en qué orden.</p>${escaparate.html(stats)}` : ""}
  ${p.partes && p.partes.filter(([id]) => parteVale(id)).length > 2 ? `<nav class="ed-indice" aria-label="Apartados">${p.partes.filter(([id]) => parteVale(id)).map(([id]) => `<button type="button" class="chip" data-ed-ir="${id}">${NOMBRES[id]}</button>`).join("")}</nav>` : ""}
  ${p.partes ? p.partes.filter(([id]) => parteVale(id)).map(([id]) => `<section class="panel esquinas p-priv ed-panel" id="${id}"></section>`).join("")
    : `<section class="panel esquinas p-priv ed-panel" id="${p.id}"></section>`}`;
  if (p.partes) for (const [id, pinta] of p.partes) { const c = parteVale(id) && raiz.querySelector("#" + id); if (c) pinta(c, stats); }
  else p.pinta(raiz.querySelector("#" + p.id), stats);
  // Los apartados se rellenan al llegar sus datos y lo mueven: durante un
  // segundo y medio, si no te has movido tú, se vuelve a colocar
  if (apartado) {
    let y = null;
    const va = () => { raiz.querySelector("#" + apartado)?.scrollIntoView({ block: "start" }); y = scrollY; };
    const ro = new ResizeObserver(() => { if (y !== null && Math.abs(scrollY - y) < 4) va(); });
    requestAnimationFrame(() => { va(); ro.observe(raiz); });
    setTimeout(() => ro.disconnect(), 1500);
  }
  // Solo la primera vez: `enfoca` quita el widget de la dirección, pero `param` sigue
  // siendo el de antes. Al dar a «Listo» se guarda, se repinta y el diálogo se
  // volvía a abrir en bucle (26-12)
  if (k === "escaparate" && widget && location.hash.endsWith(":" + widget)) escaparate.enfoca(raiz, widget);
  raiz.querySelectorAll("[data-ed-ir]").forEach((b) => b.addEventListener("click", () => raiz.querySelector("#" + b.dataset.edIr)?.scrollIntoView({ block: "start", behavior: "smooth" })));
  const nav = raiz.querySelector(".ed-nav"), on = nav.querySelector(".on");
  if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 12;
}
