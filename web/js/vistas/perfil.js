// 03 · PERFIL — tarjeta de operador, sincronía con AniList, radar de géneros,
// estudios, reparto de notas, actividad por mes y logros.
import { esc, fmtNota, fmtMedia, rango, genero, MESES, ESTADOS } from "../ui.js";
import { operador, sujetoActual, esPropio, coleccionPropia, coleccionSujeto, yoMismo, propias, entradas } from "../almacen.js";
import { afinidad } from "../afinidad.js";
import { aviso, reducido, anioResumen } from "../ui.js";
import { conectaVacio } from "./archivo.js";
import * as editar from "./editar.js";
import * as escaparate from "./escaparate.js";
import * as amigos from "../amigos.js";
import * as mensajes from "../mensajes.js";
import { claseMarco, emblema, claseFondo, estiloFondo, tituloPropio, insignia, insigniaNavidad, insigniaAnios, aniosDe, insigniaFundador, esFundador } from "../cosmeticos.js";
import { insignia as deNavidad } from "../adviento.js";
import * as diario from "../diario.js";

const conEclipse = () => (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas.some((c) => c.eclipse);
const conNavidad = () => deNavidad((esPropio() ? coleccionPropia() : coleccionSujeto()).gacha);

// Entrada de eclipse al visitar a quien tiene una (0.9.2): medio segundo, una
// vez por perfil y sesión, y nada sin animaciones
function entradaEclipse(alias) {
  const k = "kiroku:entrada-eclipse:" + alias;
  try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { return; }
  if (reducido()) return;
  const capa = document.createElement("div");
  capa.className = "ecl-entrada"; capa.setAttribute("aria-hidden", "true");
  capa.innerHTML = `<div class="ece-disco"></div><b>蝕</b>`;
  document.body.append(capa);
  setTimeout(() => capa.remove(), 1300);
}

// La tarjeta de operador, también en «Editar perfil» (`previa`: sin botones)
// `corta`: en el móvil, fuera del Escaparate, solo avatar, nombre, rango y nivel
function identidad(s, { previa = false, corta = false } = {}) {
  const op = s.op, quien = sujetoActual(), propio = esPropio(), hechos = s.logros.filter((l) => l.hecho).length;
  return `<section class="id-op panel esquinas ${corta ? "corta" : ""} ${claseFondo(quien)}" ${estiloFondo(quien)}>
    <div class="id-avatar ${claseMarco(quien)}">
      ${anillo(op.k)}
      ${quien?.avatar_url ? `<img class="id-foto" src="${esc(quien.avatar_url)}" alt="" referrerpolicy="no-referrer">`
        : `<div class="id-kanji" style="--n:${[...op.rango.jp].length}">${op.rango.jp}</div>`}
      <div class="id-nv">NV<b>${op.nivel}</b></div>
      ${emblema(quien)}
    </div>
    <div class="id-datos">
      <div class="id-cab">
      <span class="etq">@${esc(quien?.alias || "")}${quien?.privado ? (quien.ve_archivo === "amigos" ? " · 友達 SOLO AMIGOS" : quien.ve_archivo === "nadie" ? " · 非公開 SOLO YO" : " · 非公開 PRIVADO") : ""}</span>
      <h2 class="id-nombre" ${previa ? "" : `id="op-nombre"`}>${esc(operador())}</h2>${insignia(conEclipse())}${insigniaNavidad(conNavidad())}${insigniaFundador(esFundador((esPropio() ? yoMismo() : sujetoActual())?.creado))}${insigniaAnios(aniosDe((esPropio() ? yoMismo() : sujetoActual())?.creado))}
      ${tituloPropio(quien) ? `<div class="id-titulo">«${esc(tituloPropio(quien))}»</div>` : ""}
      <div class="id-rango">${esc(op.rango.nombre)}${quien?.avatar_url ? ` <i>${op.rango.jp}</i>` : ""}<b class="id-nv-t">NV ${op.nivel}</b></div>
      </div>
      <div class="xp" title="${op.xp.toLocaleString("es-ES")} XP · faltan ${(op.hasta - op.xp).toLocaleString("es-ES")} para el NV ${op.nivel + 1}${op.siguiente ? ` · rango «${esc(op.siguiente.nombre)}» en el NV ${op.siguiente.min}` : ""}"
        role="img" aria-label="Faltan ${(op.hasta - op.xp).toLocaleString("es-ES")} XP para el nivel ${op.nivel + 1}"><div class="xp-barra"><span style="width:${(op.k * 100).toFixed(1)}%"></span></div></div>
      ${!previa && !esPropio() ? (() => { const af = afinidad(propias(), entradas());
        // 22-12 (Eric): en el perfil de otro, lo primero, lo que compartís
        return `<p class="id-afin">${af.pct != null ? `<b>${af.pct} %</b> de afinidad · ` : ""}${af.enComun} en común</p>`; })() : ""}
      ${!s.titulosVistos && !s.eps ? (propio && !previa ? `<div class="id-nada"><p>Marca lo que ya has visto y aquí saldrán tus episodios, tus horas y tu nota media.</p>
        <button class="btn primario" data-arranque-rapido>✓ Marcar lo que ya he visto</button></div>` : "") : `<dl class="id-cifras">
        <div><dt>Vistos</dt><dd>${s.titulosVistos}</dd></div>
        <div><dt>Episodios</dt><dd>${s.eps.toLocaleString("es-ES")}</dd></div>
        <div><dt>Horas</dt><dd>${Math.round(s.horas).toLocaleString("es-ES")}</dd></div>
        <div><dt>Nota media</dt><dd>${fmtMedia(s.media)}</dd></div>
      </dl>`}
      ${previa ? "" : `<div class="id-acc">${propio ? `<a class="btn ${s.titulosVistos || s.eps ? "primario" : ""}" href="#/perfil/editar" data-editar>Editar perfil</a>` : ""}<a class="btn" href="${propio ? "#/listas" : `#/@${esc(quien.alias)}/listas`}">Listas</a>${propio && anioResumen() ? `<button class="btn" data-resumen>Resumen<span class="id-largo"> del año</span></button>` : `${amigos.boton(quien)}${mensajes.boton(quien)}`}</div>`}
    </div>
  </section>`;
}

const PESTANAS_PF = ["escaparate", "cifras", "logros"];
let todosLogros = false;   // «Ver los demás» logros, hasta recargar
let pestanaPf = "escaparate";
export function pinta(raiz, { stats: s, abreFicha, param }) {
  const propio = esPropio();
  if (propio && editar.esEditar(param)) { editar.pinta(raiz, { param, previa: identidad(s, { previa: true }), stats: s }); escaparate.conecta(raiz, abreFicha); return; }
  escaparate.alSalir();
  if (!propio && conEclipse()) entradaEclipse(sujetoActual().alias);
  const hechos = s.logros.filter((l) => l.hecho).length;
  // 22-12 (Eric: «más intuitivo»): el Perfil medía 11 pantallas en el móvil. En
  // tres pestañas: el escaparate, las cifras (con el diario) y los logros. La
  // elegida se recuerda mientras dure la sesión; `#/perfil/logros` abre esa
  const vitrina = escaparate.html(s);
  if (PESTANAS_PF.includes(param)) pestanaPf = param;
  const pest = pestanaPf === "escaparate" && !vitrina ? "cifras" : pestanaPf;
  const tab = (k) => `data-pf="${k}" ${k === pest ? "" : "hidden"}`;
  raiz.innerHTML = `
  ${identidad(s, { corta: Boolean(vitrina) && pest !== "escaparate" })}
  <nav class="pf-pest" role="tablist" aria-label="Perfil">${[["escaparate", "Escaparate"], ["cifras", "Estadísticas"], ["logros", `Logros <small>${hechos}/${s.logros.length}</small>`]]
    .filter(([k]) => k !== "escaparate" || vitrina).map(([k, t]) => `<button type="button" role="tab" class="ed-pest ${k === pest ? "on" : ""}" aria-selected="${k === pest}" data-pf-ir="${k}"><span>${t}</span></button>`).join("")}</nav>
  <div class="pf-tab" ${tab("escaparate")}>${vitrina}</div>

  <div class="pf-tab" ${tab("cifras")}>
  <div class="paneles">
    <section class="panel p-sinc">
      <h2 class="p-tit"><span>Sincronía</span><i>同期率</i></h2>
      ${sincronia(s)}
    </section>
    <section class="panel p-radar">
      <h2 class="p-tit"><span>Perfil de géneros</span><i>ジャンル</i></h2>
      ${radar(s)}
    </section>
    <section class="panel p-notas">
      <h2 class="p-tit"><span>Cómo puntúas</span><i>評価</i></h2>
      ${histograma(s)}
    </section>
    <section class="panel p-estudios">
      <h2 class="p-tit"><span>Estudios</span><i>制作</i></h2>
      ${estudios(s)}
    </section>
    <section class="panel p-meses">
      <h2 class="p-tit"><span>${esPropio() ? "Tus meses" : "Sus meses"}</span><i>記録</i></h2>
      ${meses(s)}
    </section>
  </div>

  <section class="panel p-diario" data-diario hidden></section>
  </div>

  <div class="pf-tab" ${tab("logros")}>
  <section class="panel p-logros">
    <h2 class="p-tit"><span>Logros</span><i>実績</i></h2>
    ${(() => { const uno = (l) => `
      <div class="logro ${l.hecho ? "hecho" : l.actual / l.objetivo >= .8 ? "casi" : ""}" title="${esc(l.desc)}${l.hecho && !l.ahora ? ` (${l.retirado ? "ya no se consigue, pero es tuyo" : "ya lo conseguiste: no se pierde"})` : ""}">
        <div class="logro-jp">${l.jp}</div>
        <div><b>${esc(l.nombre)}</b><small>${esc(l.desc)}</small>
        ${l.hecho ? "" : `<div class="logro-prog"><span style="width:${(l.actual / l.objetivo * 100).toFixed(1)}%"></span></div><em>${l.actual.toLocaleString("es-ES")}/${l.objetivo.toLocaleString("es-ES")}</em>`}</div>
      </div>`, cerca = (l) => l.actual / l.objetivo, faltan = s.logros.filter((l) => !l.hecho).sort((a, b) => cerca(b) - cerca(a)), ya = s.logros.filter((l) => l.hecho);
      // 22-12: primero lo que te falta, con su barra; lo conseguido debajo (en el
      // móvil, en rejilla con su nombre: tocar uno dice cómo se consigue)
      // Los seis que tienes más cerca; el resto, detrás de un botón (eran 8
      // pantallas en el móvil)
      const corta = !todosLogros && faltan.length > 8;
      return `${faltan.length ? `<div class="logros">${(corta ? faltan.slice(0, 6) : faltan).map(uno).join("")}</div>` : ""}
        ${corta ? `<div class="logros-mas"><button type="button" class="btn" data-logros-todos>Ver los demás (${faltan.length - 6})</button></div>` : ""}
        ${ya.length ? `<h3 class="logros-sub">Conseguidos <small>${ya.length}</small></h3><div class="logros logros-hechos">${ya.map(uno).join("")}</div>` : ""}`; })()}
  </section>
  </div>`;

  raiz.querySelector(".pf-pest").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-pf-ir]");
    if (!b) return;
    pestanaPf = b.dataset.pfIr;
    raiz.querySelectorAll("[data-pf-ir]").forEach((x) => { const si = x === b; x.classList.toggle("on", si); x.setAttribute("aria-selected", si); });
    raiz.querySelectorAll(".pf-tab").forEach((x) => { x.hidden = x.dataset.pf !== pestanaPf; });
    // Sin escaparate no se encoge: sus botones no estarían en ninguna pestaña
    raiz.querySelector(".id-op").classList.toggle("corta", Boolean(vitrina) && pestanaPf !== "escaparate");
    // La rejilla del escaparate se mide al verse
    window.dispatchEvent(new Event("resize"));
  });
  raiz.querySelector("[data-logros-todos]")?.addEventListener("click", () => {
    todosLogros = true;
    const y = scrollY;
    pinta(raiz, { stats: s, abreFicha, param });
    scrollTo(0, y);
  });
  // En el móvil los conseguidos van sin su explicación: tocar uno la dice
  raiz.querySelector(".logros-hechos")?.addEventListener("click", (ev) => {
    const l = ev.target.closest(".logro");
    if (l && matchMedia("(max-width: 720px)").matches) aviso(`${l.querySelector("b")?.textContent}: ${l.querySelector("small")?.textContent}`);
  });
  conectaVacio(raiz);
  escaparate.conecta(raiz, abreFicha);
  // 1.0 (C): el diario llega aparte (sin la migración, no sale)
  diario.monta(raiz.querySelector("[data-diario]"), { usuario: sujetoActual()?.id, propio, abreFicha });
  amigos.conecta(raiz, () => { if (raiz.isConnected && raiz.dataset.vista === "perfil") pinta(raiz, { stats: s, abreFicha, param }); });
  mensajes.conectaBoton(raiz);
  raiz.querySelector("[data-resumen]")?.addEventListener("click", () => import("../resumen.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir el resumen. Recarga la página.")));
  // El nombre ya no se cambia pulsándolo (0.9.9, Eric 12-12): se cambiaba sin
  // querer. Va en Editar perfil → Aspecto.
  raiz.querySelectorAll("[data-uid]").forEach((n) => n.addEventListener("click", () => abreFicha(n.dataset.uid)));
}

