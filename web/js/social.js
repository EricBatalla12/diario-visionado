// Lo social de los comentarios (0.9.4): normas (D2), me gusta (B20),
// reportes de spoiler (D3), avisos del admin y el contador de reportes que
// ve el admin en el menú ⋮. Todo lo impone la base de datos; aquí se pinta.
import { esc, aviso, pregunta, legible, queFallo } from "./ui.js";
import { yoMismo, ponPerfil } from "./almacen.js";
import { hay094, megustaDe, megustaEnEntradas, ponMegusta, reporta, misReportes, misAvisos, borraAvisos, soyAdmin, reportesAbiertos, fallosWeb, avisoRankingLeido, apuntaAvisoRanking } from "./nube.js";

const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());

// ── Baneo ────────────────────────────────────────────────────────────────
// `hasta` puede ser "infinity" (para siempre)
export const hastaBaneo = (p = yoMismo()) => {
  const h = p?.baneado_hasta;
  if (!h) return null;
  const t = h === "infinity" ? Infinity : Date.parse(h);
  return t > Date.now() ? t : null;
};
export const baneado = (p) => hastaBaneo(p) != null;
export const fechaBaneo = (t) => t === Infinity ? "para siempre" : `hasta el ${new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}`;

// ── Normas (D2): una vez por cuenta, también a quien ya la tenía ─────────
const CLAVE_NORMAS = () => `kiroku:normas:${yoMismo().id}`;
export function normasVistas() {
  const yo = yoMismo();
  if (yo.normas) return true;
  try { return Boolean(localStorage.getItem(CLAVE_NORMAS())); } catch { return false; }
}
// Devuelve una promesa que se cumple al cerrar el aviso (o al momento si ya se vio)
export function normas() {
  if (normasVistas() || document.querySelector(".normas")) return Promise.resolve();
  return new Promise((listo) => {
    const d = document.createElement("dialog");
    d.className = "normas aviso-modal";
    d.setAttribute("aria-labelledby", "normas-tit");
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">規則</i><h2 id="normas-tit">Una norma antes de seguir</h2></div>
      <p class="normas-grande"><b>Nada de spoilers en los comentarios.</b></p>
      <p>Lo que escribes en tus registros lo lee gente que quizá aún no lo han visto. Cuenta qué te pareció, no qué pasa.</p>
      <ul class="normas-l">
        <li><i>⚑</i><span>Cualquiera puede reportar un comentario como spoiler.</span></li>
        <li><i>隠</i><span>El admin puede ocultarlo, avisarte o <b>banearte</b>: mientras dure, tus comentarios no se ven y no puedes comentar, recomendar, dar me gusta ni pedir amistad.</span></li>
        <li><i>蔵</i><span>Tu archivo y tu Gacha nunca se tocan.</span></li>
      </ul>
      <div class="fi-acc"><button class="btn primario" data-ok>Entendido</button></div>`;
    document.body.append(d);
    d.addEventListener("cancel", (ev) => ev.preventDefault());
    d.querySelector("[data-ok]").addEventListener("click", async () => {
      try { localStorage.setItem(CLAVE_NORMAS(), new Date().toISOString()); } catch {}
      d.close(); d.remove(); listo();
      if (hay094()) ponPerfil({ normas: new Date().toISOString() }).catch(() => {});
    });
    d.showModal();
    d.querySelector("[data-ok]").focus();
  });
}

// ── Aviso de honestidad del ranking (0.9.9, Eric 11-12 y 12-12) ──────────
// Una vez por cuenta (también a las que ya existían), tras las normas: hay que
// pulsar «Lo he leído». Con un cuadro opcional para opinar del ranking de
// operadores, que lee el admin. Sin la migración, no sale.
// 25-12 (Eric): el ranking de la semana está oculto. La base de datos lo sigue
// contando: con `true` vuelve a Gente tal cual, con su pregunta de la ayuda
export const SEMANA = false;
export const MES_RANKING = 30;   // días de cuenta para entrar en el ranking (kiroku_cuenta_semana)
const CLAVE_RANKING = () => `kiroku:ranking-aviso:${yoMismo().id}`;
export const entraRanking = (yo = yoMismo()) => new Date(Date.parse(yo?.creado || 0) + MES_RANKING * 864e5);
export async function avisoRanking() {
  try { if (localStorage.getItem(CLAVE_RANKING())) return; } catch {}
  if (document.querySelector(".rk-aviso")) return;
  let leido;
  try { leido = await avisoRankingLeido(yoMismo().id); } catch { return; }
  if (leido === null) return;   // sin la migración
  if (leido) { try { localStorage.setItem(CLAVE_RANKING(), "1"); } catch {} return; }
  if (document.querySelector("dialog[open]")) await new Promise((r) => setTimeout(r, 1500));
  const entra = entraRanking(), nueva = entra > new Date();
  return new Promise((listo0) => {
    const listo = () => listo0(true);   // 22-12: ha salido
    const d = document.createElement("dialog");
    d.className = "rk-aviso aviso-modal";
    d.setAttribute("aria-labelledby", "rk-tit");
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">誠</i><h2 id="rk-tit">El ranking, con sinceridad</h2></div>
      ${nueva ? "" : `<p class="rk-ya"><b>Tu cuenta ya entra en el ranking de la semana</b> (en Gente).</p>`}
      <p>El ranking de la semana es para pasarlo bien. Para que sea justo para todos:</p>
      <ul class="normas-l">
        <li><i>視</i><span><b>Apunta con sinceridad</b> lo que has visto, y cuando lo has visto.</span></li>
        <li><i>∞</i><span>Lo que viste hace tiempo, márcalo como <b>«∞ Atemporal»</b>: así no cuenta para la semana.</span></li>
        <li><i>月</i><span>Las cuentas no entran en el ranking hasta <b>un mes</b> después de crearlas${nueva ? `: la tuya entra el <b>${esc(entra.toLocaleDateString("es-ES", { day: "numeric", month: "long" }))}</b>` : ""}.</span></li>
      </ul>
      <label class="rk-op"><span>¿Qué te parece el ranking de la semana? <small>Opcional. Lo lee el admin.</small></span>
        <textarea maxlength="1000" rows="3" placeholder="Tu opinión (si quieres)"></textarea></label>
      <div class="fi-acc"><button class="btn primario" data-ok>Lo he leído</button></div>`;
    document.body.append(d);
    d.addEventListener("cancel", (ev) => ev.preventDefault());
    const ok = d.querySelector("[data-ok]");
    ok.addEventListener("click", async () => {
      ok.disabled = true;
      const opinion = d.querySelector("textarea").value.trim();
      try { await apuntaAvisoRanking(opinion); }
      catch (err) { ok.disabled = false; aviso("No se pudo guardar: " + legible(err)); return; }
      try { localStorage.setItem(CLAVE_RANKING(), "1"); } catch {}
      d.close(); d.remove(); listo();
      if (opinion) aviso("Gracias por tu opinión.");
    });
    d.showModal();
    ok.focus();
  });
}

