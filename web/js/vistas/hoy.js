// 01 · HOY — lo que se abre al entrar: lo que tienes a medias con su +1, los
// episodios de la semana, qué ver si no sabes qué, y las misiones.
import { abreEnEpisodios } from "../ficha.js";
import { esc, cartel, cuentaAtras, totalDe, unidad, seLee, formato, aviso, fmtNota, infoTipo, reducido, anioResumen, pista } from "../ui.js";
import { propias, actualiza, deshaz, operacion, entrada, coleccionPropia } from "../almacen.js";
import * as Adv from "../adviento.js";
import * as instalar from "../instalar.js";
import { suma, alDia, emitidos, porEpisodios } from "../progreso.js";
import { conectaDeslizar } from "../deslizar.js";
import { horario, deFichas, lunes, sigo } from "../episodios.js";
import * as E from "../elegir.js";
import * as Verlo from "../verlo.js";
import * as misiones from "../misiones.js";
import * as noticias from "../noticias.js";
import { diasACambio } from "../gacha.js";
import { vacio, conectaVacio } from "./archivo.js";

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DIAS_JP = ["月", "火", "水", "木", "金", "土", "日"];
const VISIBLES = 9;
// En el móvil, Viendo con 7 títulos empujaba todo lo demás muy abajo (0.9.7)
const visibles = () => matchMedia("(max-width: 720px)").matches ? 4 : VISIBLES;

// Dura mientras no se recarga la página
let verTodo = false, semana = 0, horas = null, horasDe = "", reloj = null;
let pref = { tiempo: "da", ganas: "todo" };
try { pref = { ...pref, ...JSON.parse(localStorage.getItem("kiroku:que-veo") || "{}") }; } catch {}
let elegido = null, salidos = [];

// Anime o manga, para «Viendo» y «Esta semana» a la vez (lo recuerda el navegador)
const CLAVE_QUE = "kiroku:hoy-que", QUE = { todo: "Todo", anime: "Anime", manga: "Manga" };
let que = "todo";
try { const v = localStorage.getItem(CLAVE_QUE); if (QUE[v]) que = v; } catch {}
const deEse = (e) => que === "todo" || (e.tipo === "manga") === (que === "manga");