function anillo(k) {
  const r = 54, c = 2 * Math.PI * r;
  return `<svg class="id-anillo" viewBox="0 0 128 128" aria-hidden="true">
    <circle cx="64" cy="64" r="${r}" class="an-fondo"/>
    <circle cx="64" cy="64" r="${r}" class="an-xp" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - k)}" transform="rotate(-90 64 64)"/>
    ${Array.from({ length: 36 }, (_, i) => { const a = i / 36 * Math.PI * 2; const r1 = 61, r2 = i % 3 ? 63 : 66;
      return `<line x1="${64 + Math.cos(a) * r1}" y1="${64 + Math.sin(a) * r1}" x2="${64 + Math.cos(a) * r2}" y2="${64 + Math.sin(a) * r2}"/>`; }).join("")}
  </svg>`;
}

function sincronia(s) {
  if (!s.pares.length) return `<p class="tenue">Aún no hay notas para comparar.</p>`;
  // Márgenes propios para los rótulos de los ejes: «Tú» en vertical a la
  // izquierda y «AniList» debajo de los números, sin pisar el 10 de ninguno
  const W = 300, H = 236, L = 36, R = W - 10, T = 10, B = H - 34;
  const x = (v) => L + (v - 3) / 7 * (R - L), y = (v) => B - (v - 3) / 7 * (B - T);
  const sinc = Math.max(0, 100 - s.pares.reduce((a, p) => a + Math.abs(p.tuya - p.ellos), 0) / s.pares.length * 20);
  const d = s.delta;
  const veredicto = Math.abs(d) < 0.15 ? "Puntúas igual que la comunidad." :
    d > 0 ? `Tus notas van <b>${d.toFixed(2).replace(".", ",")}</b> puntos por encima de AniList: mano blanda.` :
    `Tus notas van <b>${(-d).toFixed(2).replace(".", ",")}</b> puntos por debajo de AniList: mano dura.`;
  const extremos = [...s.pares].sort((a, b) => (b.tuya - b.ellos) - (a.tuya - a.ellos));
  const pts = s.pares.map((p) => `<circle cx="${x(Math.max(3, p.ellos)).toFixed(1)}" cy="${y(Math.max(3, p.tuya)).toFixed(1)}" r="3.6"
      class="${p.tuya - p.ellos >= 0 ? "pt-mas" : "pt-menos"}" data-uid="${esc(p.e.uid)}"><title>${esc(p.e.titulo)} — tú ${fmtNota(p.tuya)} · AniList ${fmtNota(+p.ellos.toFixed(1))}</title></circle>`).join("");
  const ejes = [4, 6, 8, 10].map((v) => `<line x1="${x(v)}" y1="${y(3)}" x2="${x(v)}" y2="${y(10)}" class="rej"/><text x="${x(v)}" y="${B + 13}" class="eje">${v}</text>
    <line x1="${x(3)}" y1="${y(v)}" x2="${x(10)}" y2="${y(v)}" class="rej"/><text x="${L - 7}" y="${y(v) + 3}" class="eje ini">${v}</text>`).join("");
  return `<div class="sinc-cifra"><b>${sinc.toFixed(1).replace(".", ",")}</b><span>%</span><small>Tasa de sincronía con AniList</small></div>
    <svg viewBox="0 0 ${W} ${H}" class="graf disp" role="img" aria-label="Tu nota frente a la de AniList">
      ${ejes}<line x1="${x(3)}" y1="${y(3)}" x2="${x(10)}" y2="${y(10)}" class="diag"/>
      ${pts}<text x="${(L + R) / 2}" y="${H - 4}" class="eje-tit">AniList →</text>
      <text x="10" y="${(T + B) / 2}" class="eje-tit" transform="rotate(-90 10 ${(T + B) / 2})">Tú →</text>
    </svg>
    <p class="veredicto">${veredicto}</p>
    <div class="extremos">
      <div><small>Más por encima</small>${extremos.slice(0, 3).map(mini).join("")}</div>
      <div><small>Más por debajo</small>${extremos.slice(-3).reverse().map(mini).join("")}</div>
    </div>`;
}
const mini = (p) => `<button class="mini" data-uid="${esc(p.e.uid)}"><span>${esc(p.e.titulo)}</span><b class="${p.tuya >= p.ellos ? "mas" : "menos"}">${p.tuya >= p.ellos ? "+" : ""}${(p.tuya - p.ellos).toFixed(1).replace(".", ",")}</b></button>`;

