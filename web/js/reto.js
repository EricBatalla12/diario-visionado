// Reto del año (1.0, Y): eliges cuántos títulos terminar (o cuántas horas
// ver) en un año, y KIROKU lleva la cuenta con lo que apuntas con ese año
// (el mismo que usa el resumen del año: lo de «∞ Atemporal» no cuenta).
// Sin barra ni cuentas mientras dura (Eric, 21-12: «simplemente a final de año
// te dice si lo has completado»): al entrar por primera vez el año siguiente,
// una ventana con el resultado; todo enero, también en Hoy y en el escaparate.
// El logro espera igual al final del año.
//
// Se guarda en el escaparate del perfil (`escaparate.rt`, unos 20 bytes de
// los 1000), así que no hace falta migración y quien puede ver tu perfil ve el
// widget. Caben dos a la vez: el del año y, en diciembre, el del siguiente.
// Cumplirlo da el logro «Palabra cumplida» (`reto` en stats.js).
import { esc, aviso, legible } from "./ui.js";
import { yoMismo, ponPerfil } from "./almacen.js";
import { minutos, contemplativo } from "./stats.js";

export const TIPOS = { t: { uno: "título", varios: "títulos", min: 12, max: 2000, defecto: 50 }, h: { uno: "hora", varios: "horas", min: 50, max: 20000, defecto: 300 } };
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });

// Año, mes y día de hoy en Madrid (el año cambia a la vez para todos)
export function fecha(d = new Date()) {
  const [a, m, dia] = FMT.format(d).split("-").map(Number);
  return { a, m, d: dia };
}

// [[2027, 50, "t"], …] → [{ anio, meta, tipo }], sin lo que no valga
export function retosDe(perfil) {
  const l = Array.isArray(perfil?.escaparate?.rt) ? perfil.escaparate.rt : [];
  return l.filter((r) => Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= 2026 && r[0] <= 2100 && TIPOS[r[2]] && Number.isInteger(r[1]) && r[1] >= TIPOS[r[2]].min && r[1] <= TIPOS[r[2]].max)
    .map(([anio, meta, tipo]) => ({ anio, meta, tipo }));
}
export const retoDel = (perfil, anio) => retosDe(perfil).find((r) => r.anio === anio) || null;

// Cuánto llevas: los terminados con ese año, o las horas de lo apuntado con
// ese año (sin los pendientes ni Doraemon y compañía, como el resumen)
export function hecho(lista, r) {
  const l = lista.filter((e) => e.anio === r.anio && e.estado !== "pendiente");
  if (r.tipo === "t") return l.filter((e) => e.estado === "visto" || e.estado === "revisto").length;
  return Math.floor(l.filter((e) => !contemplativo(e)).reduce((a, e) => a + minutos(e), 0) / 60);
}

const pl = (n, t) => `${n.toLocaleString("es-ES")} ${n === 1 ? TIPOS[t].uno : TIPOS[t].varios}`;

// Para stats.js (el logro): el último reto de un año ya terminado, con lo que
// hiciste. Mientras dura el año, nada: el logro no chiva cómo vas.
export function paraStats(perfil, lista, hoy = fecha()) {
  const r = retosDe(perfil).filter((x) => x.anio < hoy.a).sort((a, b) => b.anio - a.anio)[0];
  return r ? { ...r, hecho: hecho(lista, r) } : null;
}

// El reto mientras dura: solo qué te pusiste
const lineaReto = (r, hoy, mio) => `<div class="rt-meta"><b>${pl(r.meta, r.tipo)}</b> <small>${r.tipo === "t" ? "terminados" : "vistas"} en ${r.anio}</small></div>
    <p class="rt-como">${hoy.a < r.anio ? "Empieza el 1 de enero. " : ""}${mio ? `El 1 de enero de ${r.anio + 1} te diremos si lo has cumplido.` : `El 1 de enero de ${r.anio + 1} se sabrá si lo ha cumplido.`}</p>`;