export function pinta(raiz, { abreFicha, stats }) {
  const lista = propias();
  if (!lista.length) {
    raiz.innerHTML = `<h1 class="solo-lector">Hoy</h1>${vacio(0)}`;
    conectaVacio(raiz);
    return;
  }
  // 22-12: Todo / Anime / Manga solo si tienes manga apuntado
  const conManga = lista.some((e) => e.tipo === "manga");
  if (!conManga) que = "todo";
  raiz.innerHTML = `
  <header class="vista-cab hoy-cab">
    <h1 class="vista-tit"><span>Hoy</span><i>今日</i></h1>
    <p class="vista-sub">${esc(new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }))}</p>
    ${conManga ? `<div class="chips hoy-que-es" role="group" aria-label="Qué enseñar en Viendo y Esta semana">${Object.entries(QUE).map(([k, n]) => `<button class="chip ${que === k ? "on" : ""}" data-que-es="${k}" aria-pressed="${que === k}">${n}</button>`).join("")}</div>` : ""}
  </header>
  ${heroResumen(lista)}
  ${instalar.franja()}
  ${adviento()}
  <div class="hoy">
    <div class="hoy-col">
      <section class="panel esquinas hoy-viendo">${viendo(lista)}</section>
      ${enPausa(lista)}
      <section class="panel hoy-cal" id="hoy-cal" ${que === "manga" ? "hidden" : ""}>${calendario(lista)}</section>
    </div>
    <aside class="hoy-col">
      <section class="panel hoy-que" id="hoy-que">${queVeo(lista)}</section>
      <section class="panel hoy-misiones" id="hoy-misiones" hidden></section>
      <section class="panel hoy-noticias" id="hoy-noticias" hidden></section>
    </aside>
  </div>`;

  // Navidad (0.9.10): la casilla de hoy se abre aquí; la del 25 y la del 6, en el Gacha
  raiz.querySelector("[data-adviento]")?.addEventListener("click", (ev) => Adv.abre(ev.currentTarget.dataset.adviento, ev.currentTarget));
  raiz.querySelector("[data-adviento-ir]")?.addEventListener("click", (ev) => Adv.pide(ev.currentTarget.dataset.advientoIr));
  Adv.centra(raiz);
  instalar.conecta(raiz);
  raiz.querySelector("[data-resumen]")?.addEventListener("click", () => import("../resumen.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir el resumen. Recarga la página.")));
  // Solo se repintan los dos paneles: lo demás no cambia
  raiz.querySelector(".hoy-que-es")?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-que-es]");
    if (!b || b.dataset.queEs === que) return;
    que = b.dataset.queEs; verTodo = false;
    try { localStorage.setItem(CLAVE_QUE, que); } catch {}
    raiz.querySelectorAll("[data-que-es]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    raiz.classList.remove("anima");
    v.innerHTML = viendo(propias());
    raiz.querySelector("#hoy-cal").innerHTML = calendario(propias());
    raiz.querySelector("#hoy-cal").hidden = que === "manga";   // 22-12: AniList no da horario de manga
    aHoy();
  });
  const v = raiz.querySelector(".hoy-viendo");
  // Mantener pulsado +1 = ponerse al día (en lo que tiene episodios salidos por ver)
  let tLargo = null, largo = false;
  const suelta = () => { clearTimeout(tLargo); tLargo = null; };
  v.addEventListener("pointerdown", (ev) => {
    const b = ev.target.closest("[data-aldia-n]");
    if (!b || ev.button > 0) return;
    largo = false;
    tLargo = setTimeout(() => { largo = true; tLargo = null; navigator.vibrate?.(15); alDia(b.dataset.mas); }, 550);
  });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) v.addEventListener(t, suelta);
  v.addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-aldia-n]")) ev.preventDefault(); });
  v.addEventListener("click", (ev) => {
    const mas = ev.target.closest("[data-mas]");
    if (mas && largo) { largo = false; return; }
    if (mas) { suma(mas.dataset.mas); return; }
    const ad = ev.target.closest("[data-aldia]");
    if (ad) { alDia(ad.dataset.aldia); return; }
    if (ev.target.closest("[data-todo]")) { verTodo = !verTodo; raiz.classList.remove("anima"); return pinta(raiz, { abreFicha, stats }); }
    const x = ev.target.closest("[data-uid]");
    if (x) abreEnEpisodios(x.dataset.uid);   // 22-12: lo que estás viendo se abre en sus episodios
  });
  conectaDeslizar(v, ".vh[data-uid]");
  const hp = raiz.querySelector(".hoy-pausa");
  if (hp) {
    hp.addEventListener("toggle", () => { pausaAbierta = hp.open; });
    hp.addEventListener("click", (ev) => {
      const r = ev.target.closest("[data-retoma]");
      if (r) { const e = entrada(r.dataset.retoma); actualiza(r.dataset.retoma, { estado: "viendo" }); const op = operacion(); aviso(`«${e?.titulo || ""}» vuelve a Viendo.`, { accion: "Deshacer", alPulsar: () => deshaz(op) }); return; }
      const a = ev.target.closest("[data-uid]");
      if (a) abreFicha(a.dataset.uid);
    });
  }
  animaProgreso(v);
  aHoy();
  pintaMisiones();
  pintaNoticias();
  conectaQue(raiz.querySelector("#hoy-que"), abreFicha);
  conectaCal(raiz.querySelector("#hoy-cal"), abreFicha);

  clearInterval(reloj);
  reloj = setInterval(() => {
    if (raiz.dataset.vista !== "hoy") return clearInterval(reloj);
    raiz.querySelectorAll("[data-en]").forEach((r) => (r.textContent = cuentaAtras(+r.dataset.en - Date.now() / 1000)));
  }, 30000);
}

// ── Resumen del año (0.9.2) ──────────────────────────────────────────────
// En diciembre y la primera semana de enero, arriba del todo y a lo grande
function heroResumen(lista) {
  const anio = anioResumen();
  if (!anio) return "";
  const l = lista.filter((e) => e.anio === anio && e.estado !== "pendiente"), vistos = l.filter((e) => e.estado === "visto" || e.estado === "revisto").length;
  // Desde la 0.9.7, una franja fina: antes ocupaba media pantalla del móvil
  return `<button class="hoy-resumen" data-resumen>
    <span class="hr-jp" aria-hidden="true">総集編</span>
    <span class="hr-t"><b>Tu ${anio}</b></span>
    <span class="hr-btn"><span class="hr-btn-t">Ver tu resumen </span><span aria-hidden="true">▸</span></span>
  </button>`;
}

