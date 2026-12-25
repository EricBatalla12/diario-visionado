// Paleta de búsqueda (tecla / o Ctrl+K): busca a la vez en tu archivo y en
// AniList. Intro abre la ficha previa; los botones de cada resultado lo añaden
// directamente. En modo "revincula" sirve para cambiar el título de AniList al
// que apunta una entrada, y en modo "lista" para meter títulos en una lista.
import { $, esc, FORMATOS, tituloApi, ESTADOS, aviso, TIPOS, infoTipo, tipoDe, queFallo } from "./ui.js";
import { propias, porMedia, anade, actualiza, entrada } from "./almacen.js";
import { buscar } from "./anilist.js";
import * as ficha from "./ficha.js";

const dlg = () => $("#paleta");
let modo = {};
let tipo = "ANIME";
let resultados = [];   // [{ clase: 'local'|'api'|'manual', ... }]
let activo = 0;
let ctrl = null, temporizador = null;
let buscando = false;  // AniList aún no ha contestado a lo último que has escrito

const enLista = (id) => modo.lista.tiene(id) ? "✓ en la lista" : "＋ a la lista";

const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Orden (0.9.3, B8): primero los que mejor coinciden con lo escrito (igual, empieza
// por, tiene todas las palabras) y, entre los que coinciden igual de bien, por
// nota de AniList. Así «one piece» da One Piece antes que sus pelis, y entre
// las pelis, la mejor primero.
export function coincide(q, titulos) {
  const t = norm(q).trim(), ps = t.split(/\s+/).filter(Boolean);
  let mejor = 0;
  for (const x of titulos.filter(Boolean).map(norm)) {
    const v = x === t ? 4 : x.startsWith(t) ? 3 : x.split(/[^a-z0-9]+/).some((w) => w.startsWith(t)) ? 2 : ps.every((p) => x.includes(p)) ? 1 : 0;
    if (v > mejor) mejor = v;
  }
  return mejor;
}
const titulosDe = (m) => [m?.title?.english, m?.title?.romaji, m?.title?.native];
export const ordena = (q, l, de = (x) => x) => l.map((x, i) => ({ x, i, c: coincide(q, titulosDe(de(x))), n: de(x)?.averageScore || 0 }))
  .sort((a, b) => b.c - a.c || b.n - a.n || a.i - b.i).map((y) => y.x);
const MIN_LETRAS = 2, ESPERA = 500;

export function abre(opciones = {}) {
  modo = opciones;
  const d = dlg();
  d.innerHTML = `
    <div class="pa-caja">
      <div class="pa-cab">
        <span class="pa-prompt">${modo.revincula ? "VINCULAR&gt;" : modo.lista ? "A LA LISTA&gt;" : "BUSCAR&gt;"}</span>
        <input id="pa-q" type="text" autocomplete="off" spellcheck="false" placeholder="${modo.revincula ? "Busca el título correcto en AniList…" : "Título de anime o manga…"}" value="${esc(modo.texto || "")}">
        <button class="pa-tipo" id="pa-tipo" title="Tab cambia entre anime y manga">${tipo === "ANIME" ? "Anime" : "Manga"}</button>
      </div>
      <div class="pa-res" id="pa-res" role="listbox"></div>
      <div class="pa-pie"><span><kbd>↑</kbd><kbd>↓</kbd> moverse</span><span><kbd>↵</kbd> ${modo.revincula ? "vincular" : modo.lista ? "meter o quitar" : "abrir ficha"}</span><span><kbd>Tab</kbd> anime/manga</span><span><kbd>Esc</kbd> cerrar</span><span class="pa-fuente">datos: AniList</span></div>
    </div>`;
  if (!d.open) d.showModal();
  const q = d.querySelector("#pa-q");
  q.focus(); q.select();
  q.addEventListener("input", () => programa(q.value));
  q.addEventListener("keydown", teclas);
  d.querySelector("#pa-tipo").addEventListener("click", () => { cambiaTipo(); q.focus(); });
  d.onclick = (ev) => { if (ev.target === d) d.close(); };
  d.onclose = () => { clearTimeout(temporizador); ctrl?.abort(); };
  programa(q.value, 0);
}

function cambiaTipo() {
  tipo = tipo === "ANIME" ? "MANGA" : "ANIME";
  dlg().querySelector("#pa-tipo").textContent = tipo === "ANIME" ? "Anime" : "Manga";
  programa(dlg().querySelector("#pa-q").value, 0);
}

function programa(texto, ms = ESPERA) {
  clearTimeout(temporizador);
  ctrl?.abort();   // la respuesta de lo que escribías antes ya no vale
  const t = texto.trim();
  buscando = Boolean(t);
  // 22-12: «@alias» lleva a su perfil (sin ir a Gente a buscarlo)
  const al = !modo.revincula && !modo.lista && /^@[a-z0-9_]{1,30}$/i.exec(t);
  if (al) { resultados = [{ clase: "persona", alias: t.slice(1).toLowerCase() }]; activo = 0; buscando = false; pinta(""); return; }
  // Lo local sale al instante; AniList espera a que dejes de teclear
  const locales = !t || modo.revincula ? [] : ordena(t, propias().filter((e) => norm(e.titulo + " " + (e.media?.title.romaji || "") + " " + (e.media?.title.english || "")).includes(norm(t))),
    (e) => ({ ...e.media, title: { ...(e.media?.title || {}), native: e.titulo } }))
    .slice(0, 5).map((e) => ({ clase: "local", e }));
  resultados = [...locales];
  // 22-12: vacío, las últimas fichas que abriste
  if (!t && !modo.revincula) resultados = ficha.recientes().map((uid) => propias().find((e) => e.uid === uid)).filter(Boolean).map((e) => ({ clase: "local", e }));
  if (t && !modo.revincula && !modo.lista) resultados.push({ clase: "manual", texto: t });
  activo = 0;
  // A AniList, con 2 letras o más: con una sale casi cualquier cosa
  const corto = t.length < MIN_LETRAS;
  buscando = Boolean(t) && !corto;
  pinta(!t ? "vacio" : corto ? "corto" : "cargando");
  if (!t || corto) return;
  temporizador = setTimeout(async () => {
    const mio = ctrl = new AbortController();
    try {
      const api = await buscar(t, tipo, { signal: mio.signal });
      if (mio.signal.aborted) return;
      buscando = false;
      const manual = resultados.find((r) => r.clase === "manual");
      resultados = [...locales, ...ordena(t, api).map((m) => ({ clase: "api", m })), ...(manual ? [manual] : [])];
      pinta(api.length ? "" : "nada");
    } catch (err) {
      if (err.name === "AbortError" || mio.signal.aborted) return;
      buscando = false;
      pinta("error", queFallo(err));
    }
  }, ms);
}

function pinta(estado, msg) {
  const caja = dlg().querySelector("#pa-res");
  if (!caja) return;
  const loc = resultados.filter((r) => r.clase === "local");
  const api = resultados.filter((r) => r.clase === "api");
  const man = resultados.filter((r) => r.clase === "manual");
  let i = 0;
  const fila = (r) => {
    const idx = i++;
    if (r.clase === "local") {
      const e = r.e, es = ESTADOS[e.estado];
      return `<div class="pa-f ${idx === activo ? "on" : ""}" data-i="${idx}" role="option">
        <div class="pa-img">${e.media?.coverImage ? `<img src="${esc(e.media.coverImage.large)}" alt="">` : `<span>${esc(infoTipo(e.tipo).jp)}</span>`}</div>
        <div class="pa-t"><b>${esc(e.titulo)}</b><small style="color:${es.color}">${es.jp} ${es.nombre}${e.nota != null ? " · " + e.nota : ""}</small></div>
        <span class="pa-k">${modo.lista ? enLista(e.mediaId) : "abrir"}</span></div>`;
    }
    if (r.clase === "manual") return `<div class="pa-f pa-manual ${idx === activo ? "on" : ""}" data-i="${idx}" role="option">
        <div class="pa-img"><span>＋</span></div>
        <div class="pa-t"><b>Añadir «${esc(r.texto)}» sin AniList</b><small>Para lo que AniList no tiene</small></div>
        <div class="pa-btns">${["anime", "manga"].map((k) => `<button data-manual="${k}" data-i="${idx}">${TIPOS[k].nombre}</button>`).join("")}</div></div>`;
    if (r.clase === "persona") return `<div class="pa-f ${idx === activo ? "on" : ""}" data-i="${idx}" role="option">
        <div class="pa-img"><span>@</span></div>
        <div class="pa-t"><b>@${esc(r.alias)}</b><small>Ver su perfil</small></div><span class="pa-k">abrir</span></div>`;
    const m = r.m, ya = porMedia(m.id);
    return `<div class="pa-f ${idx === activo ? "on" : ""} ${ya ? "ya" : ""}" data-i="${idx}" role="option">
      <div class="pa-img">${m.coverImage ? `<img src="${esc(m.coverImage.large)}" alt="">` : ""}</div>
      <div class="pa-t"><b>${esc(tituloApi(m))}</b><small>${esc([m.title.romaji !== tituloApi(m) ? m.title.romaji : null, FORMATOS[m.format] || m.format, m.seasonYear, m.episodes ? m.episodes + " ep" : m.chapters ? m.chapters + " cap" : null, m.studio].filter(Boolean).join(" · "))}</small></div>
      ${m.averageScore ? `<span class="pa-nota">${(m.averageScore / 10).toFixed(1).replace(".", ",")}</span>` : ""}
      ${modo.revincula ? `<span class="pa-k">vincular</span>` : modo.lista ? `<span class="pa-k">${enLista(m.id)}</span>` : ya ? `<span class="pa-k ya">✓ en archivo</span>` :
        `<div class="pa-btns">${["pendiente", "viendo", "visto"].map((k) => `<button data-anade="${k}" data-i="${idx}" style="--c:${ESTADOS[k].color}">${ESTADOS[k].nombre}</button>`).join("")}<button class="pa-atemp" data-anade="visto" data-sinfecha data-i="${idx}" style="--c:${ESTADOS.visto.color}" title="Visto atemporal: sin fecha" aria-label="Visto atemporal">∞</button></div>`}
    </div>`;
  };
  let html = "";
  if (loc.length) html += `<h4>${estado === "vacio" ? "Abiertas hace poco" : "En tu archivo"}</h4>` + loc.map(fila).join("");
  if (api.length) html += `<h4>AniList</h4>` + api.map(fila).join("");
  if (estado === "cargando") html += `<div class="cargando"><span></span>Consultando AniList…</div>`;
  if (estado === "corto") html += `<p class="pa-nada">Escribe una letra más para buscar.</p>`;
  if (estado === "nada") html += `<p class="pa-nada">AniList no encuentra nada con ese nombre${tipo === "ANIME" ? " (prueba en manga con Tab)" : ""}.</p>`;
  if (estado === "error") html += `<p class="pa-nada">AniList no responde: ${esc(msg)}</p>`;
  if (estado === "vacio" && !loc.length) html += `<div class="pa-ayuda"><div class="pa-ayuda-jp">検索</div><p>Escribe el nombre de un anime o manga.</p></div>`;
  if (man.length) html += man.map(fila).join("");
  const per = resultados.filter((r) => r.clase === "persona");
  if (per.length) html += per.map(fila).join("");
  caja.innerHTML = html;

  caja.querySelectorAll(".pa-f").forEach((f) => {
    f.addEventListener("click", (ev) => {
      if (ev.target.closest("button")) return;
      activo = +f.dataset.i; elige();
    });
    f.addEventListener("mousemove", () => { if (activo !== +f.dataset.i) { activo = +f.dataset.i; marcaActivo(); } });
  });
  caja.querySelectorAll("[data-anade]").forEach((b) => b.addEventListener("click", () => anadeApi(resultados[+b.dataset.i].m, b.dataset.anade, b.hasAttribute("data-sinfecha"))));
  caja.querySelectorAll("[data-manual]").forEach((b) => b.addEventListener("click", () => anadeManual(resultados[+b.dataset.i].texto, b.dataset.manual)));
}

function marcaActivo() {
  dlg().querySelectorAll(".pa-f").forEach((f) => f.classList.toggle("on", +f.dataset.i === activo));
  dlg().querySelector(".pa-f.on")?.scrollIntoView({ block: "nearest" });
}

function teclas(ev) {
  if (ev.key === "ArrowDown") { ev.preventDefault(); activo = Math.min(resultados.length - 1, activo + 1); marcaActivo(); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); activo = Math.max(0, activo - 1); marcaActivo(); }
  else if (ev.key === "Enter") { ev.preventDefault(); elige(); }
  else if (ev.key === "Tab") { ev.preventDefault(); cambiaTipo(); }
}