// El resultado, ya terminado el año
export function resultado(r, n, { mio = true } = {}) {
  const ok = n >= r.meta;
  return `<div class="rt-res ${ok ? "cumplido" : ""}">
      <p class="rt-veredicto">${ok ? `<b class="rt-ok">✓ ${mio ? "Lo cumpliste" : "Lo cumplió"}</b>` : `<b class="rt-tarde">${mio ? "Te quedaste cerca" : "Se quedó cerca"}</b>`}</p>
      <div class="rt-meta"><b>${n.toLocaleString("es-ES")}</b> <small>de ${pl(r.meta, r.tipo)} en ${r.anio}${ok && n > r.meta ? ` · ${pl(n - r.meta, r.tipo)} de más` : ok ? "" : ` · ${Math.round(n / r.meta * 100)} %`}</small></div>
    </div>`;
}

// ── Hoy ────────────────────────────────────────────────────────────────────
// Sale el reto de este año si hay; si no, la oferta de ponérselo (que se
// puede quitar, «Ahora no»). En diciembre, también la del año siguiente.
const CLAVE_NO = (anio) => `kiroku:reto-no:${yoMismo()?.id}:${anio}`;
const dijoNo = (anio) => { try { return localStorage.getItem(CLAVE_NO(anio)) === "1"; } catch { return false; } };

export function aOfrecer(perfil, hoy = fecha()) {
  const l = [hoy.a, ...(hoy.m === 12 ? [hoy.a + 1] : [])];
  // En diciembre, el del año en curso ya no se ofrece si no lo tienes
  return l.filter((a) => !retoDel(perfil, a) && !dijoNo(a) && !(a === hoy.a && hoy.m === 12));
}

export function panel(lista, perfil = yoMismo(), hoy = fecha()) {
  const r = retoDel(perfil, hoy.a), sig = hoy.m === 12 ? retoDel(perfil, hoy.a + 1) : null, ofrece = aOfrecer(perfil, hoy);
  const ant = hoy.m === 1 ? retoDel(perfil, hoy.a - 1) : null;   // en enero, cómo quedó el del año pasado
  if (!r && !sig && !ant && !ofrece.length) return "";
  const cab = (a) => `<h2 class="p-tit"><span>Reto ${a}</span><i>目標</i></h2>`;
  const uno = (x) => `<div class="rt-uno" data-rt-anio="${x.anio}">${lineaReto(x, hoy, true)}
      <div class="rt-acc"><button type="button" class="enlace" data-rt-cambia="${x.anio}">Cambiar</button><button type="button" class="enlace" data-rt-quita="${x.anio}">Quitar</button></div></div>`;
  const pasado = ant ? `<div class="rt-uno rt-pasado"><h3 class="rt-sig">Tu reto ${ant.anio}</h3>${resultado(ant, hecho(lista, ant))}</div>` : "";
  if (!r && !sig && !ofrece.length) return `${cab(ant.anio)}${pasado.replace(`<h3 class="rt-sig">Tu reto ${ant.anio}</h3>`, "")}`;
  const oferta = (a) => `<div class="rt-oferta" data-rt-anio="${a}">
      <p>${a > hoy.a ? `Empieza el año con un reto: ` : ""}¿cuánto quieres ver en <b>${a}</b>? Cuenta lo que apuntes con ese año${a === hoy.a && hoy.m > 1 ? ", también lo que ya llevas" : ""}.</p>
      <div class="rt-acc"><button type="button" class="btn primario" data-rt-cambia="${a}">目標 Ponerme un reto</button><button type="button" class="enlace" data-rt-no="${a}">Ahora no</button></div></div>`;
  return `${cab(r ? hoy.a : sig ? hoy.a + 1 : ofrece[0])}
    ${pasado}
    ${r ? `${ant ? `<h3 class="rt-sig">Y para ${hoy.a}</h3>` : ""}${uno(r)}` : ""}
    ${sig ? `${r ? `<h3 class="rt-sig">Y para ${hoy.a + 1}</h3>` : ""}${uno(sig)}` : ""}
    ${ofrece.filter((a) => a !== hoy.a || !r).map((a) => `${r || sig ? `<h3 class="rt-sig">Y para ${a}</h3>` : ""}${oferta(a)}`).join("")}`;
}