// ── Viendo ───────────────────────────────────────────────────────────────
// Primero lo que tiene episodios por ver, con lo último que tocaste delante;
// lo que vas al día, al final, por orden del próximo episodio.
function ordena(lista) {
  const f = (e) => {
    const em = emitidos(e), n = e.media?.nextAiringEpisode;
    const alDia = em != null && (e.progreso || 0) >= em && e.media.status !== "FINISHED";
    return { e, em, alDia, prox: n ? n.airingAt : Infinity, t: +e.editado || 0 };
  };
  return lista.filter((e) => e.estado === "viendo" && deEse(e)).map(f)
    .sort((a, b) => a.alDia - b.alDia || (a.alDia ? a.prox - b.prox : b.t - a.t));
}

function viendo(lista) {
  const l = ordena(lista), n = visibles(), ver = verTodo ? l : l.slice(0, n);
  return `<h2 class="p-tit"><span>Viendo</span><i>視聴中</i><small>${l.length}</small></h2>
    ${l.length ? `<div class="vh-lista">${ver.map(item).join("")}</div>
      ${l.length > n ? `<button class="enlace" data-todo>${verTodo ? "Ver menos" : `Ver los ${l.length}`}</button>` : ""}
      ${pista("desliza", `<p class="vh-pista">Desliza a la derecha para sumar uno${ver.some((x) => aldiaDe(x)) ? "; mantén pulsado +1 para ponerte al día" : ""}.</p>`)}`
      : que !== "todo" ? `<p class="tenue">No tienes ningún ${que} a medias.</p>` : `<p class="tenue">No tienes nada a medias.</p><a class="btn" href="#/temporada">Explorar ▸</a>`}`;
}

// 1.0 (B): lo que está en pausa, plegado debajo de Viendo, para retomarlo
let pausaAbierta = false;
function enPausa(lista) {
  const l = lista.filter((e) => e.estado === "pausa" && deEse(e)).sort((a, b) => (+b.editado || 0) - (+a.editado || 0));   // `editado` ya es un número (deFila)
  if (!l.length) return "";
  return `<details class="panel hoy-pausa" ${pausaAbierta ? "open" : ""}><summary><b>En pausa</b><i>休止</i><small>${l.length}</small></summary>
    <ul class="hp-lista">${l.map((e) => `<li><button class="hp-abre" data-uid="${esc(e.uid)}"><span class="hp-img">${cartel(e)}</span><span class="hp-t"><b>${esc(e.titulo)}</b><small>${e.progreso || 0}${totalDe(e) ? ` / ${totalDe(e)}` : ""} ${unidad(e)}</small></span></button>
      <button class="btn hp-sigue" data-retoma="${esc(e.uid)}">▶ Retomar</button></li>`).join("")}</ul></details>`;
}

// Cuándo acaba lo que se está emitiendo (0.9.9, discreto en Viendo): con el
// total y el próximo episodio, uno por semana; si no, la fecha de fin de AniList
function acaba(e) {
  const m = e.media;
  if (!m || m.status !== "RELEASING" || seLee(e)) return "";
  const n = m.nextAiringEpisode, tot = m.episodes;
  let t = n && tot && tot >= n.episode ? (n.airingAt + (tot - n.episode) * 7 * 86400) * 1000 : null;
  if (!t && m.endDate?.year && m.endDate?.month && m.endDate?.day) t = new Date(m.endDate.year, m.endDate.month - 1, m.endDate.day).getTime();
  if (!t || t < Date.now() - 864e5) return "";
  const d = new Date(t), mismoAnio = d.getFullYear() === new Date().getFullYear();
  return "el " + d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(mismoAnio ? {} : { year: "numeric" }) });
}

