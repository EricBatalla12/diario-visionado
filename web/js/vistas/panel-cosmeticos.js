// Panel «Aspecto» (solo en tu perfil): marco, fondo, banner, minifoto y título
// propio, según tus cartas brillantes y despertadas.
import { esc, aviso, tituloApi, legible } from "../ui.js";
import { yoMismo, coleccionPropia, ponLocal, propias, ponPerfil, operador, ponOperador } from "../almacen.js";
import { cosmeticos, ponEmblema, ponFotoPerfil, hayFase2, hayBanner, hayRecuerdos, hayFoto, avatarProveedor, hayNavidad } from "../nube.js";
import { detalle } from "../anilist.js";
import { MARCOS, PIDE, bannerFiable, emblema, emblemaFiable } from "../cosmeticos.js";
import { estilos } from "../estilos.js";

await estilos();

let ocupado = false;
export function panel(caja) {
  if (!caja) return;
  if (!hayFase2()) { caja.hidden = true; return; }
  const yo = yoMismo(), n = coleccionPropia().cartas.filter((c) => c.brillante).length;
  const falta = (k) => n >= PIDE[k] ? "" : `<em>te falta${PIDE[k] - n === 1 ? "" : "n"} ${PIDE[k] - n} ✦</em>`;
  const cara = yo.avatar_url ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((yo.nombre[0] || "?").toUpperCase())}</span>`;
  // 0.9.10: el marco Nieve no pide brillante sino el set Invierno del Gacha
  // completo (sin la migración de Navidad no sale)
  const nieve = yo.marco === "nieve" || (coleccionPropia().gacha?.premios || []).includes("invierno");
  const marcos = MARCOS.filter((x) => !x.set || hayNavidad());
  const abre = (k, id) => (k === "marco" && id === "nieve") ? nieve : n >= PIDE[k] || (k === "fondo" && !id);   // «Ninguno» siempre se puede
  const misBanners = banners(), tuBanner = yo.fondo === "banner" ? bannerFiable(yo.banner) : null;
  // El banner va en su fila: no depende de las brillantes
  const filaBanner = hayBanner() ? `<div class="cs-fila cs-fila-banner"><h3>Banner del perfil ${misBanners.length ? `<small>${misBanners.length} tuyo${misBanners.length === 1 ? "" : "s"}</small>` : ""}<em>${misBanners.length ? "" : "Con la carta de algo que hayas terminado"}</em></h3>
    <div class="cs-tira">${tuBanner ? `<button class="cs-banner on" data-quita-banner title="Quitar el banner"><img src="${tuBanner}" alt=""><b>✕ Quitar</b></button>` : ""}${misBanners.filter((e) => e.media.bannerImage !== tuBanner).slice(0, tuBanner ? 4 : 5).map((e) => `<button class="cs-banner" data-pon-banner="${esc(e.media.bannerImage)}"><img src="${esc(e.media.bannerImage)}" alt="" loading="lazy"><b>${esc(e.titulo)}</b></button>`).join("")}<button class="cs-mas ${tuBanner ? "on" : ""}" data-banner aria-pressed="${Boolean(tuBanner)}">${misBanners.length > 5 ? `Ver los ${misBanners.length}` : "Elegir"} ▸</button></div></div>` : "";
  const fila = (k, l, muestra) => `<div class="cs-fila ${n >= PIDE[k] || (k === "marco" && nieve) ? "" : "cerrada"}"><h3>${k === "marco" ? "Marco del avatar" : "Fondo del perfil"} <small>${PIDE[k]} ✦</small>${falta(k)}</h3>
    <div class="cs-ops">${[{ id: "", nombre: "Ninguno" }, ...l].map((x) => `<button class="cs-op ${(yo[k] || "") === x.id ? "on" : ""}" data-k="${k}" data-v="${x.id}" aria-pressed="${(yo[k] || "") === x.id}" ${abre(k, x.id) ? "" : "disabled"} title="${esc(x.set ? `${x.nombre}: ${abre(k, x.id) ? "set Invierno completo" : "completa el set Invierno del Gacha"}` : x.nombre)}">${muestra(x)}<small>${esc(x.nombre)}</small></button>`).join("")}</div></div>`;
  // La foto de perfil (Eric, 13-12: «que no dependa de la minifoto, que vaya
  // aparte»): la de tu cuenta o un personaje de un título del que tienes la
  // brillante. Antes tenía que ser la misma que la minifoto, y al cambiar o
  // quitar la minifoto la base de datos borraba la foto sin que la web lo
  // supiera. Sin la migración 2026-12-16, como antes: la minifoto de foto.
  const personaje = emblemaFiable(yo.avatar_url), deCuenta = !personaje;
  const filaFoto = hayFoto() ? `<div class="cs-fila cs-fila-foto ${n ? "" : "cerrada"}"><h3>Foto de perfil <small>${PIDE.foto} ✦</small>${falta("foto")}</h3>
      <div class="cs-ops"><button class="cs-op ${deCuenta ? "on" : ""}" data-foto-cuenta aria-pressed="${deCuenta}" title="La de tu cuenta de Discord o Google"><span class="opt-av cs-av" data-cara-cuenta>${deCuenta ? cara : ""}</span><small>La de tu cuenta</small></button>
      <button class="cs-op ${personaje ? "on" : ""}" data-foto-pj aria-pressed="${Boolean(personaje)}" ${n ? "" : "disabled"} title="Un personaje de un título del que tienes la brillante"><span class="${personaje ? "opt-av cs-av" : "cs-foto"}">${personaje ? `<img src="${esc(personaje)}" alt="">` : "＋"}</span><small>${personaje ? "Cambiar" : "Elegir"}</small></button></div></div>`
    : `<div class="cs-fila cs-fila-foto"><h3>Foto de perfil${yo.emblema ? "" : "<em>Con una minifoto, también puede ser tu foto</em>"}</h3>
      <div class="cs-ops"><button class="cs-op ${yo.avatar_url === yo.emblema && yo.emblema ? "" : "on"}" data-foto-de="proveedor" aria-pressed="${!(yo.avatar_url === yo.emblema && yo.emblema)}" title="La de tu cuenta de Discord o Google"><span class="opt-av cs-av">${yo.avatar_url && yo.avatar_url !== yo.emblema ? `<img src="${esc(yo.avatar_url)}" alt="" referrerpolicy="no-referrer">` : cara}</span><small>La de tu cuenta</small></button>
      <button class="cs-op ${yo.avatar_url === yo.emblema && yo.emblema ? "on" : ""}" data-foto-de="minifoto" aria-pressed="${Boolean(yo.emblema && yo.avatar_url === yo.emblema)}" ${yo.emblema ? "" : "disabled"} title="Tu minifoto como foto de perfil"><span class="opt-av cs-av">${yo.emblema ? `<img src="${esc(yo.emblema)}" alt="">` : "？"}</span><small>Tu minifoto</small></button></div></div>`;
  caja.innerHTML = `<h2 class="p-tit"><span>Aspecto</span><i>装飾</i><small>${n} ✦ brillante${n === 1 ? "" : "s"}</small></h2>
    <details class="pv-mas cs-como"><summary>¿Cómo se consiguen?</summary><p class="priv-nota cs-nota">La primera carta brillante abre marcos y los personajes de su título, de minifoto o de foto de perfil; el título propio pide 5. No se gastan. <b>Cada carta despertada te da su banner.</b></p></details>
    <!-- 0.9.9 (Eric, 12-12): el nombre se cambia aquí, no pulsándolo en el perfil -->
    <div class="cs-fila cs-fila-nombre"><h3>Nombre<em>El que se ve en tu perfil y en Gente; tu @${esc(yo.alias)} no cambia</em></h3>
      <form class="cs-titulo cs-nombre"><input name="n" maxlength="24" value="${esc(operador())}" aria-label="Nombre" autocomplete="off" spellcheck="false" required><button class="btn">Guardar</button></form></div>
    ${filaBanner}
    ${fila("marco", marcos, (x) => `<span class="opt-av cs-av ${x.id ? `marco marco-${x.id}` : ""}">${cara}</span>`)}
    ${hayRecuerdos() ? `<div class="cs-fila ${n ? "" : "cerrada"}"><h3>Minifoto <small>${PIDE.emblema} ✦</small>${falta("emblema")}</h3>
      <div class="cs-ops"><button class="cs-op ${yo.emblema ? "" : "on"}" data-sin-emblema aria-pressed="${!yo.emblema}"><span class="opt-av cs-av">${cara}</span><small>Ninguna</small></button>
      <button class="cs-op ${yo.emblema ? "on" : ""}" data-emblema aria-pressed="${Boolean(yo.emblema)}" ${n ? "" : "disabled"} title="Un personaje de un título del que tienes la brillante"><span class="cs-foto">${emblema(yo) || "＋"}</span><small>${yo.emblema ? "Cambiar" : "Elegir"}</small></button></div></div>
    ${filaFoto}` : ""}
    <div class="cs-fila ${n >= PIDE.titulo ? "" : "cerrada"}"><h3>Título propio <small>${PIDE.titulo} ✦</small>${falta("titulo")}</h3>
      <form class="cs-titulo"><input name="t" maxlength="28" value="${esc(yo.titulo || "")}" placeholder="p. ej. Guardián del Shinkai" aria-label="Título propio" autocomplete="off" ${n >= PIDE.titulo ? "" : "disabled"}><button class="btn" ${n >= PIDE.titulo ? "" : "disabled"}>Poner</button></form></div>`;

  const pon = async (cambios) => {
    if (ocupado) return;
    ocupado = true;
    const q = { marco: yo.marco || null, fondo: yo.fondo === "banner" ? "banner" : null, titulo: yo.titulo || null, banner: yo.banner || null, ...cambios };
    try { ponLocal(await cosmeticos(q.marco, q.fondo, q.titulo, q.banner)); ocupado = false; return true; }
    catch (err) { aviso("No se pudo poner: " + legible(err)); }
    ocupado = false;
  };
  caja.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { if ((yo[b.dataset.k] || "") !== b.dataset.v) pon({ [b.dataset.k]: b.dataset.v || null }); }));
  caja.querySelectorAll("[data-pon-banner]").forEach((b) => b.addEventListener("click", () => pon({ fondo: "banner", banner: b.dataset.ponBanner })));
  caja.querySelector("[data-quita-banner]")?.addEventListener("click", () => pon({ fondo: null, banner: null }));
  caja.querySelector("[data-banner]")?.addEventListener("click", () => eligeBanner(yo.banner, (u) => pon({ fondo: "banner", banner: u })));
  // La minifoto. La base de datos nueva devuelve también la foto como queda;
  // la de antes de 2026-12-16 la borra si era la minifoto vieja y no lo dice:
  // aquí se hace lo mismo para no enseñar una foto que ya no está.
  const ponMinifoto = async (url, id) => {
    try {
      const r = await ponEmblema(url, id);
      ponLocal("avatar_url" in r ? r : { ...r, ...(emblemaFiable(yo.avatar_url) && yo.avatar_url !== r.emblema ? { avatar_url: null } : {}) });
      return true;
    } catch (err) { aviso("No se pudo poner: " + legible(err)); }
  };
  caja.querySelector("[data-sin-emblema]")?.addEventListener("click", () => { if (yo.emblema) ponMinifoto(null, null); });
  caja.querySelector("[data-emblema]")?.addEventListener("click", () => eligeFoto(yo.emblema, ponMinifoto));
  // La foto de perfil, aparte (2026-12-16)
  const ponFoto = async (url, id) => { try { ponLocal(await ponFotoPerfil(url, id)); return true; } catch (err) { aviso("No se pudo poner: " + legible(err)); } };
  caja.querySelector("[data-foto-pj]")?.addEventListener("click", () => eligeFoto(personaje, ponFoto, true));
  caja.querySelector("[data-foto-cuenta]")?.addEventListener("click", async (ev) => {
    if (deCuenta) return;
    ev.currentTarget.disabled = true;
    if (await ponFoto(null, null)) aviso("Vuelve la foto de tu cuenta.");
    else ev.currentTarget.disabled = false;
  });
  // Con un personaje de foto, la de la cuenta se pide a Discord o Google
  if (hayFoto() && !deCuenta) avatarProveedor().then((u) => {
    const c = caja.querySelector("[data-cara-cuenta]");
    if (c) c.innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((yo.nombre[0] || "?").toUpperCase())}</span>`;
  }).catch(() => {});
  // La minifoto como foto de perfil (0.9.2): la base de datos solo la deja si
  // es la misma dirección que la minifoto. Al quitarla, vuelve la de Discord o Google.
  caja.querySelectorAll("[data-foto-de]").forEach((b) => b.addEventListener("click", async () => {
    const minifoto = b.dataset.fotoDe === "minifoto", es = Boolean(yo.emblema) && yo.avatar_url === yo.emblema;
    if (minifoto === es || (minifoto && !yo.emblema)) return;
    b.disabled = true;
    try {
      await ponPerfil({ avatar_url: minifoto ? yo.emblema : await avatarProveedor() });
      aviso(minifoto ? "Tu minifoto es ahora tu foto de perfil." : "Vuelve la foto de tu cuenta.");
    } catch (err) { aviso("No se pudo cambiar: " + legible(err)); b.disabled = false; }
  }));
  caja.querySelector(".cs-nombre").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const inp = ev.target.n, t = inp.value.trim().replace(/\s+/g, " ").slice(0, 24);
    if (!t) { inp.value = operador(); return; }
    if (t === operador()) return aviso("Ese ya es tu nombre.");
    try { await ponOperador(t); aviso(`Nombre cambiado: «${t}».`); } catch (err) { inp.value = operador(); aviso("No se pudo cambiar: " + legible(err)); }
  });
  caja.querySelector(".cs-titulo:not(.cs-nombre)").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = ev.target.t.value.trim().replace(/\s+/g, " ").slice(0, 28);
    await pon({ titulo: t || null });
    aviso(t ? `Tu título: «${t}».` : "Sin título propio.");
  });
}