// ── Avisos del admin ─────────────────────────────────────────────────────
function textoAviso(a) {
  const t = a.titulo ? `«${esc(a.titulo)}»` : "un título";
  const motivo = a.texto ? `<blockquote class="am-motivo">${esc(a.texto)}</blockquote>` : "";
  // 1.0 (O): por un mensaje reportado (el mensaje ya se ha borrado)
  if (a.tipo === "mensaje") return `<h3><i>警</i>Aviso del admin</h3><p>Se ha borrado un mensaje que mandaste: lo reportó quien lo recibió.</p>${motivo}
      <p class="tenue">Si vuelve a pasar, te puede banear.</p>`;
  if (a.tipo === "mensaje_baneo") {
    const h = a.hasta === "infinity" ? Infinity : Date.parse(a.hasta);
    return `<h3><i>禁</i>Estás baneado ${esc(fechaBaneo(h))}</h3><p>Por un mensaje que mandaste, que se ha borrado.</p>${motivo}
      <p class="tenue">Mientras dure, no puedes escribir mensajes ni comentarios, recomendar, dar me gusta, reportar ni pedir amistad. Tu archivo y tu Gacha siguen igual.</p>`;
  }
  if (a.tipo === "baneo") {
    const h = a.hasta === "infinity" ? Infinity : Date.parse(a.hasta);
    return `<h3><i>禁</i>Estás baneado ${esc(fechaBaneo(h))}</h3><p>Por un spoiler en tu comentario de ${t}, que se ha ocultado.</p>${motivo}
      <p class="tenue">Mientras dure, tus comentarios no los ve nadie más y no puedes escribir comentarios, recomendar, dar me gusta, reportar ni pedir amistad. Tu archivo y tu Gacha siguen igual.</p>`;
  }
  if (a.tipo === "aviso") return `<h3><i>警</i>Aviso del admin</h3><p>Se ha ocultado tu comentario de ${t} por spoiler.</p>${motivo}
      <p class="tenue">Si vuelve a pasar, te puede banear. Si lo reescribes sin destripar nada, vuelve a verse.</p>`;
  return `<h3><i>隠</i>Comentario ocultado</h3><p>Se ha ocultado tu comentario de ${t} por spoiler.</p>${motivo}<p class="tenue">Si lo reescribes sin destripar nada, vuelve a verse.</p>`;
}
let mostrando = false;
export async function avisosDelAdmin() {
  if (!hay094() || mostrando) return;
  let l;
  try { l = await misAvisos(yoMismo().id); } catch { return; }
  if (!l.length || document.querySelector(".avisos-admin")) return;
  mostrando = true;
  const d = document.createElement("dialog");
  d.className = "avisos-admin aviso-modal";
  d.setAttribute("aria-label", "Avisos del admin");
  d.innerHTML = `<div class="am-cab"><i aria-hidden="true">通知</i><h2>Del admin de KIROKU</h2></div>
    ${l.map((a) => `<section class="am-uno am-${esc(a.tipo)}">${textoAviso(a)}</section>`).join("")}
    <div class="fi-acc"><button class="btn primario" data-ok>Entendido</button></div>`;
  document.body.append(d);
  d.addEventListener("cancel", (ev) => ev.preventDefault());
  d.querySelector("[data-ok]").addEventListener("click", async () => {
    d.close(); d.remove(); mostrando = false;
    try { await borraAvisos(l.map((a) => a.id)); } catch {}
  });
  d.showModal();
}