// Ponerse al día de golpe: en lo que se emite, cuando falta más de uno de lo ya emitido
const aldiaDe = ({ e, em }) => porEpisodios(e) && em != null && em - (e.progreso || 0) > 1 && e.media?.status === "RELEASING";
function item({ e, em, alDia }) {
  const total = totalDe(e), p = e.progreso || 0, n = e.media?.nextAiringEpisode, ahora = Date.now() / 1000;
  const faltan = em != null ? em - p : null;
  const pie = !porEpisodios(e) ? formato(e.media) || infoTipo(e.tipo).nombre
    : alDia ? (n && n.airingAt > ahora ? `Al día · EP ${n.episode} en <b data-en="${n.airingAt}">${cuentaAtras(n.airingAt - ahora)}</b>` : "Al día")
    : faltan > 0 && e.media.status === "RELEASING" ? `<span class="vh-faltan">${faltan} por ver</span>` : total ? `Quedan <b>${total - p}</b>` : formato(e.media) || infoTipo(e.tipo).nombre;
  const aldia = aldiaDe({ e, em });
  return `<article class="vh ${alDia ? "al-dia" : ""} desliza" data-uid="${esc(e.uid)}" style="--tinte:${esc(e.media?.coverImage?.color || "var(--cian)")}">
    <button class="vh-abre" aria-label="Abrir «${esc(e.titulo)}»"><span class="vh-img">${cartel(e)}</span>
      <span class="vh-t"><b>${esc(e.titulo)}</b><small>${pie}</small>${acaba(e) ? `<small class="vh-acaba">Acaba ${acaba(e)}</small>` : ""}
      ${porEpisodios(e) ? `<span class="vh-prog"><span class="vh-barra"><i style="width:${total ? Math.min(100, p / total * 100) : 0}%"></i>${em != null && total && em < total ? `<u style="left:${em / total * 100}%"></u>` : ""}</span><em>${p}/${total || "?"}</em></span>` : ""}</span></button>
    <!-- 22-12 (Eric): un solo botón. Con episodios ya salidos por ver, mantenerlo
         pulsado pone al día (y en la ficha sigue «⏭ Al día») -->
    <div class="vh-acc">
      <button class="vh-mas" data-mas="${esc(e.uid)}" ${aldia ? `data-aldia-n="${faltan}" title="Mantén pulsado para ponerte al día (${faltan})"` : ""} aria-label="${porEpisodios(e) ? `Sumar un ${seLee(e) ? "capítulo" : "episodio"} a` : "Marcar como vista"} «${esc(e.titulo)}»${aldia ? `; mantén pulsado para ponerte al día (${faltan})` : ""}">${porEpisodios(e) ? `+1<small>${unidad(e)}</small>` : `✓<small>vista</small>`}</button>
    </div>
  </article>`;
}

// La barra y la cifra de lo que acaba de subir (+1, deslizar, al día) se
// mueven desde donde estaban: cada cambio repinta la vista entera, así que se
// recuerda el último pintado (0.9.7)
let previos = new Map();
function animaProgreso(caja) {
  const nuevos = new Map(), quieto = reducido();
  caja.querySelectorAll(".vh[data-uid]").forEach((el) => {
    const uid = el.dataset.uid, p = entrada(uid)?.progreso || 0, barra = el.querySelector(".vh-barra i"), w = barra?.style.width || "", antes = previos.get(uid);
    nuevos.set(uid, { p, w });
    if (quieto || !antes || p <= antes.p || !barra) return;
    barra.animate([{ width: antes.w }, { width: w }], { duration: 420, easing: "cubic-bezier(.2, .9, .2, 1)" });
    el.querySelector(".vh-prog em")?.classList.add("sube");
  });
  previos = nuevos;
}

// ── Adviento de Navidad (0.9.10), arriba de todo mientras dura ──────────
function adviento() {
  const h = Adv.html(coleccionPropia().gacha, { donde: "hoy" });
  return h ? `<section class="panel hoy-adv">${h}</section>` : "";
}