function elige() {
  const r = resultados[activo];
  if (!r) return;
  // A una lista: se queda abierta para seguir metiendo
  if (modo.lista) {
    const m = r.clase === "local" ? r.e.media : r.m;
    if (!m?.id) return aviso("Ese título no está vinculado con AniList.");
    modo.lista.pon(m).then(() => { if (dlg().open) pinta(""); }).catch((err) => aviso(queFallo(err)));
    return;
  }
  if (r.clase === "local") { dlg().close(); ficha.abre(r.e.uid); return; }
  if (r.clase === "persona") { dlg().close(); location.hash = `#/@${r.alias}`; return; }
  // Intro antes de que llegue AniList: «añadir sin AniList» es lo único que
  // hay aún, y no es lo que se quiere. Se espera al resultado.
  if (r.clase === "manual" && (buscando || r.texto.length < MIN_LETRAS)) return;
  if (r.clase === "manual") { anadeManual(r.texto, tipo === "MANGA" ? "manga" : "anime"); return; }
  if (modo.revincula) {
    const e = entrada(modo.revincula);
    actualiza(modo.revincula, { mediaId: r.m.id, media: r.m, tipo: tipoDe(r.m) });
    aviso(`Vinculado con «${tituloApi(r.m)}».`);
    dlg().close(); ficha.abre(modo.revincula);
    return;
  }
  const ya = porMedia(r.m.id);
  dlg().close();
  ya ? ficha.abre(ya.uid) : ficha.abre(null, r.m);
}

function anadeApi(m, estado, sinFecha = false) {
  const ya = porMedia(m.id);
  if (ya) { dlg().close(); ficha.abre(ya.uid); return; }
  const e = anade({ mediaId: m.id, media: m, titulo: tituloApi(m), estado,
    tipo: tipoDe(m),
    progreso: estado === "visto" ? ((m.type === "MANGA" ? m.chapters : m.episodes) || 0) : 0, ...(sinFecha ? { anio: null, mes: null } : {}) });
  aviso(`«${e.titulo}» → ${ESTADOS[estado].nombre}${sinFecha ? ", atemporal" : ""}.`);
  dlg().close();
  estado === "visto" ? ficha.abreEnNota(e.uid) : ficha.abre(e.uid);
}

function anadeManual(texto, tipoE) {
  const e = anade({ titulo: texto, tipo: tipoE, estado: "pendiente" });
  aviso(`«${texto}» añadido sin AniList.`);
  dlg().close();
  ficha.abre(e.uid);
}