// ── Elegir el banner ─────────────────────────────────────────────────────
// Los de tus cartas despertadas (la tienes y la has terminado), con lo que
// mejor puntúas delante. El mismo banner en varias temporadas sale una vez.
function banners() {
  const tengo = new Set(coleccionPropia().cartas.map((c) => c.mediaId)), vistos = new Set();
  return [...propias()].filter((e) => (e.estado === "visto" || e.estado === "revisto") && tengo.has(e.mediaId)).sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1))
    .filter((e) => bannerFiable(e.media?.bannerImage) && !vistos.has(e.media.bannerImage) && vistos.add(e.media.bannerImage));
}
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
  const todos = banners();
  let q = "", tope = POR_TANDA;
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Banner del perfil</span><i>背景</i><small>${todos.length}</small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <label class="campo-busca"><span>⌕</span><input type="search" placeholder="Busca entre tus cartas despertadas…" autocomplete="off" aria-label="Buscar título"></label>
    <div class="cs-banners"></div></div>`;
  const lista = dlg.querySelector(".cs-banners");
  const pinta = () => {
    const l = todos.filter((e) => !q || norm(`${e.titulo} ${e.media.title?.romaji || ""} ${e.media.title?.english || ""}`).includes(norm(q)));
    lista.innerHTML = l.slice(0, tope).map((e) => `<button class="cs-banner ${e.media.bannerImage === actual ? "on" : ""}" data-u="${esc(e.media.bannerImage)}" aria-pressed="${e.media.bannerImage === actual}"><img src="${esc(e.media.bannerImage)}" alt="" loading="lazy" decoding="async"><b>${esc(e.titulo)}</b></button>`).join("")
      + (l.length > tope ? `<button class="enlace" data-mas>Ver más (${l.length - tope})</button>` : "")
      || `<p class="tenue">${todos.length ? "Ningún título con ese nombre." : "Aún no tienes ninguno: consigue en el Gacha la carta de algo que hayas terminado. El Recuerdo del día te da una."}</p>`;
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

// ── Elegir la minifoto ───────────────────────────────────────────────────
// Primero el título (de los que tienes la brillante) y luego el personaje
let dlgF = null;
function eligeFoto(actual, pon, deFoto = false) {
  if (!dlgF) {
    dlgF = document.createElement("dialog");
    dlgF.className = "importar";
    document.body.append(dlgF);
    dlgF.addEventListener("click", (ev) => { if (ev.target === dlgF) dlgF.close(); });
  }
  const l = coleccionPropia().cartas.filter((c) => c.brillante), nombre = deFoto ? "Foto de perfil" : "Minifoto";
  let turno = 0;
  dlgF.setAttribute("aria-label", `Elegir la ${nombre.toLowerCase()}`);
  dlgF.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>${nombre}</span><i>人物</i><small>${l.length}</small></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <label class="sel"><span>De tu brillante</span><select>${l.map((c) => `<option value="${c.mediaId}">${esc(tituloApi(c.media))}</option>`).join("")}</select></label>
    <div class="cs-caras" role="group" aria-label="Personajes"></div></div>`;
  const caras = dlgF.querySelector(".cs-caras"), sel = dlgF.querySelector("select");
  const carga = async () => {
    const id = +sel.value, mio = ++turno;
    caras.innerHTML = `<div class="cargando"><span></span>Buscando personajes…</div>`;
    let x;
    try { x = await detalle(id); } catch (err) { if (mio === turno) caras.innerHTML = `<p class="tenue">AniList no responde (${esc(legible(err))}).</p>`; return; }
    if (mio !== turno) return;
    const p = (x?.characters?.edges || []).map((e) => ({ n: e.node.name.full, u: emblemaFiable(e.node.image?.large) || emblemaFiable(e.node.image?.medium) })).filter((c) => c.u);
    caras.innerHTML = p.map((c) => `<button class="cs-cara ${c.u === actual ? "on" : ""}" data-u="${esc(c.u)}" aria-pressed="${c.u === actual}" title="${esc(c.n)}"><img src="${esc(c.u)}" alt="" loading="lazy"><small>${esc(c.n)}</small></button>`).join("") || `<p class="tenue">AniList no tiene personajes con foto de este título.</p>`;
  };
  sel.addEventListener("change", carga);
  dlgF.querySelector("[data-cierra]").addEventListener("click", () => dlgF.close());
  caras.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-u]");
    if (!b) return;
    caras.querySelectorAll("button").forEach((y) => (y.disabled = true));
    if (await pon(b.dataset.u, +sel.value)) { dlgF.close(); aviso(`${nombre}: ${b.title}.`); }
    else caras.querySelectorAll("button").forEach((y) => (y.disabled = false));
  });
  dlgF.showModal();
  carga();
}