// El formulario, en el sitio del reto o de la oferta
function formulario(caja, anio, alCambiar) {
  const ya = retoDel(yoMismo(), anio), tipo = ya?.tipo || "t";
  const sitio = caja.querySelector(`[data-rt-anio="${anio}"]`);
  sitio.innerHTML = `<form class="rt-form" novalidate>
      <label class="campo"><span>¿Cuánto en ${anio}?</span><input type="number" inputmode="numeric" name="meta" min="${TIPOS[tipo].min}" max="${TIPOS[tipo].max}" value="${ya?.meta || TIPOS[tipo].defecto}" required></label>
      <div class="chips rt-tipo" role="radiogroup" aria-label="Qué cuenta">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" class="chip ${k === tipo ? "on" : ""}" data-rt-tipo="${k}" role="radio" aria-checked="${k === tipo}">${t.varios[0].toUpperCase() + t.varios.slice(1)}</button>`).join("")}</div>
      <p class="rt-ayuda tenue"></p>
      <div class="rt-acc"><button class="btn primario" type="submit">Guardar</button><button type="button" class="enlace" data-rt-cancela>Cancelar</button></div>
    </form>`;
  const f = sitio.querySelector("form"), input = f.meta, ayuda = f.querySelector(".rt-ayuda");
  let t = tipo;
  const explica = () => { ayuda.textContent = t === "t" ? `Títulos terminados (Visto o Revisto) con el año ${anio}. Cada temporada cuenta. De ${TIPOS.t.min} a ${TIPOS.t.max}.` : `Horas de lo que apuntes con el año ${anio}, terminado o a medias. De ${TIPOS.h.min} a ${TIPOS.h.max.toLocaleString("es-ES")}.`; };
  explica();
  f.querySelector(".rt-tipo").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-rt-tipo]");
    if (!b || b.dataset.rtTipo === t) return;
    t = b.dataset.rtTipo;
    f.querySelectorAll("[data-rt-tipo]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
    input.min = TIPOS[t].min; input.max = TIPOS[t].max; input.value = TIPOS[t].defecto;
    explica();
  });
  f.querySelector("[data-rt-cancela]").addEventListener("click", alCambiar);
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const n = Math.round(+input.value);
    if (!(n >= TIPOS[t].min && n <= TIPOS[t].max)) { aviso(`Pon entre ${TIPOS[t].min} y ${TIPOS[t].max.toLocaleString("es-ES")} ${TIPOS[t].varios}.`); input.focus(); return; }
    f.querySelector("[type=submit]").disabled = true;
    try { await guarda(anio, [anio, n, t]); aviso(`Reto ${anio}: ${pl(n, t)}. ¡A por ello!`); }
    catch (err) { aviso("No se pudo guardar el reto: " + legible(err)); }
    alCambiar();
  });
  input.focus(); input.select();
}

// Lo guarda en el escaparate: solo el del año en curso y los que vienen
async function guarda(anio, nuevo) {
  // (el del año pasado se queda hasta que se cuente: el resultado sale en enero)
  const yo = yoMismo(), e = yo?.escaparate || {}, desde = fecha().a - 1;
  const rt = retosDe(yo).filter((r) => r.anio !== anio && r.anio >= desde).map((r) => [r.anio, r.meta, r.tipo]);
  if (nuevo) rt.push(nuevo);
  rt.sort((a, b) => a[0] - b[0]);
  const { rt: _, ...resto } = e;
  await ponPerfil({ escaparate: rt.length ? { ...resto, rt } : resto });
}

export function conecta(caja, alCambiar) {
  if (!caja) return;
  caja.addEventListener("click", async (ev) => {
    const c = ev.target.closest("[data-rt-cambia]");
    if (c) { formulario(caja, +c.dataset.rtCambia, alCambiar); return; }
    const no = ev.target.closest("[data-rt-no]");
    if (no) { try { localStorage.setItem(CLAVE_NO(+no.dataset.rtNo), "1"); } catch {} aviso("Vale. Si cambias de idea, está en la ayuda."); alCambiar(); return; }
    const q = ev.target.closest("[data-rt-quita]");
    if (q) {
      const anio = +q.dataset.rtQuita, ya = retoDel(yoMismo(), anio);
      if (!ya) return;
      try {
        await guarda(anio, null);
        try { localStorage.setItem(CLAVE_NO(anio), "1"); } catch {}
        aviso(`Reto ${anio} quitado.`, { accion: "Deshacer", alPulsar: async () => { try { localStorage.removeItem(CLAVE_NO(anio)); await guarda(anio, [anio, ya.meta, ya.tipo]); alCambiar(); } catch {} } });
      } catch (err) { aviso("No se pudo quitar: " + legible(err)); }
      alCambiar();
    }
  });
}

// Desde la ayuda: vuelve a ofrecerlo aunque dijeras «Ahora no»
export function vuelveAOfrecer() { const h = fecha(); for (const a of [h.a, h.a + 1]) try { localStorage.removeItem(CLAVE_NO(a)); } catch {} }

// ── Escaparate ─────────────────────────────────────────────────────────────
export function widget(perfil, lista, { mio = false, hoy = fecha() } = {}) {
  const ant = hoy.m === 1 ? retoDel(perfil, hoy.a - 1) : null;
  if (ant) return `<div class="wg-rt"><p class="rt-anio">${ant.anio}</p>${resultado(ant, hecho(lista, ant), { mio })}</div>`;
  const r = retoDel(perfil, hoy.a) || (hoy.m === 12 ? retoDel(perfil, hoy.a + 1) : null);
  if (!r) return "";
  return `<div class="wg-rt"><p class="rt-anio">${r.anio}</p>${lineaReto(r, hoy, mio)}</div>`;
}

// ── Al entrar el año siguiente: el resultado ──────────────────────────────
// Una vez por reto y navegador; solo el del año que acaba de terminar.
export async function revelaSiToca(lista, perfil = yoMismo(), hoy = fecha()) {
  const r = retoDel(perfil, hoy.a - 1);
  if (!r || document.querySelector("dialog[open]")) return;
  const k = `kiroku:reto-visto:${perfil.id}:${r.anio}`;
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch {}
  const n = hecho(lista, r), ok = n >= r.meta;
  await new Promise((fin) => {
    const d = document.createElement("dialog");
    d.className = "aviso-modal rt-dlg";
    d.setAttribute("aria-label", `Tu reto ${r.anio}`);
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">${ok ? "誓" : "目標"}</i><h2>Tu reto ${r.anio}</h2></div>
      <p class="rt-dlg-sub">Te pusiste ${pl(r.meta, r.tipo)} ${r.tipo === "t" ? "terminados" : "vistas"}. Esto es lo que hiciste:</p>
      ${resultado(r, n)}
      <p class="rt-dlg-nota">${ok ? "Palabra cumplida: tienes el logro <b>誓 Palabra cumplida</b>." : "No pasa nada: el año que viene, otra."} ${hoy.m === 1 && !retoDel(perfil, hoy.a) ? `¿Te pones el de ${hoy.a}? Está en Hoy.` : ""}</p>
      <div class="fi-acc"><button class="btn primario" data-ok>${ok ? "¡Bien!" : "Vale"}</button></div>`;
    document.body.append(d);
    const cierra = () => { d.close(); d.remove(); fin(); };
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); cierra(); });
    d.querySelector("[data-ok]").addEventListener("click", cierra);
    d.showModal();
  });
  return true;   // 22-12: ha salido (app.js enseña uno por entrada)
}
