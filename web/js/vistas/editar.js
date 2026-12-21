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
  privacidad: { nombre: "Privacidad", jp: "公開", partes: [["privacidad", panelPrivacidad], ["ajustes-recos", panelRecos], ["ajustes-publico", panelPublico]] },
  // 0.9.4 (B2): Discord y Google en la misma cuenta
  // 1.0 (E): y el calendario en el móvil
  cuenta:     { nombre: "Cuenta", jp: "鍵", partes: [["ajustes-cuenta", panelCuenta], ["ajustes-calendario", panelCalendario], ["ajustes-visita", panelVisita]] },
};
// Con la 0.9.4, «quién te recomienda» va dentro de Privacidad
const parteVale = (id) => (hayFase2() || id !== "ajustes-publico") && !(hay094() && id === "ajustes-recos")
  // En la visita (1.0, AA) no hay cuenta: ni enlace público, ni con qué entras, ni calendario
  && !(enVisita() ? ["ajustes-publico", "ajustes-cuenta", "ajustes-calendario"].includes(id) : id === "ajustes-visita");
// Las pestañas de antes (enlaces guardados, el botón del Buzón): a su apartado
const ANTES = { recos: "ajustes-recos", publico: "ajustes-publico" };
export const esEditar = (param) => /^editar(-|$)/.test(param || "");

export function pinta(raiz, { param, previa, stats }) {
  const lista = Object.entries(PESTANAS).filter(([k]) => hayFase2() || k === "privacidad");
  let pedida = param.slice(7);
  const apartado = pedida === "recos" && hay094() ? "privacidad" : ANTES[pedida];
  if (apartado) pedida = "privacidad";
  const k = lista.some(([x]) => x === pedida) ? pedida : lista[0][0], p = PESTANAS[k];
  raiz.innerHTML = `
  <header class="vista-cab ed-cab"><a class="btn" href="#/perfil">◀ Mi perfil</a><h1 class="vista-tit"><span>Editar perfil</span><i>編集</i></h1></header>
  <nav class="ed-nav" aria-label="Qué editar">${lista.map(([x, t]) => `<a href="#/perfil/editar-${x}" class="ed-pest ${x === k ? "on" : ""}" ${x === k ? 'aria-current="page"' : ""}><i aria-hidden="true">${t.jp}</i><span>${t.nombre}</span></a>`).join("")}</nav>
  ${k === "aspecto" ? `<div class="ed-previa">${previa}</div>` : ""}
  ${p.partes ? p.partes.filter(([id]) => parteVale(id)).map(([id]) => `<section class="panel esquinas p-priv ed-panel" id="${id}"></section>`).join("")
    : `<section class="panel esquinas p-priv ed-panel" id="${p.id}"></section>`}
  ${k === "escaparate" ? escaparate.html(stats) : ""}`;
  if (p.partes) for (const [id, pinta] of p.partes) { const c = parteVale(id) && raiz.querySelector("#" + id); if (c) pinta(c, stats); }
  else p.pinta(raiz.querySelector("#" + p.id), stats);
  if (apartado) requestAnimationFrame(() => raiz.querySelector("#" + apartado)?.scrollIntoView({ block: "start" }));
  const nav = raiz.querySelector(".ed-nav"), on = nav.querySelector(".on");
  if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 12;
}