// ── Calendario ───────────────────────────────────────────────────────────
function calendario(lista) {
  const ini = lunes(), desde = new Date(ini);
  desde.setDate(desde.getDate() + semana * 7);
  const a = desde.getTime(), fin = new Date(desde); fin.setDate(fin.getDate() + 7);
  const b = fin.getTime(), ahora = Date.now() / 1000;
  const por = new Map(lista.filter((e) => e.mediaId && deEse(e)).map((e) => [e.mediaId, e]));
  const eps = (horas || deFichas(lista, ini, ini + 14 * 864e5)).filter((x) => x.t * 1000 >= a && x.t * 1000 < b && por.has(x.id));
  const hoyDia = semana === 0 ? (new Date().getDay() + 6) % 7 : -1;
  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(desde); d.setDate(d.getDate() + i); return { d, items: [] }; });
  for (const x of eps) dias[(new Date(x.t * 1000).getDay() + 6) % 7].items.push(x);
  // 22-12: sin nada que enseñar, una sola línea: lo dice el título
  const nada = que !== "manga" && !eps.length;
  if (nada && !sigo(lista).length) return `<h2 class="p-tit cal-nada-l"><span>Esta semana</span><small>nada tuyo en emisión</small><a class="btn cal-mueve" href="#/temporada">Esta temporada ▸</a></h2>`;
  return `<h2 class="p-tit ${nada ? "cal-nada-l" : ""}"><span>${semana ? "La semana que viene" : "Esta semana"}</span><i>放送</i><small>${nada ? "nada tuyo" : `${eps.length} episodio${eps.length === 1 ? "" : "s"}`}</small>
      <button class="btn cal-mueve" data-semana="${semana ? 0 : 1}">${semana ? "◀ Esta semana" : "La que viene ▶"}</button></h2>
    ${que === "manga" || nada ? "" : `<div class="cal">${dias.map((x, i) => `<div class="cal-dia ${i === hoyDia ? "es-hoy" : ""} ${hoyDia >= 0 && i < hoyDia ? "pasado" : ""} ${x.items.length ? "" : "sin"}">
      <h3><i>${DIAS_JP[i]}</i><b>${DIAS[i]}</b><small>${x.d.getDate()}</small></h3>
      <div class="cal-eps">${x.items.map((it) => { const e = por.get(it.id), salio = it.t <= ahora, visto = (e.progreso || 0) >= it.ep;
        // 0.9.9 (Eric, 12-12): si después de este solo queda uno, se avisa; y el último, también
        const tot = e.media?.episodes, fin = tot && !visto ? (it.ep === tot ? `<small class="cal-fin">Último episodio</small>` : it.ep === tot - 1 ? `<small class="cal-fin">¡Solo una semana más!</small>` : "") : "";
        const estado = visto ? "✓ Visto" : salio ? "Ya está" : new Date(it.t * 1000).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
        return `<button class="cal-ep ${visto ? "visto" : salio ? "salio" : ""} ${e.estado === "pendiente" ? "pend" : ""}" data-uid="${esc(e.uid)}" style="--tinte:${esc(e.media?.coverImage?.color || "var(--cian)")}" title="${esc(e.titulo)} · episodio ${it.ep} · ${estado.toLowerCase()}${e.estado === "pendiente" ? " · en pendientes" : ""}">
          <span class="cal-img">${cartel(e)}</span><span class="cal-num">EP ${it.ep}</span><span class="cal-hora">${visto ? "✓" : salio ? "Ya" : estado}</span>
          <span class="cal-t">${fin}${e.estado === "pendiente" && !visto ? `<small>En pendientes</small>` : ""}<b>${esc(e.titulo)}</b></span></button>`; }).join("") || `<span class="cal-nada">—</span>`}</div>
    </div>`).join("")}</div>`}`;
}

// En el móvil la semana es una tira: empieza en hoy (o en lo primero que venga)
function aHoy() {
  const cal = document.querySelector("#hoy-cal .cal");
  if (!cal || cal.scrollWidth <= cal.clientWidth) return;
  const d = cal.querySelector(".es-hoy:not(.sin)") || cal.querySelector(".es-hoy ~ .cal-dia:not(.sin)") || cal.querySelector(".es-hoy");
  if (d) cal.scrollLeft = d.offsetLeft - cal.offsetLeft - parseFloat(getComputedStyle(cal).paddingLeft);
}

