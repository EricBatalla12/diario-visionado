// 03 · PERFIL — tarjeta de operador, sincronía con AniList, radar de géneros,
// estudios, reparto de notas, actividad por mes y logros.
import { esc, fmtNota, rango, genero, MESES, ESTADOS } from "../ui.js";
import { operador, ponOperador, sujetoActual, esPropio, coleccionPropia, coleccionSujeto } from "../almacen.js";
import { aviso, reducido, anioResumen } from "../ui.js";
import * as editar from "./editar.js";
import * as escaparate from "./escaparate.js";
import * as amigos from "../amigos.js";
import { claseMarco, emblema, claseFondo, estiloFondo, tituloPropio, insignia } from "../cosmeticos.js";

const conEclipse = () => (esPropio() ? coleccionPropia() : coleccionSujeto()).cartas.some((c) => c.eclipse);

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
function identidad(s, { previa = false } = {}) {
  const op = s.op, quien = sujetoActual(), propio = esPropio(), hechos = s.logros.filter((l) => l.hecho).length;
  return `<section class="id-op panel esquinas ${claseFondo(quien)}" ${estiloFondo(quien)}>
    <div class="id-avatar ${claseMarco(quien)}">
      ${anillo(op.k)}
      ${quien?.avatar_url ? `<img class="id-foto" src="${esc(quien.avatar_url)}" alt="" referrerpolicy="no-referrer"><div class="id-kanji-mini">${op.rango.jp}</div>`
        : `<div class="id-kanji" style="--n:${[...op.rango.jp].length}">${op.rango.jp}</div>`}
      <div class="id-nv">NV<b>${op.nivel}</b></div>
      ${emblema(quien)}
    </div>
    <div class="id-datos">
      <div class="id-cab">
      <span class="etq"><span class="id-lema">OPERADOR · オペレーター · </span>@${esc(quien?.alias || "")}${quien?.privado ? (quien.ve_archivo === "amigos" ? " · 友達 SOLO AMIGOS" : quien.ve_archivo === "nadie" ? " · 非公開 SOLO YO" : " · 非公開 PRIVADO") : ""}${!propio && amigos.esAmigo(quien?.id) ? ` <b class="id-amigo">友 AMIGOS</b>` : ""}</span>
      <h2 class="id-nombre ${propio && !previa ? "editable" : ""}" ${previa ? "" : `id="op-nombre"`} ${propio && !previa ? 'contenteditable="plaintext-only" spellcheck="false" title="Pulsa para cambiar el nombre"' : ""}>${esc(operador())}</h2>${insignia(conEclipse())}
      ${tituloPropio(quien) ? `<div class="id-titulo">«${esc(tituloPropio(quien))}»</div>` : ""}
      <div class="id-rango">${esc(op.rango.nombre)} <i>${op.rango.jp}</i></div>
      </div>
      <div class="xp"><div class="xp-barra"><span style="width:${(op.k * 100).toFixed(1)}%"></span></div>
        <small><span>${op.xp.toLocaleString("es-ES")} XP</span><span>faltan ${(op.hasta - op.xp).toLocaleString("es-ES")} para el NV ${op.nivel + 1}</span>${op.siguiente ? `<span>rango «${esc(op.siguiente.nombre)}» en el NV ${op.siguiente.min}</span>` : ""}</small></div>
      <dl class="id-cifras">
        <div><dt>Vistos</dt><dd>${s.titulosVistos}</dd></div>
        <div><dt>Episodios</dt><dd>${s.eps.toLocaleString("es-ES")}</dd></div>
        <div><dt>Horas</dt><dd>${Math.round(s.horas).toLocaleString("es-ES")}</dd></div>
        <div><dt>Nota media</dt><dd>${s.media == null ? "—" : fmtNota(+s.media.toFixed(2))}</dd></div>
        <div><dt>Logros</dt><dd>${hechos}/${s.logros.length}</dd></div>
      </dl>
      ${previa ? "" : `<div class="id-acc">${propio ? `<a class="btn primario" href="#/perfil/editar" data-editar><i>編集</i>Editar perfil</a>` : ""}<a class="btn" href="${propio ? "#/listas" : `#/@${esc(quien.alias)}/listas`}"><i>名簿</i>Listas</a>${propio && anioResumen() ? `<button class="btn" data-resumen><i>総集編</i>Resumen<span class="id-largo"> del año</span></button>` : `${amigos.boton(quien)}<a class="btn" href="#/@${esc(quien.alias)}/comparar"><i>比較</i>Comparar</a><a class="btn" href="#/@${esc(quien.alias)}/gacha"><i>札</i>Cartas</a>`}</div>`}
    </div>
    <div class="id-codigo" aria-hidden="true">${codigo(operador() + op.nivel)}</div>
  </section>`;
}

export function pinta(raiz, { stats: s, abreFicha, param }) {
  const propio = esPropio();
  if (propio && editar.esEditar(param)) { editar.pinta(raiz, { param, previa: identidad(s, { previa: true }), stats: s }); escaparate.conecta(raiz, abreFicha); return; }
  escaparate.alSalir();
  if (!propio && conEclipse()) entradaEclipse(sujetoActual().alias);
  const hechos = s.logros.filter((l) => l.hecho).length;
  raiz.innerHTML = `
  ${identidad(s)}
  ${escaparate.html(s)}

  <div class="paneles">
    <section class="panel esquinas p-sinc">
      <h2 class="p-tit"><span>Sincronía</span><i>同期率</i></h2>
      ${sincronia(s)}
    </section>
    <section class="panel esquinas p-radar">
      <h2 class="p-tit"><span>Perfil de géneros</span><i>ジャンル</i></h2>
      ${radar(s)}
    </section>
    <section class="panel esquinas p-notas">
      <h2 class="p-tit"><span>Cómo puntúas</span><i>評価</i></h2>
      ${histograma(s)}
    </section>
    <section class="panel esquinas p-estudios">
      <h2 class="p-tit"><span>Estudios</span><i>制作</i></h2>
      ${estudios(s)}
    </section>
    <section class="panel esquinas p-meses">
      <h2 class="p-tit"><span>${esPropio() ? "Tus meses" : "Sus meses"}</span><i>記録</i></h2>
      ${meses(s)}
    </section>
  </div>

  <section class="panel esquinas p-logros">
    <h2 class="p-tit"><span>Logros</span><i>実績</i><small>${hechos} de ${s.logros.length}</small></h2>
    <div class="logros">${s.logros.map((l) => `
      <div class="logro ${l.hecho ? "hecho" : ""}" title="${esc(l.desc)}${l.hecho && !l.ahora ? " (ya lo conseguiste: no se pierde)" : ""}">
        <div class="logro-jp">${l.jp}</div>
        <div><b>${esc(l.nombre)}</b><small>${esc(l.desc)}</small>
        ${l.hecho ? "" : `<div class="logro-prog"><span style="width:${(l.actual / l.objetivo * 100).toFixed(1)}%"></span></div><em>${l.actual.toLocaleString("es-ES")}/${l.objetivo.toLocaleString("es-ES")}</em>`}</div>
      </div>`).join("")}</div>
  </section>`;

  escaparate.conecta(raiz, abreFicha);
  amigos.conecta(raiz, () => { if (raiz.isConnected && raiz.dataset.vista === "perfil") pinta(raiz, { stats: s, abreFicha, param }); });
  raiz.querySelector("[data-resumen]")?.addEventListener("click", () => import("../resumen.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir el resumen. Recarga la página.")));
  const nom = raiz.querySelector("#op-nombre");
  if (propio) {
    nom.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); nom.blur(); } });
    nom.addEventListener("blur", async () => {
      const t = nom.textContent.trim().slice(0, 24);
      if (!t || t === operador()) { nom.textContent = operador(); return; }
      try { await ponOperador(t); aviso("Nombre cambiado."); } catch (err) { nom.textContent = operador(); aviso("No se pudo cambiar: " + err.message); }
    });
  }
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

// "Código de barras" decorativo derivado del nombre y el nivel
function codigo(sem) {
  let h = 7;
  return Array.from({ length: 42 }, (_, i) => { h = (h * 31 + sem.charCodeAt(i % sem.length)) % 9973; return `<i style="flex:${1 + h % 4}"></i>`; }).join("");
}

function sincronia(s) {
  if (!s.pares.length) return `<p class="tenue">Puntúa títulos vinculados a AniList para comparar.</p>`;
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
      class="${p.tuya - p.ellos >= 0 ? "pt-mas" : "pt-menos"}" data-uid="${esc(p.e.uid)}"><title>${esc(p.e.titulo)} — tú ${fmtNota(p.tuya)} · AniList ${p.ellos.toFixed(1)}</title></circle>`).join("");
  const ejes = [4, 6, 8, 10].map((v) => `<line x1="${x(v)}" y1="${y(3)}" x2="${x(v)}" y2="${y(10)}" class="rej"/><text x="${x(v)}" y="${B + 13}" class="eje">${v}</text>
    <line x1="${x(3)}" y1="${y(v)}" x2="${x(10)}" y2="${y(v)}" class="rej"/><text x="${L - 7}" y="${y(v) + 3}" class="eje ini">${v}</text>`).join("");
  return `<div class="sinc-cifra"><b>${sinc.toFixed(1).replace(".", ",")}</b><span>%</span><small>tasa de sincronía con AniList</small></div>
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
  const R = 92, C = 120, max = top[0][1];
  const p = (i, v) => { const a = -Math.PI / 2 + i / top.length * Math.PI * 2; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const anillos = [0.25, 0.5, 0.75, 1].map((k) => `<polygon class="rej" points="${top.map((_, i) => p(i, k).join(",")).join(" ")}"/>`).join("");
  const radios = top.map((_, i) => `<line class="rej" x1="${C}" y1="${C}" x2="${p(i, 1)[0]}" y2="${p(i, 1)[1]}"/>`).join("");
  const forma = top.map(([, n], i) => p(i, n / max).join(",")).join(" ");
  const etiquetas = top.map(([g, n], i) => { const [x, y] = p(i, 1.2); return `<text x="${x}" y="${y}" class="r-et" text-anchor="${x < C - 5 ? "end" : x > C + 5 ? "start" : "middle"}">${esc(genero(g))} <tspan>${n}</tspan></text>`; }).join("");
  return `<svg viewBox="-40 0 320 240" class="graf radar" role="img" aria-label="Géneros más vistos">${anillos}${radios}
    <polygon class="r-forma" points="${forma}"/>${top.map(([, n], i) => `<circle class="r-pt" cx="${p(i, n / max)[0]}" cy="${p(i, n / max)[1]}" r="3"/>`).join("")}${etiquetas}</svg>`;
}

function histograma(s) {
  if (!s.notas.length) return `<p class="tenue">Sin notas todavía.</p>`;
  const cubos = Array.from({ length: 11 }, () => 0);
  s.notas.forEach((n) => cubos[Math.min(10, Math.floor(n))]++);
  const max = Math.max(...cubos);
  return `<div class="histo">${cubos.map((n, i) => { const r = rango(i === 10 ? 10 : i + 0.5);
      return `<div class="histo-c ${r.clase}" title="${n} con nota ${i}${i < 10 ? "–" + (i + 0.9).toFixed(1) : ""}"><span style="height:${max ? n / max * 100 : 0}%"><em>${n || ""}</em></span><small>${i}</small></div>`; }).join("")}</div>
    <p class="histo-pie">Media <b>${fmtNota(+s.media.toFixed(2))}</b> · Mediana <b>${fmtNota(mediana(s.notas))}</b> · ${s.diez} diez</p>`;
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
  const max = Math.max(1, ...cols.map((c) => s.porMes.get(c.k) || 0));
  return `<div class="meses">${cols.map((c) => { const n = s.porMes.get(c.k) || 0;
      return `<div class="mes-c" title="${MESES[c.m]} ${c.y}: ${n}"><span style="height:${n / max * 100}%"><em>${n || ""}</em></span><small>${MESES[c.m].slice(0, 3)}</small></div>`; }).join("")}</div>
    <p class="histo-pie">Últimos 12 meses · ${[...s.porAnio.entries()].sort((a, b) => b[0] - a[0]).map(([a, n]) => `${a}: <b>${n}</b>`).join(" · ")}</p>`;
}

