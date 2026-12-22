// Despertar 覚醒: al terminar un título cuya carta ya tenías, la carta despierta,
// su banner pasa a ser tuyo y, 1 de cada 5 veces, sale brillante (lo sortea la
// base de datos, una vez por carta). Se espera un poco por si lo deshaces, y a
// que el cambio esté guardado: la base de datos comprueba que la has terminado.
import { esc, aviso, tituloApi, reducido, legible } from "./ui.js";
import { coleccionPropia, porMedia, aplicaGacha, ponLocal, yoMismo, guardado, sinRed } from "./almacen.js";
import { despierta, cosmeticos, hayRecuerdos } from "./nube.js";
import { bannerFiable } from "./cosmeticos.js";
import { imagenFiable } from "./sanea.js";

const ESPERA = 6000;
const visto = (id) => { const e = porMedia(id); return e && (e.estado === "visto" || e.estado === "revisto") ? e : null; };
const pendientes = () => coleccionPropia().cartas.filter((c) => c.despierta === null && visto(c.mediaId)).map((c) => c.mediaId);

let reloj = null, enCurso = false;
const fallidos = new Set();   // si la base de datos dice que no, no se insiste en esta sesión
export function revisa(ms = ESPERA) {
  if (!hayRecuerdos() || sinRed() || enCurso || !pendientes().some((id) => !fallidos.has(id))) return;
  clearTimeout(reloj);
  reloj = setTimeout(hazlo, ms);
}

async function hazlo() {
  // Con una ficha abierta (puntuando lo que acabas de ver) se espera: la
  // ceremonia la taparía
  if (document.querySelector("dialog[open], .tuto") || document.querySelector("#altar.invocando")) { reloj = setTimeout(hazlo, 2500); return; }
  const ids = pendientes().filter((id) => !fallidos.has(id)).slice(0, 200);
  if (!ids.length) return;
  enCurso = true;
  try {
    await guardado();
    const filas = await despierta(ids);
    ids.filter((id) => !filas.some((f) => f.media_id === id)).forEach((id) => fallidos.add(id));
    if (filas.length) { aplicaGacha({ cartas: filas }); ceremonia(filas); }
  } catch { ids.forEach((id) => fallidos.add(id)); }
  finally { enCurso = false; }
}

// ── La ceremonia ─────────────────────────────────────────────────────────
function ceremonia(filas) {
  const brillan = filas.filter((f) => f.brilla);
  // Muchas de golpe (importar una lista): un aviso y ya
  if (filas.length > 4 || reducido()) {
    aviso(filas.length === 1 ? `覚醒 «${tituloApi(filas[0].media)}» despierta${brillan.length ? " y sale brillante ✦" : ""}. Su banner es tuyo.` : `覚醒 ${filas.length} cartas despiertan${brillan.length ? `, ${brillan.length} brillante${brillan.length === 1 ? "" : "s"} ✦` : ""}. Sus banners son tuyos.`,
      { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/gacha"; } });
    return;
  }
  let i = 0;
  const capa = document.createElement("dialog");
  capa.className = "despertar";
  capa.setAttribute("aria-label", "Carta despertada");
  document.body.append(capa);
  capa.addEventListener("close", () => capa.remove());
  // 1.0 (AE, Eric 17-12): tocar fuera de la carta (el fondo) o Esc hacen lo
  // mismo que «Siguiente»: la siguiente despertada o, con la última, cerrar
  const sigue = () => { if (++i < filas.length) pinta(); else capa.close(); };
  capa.addEventListener("click", (ev) => { if (ev.target === capa) sigue(); });
  capa.addEventListener("cancel", (ev) => { ev.preventDefault(); sigue(); });
  const pinta = () => {
    const f = filas[i], m = f.media, e = visto(f.media_id), b = bannerFiable(e?.media?.bannerImage), c = imagenFiable(m.coverImage?.extraLarge) || imagenFiable(m.coverImage?.large);
    capa.className = `despertar r-${f.rareza} ${f.brilla ? "brilla" : ""}`;
    capa.innerHTML = `${b ? `<div class="ds-banner" style="background-image:url('${b}')"></div>` : ""}
      <div class="ds-cuerpo"><b class="ds-jp" aria-hidden="true">${f.brilla ? "輝" : "覚醒"}</b>
      <div class="ds-carta">${c ? `<img src="${esc(c)}" alt="">` : ""}</div>
      <p class="ds-et">${f.brilla ? "Despierta brillante ✦" : "Carta despertada"}</p>
      <h2>${esc(tituloApi(m))}</h2>
      <p class="ds-pie">${b ? "Su banner ya es tuyo." : "Este título no tiene banner en AniList."}${f.brilla ? " Y con la brillante, la minifoto de sus personajes." : ""}</p>
      <div class="fi-acc">${b ? `<button class="btn" data-pon>Ponerlo en mi perfil</button>` : ""}<button class="btn primario" data-sigue autofocus>${i < filas.length - 1 ? `Siguiente (${i + 1}/${filas.length})` : "Seguir"}</button></div></div>`;
    capa.querySelector("[data-sigue]").addEventListener("click", sigue);
    capa.querySelector("[data-pon]")?.addEventListener("click", async (ev) => {
      ev.currentTarget.disabled = true;
      const yo = yoMismo();
      try { ponLocal(await cosmeticos(yo.marco || null, "banner", yo.titulo || null, b)); aviso("Banner puesto en tu perfil."); ev.target.textContent = "✓ Puesto"; }
      catch (err) { aviso("No se pudo poner: " + legible(err)); ev.target.disabled = false; }
    });
    capa.querySelector("[data-sigue]").focus();
  };
  pinta();
  capa.showModal();
}