function conectaCal(caja, abreFicha) {
  caja.onclick = (ev) => {
    const s = ev.target.closest("[data-semana]");
    if (s) { semana = +s.dataset.semana; caja.innerHTML = calendario(propias()); aHoy(); return; }
    const x = ev.target.closest("[data-uid]");
    if (x) abreFicha(x.dataset.uid);
  };
  // El horario llega aparte: se pide una vez por lo que sigues y semana
  const lista = propias(), clave = lunes() + ":" + sigo(lista).map((e) => e.mediaId).sort().join(".");
  if (clave === horasDe) return;
  horasDe = clave; horas = null;
  horario(lista).then((h) => {
    if (horasDe !== clave) return;
    horas = h;
    const ahora = document.getElementById("hoy-cal");   // la vista puede haberse repintado entretanto
    if (ahora) { ahora.innerHTML = calendario(propias()); aHoy(); }
  }).catch(() => { if (horasDe === clave) horasDe = ""; });
}

// ── Noticias (1.0, J): las 5 últimas; sin el Worker (o si fallan), no sale ──
async function pintaNoticias() {
  const d = await noticias.carga();
  const caja = document.getElementById("hoy-noticias");
  if (!caja) return;
  const l = noticias.lista(d);
  caja.hidden = !l.length;
  if (!l.length) return;
  const { tarjeta, conectaTuyo } = await import("./noticias.js");
  if (!caja.isConnected) return;
  const sigo = l.filter((n) => n.sigues.length).length;
  if (!caja.dataset.nwConectada) { caja.dataset.nwConectada = "1"; conectaTuyo(caja); }
  caja.innerHTML = `<h2 class="p-tit"><span>Noticias</span><i>報道</i>${sigo ? `<small class="nw-sigues">◆ ${sigo} de lo que tienes</small>` : ""}</h2>
    <div class="nw-lista nw-mini">${l.slice(0, 5).map((n) => tarjeta(n, { mini: true })).join("")}</div>
    <a class="enlace nw-todas" href="#/noticias">Ver todas →</a>`;
}

// ── Misiones de la semana ────────────────────────────────────────────────
function pintaMisiones() {
  const caja = document.getElementById("hoy-misiones"), l = misiones.lista();
  if (!caja) return;
  caja.hidden = !l;
  if (!l) return;
  const d = diasACambio();
  caja.innerHTML = `<h2 class="p-tit"><span>Misiones</span><i>任務</i><small>${d === 1 ? "acaban hoy" : `${d} días`}</small></h2>
    <ul class="ms-lista">${l.map((m) => `<li class="${m.cobrada ? "hecha" : ""}"><i>${m.jp}</i><div><b>${esc(m.nombre)}</b>
      <span class="ms-barra"><span style="width:${m.hecho / m.meta * 100}%"></span></span></div>
      <em>${m.cobrada ? "✓" : `${m.hecho}/${m.meta}`}</em><small>+${misiones.TICKETS_MISION} 券</small></li>`).join("")}</ul>`;
}
misiones.escucha(pintaMisiones);

// ── ¿Qué veo hoy? ────────────────────────────────────────────────────────
// 1.0.3: «Solo en mis plataformas». Dónde está cada pendiente lo dice AniList: se
// pide al marcarla y se guarda 14 días. El manga no entra (no está en ninguna).
let mirandoPlat = false;
const pideDonde = () => propias().filter((e) => e.estado === "pendiente" && e.mediaId && e.tipo !== "manga").map((e) => e.mediaId);
const conPlat = () => Boolean(pref.plat && Verlo.misPlataformas().length);
const poolDe = (lista) => E.candidatos(lista, pref.tiempo, pref.ganas).filter((e) => !conPlat() || Verlo.enAlguna(Verlo.dondeDe(e.mediaId)));
function queVeo(lista) {
  const pool = poolDe(lista);
  const sel = (k, etq, l) => `<label class="sel"><span>${etq}</span><select data-q="${k}">${l.map((x) => `<option value="${x.id}" ${pref[k] === x.id ? "selected" : ""} ${x.desc ? `title="${esc(x.desc)}"` : ""}>${x.nombre}</option>`).join("")}</select></label>`;
  const e = elegido && entrada(elegido), hay = e && e.estado === "pendiente";
  return `<h2 class="p-tit"><span>¿Qué veo hoy?</span><i>何見る</i><small>${pool.length} pendiente${pool.length === 1 ? "" : "s"}</small></h2>
    <div class="qv-fila">${sel("tiempo", "Tengo", E.TIEMPOS)}${sel("ganas", "Me apetece", E.GANAS)}
      <button class="btn primario qv-boton" data-elige ${pool.length && !mirandoPlat ? "" : "disabled"}>${mirandoPlat ? "Mirando…" : !pool.length ? "Nada" : hay ? "Otro ↻" : "Elige"}</button></div>
    ${Verlo.casilla(conPlat())}
    ${hay ? tarjetaElegido(lista, e) : ""}`;
}

