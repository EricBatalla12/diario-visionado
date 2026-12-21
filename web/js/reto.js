// Reto del año (1.0, Y): eliges cuántos títulos terminar (o cuántas horas
// ver) en un año, y KIROKU lleva la cuenta con lo que apuntas con ese año
// (el mismo que usa el resumen del año: lo de «∞ Atemporal» no cuenta).
//
// Se guarda en el escaparate del perfil (`escaparate.rt`, unos 20 bytes de
// los 1000), así que no hace falta migración y quien puede ver tu perfil ve el
// widget. Caben dos a la vez: el del año y, en diciembre, el del siguiente.
// Cumplirlo da el logro «Palabra cumplida» (`reto` en stats.js).
import { esc, aviso } from "./ui.js";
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

// Lo que tocaría llevar hoy para ir al día
export function ritmo(r, hoy = fecha()) {
  if (hoy.a < r.anio) return 0;
  if (hoy.a > r.anio) return r.meta;
  const dia = (Date.UTC(hoy.a, hoy.m - 1, hoy.d) - Date.UTC(hoy.a, 0, 1)) / 864e5 + 1;
  const dias = (Date.UTC(hoy.a + 1, 0, 1) - Date.UTC(hoy.a, 0, 1)) / 864e5;
  return Math.floor(r.meta * dia / dias);
}

const pl = (n, t) => `${n.toLocaleString("es-ES")} ${n === 1 ? TIPOS[t].uno : TIPOS[t].varios}`;

// Para stats.js (el logro): el del año en curso, con lo que llevas
export function paraStats(perfil, lista, hoy = fecha()) {
  const r = retoDel(perfil, hoy.a);
  return r ? { ...r, hecho: hecho(lista, r) } : null;
}

// La barra (Hoy y el escaparate)
export function barra(r, n, { hoy = fecha(), mio = true } = {}) {
  const pc = Math.min(100, Math.round(n / r.meta * 100)), toca = ritmo(r, hoy), dif = n - toca;
  const cumplido = n >= r.meta;
  const como = cumplido ? `<b class="rt-ok">✓ Cumplido</b>${n > r.meta ? ` · ${pl(n - r.meta, r.tipo)} de más` : ""}`
    : hoy.a < r.anio ? `Empieza el 1 de enero`
    : hoy.a > r.anio ? `Se quedó en ${pc} %`
    : dif === 0 ? "Vas al día"
    : dif > 0 ? `Vas <b class="rt-ok">${pl(dif, r.tipo)} por delante</b>`
    : `${mio ? "Vas" : "Va"} <b class="rt-tarde">${pl(-dif, r.tipo)} por detrás</b>`;
  return `<div class="rt-barra ${cumplido ? "cumplido" : ""}" role="img" aria-label="${esc(`${n} de ${pl(r.meta, r.tipo)}`)}">
      <div class="rt-cifra"><b>${n.toLocaleString("es-ES")}</b><small>/ ${pl(r.meta, r.tipo)}</small><em>${pc} %</em></div>
      <div class="rt-pista"><span class="rt-lleno" style="width:${pc}%"></span>${hoy.a === r.anio && !cumplido ? `<i class="rt-toca" style="left:${Math.min(100, toca / r.meta * 100)}%" title="Lo que tocaría llevar hoy"></i>` : ""}</div>
      <p class="rt-como">${como}</p>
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
  if (!r && !sig && !ofrece.length) return "";
  const cab = (a) => `<h2 class="p-tit"><span>Reto ${a}</span><i>目標</i></h2>`;
  const uno = (x) => `<div class="rt-uno" data-rt-anio="${x.anio}">${barra(x, hecho(lista, x), { hoy })}
      <div class="rt-acc"><button type="button" class="enlace" data-rt-cambia="${x.anio}">Cambiar</button><button type="button" class="enlace" data-rt-quita="${x.anio}">Quitar</button></div></div>`;
  const oferta = (a) => `<div class="rt-oferta" data-rt-anio="${a}">
      <p>${a > hoy.a ? `Empieza el año con un reto: ` : ""}¿cuánto quieres ver en <b>${a}</b>? Cuenta lo que apuntes con ese año${a === hoy.a && hoy.m > 1 ? ", también lo que ya llevas" : ""}.</p>
      <div class="rt-acc"><button type="button" class="btn primario" data-rt-cambia="${a}">目標 Ponerme un reto</button><button type="button" class="enlace" data-rt-no="${a}">Ahora no</button></div></div>`;
  return `${cab(r ? hoy.a : sig ? hoy.a + 1 : ofrece[0])}
    ${r ? uno(r) : ""}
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
    catch (err) { aviso("No se pudo guardar el reto: " + err.message); }
    alCambiar();
  });
  input.focus(); input.select();
}

// Lo guarda en el escaparate: solo el del año en curso y los que vienen
async function guarda(anio, nuevo) {
  const yo = yoMismo(), e = yo?.escaparate || {}, desde = fecha().a;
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
    if (no) { try { localStorage.setItem(CLAVE_NO(+no.dataset.rtNo), "1"); } catch {} aviso("Vale. Si cambias de idea, está en la ayuda: «¿Cómo me pongo un reto?»."); alCambiar(); return; }
    const q = ev.target.closest("[data-rt-quita]");
    if (q) {
      const anio = +q.dataset.rtQuita, ya = retoDel(yoMismo(), anio);
      if (!ya) return;
      try {
        await guarda(anio, null);
        try { localStorage.setItem(CLAVE_NO(anio), "1"); } catch {}
        aviso(`Reto ${anio} quitado.`, { accion: "Deshacer", alPulsar: async () => { try { localStorage.removeItem(CLAVE_NO(anio)); await guarda(anio, [anio, ya.meta, ya.tipo]); alCambiar(); } catch {} } });
      } catch (err) { aviso("No se pudo quitar: " + err.message); }
      alCambiar();
    }
  });
}

// Desde la ayuda: vuelve a ofrecerlo aunque dijeras «Ahora no»
export function vuelveAOfrecer() { const h = fecha(); for (const a of [h.a, h.a + 1]) try { localStorage.removeItem(CLAVE_NO(a)); } catch {} }

// ── Escaparate ─────────────────────────────────────────────────────────────
export function widget(perfil, lista, { mio = false, hoy = fecha() } = {}) {
  const r = retoDel(perfil, hoy.a) || (hoy.m === 12 ? retoDel(perfil, hoy.a + 1) : null);
  if (!r) return "";
  return `<div class="wg-rt"><p class="rt-anio">${r.anio}</p>${barra(r, hecho(lista, r), { hoy, mio })}</div>`;
}