// ── Admin: el número de comentarios reportados ───────────────────────────
let admin = false, abiertos = 0;
export const esAdmin = () => admin;
export const reportesSinMirar = () => abiertos;
export async function leeAdmin() {
  if (!hay094()) return;
  // Al saber que es admin, se repinta el menú aunque no haya reportes (si no,
  // «Admin» no salía hasta cambiar de vista)
  if (!admin && (admin = await soyAdmin())) avisa();
  if (!admin) return;
  leeFallos();
  const n = await reportesAbiertos();
  if (n !== abiertos) { abiertos = n; avisa(); }
}
// 1.0.3: los errores de la web que no estaban la última vez que miró Admin → Errores
const F_VISTO = "kiroku:fallos-vistos";
let nuevosF = 0, leidoF = 0;
export const fallosNuevos = () => nuevosF;
const cuentaF = (l) => { const d = +localStorage.getItem(F_VISTO) || 0; return l.filter((f) => Date.parse(f.primero) > d).length; };
async function leeFallos() {
  if (Date.now() - leidoF < 10 * 60e3) return;
  leidoF = Date.now();
  const l = await fallosWeb().catch(() => null), n = l ? cuentaF(l) : 0;
  if (n !== nuevosF) { nuevosF = n; avisa(); }
}
export const fallosMirados = (l) => { try { localStorage.setItem(F_VISTO, String(Math.max(0, ...l.map((f) => Date.parse(f.primero) || 0)) || Date.now())); } catch {} nuevosF = 0; avisa(); };
export const ponAbiertos = (n) => { abiertos = n; avisa(); };