function tarjetaElegido(lista, e) {
  const total = totalDe(e), m = e.media;
  return `<div class="qv-carta" style="--tinte:${esc(m?.coverImage?.color || "var(--naranja)")}">
    <button class="qv-img" data-abre="${esc(e.uid)}" aria-label="Abrir la ficha de «${esc(e.titulo)}»">${cartel(e)}</button>
    <div class="qv-d"><h3>${esc(e.titulo)}</h3>
      <p>${esc([formato(m) || infoTipo(e.tipo).nombre, m?.seasonYear, total ? `${total} ${unidad(e)}` : null, m?.averageScore ? `★ ${fmtNota(m.averageScore / 10)}` : null].filter(Boolean).join(" · "))}</p>
      <ul>${E.razones(lista, e).map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <div class="qv-acc"><button class="btn primario" data-empieza="${esc(e.uid)}">▶ Empezar</button><button class="btn" data-abre="${esc(e.uid)}">Ficha</button></div></div></div>`;
}

function conectaQue(caja, abreFicha) {
  const repinta = () => { caja.innerHTML = queVeo(propias()); };
  const recuerda = () => { try { localStorage.setItem("kiroku:que-veo", JSON.stringify(pref)); } catch {} };
  const mira = async () => {
    if (!conPlat() || mirandoPlat) return;
    const faltan = pideDonde().some((id) => !Verlo.dondeDe(id));
    if (!faltan) return;
    mirandoPlat = true; repinta();
    try { await Verlo.cargaDonde(pideDonde()); }
    catch { pref.plat = false; recuerda(); aviso("AniList no contesta: ahora no se puede mirar en qué plataformas está."); }
    mirandoPlat = false; if (caja.isConnected) repinta();
  };
  const ponPlat = (v) => { pref.plat = v; elegido = null; recuerda(); repinta(); mira(); };
  const eligePlat = () => Verlo.elige((l) => ponPlat(l.length > 0), repinta);
  mira();
  caja.onchange = (ev) => {
    if (ev.target.matches("[data-plat]")) return ev.target.checked && !Verlo.misPlataformas().length ? eligePlat() : ponPlat(ev.target.checked);
    const q = ev.target.closest("[data-q]");
    if (!q) return;
    pref[q.dataset.q] = q.value; elegido = null;
    try { localStorage.setItem("kiroku:que-veo", JSON.stringify(pref)); } catch {}
    repinta();
    caja.querySelector(`[data-q="${q.dataset.q}"]`)?.focus({ preventScroll: true });
  };
  caja.onclick = (ev) => {
    if (ev.target.closest("[data-plat-edita]")) return eligePlat();
    if (ev.target.closest("[data-elige]")) {
      const pool = poolDe(propias());
      const e = E.elige(propias(), pool, salidos);
      if (!e) return;
      elegido = e.uid;
      salidos = [...salidos, e.uid].slice(-Math.min(12, Math.max(1, pool.length - 1)));
      repinta();
      if (!reducido()) caja.querySelector(".qv-carta")?.classList.add("sale");
      return;
    }
    const em = ev.target.closest("[data-empieza]");
    if (em) {
      const h = new Date();
      elegido = null;
      const e = actualiza(em.dataset.empieza, { estado: "viendo", mes: h.getMonth() + 1, anio: h.getFullYear() }), op = operacion();
      aviso(`«${e?.titulo || "Título"}» a viendo. ¡A por él!`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) aviso("Deshecho."); } });
      return;
    }
    const a = ev.target.closest("[data-abre]");
    if (a) abreFicha(a.dataset.abre);
  };
}
