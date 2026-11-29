// Editar perfil (#/perfil/editar…): aspecto, escaparate, privacidad, quién te
// recomienda y enlace público, cada cosa en su pestaña, con tu perfil arriba
// para ver cómo queda. Solo el tuyo.
import { panel as panelPrivacidad } from "./privacidad.js";
import { panel as panelRecos } from "./ajustes-recos.js";
import { panel as panelAspecto } from "./panel-cosmeticos.js";
import { panel as panelPublico } from "./panel-publico.js";
import * as escaparate from "./escaparate.js";
import { hayFase2 } from "../nube.js";

// `id`: el de la sección, que usan el tutorial y los enlaces
const PESTANAS = {
  aspecto:    { nombre: "Aspecto", jp: "装飾", id: "ajustes-aspecto", pinta: panelAspecto },
  escaparate: { nombre: "Escaparate", jp: "陳列", id: "ajustes-escaparate", pinta: (c, s) => escaparate.editor(c, s) },
  privacidad: { nombre: "Privacidad", jp: "公開", id: "privacidad", pinta: panelPrivacidad },
  recos:      { nombre: "Recomendaciones", jp: "推薦", id: "ajustes-recos", pinta: panelRecos },
  publico:    { nombre: "Enlace público", jp: "外", id: "ajustes-publico", pinta: panelPublico },
};
export const esEditar = (param) => /^editar(-|$)/.test(param || "");

export function pinta(raiz, { param, previa, stats }) {
  const lista = Object.entries(PESTANAS).filter(([k]) => hayFase2() || k === "privacidad" || k === "recos");
  const pedida = param.slice(7), k = lista.some(([x]) => x === pedida) ? pedida : lista[0][0], p = PESTANAS[k];
  raiz.innerHTML = `
  <header class="vista-cab ed-cab"><a class="btn" href="#/perfil">◀ Mi perfil</a><h1 class="vista-tit"><span>Editar perfil</span><i>編集</i></h1></header>
  <nav class="ed-nav" aria-label="Qué editar">${lista.map(([x, t]) => `<a href="#/perfil/editar-${x}" class="ed-pest ${x === k ? "on" : ""}" ${x === k ? 'aria-current="page"' : ""}><i aria-hidden="true">${t.jp}</i><span>${t.nombre}</span></a>`).join("")}</nav>
  ${k === "aspecto" ? `<div class="ed-previa">${previa}</div>` : ""}
  <section class="panel esquinas p-priv ed-panel" id="${p.id}"></section>
  ${k === "escaparate" ? escaparate.html(stats, { edita: false }) : ""}`;
  p.pinta(raiz.querySelector("#" + p.id), stats);
  const nav = raiz.querySelector(".ed-nav"), on = nav.querySelector(".on");
  if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 12;
}
