// 記念 — el aniversario de la cuenta (1.0, AC). El día que tu cuenta cumple 1, 2,
// 3… años (y los 30 días siguientes, si no entras ese día), al entrar: un aviso con
// lo que apuntaste ese año (títulos, terminados, horas y nota media) y 5 tickets
// para el Gacha, una vez por año (los da kiroku_aniversario). La insignia de los
// años, junto al nombre, sale de la fecha de alta (`aniosDe`).
import { esc, fmtNota } from "./ui.js";
import { yoMismo, propias, coleccionPropia, aplicaGacha } from "./almacen.js";
import { calcula } from "./stats.js";
import * as nube from "./nube.js";
import { aniosDe, insigniaAnios } from "./cosmeticos.js";

// Lo apuntado entre el aniversario anterior y este
export function resumenDelAnio(lista, creado, n) {
  const a = new Date(creado), desde = new Date(a), hasta = new Date(a);
  desde.setFullYear(a.getFullYear() + n - 1); hasta.setFullYear(a.getFullYear() + n);
  const del = lista.filter((e) => e.creado >= desde.getTime() && e.creado < hasta.getTime());
  const s = calcula(del);
  return { titulos: del.length, terminados: s.terminados, horas: Math.round(s.horas), media: s.media };
}

export async function celebraSiToca() {
  const yo = yoMismo(), n = aniosDe(yo?.creado);
  if (!yo || n < 1) return;
  const k = `kiroku:aniversario:${yo.id}:${n}`;
  let r;
  try { r = await nube.aniversario(); } catch { return; }
  if (!r || r.anios !== n) return;
  let visto = false;
  try { visto = Boolean(localStorage.getItem(k)); } catch {}
  // Ya cobrado y ya visto (en este navegador o en otro: sin `nuevo`, solo si aquí no se vio)
  if (!r.nuevo && visto) return;
  if (!r.nuevo && Date.now() - new Date(yo.creado).setFullYear(new Date(yo.creado).getFullYear() + n) > 30 * 864e5) return;
  try { localStorage.setItem(k, "1"); } catch {}
  if (r.nuevo) { const g = coleccionPropia()?.gacha || {}; aplicaGacha({ gacha: { ...g, extra_tickets: (g.extra_tickets || 0) + r.tickets } }); }
  const res = resumenDelAnio(propias(), yo.creado, n);
  await new Promise((fin) => {
    const d = document.createElement("dialog");
    d.className = "aviso-modal aniv-dlg";
    d.setAttribute("aria-label", `${n} ${n === 1 ? "año" : "años"} en KIROKU`);
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">記念</i><h2>${n === 1 ? "Un año" : `${n} años`} en KIROKU</h2></div>
      <p class="aniv-sub">Tu cuenta cumple ${n === 1 ? "un año" : `${n} años`}. Lo que apuntaste ${n === 1 ? "en este primer año" : "este último año"}:</p>
      <dl class="aniv-cifras">
        <div><dt>Títulos</dt><dd>${res.titulos}</dd></div>
        <div><dt>Terminados</dt><dd>${res.terminados}</dd></div>
        <div><dt>Horas</dt><dd>${res.horas.toLocaleString("es-ES")}</dd></div>
        <div><dt>Nota media</dt><dd>${res.media == null ? "—" : esc(fmtNota(res.media))}</dd></div>
      </dl>
      ${r.nuevo ? `<p class="aniv-regalo">+${r.tickets} tickets para el Gacha</p>` : ""}
      <p class="aniv-nota">Y desde hoy, junto a tu nombre, la insignia de los años: ${insigniaAnios(n)}</p>
      <div class="fi-acc"><button class="btn primario" data-ok>¡Gracias!</button></div>`;
    document.body.append(d);
    const cierra = () => { d.close(); d.remove(); fin(); };
    d.addEventListener("cancel", (ev) => { ev.preventDefault(); cierra(); });
    d.querySelector("[data-ok]").addEventListener("click", cierra);
    d.showModal();
  });
  return true;   // 22-12: ha salido (app.js enseña uno por entrada)
}