// ── Me gusta ─────────────────────────────────────────────────────────────
// Por dueño de los comentarios: Map entrada → [{ usuario, quien }]. Se guarda
// 2 minutos; dar o quitar uno lo cambia aquí al momento.
const cache = new Map();
const agrupa = (filas) => { const m = new Map(); for (const f of filas) { if (!m.has(f.entrada)) m.set(f.entrada, []); m.get(f.entrada).push(f); } return m; };
export async function deDueno(dueno, { fuerza = false } = {}) {
  if (!hay094()) return null;
  const c = cache.get(dueno);
  if (c && !fuerza && Date.now() - c.en < 120000) return c.mapa;
  const filas = await megustaDe(dueno).catch(() => null);
  if (!filas) return null;
  const mapa = agrupa(filas);
  cache.set(dueno, { en: Date.now(), mapa });
  return mapa;
}
// Para entradas sueltas de varios dueños (la actividad de Gente)
export async function deEntradas(ids) {
  if (!hay094() || !ids.length) return new Map();
  const filas = await megustaEnEntradas(ids).catch(() => null);
  return filas ? agrupa(filas) : new Map();
}
export const deMemoria = (dueno, entrada) => cache.get(dueno)?.mapa.get(entrada) || [];
export async function alterna(dueno, entrada, si) {
  const yo = yoMismo();
  await ponMegusta(yo.id, entrada, si);
  const c = cache.get(dueno);
  if (c) {
    const l = (c.mapa.get(entrada) || []).filter((x) => x.usuario !== yo.id);
    if (si) l.unshift({ entrada, usuario: yo.id, quien: { id: yo.id, alias: yo.alias, nombre: yo.nombre, avatar_url: yo.avatar_url } });
    c.mapa.set(entrada, l);
  }
}
// «♥ 3» que se pulsa para dar o quitar (en lo de otro)
export function botonMegusta(dueno, entrada, lista) {
  const yo = yoMismo().id, mio = lista.some((x) => x.usuario === yo), n = lista.length;
  return `<button class="mg-boton ${mio ? "on" : ""}" data-megusta="${esc(entrada)}" data-dueno="${esc(dueno)}" aria-pressed="${mio}" title="${mio ? "Quitar tu me gusta" : "Me gusta"}">
    <i aria-hidden="true">${mio ? "♥" : "♡"}</i><span>${n || ""}</span><span class="solo-lector">${n} me gusta</span></button>`;
}
// Quién (en lo tuyo): «♥ 3 · Kai, Maza y 1 más»
export function quienes(lista) {
  if (!lista.length) return "";
  const n = lista.length, nombres = lista.slice(0, 2).map((x) => esc(x.quien?.nombre || "alguien"));
  const resto = n > 2 ? ` y ${n - 2} más` : "";
  return `<p class="mg-quien" title="${esc(lista.map((x) => x.quien?.nombre || "").join(", "))}"><i aria-hidden="true">♥</i> ${n} · ${nombres.join(", ")}${resto}</p>`;
}
export function conectaMegusta(raiz, despues = () => {}) {
  raiz.querySelectorAll("[data-megusta]").forEach((b) => b.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (b.disabled) return;
    const si = b.getAttribute("aria-pressed") !== "true";
    b.disabled = true;
    let ok = true;
    try { await alterna(b.dataset.dueno, b.dataset.megusta, si); } catch (err) { ok = false; aviso(queFallo(err)); }
    b.disabled = false;
    despues(b, ok, si);
  }));
}

// ── Reportes ─────────────────────────────────────────────────────────────
let reportados = null;
export async function yaReportados() {
  if (!hay094()) return new Set();
  if (!reportados) reportados = await misReportes();
  return reportados;
}
export async function reportaSpoiler(entrada) {
  if (!await pregunta("¿Reportar este comentario como spoiler?", { texto: "Lo verá el admin, que decidirá si lo oculta.", si: "Reportar" })) return false;
  try {
    await reporta(entrada);
    (await yaReportados()).add(entrada);
    aviso("Reportado. Gracias: el admin lo revisará.");
    return true;
  } catch (err) { aviso(queFallo(err)); return false; }
}
