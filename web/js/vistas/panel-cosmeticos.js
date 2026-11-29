// Panel «Aspecto» (solo en tu perfil): marco del avatar, fondo del perfil y
// título propio, según cuántas cartas brillantes tengas.
import { esc, aviso } from "../ui.js";
import { yoMismo, coleccionPropia, ponLocal, propias } from "../almacen.js";
import { cosmeticos, hayFase2, hayBanner } from "../nube.js";
import { MARCOS, FONDOS, PIDE, bannerFiable } from "../cosmeticos.js";
import { estilos } from "../estilos.js";

await estilos();

let ocupado = false;
export function panel(caja) {
  if (!caja) return;
  if (!hayFase2()) { caja.hidden = true; return; }
  const yo = yoMismo(), n = coleccionPropia().cartas.filter((c) => c.brillante).length;
  const falta = (k) => n >= PIDE[k] ? "" : `<em>te falta${PIDE[k] - n === 1 ? "" : "n"} ${PIDE[k] - n} ✦</em>`;
  const cara = yo.avatar_url ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((yo.nombre[0] || "?").toUpperCase())}</span>`;
  // El banner de un título pide menos que los demás fondos: con él puesto hay
  // que poder quitarlo («Ninguno») aunque el resto siga cerrado
  const conBanner = hayBanner() && n >= PIDE.banner;
  const abre = (k, id) => n >= PIDE[k] || (k === "fondo" && !id && conBanner);
  const fila = (k, l, muestra) => `<div class="cs-fila ${n >= PIDE[k] || (k === "fondo" && conBanner) ? "" : "cerrada"}"><h3>${k === "marco" ? "Marco del avatar" : "Fondo del perfil"} <small>${PIDE[k]} ✦${k === "fondo" && hayBanner() ? ` · banner ${PIDE.banner} ✦` : ""}</small>${falta(k)}</h3>
    <div class="cs-ops">${[{ id: "", nombre: "Ninguno" }, ...l].map((x) => `<button class="cs-op ${(yo[k] || "") === x.id ? "on" : ""}" data-k="${k}" data-v="${x.id}" aria-pressed="${(yo[k] || "") === x.id}" ${abre(k, x.id) ? "" : "disabled"} title="${esc(x.nombre)}">${muestra(x)}<small>${esc(x.nombre)}</small></button>`).join("")}${k === "fondo" && hayBanner() ? `<button class="cs-op cs-de-titulo ${yo.fondo === "banner" ? "on" : ""}" data-banner aria-pressed="${yo.fondo === "banner"}" ${conBanner ? "" : "disabled"} title="El banner de un título de tu archivo"><span class="cs-fondo" ${yo.fondo === "banner" && bannerFiable(yo.banner) ? `style="background:url('${bannerFiable(yo.banner)}') center / cover"` : ""}>${yo.fondo === "banner" ? "" : "＋"}</span><small>Banner de un título</small></button>` : ""}</div></div>`;
  caja.innerHTML = `<h2 class="p-tit"><span>Aspecto</span><i>装飾</i><small>${n} ✦ brillante${n === 1 ? "" : "s"}</small></h2>
    <p class="priv-nota cs-nota">Se desbloquea con cartas brillantes del Gacha. No se gastan.</p>
    ${fila("marco", MARCOS, (x) => `<span class="opt-av cs-av ${x.id ? `marco marco-${x.id}` : ""}">${cara}</span>`)}
    ${fila("fondo", FONDOS, (x) => `<span class="cs-fondo ${x.id ? `fondo fondo-${x.id}` : ""}"></span>`)}
    <div class="cs-fila ${n >= PIDE.titulo ? "" : "cerrada"}"><h3>Título propio <small>${PIDE.titulo} ✦</small>${falta("titulo")}</h3>
      <form class="cs-titulo"><input name="t" maxlength="28" value="${esc(yo.titulo || "")}" placeholder="p. ej. Guardián del Shinkai" aria-label="Título propio" autocomplete="off" ${n >= PIDE.titulo ? "" : "disabled"}><button class="btn" ${n >= PIDE.titulo ? "" : "disabled"}>Poner</button></form></div>`;

  const pon = async (cambios) => {
    if (ocupado) return;
    ocupado = true;
    const q = { marco: yo.marco || null, fondo: yo.fondo || null, titulo: yo.titulo || null, banner: yo.banner || null, ...cambios };
    try { ponLocal(await cosmeticos(q.marco, q.fondo, q.titulo, q.banner)); ocupado = false; return true; }
    catch (err) { aviso("No se pudo poner: " + err.message); }
    ocupado = false;
  };
  caja.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { if ((yo[b.dataset.k] || "") !== b.dataset.v) pon({ [b.dataset.k]: b.dataset.v || null }); }));
  caja.querySelector("[data-banner]")?.addEventListener("click", () => eligeBanner(yo.banner, (u) => pon({ fondo: "banner", banner: u })));
  caja.querySelector(".cs-titulo").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = ev.target.t.value.trim().replace(/\s+/g, " ").slice(0, 28);
    await pon({ titulo: t || null });
    aviso(t ? `Tu título: «${t}».` : "Sin título propio.");
  });
}

// ── Elegir el banner ─────────────────────────────────────────────────────
// Los de los títulos de tu archivo, con lo que mejor puntúas delante. El mismo
// banner en varias temporadas sale una vez.
let dlg = null;
const POR_TANDA = 24;
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function eligeBanner(actual, pon) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    dlg.setAttribute("aria-label", "Elegir el banner del perfil");
    document.body.append(dlg);
  }
  const vistos = new Set();
  const todos = [...propias()].sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1))
    .filter((e) => bannerFiable(e.media?.bannerImage) && !vistos.has(e.media.bannerImage) && vistos.add(e.media.bannerImage));
  let q = "", tope = POR_TANDA;
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Banner del perfil</span><i>背景</i><small>${todos.length}</small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <label class="campo-busca"><span>⌕</span><input type="search" placeholder="Busca entre los títulos de tu archivo…" autocomplete="off" aria-label="Buscar título"></label>
    <div class="cs-banners"></div></div>`;
  const lista = dlg.querySelector(".cs-banners");
  const pinta = () => {
    const l = todos.filter((e) => !q || norm(`${e.titulo} ${e.media.title?.romaji || ""} ${e.media.title?.english || ""}`).includes(norm(q)));
    lista.innerHTML = l.slice(0, tope).map((e) => `<button class="cs-banner ${e.media.bannerImage === actual ? "on" : ""}" data-u="${esc(e.media.bannerImage)}" aria-pressed="${e.media.bannerImage === actual}"><img src="${esc(e.media.bannerImage)}" alt="" loading="lazy" decoding="async"><b>${esc(e.titulo)}</b></button>`).join("")
      + (l.length > tope ? `<button class="enlace" data-mas>Ver más (${l.length - tope})</button>` : "")
      || `<p class="tenue">${todos.length ? "Ningún título con ese nombre." : "Ninguno de tus títulos tiene banner en AniList."}</p>`;
  };
  dlg.querySelector("[data-cierra]").addEventListener("click", () => dlg.close());
  dlg.onclick = (ev) => { if (ev.target === dlg) dlg.close(); };
  dlg.querySelector("input").addEventListener("input", (ev) => { q = ev.target.value; tope = POR_TANDA; pinta(); });
  lista.addEventListener("click", async (ev) => {
    if (ev.target.closest("[data-mas]")) { tope += POR_TANDA; return pinta(); }
    const b = ev.target.closest("[data-u]");
    if (!b) return;
    lista.querySelectorAll("button").forEach((x) => (x.disabled = true));
    if (await pon(b.dataset.u)) { dlg.close(); aviso(`Banner de «${b.textContent.trim()}» puesto.`); }
    else pinta();
  });
  pinta();
  dlg.showModal();
}