function radar(s) {
  const top = [...s.generos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (top.length < 3) return `<p class="tenue">Faltan datos de género.</p>`;
  const R = 80, C = 120, max = top[0][1];
  const p = (i, v) => { const a = -Math.PI / 2 + i / top.length * Math.PI * 2; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const anillos = [0.25, 0.5, 0.75, 1].map((k) => `<polygon class="rej" points="${top.map((_, i) => p(i, k).join(",")).join(" ")}"/>`).join("");
  const radios = top.map((_, i) => `<line class="rej" x1="${C}" y1="${C}" x2="${p(i, 1)[0]}" y2="${p(i, 1)[1]}"/>`).join("");
  const forma = top.map(([, n], i) => p(i, n / max).join(",")).join(" ");
  // El número, debajo del género: en una línea, los largos se salían por los lados en el móvil (24-12)
  const etiquetas = top.map(([g, n], i) => { const [x, y] = p(i, 1.2); return `<text x="${x}" y="${y - 5}" class="r-et" text-anchor="${x < C - 5 ? "end" : x > C + 5 ? "start" : "middle"}">${esc(genero(g))}<tspan x="${x}" dy="12">${n}</tspan></text>`; }).join("");
  const lado = Math.max(40, ...top.map(([g], i) => Math.abs(p(i, 1.2)[0] - C) + genero(g).length * 6.1 * (Math.abs(p(i, 1.2)[0] - C) > 5 ? 1 : .5) + 4 - C));
  return `<svg viewBox="${-lado} 4 ${240 + lado * 2} 232" class="graf radar" role="img" aria-label="Géneros más vistos">${anillos}${radios}
    <polygon class="r-forma" points="${forma}"/>${top.map(([, n], i) => `<circle class="r-pt" cx="${p(i, n / max)[0]}" cy="${p(i, n / max)[1]}" r="3"/>`).join("")}${etiquetas}</svg>`;
}

function histograma(s) {
  if (!s.notas.length) return `<p class="tenue">Sin notas todavía.</p>`;
  const cubos = Array.from({ length: 11 }, () => 0);
  s.notas.forEach((n) => cubos[Math.min(10, Math.floor(n))]++);
  const max = Math.max(...cubos);
  return `<div class="histo">${cubos.map((n, i) => { const r = rango(i === 10 ? 10 : i + 0.5);
      return `<div class="histo-c ${r.clase}" title="${n} con nota ${i}${i < 10 ? "–" + fmtNota(i + 0.9) : ""}"><span style="height:${max ? n / max * 100 : 0}%"><em>${n || ""}</em></span><small>${i}</small></div>`; }).join("")}</div>
    <p class="histo-pie">Media <b>${fmtMedia(s.media)}</b> · Mediana <b>${fmtNota(mediana(s.notas))}</b> · ${s.diez} diez</p>`;
}
const mediana = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : +((b[m - 1] + b[m]) / 2).toFixed(2); };

function estudios(s) {
  const top = [...s.estudios.entries()].sort((a, b) => b[1].n - a[1].n || (b[1].suma / (b[1].conNota || 1)) - (a[1].suma / (a[1].conNota || 1))).slice(0, 7);
  if (!top.length) return `<p class="tenue">Sin estudios todavía.</p>`;
  const max = top[0][1].n;
  return `<ol class="barras">${top.map(([n, x]) => `<li><span class="b-n">${esc(n)}</span>
    <span class="b-b"><span style="width:${x.n / max * 100}%"></span></span><b>${x.n}</b>
    <em>${x.conNota ? "⌀ " + (x.suma / x.conNota).toFixed(1).replace(".", ",") : ""}</em></li>`).join("")}</ol>`;
}

function meses(s) {
  const hoy = new Date();
  const cols = Array.from({ length: 12 }, (_, i) => { const d = new Date(hoy.getFullYear(), hoy.getMonth() - 11 + i, 1);
    return { k: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, m: d.getMonth(), y: d.getFullYear() }; });
  const max = Math.max(1, ...cols.map((c) => s.finMes.get(c.k) || 0));
  return `<div class="meses">${cols.map((c) => { const n = s.finMes.get(c.k) || 0;
      return `<div class="mes-c" title="${MESES[c.m]} ${c.y}: ${n}"><span style="height:${n / max * 100}%"><em>${n || ""}</em></span><small>${MESES[c.m].slice(0, 3)}</small></div>`; }).join("")}</div>
    <p class="histo-pie">Terminados, últimos 12 meses · ${[...s.finAnio.entries()].sort((a, b) => b[0] - a[0]).map(([a, n]) => `${a}: <b>${n}</b>`).join(" · ")}</p>`;
}

