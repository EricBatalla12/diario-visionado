// Arranque rápido (1.0, Q): «¿Qué has visto ya?». Al crear la cuenta (y desde
// el Hoy vacío), los más populares de AniList para tocar los que ya hayas
// visto: entran todos de una vez como Vistos, sin año («∞ Atemporal», así no
// cuentan en el ranking de la semana) y con los episodios completos. Se puede
// saltar, y al lado está traer la lista de AniList o MyAnimeList.
// Las dos tandas de 24 son las mismas que pide Explorar sin filtros (`explorar`
// con su caché de 7 días): si ya se habían pedido, no gastan cupo.
import { explorar } from "./anilist.js";
import { anadeLote, porMedia, operacion, deshaz, yoMismo } from "./almacen.js";
import { aviso, esc, tituloApi, tipoDe, totalDe } from "./ui.js";

const TIPOS = [["ANIME", "Anime"], ["MANGA", "Manga"]];
const clave = () => `kiroku:arranque-rapido:${yoMismo()?.id}`;
export const visto = () => { try { return localStorage.getItem(clave()) === "1"; } catch { return true; } };
const marca = () => { try { localStorage.setItem(clave(), "1"); } catch {} };

const listas = {};   // tipo → [media] (lo que no tienes ya)
async function lista(tipo) {
  if (!listas[tipo]) {
    const [a, b] = await Promise.all([explorar({ tipo }, 1), explorar({ tipo }, 2).catch(() => ({ media: [] }))]);
    const vistos = new Set();
    listas[tipo] = [...a.media, ...b.media].filter((m) => m?.id && !vistos.has(m.id) && vistos.add(m.id));
  }
  return listas[tipo].filter((m) => !porMedia(m.id));
}

// Devuelve una promesa que se cumple al cerrar (con cuántos apuntó)
export function abre() {
  marca();
  return new Promise((listo) => {
    const elegidos = new Map();   // id → media
    let tipo = "ANIME";
    const d = document.createElement("dialog");
    d.className = "aviso-modal qa-dlg";
    d.setAttribute("aria-labelledby", "qa-tit");
    d.innerHTML = `<div class="am-cab"><i aria-hidden="true">始</i><h2 id="qa-tit">¿Qué has visto ya?</h2></div>
      <p>Toca los que ya hayas visto y entran en tu archivo como <b>vistos</b>. Van sin año (<b>∞ Atemporal</b>): no cuentan para el ranking de la semana. La nota se la pones cuando quieras.</p>
      <div class="qa-tipos" role="tablist">${TIPOS.map(([k, n]) => `<button type="button" role="tab" data-qa-tipo="${k}" aria-selected="${k === tipo}">${n}</button>`).join("")}</div>
      <div class="qa-rejilla" aria-live="polite"></div>
      <div class="qa-pie">
        <button type="button" class="btn" data-qa-cuentas>⇣ Traer mi lista de AniList o MAL</button>
        <span class="qa-der">
          <button type="button" class="btn" data-qa-no>Ahora no</button>
          <button type="button" class="btn primario" data-qa-si disabled>Apuntar</button>
        </span>
      </div>`;
    document.body.append(d);
    const rejilla = d.querySelector(".qa-rejilla"), si = d.querySelector("[data-qa-si]");
    const cuenta = () => {
      const n = elegidos.size;
      si.disabled = !n;
      si.textContent = n ? `Apuntar ${n} como vist${n === 1 ? "o" : "os"}` : "Apuntar";
    };
    async function pinta() {
      d.querySelectorAll("[data-qa-tipo]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.qaTipo === tipo)));
      rejilla.innerHTML = `<div class="cargando"><span></span>Buscando los más populares en AniList…</div>`;
      let ms;
      try { ms = await lista(tipo); }
      catch { rejilla.innerHTML = `<p class="ac-error">▲ AniList no contesta ahora. Prueba más tarde, o busca los títulos con el buscador.</p>`; return; }
      if (!d.open) return;
      rejilla.innerHTML = ms.length ? ms.map((m) => `<button type="button" class="qa-c${elegidos.has(m.id) ? " on" : ""}" data-qa="${m.id}" aria-pressed="${elegidos.has(m.id)}" title="${esc(tituloApi(m))}">
          <img src="${esc(m.coverImage?.large || m.coverImage?.extraLarge || "")}" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span class="qa-t">${esc(tituloApi(m))}</span><b class="qa-ok" aria-hidden="true">✓</b></button>`).join("")
        : `<p class="tenue">Ya tienes todos los más populares. ¡Bien!</p>`;
    }
    rejilla.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-qa]");
      if (!b) return;
      const id = +b.dataset.qa, m = listas[tipo]?.find((x) => x.id === id);
      if (!m) return;
      elegidos.has(id) ? elegidos.delete(id) : elegidos.set(id, m);
      b.classList.toggle("on", elegidos.has(id));
      b.setAttribute("aria-pressed", String(elegidos.has(id)));
      cuenta();
    });
    d.querySelectorAll("[data-qa-tipo]").forEach((b) => b.addEventListener("click", () => { if (tipo !== b.dataset.qaTipo) { tipo = b.dataset.qaTipo; pinta(); } }));
    let apuntados = 0;
    si.addEventListener("click", () => {
      const altas = [...elegidos.values()].filter((m) => !porMedia(m.id)).map((m) => ({
        mediaId: m.id, media: m, titulo: tituloApi(m), tipo: tipoDe(m), estado: "visto",
        progreso: totalDe({ tipo: tipoDe(m), media: m }) || 0, anio: null, mes: null, generos: m.genres || [],
      }));
      if (altas.length) {
        anadeLote(altas);
        const op = operacion();
        apuntados = altas.length;
        aviso(`${altas.length} título${altas.length === 1 ? "" : "s"} apuntado${altas.length === 1 ? "" : "s"} como vist${altas.length === 1 ? "o" : "os"}.`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) aviso("Deshecho."); } });
      }
      d.close();
    });
    d.querySelector("[data-qa-no]").addEventListener("click", () => d.close());
    d.querySelector("[data-qa-cuentas]").addEventListener("click", () => {
      d.close();
      import("./importar-cuentas.js").then((m) => m.abre()).catch(() => aviso("No se pudo abrir. Recarga la página."));
    });
    d.addEventListener("close", () => { d.remove(); listo(apuntados); });
    d.showModal();
    cuenta();
    pinta();
  });
}
