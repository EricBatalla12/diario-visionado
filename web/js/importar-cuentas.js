// Importar tu lista de AniList (con el nombre de usuario) o de MyAnimeList
// (con el XML que da su página de exportar: no tiene API pública sin clave ni
// CORS). Aquí los títulos se casan por su identificador, no por el nombre, así
// que no hace falta revisar uno a uno: se elige por estados y se quita lo que
// sobre. Se deshace de una vez.
import { esc, aviso, ESTADOS, FORMATOS, tituloApi, tipoDe, fmtNota, queFallo } from "./ui.js";
import { anadeLote, porMedia, propias, deshaz, operacion } from "./almacen.js";
import { gql, ficha, CAMPOS } from "./anilist.js";
import { estilos } from "./estilos.js";

await estilos();

const TOPE = 5000;          // registros por operador (esquema.sql)
const FILAS = 60;           // filas que se enseñan de cada estado
const ORDEN = ["viendo", "pausa", "visto", "revisto", "pendiente", "abandonado"];

// ── AniList ──────────────────────────────────────────────────────────────
// En pausa no existe en KIROKU: va a Viendo (sigue a medias)
const DE_ANILIST = { CURRENT: "viendo", PLANNING: "pendiente", COMPLETED: "visto", DROPPED: "abandonado", PAUSED: "pausa", REPEATING: "revisto" };

const fecha = (d) => d?.year >= 1900 && d.year <= 2200 ? { anio: d.year, mes: d.month >= 1 && d.month <= 12 ? d.month : null } : { anio: null, mes: null };
const cuando = (estado, ini, fin) => estado === "pendiente" ? { anio: null, mes: null } : estado === "visto" || estado === "revisto" || estado === "abandonado" ? fecha(fin) : fecha(ini);

export function deAnilist(x) {
  const m = ficha(x.media), estado = x.status === "COMPLETED" && x.repeat > 0 ? "revisto" : DE_ANILIST[x.status] || "pendiente";
  const total = (m.type === "MANGA" ? m.chapters : m.episodes) || 0;
  return { media: m, estado, nota: x.score > 0 && estado !== "pendiente" ? Math.min(10, Math.round(x.score * 10) / 10) : null,
    progreso: estado === "pendiente" ? 0 : Math.max(x.progress || 0, estado === "visto" || estado === "revisto" ? total : 0), ...cuando(estado, x.startedAt, x.completedAt) };
}

const LISTA = `query($u: String, $t: MediaType, $c: Int) { MediaListCollection(userName: $u, type: $t, chunk: $c, perChunk: 500) { hasNextChunk
  lists { entries { status score(format: POINT_10_DECIMAL) progress repeat startedAt { year month } completedAt { year month } media { isAdult ${CAMPOS} } } } } }`;

export async function leeAnilist(usuario, { signal, alAvanzar } = {}) {
  const out = new Map();
  for (const t of ["ANIME", "MANGA"]) {
    for (let c = 1; c <= 12; c++) {
      let d;
      try { d = await gql(LISTA, { u: usuario, t, c }, { signal, plazo: 0 }); }
      catch (err) {
        if (/not found/i.test(err.message)) throw new Error(`AniList no tiene ningún usuario «${usuario}».`);
        if (/private/i.test(err.message)) throw new Error("Ese perfil de AniList es privado: ponlo público mientras importas.");
        throw err;
      }
      const l = d.MediaListCollection;
      // Las listas personalizadas repiten títulos: cada uno, una vez
      for (const x of (l?.lists || []).flatMap((y) => y.entries)) if (x.media && !x.media.isAdult && !out.has(x.media.id)) { delete x.media.isAdult; out.set(x.media.id, deAnilist(x)); }
      alAvanzar?.(out.size, t === "ANIME" ? "anime" : "manga");
      if (!l?.hasNextChunk) break;
    }
  }
  return [...out.values()];
}

// ── MyAnimeList ──────────────────────────────────────────────────────────
const DE_MAL = { watching: "viendo", reading: "viendo", completed: "visto", "on-hold": "pausa", dropped: "abandonado", "plan to watch": "pendiente", "plan to read": "pendiente",
  // También lo da en números
  1: "viendo", 2: "visto", 3: "pausa", 4: "abandonado", 6: "pendiente" };
const fechaMal = (t) => { const m = /^(\d{4})-(\d{2})/.exec(t || ""); return m ? { year: +m[1], month: +m[2] } : null; };

export function leeXmlMal(texto) {
  const doc = new DOMParser().parseFromString(texto, "application/xml");
  if (doc.querySelector("parsererror") || !doc.querySelector("myanimelist")) throw new Error("Ese archivo no es una exportación de MyAnimeList.");
  const out = [];
  for (const n of doc.querySelectorAll("myanimelist > anime, myanimelist > manga")) {
    const v = (...ks) => { for (const k of ks) { const x = n.querySelector(k)?.textContent.trim(); if (x) return x; } return ""; };
    const manga = n.tagName === "manga", id = +v("series_animedb_id", "manga_mangadb_id", "series_mangadb_id");
    if (!id) continue;
    let estado = DE_MAL[v("my_status").toLowerCase()] || "pendiente";
    if (estado === "visto" && +v("my_times_watched", "my_times_read") > 0) estado = "revisto";
    const nota = +v("my_score");
    out.push({ idMal: id, tipo: manga ? "MANGA" : "ANIME", titulo: v("series_title", "manga_title"), estado, nota: nota > 0 && estado !== "pendiente" ? Math.min(10, nota) : null,
      progreso: estado === "pendiente" ? 0 : +v("my_watched_episodes", "my_read_chapters") || 0, ...cuando(estado, fechaMal(v("my_start_date")), fechaMal(v("my_finish_date"))) });
  }
  if (!out.length) throw new Error("La exportación no tiene ningún título.");
  return out;
}

// El XML viene comprimido (.xml.gz) tal como lo da MyAnimeList
export async function textoDe(f) {
  const b = new Uint8Array(await f.slice(0, 2).arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return f.text();
  if (typeof DecompressionStream === "undefined") throw new Error("Este navegador no abre .gz: descomprímelo y sube el .xml.");
  return new Response(f.stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

// idMal → ficha de AniList, de 50 en 50
export async function casaMal(lista, { signal, alAvanzar } = {}) {
  const out = [], sin = [];
  let hechos = 0;
  for (const tipo of ["ANIME", "MANGA"]) {
    const l = lista.filter((x) => x.tipo === tipo);
    for (let i = 0; i < l.length; i += 50) {
      const lote = l.slice(i, i + 50);
      const d = await gql(`query($ids: [Int], $t: MediaType) { Page(perPage: 50) { media(idMal_in: $ids, type: $t) { isAdult ${CAMPOS} } } }`, { ids: lote.map((x) => x.idMal), t: tipo }, { signal, plazo: 0 });
      const por = new Map(d.Page.media.map((m) => [m.idMal, m]));
      for (const x of lote) {
        const m = por.get(x.idMal);
        if (!m) { sin.push(x); continue; }
        if (m.isAdult) continue;
        const { isAdult, ...resto } = m, media = ficha(resto), total = (tipo === "MANGA" ? media.chapters : media.episodes) || 0;
        out.push({ media, estado: x.estado, nota: x.nota, progreso: Math.max(x.progreso, x.estado === "visto" || x.estado === "revisto" ? total : 0), anio: x.anio, mes: x.mes });
      }
      alAvanzar?.(hechos += lote.length, lista.length);
    }
  }
  // Dos fichas de MAL pueden ser la misma en AniList
  const vistos = new Set();
  return { lista: out.filter((x) => !vistos.has(x.media.id) && vistos.add(x.media.id)), sin };
}

// ── Qué se añade y qué se completa ───────────────────────────────────────
// Lo que ya tienes no se toca, salvo que pidas rellenar lo que tengas vacío
// (nota y fecha) con lo importado
export function prepara(lista, { fuera = new Set(), rellena = false } = {}) {
  const altas = [], cambios = {};
  for (const x of lista) {
    const ya = porMedia(x.media.id);
    if (ya) {
      if (!rellena) continue;
      const c = {};
      if (ya.nota == null && x.nota != null && ya.estado !== "pendiente") c.nota = x.nota;
      if (!ya.anio && x.anio && ya.estado !== "pendiente") Object.assign(c, { anio: x.anio, mes: x.mes });
      if (Object.keys(c).length) cambios[ya.uid] = c;
      continue;
    }
    if (fuera.has(x.media.id)) continue;
    altas.push({ mediaId: x.media.id, media: x.media, titulo: tituloApi(x.media), tipo: tipoDe(x.media), estado: x.estado, nota: x.nota, progreso: Math.min(100000, x.progreso), anio: x.anio, mes: x.mes });
  }
  return { altas, cambios };
}

// ── Diálogo ──────────────────────────────────────────────────────────────
let dlg = null, corte = null, pestana = "anilist";
export function abre() {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    dlg.setAttribute("aria-label", "Importar de AniList o MyAnimeList");
    document.body.append(dlg);
    dlg.addEventListener("close", () => corte?.abort());
  }
  paso1();
  if (!dlg.open) dlg.showModal();
}
const marco = (cuerpo) => `<div class="imp-caja panel">
  <header class="imp-cab"><h2 class="p-tit"><span>Importar tu lista</span><i>移行</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
  <div class="imp-paso">${cuerpo}</div></div>`;
const $ = (s) => dlg.querySelector(s);
const cierra = () => dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));

function paso1(error = "") {
  corte?.abort();
  dlg.innerHTML = marco(`
    <div class="chips" role="tablist">
      <button class="chip ${pestana === "anilist" ? "on" : ""}" role="tab" aria-selected="${pestana === "anilist"}" data-pest="anilist">AniList</button>
      <button class="chip ${pestana === "mal" ? "on" : ""}" role="tab" aria-selected="${pestana === "mal"}" data-pest="mal">MyAnimeList</button>
    </div>
    ${pestana === "anilist" ? `<p class="imp-intro">Tu nombre de usuario de <b>AniList</b>. Tu lista tiene que ser pública; no hace falta contraseña ni dar permisos.</p>
      <form class="ic-form"><label class="campo"><span>Usuario de AniList</span><input name="u" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><button class="btn primario" type="submit">Leer la lista</button></form>`
      : `<p class="imp-intro">MyAnimeList no deja leer las listas desde otra web, pero sí te las da: entra en <a href="https://myanimelist.net/panel.php?go=export" target="_blank" rel="noopener">su página de exportar</a>, descarga el <b>.xml.gz</b> de anime o de manga y súbelo aquí tal cual.</p>
      <label class="btn primario imp-subir">↑ Subir .xml.gz o .xml<input type="file" accept=".gz,.xml,application/gzip,text/xml,application/xml" hidden></label>`}
    ${error ? `<p class="ac-error">▲ ${esc(error)}</p>` : ""}
    <p class="tenue ic-nota">Se importa el estado, la nota, los episodios y la fecha en que lo terminaste. Las notas privadas no. Lo que esté en pausa entra en Viendo.</p>`);
  cierra();
  dlg.querySelectorAll("[data-pest]").forEach((b) => b.addEventListener("click", () => { pestana = b.dataset.pest; paso1(); }));
  $(".ic-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const u = ev.target.u.value.trim().replace(/^.*anilist\.co\/user\//i, "").replace(/\/.*$/, "");
    if (u) lee((o) => leeAnilist(u, { ...o, alAvanzar: (n, t) => o.di(`${n} títulos… (${t})`) }).then((lista) => ({ lista, sin: [] })));
  });
  $(".imp-subir input")?.addEventListener("change", (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    lee(async (o) => {
      if (f.size > 20e6) throw new Error("El archivo es demasiado grande.");
      const l = leeXmlMal(await textoDe(f));
      return casaMal(l, { ...o, alAvanzar: (n, de) => o.di(`${n} de ${de} títulos…`, n / de) });
    });
  });
  ($(".ic-form input") || $(".imp-subir"))?.focus();
}

async function lee(fn) {
  corte = new AbortController();
  const mio = corte;
  dlg.innerHTML = marco(`<p class="imp-intro" data-di aria-live="polite">Leyendo la lista…</p><div class="imp-barra"><span></span></div><div class="fi-acc"><button class="btn" data-cierra>Cancelar</button></div>`);
  cierra();
  try {
    const r = await fn({ signal: mio.signal, di: (t, k) => { if (mio.signal.aborted) return; $("[data-di]").textContent = t; if (k) $(".imp-barra span").style.width = k * 100 + "%"; } });
    if (mio.signal.aborted) return;
    if (!r.lista.length) return paso1(r.sin.length ? "AniList no tiene ninguno de esos títulos." : "Esa lista está vacía (o es privada).");
    revisa(r);
  } catch (err) { if (err.name !== "AbortError" && !mio.signal.aborted) paso1(queFallo(err)); }
}

function revisa({ lista, sin }) {
  const fuera = new Set();
  const nuevos = lista.filter((x) => !porMedia(x.media.id)), repes = lista.length - nuevos.length;
  const por = Object.fromEntries(ORDEN.map((k) => [k, nuevos.filter((x) => x.estado === k).sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1))]));
  const completables = Object.keys(prepara(lista, { rellena: true }).cambios).length;
  dlg.innerHTML = marco(`
    <p class="imp-intro"><b>${lista.length}</b> títulos en la lista: <b>${nuevos.length}</b> no los tienes${repes ? ` y ${repes} ya están en tu archivo (no se tocan)` : ""}.${sin.length ? ` ${sin.length} no están en AniList y se quedan fuera.` : ""}</p>
    <div class="ic-estados">${ORDEN.filter((k) => por[k].length).map((k) => `<label style="--c:${ESTADOS[k].color}"><input type="checkbox" data-estado="${k}" checked><i>${ESTADOS[k].jp}</i><b>${ESTADOS[k].nombre}</b><em>${por[k].length}</em></label>`).join("")}</div>
    ${completables ? `<label class="ic-rellena"><input type="checkbox" data-rellena> Poner también la nota y la fecha a ${completables} que ya tienes sin ellas</label>` : ""}
    <div class="ic-listas">${ORDEN.filter((k) => por[k].length).map((k) => `<details data-det="${k}"><summary style="--c:${ESTADOS[k].color}">${ESTADOS[k].nombre} <small>${por[k].length}</small></summary><ol class="imp-lista"></ol></details>`).join("")}</div>
    <div class="fi-acc"><button class="btn primario" data-importa></button><button class="btn" data-cierra>Cancelar</button></div>`);
  cierra();
  const apagados = new Set();
  const listo = () => lista.filter((x) => !apagados.has(x.estado) || porMedia(x.media.id));
  const plan = () => prepara(listo(), { fuera, rellena: Boolean($("[data-rellena]")?.checked) });
  const boton = $("[data-importa]");
  const pinta = () => {
    const { altas, cambios } = plan(), n = altas.length, c = Object.keys(cambios).length, sobra = propias().length + n - TOPE;
    boton.disabled = (!n && !c) || sobra > 0;
    boton.textContent = sobra > 0 ? `Te pasarías por ${sobra} del límite de ${TOPE}` : n ? `Importar ${n === 1 ? "1 título" : n + " títulos"}${c ? ` · completar ${c}` : ""}` : c ? `Completar ${c}` : "Nada que importar";
  };
  dlg.querySelectorAll("[data-estado]").forEach((i) => i.addEventListener("change", () => { i.checked ? apagados.delete(i.dataset.estado) : apagados.add(i.dataset.estado); pinta(); }));
  $("[data-rellena]")?.addEventListener("change", pinta);
  // Cada lista se pinta al abrirla, y por trozos
  dlg.querySelectorAll("[data-det]").forEach((d) => d.addEventListener("toggle", () => {
    const ol = d.querySelector("ol");
    if (!d.open || ol.children.length) return;
    const l = por[d.dataset.det];
    const trozo = (desde) => {
      ol.insertAdjacentHTML("beforeend", l.slice(desde, desde + FILAS).map(fila).join("") + (l.length > desde + FILAS ? `<li><button class="enlace" data-mas="${desde + FILAS}">Ver más (${l.length - desde - FILAS})</button></li>` : ""));
    };
    trozo(0);
    ol.addEventListener("click", (ev) => { const b = ev.target.closest("[data-mas]"); if (b) { const n = +b.dataset.mas; b.closest("li").remove(); trozo(n); } });
    ol.addEventListener("change", (ev) => {
      const id = +ev.target.dataset.id;
      ev.target.checked ? fuera.delete(id) : fuera.add(id);
      ev.target.closest("li").classList.toggle("fuera", !ev.target.checked);
      pinta();
    });
  }));
  boton.addEventListener("click", () => {
    const { altas, cambios } = plan();
    anadeLote(altas, cambios);
    const op = operacion(), c = Object.keys(cambios).length;
    dlg.close();
    aviso(`${altas.length ? `Importados ${altas.length} ${altas.length === 1 ? "título" : "títulos"}` : ""}${altas.length && c ? " y " : ""}${c ? `${altas.length ? "c" : "C"}ompletados ${c}` : ""}.`, { accion: "Deshacer", alPulsar: () => { if (deshaz(op)) aviso("Importación deshecha."); } });
    location.hash = "#/archivo";
  });
  pinta();
}

function fila(x) {
  const m = x.media;
  return `<li class="imp-fila ic-fila"><input type="checkbox" checked data-id="${m.id}" aria-label="Importar «${esc(tituloApi(m))}»">
    <span class="imp-img">${m.coverImage?.large ? `<img src="${esc(m.coverImage.large)}" alt="" loading="lazy">` : "<span>?</span>"}</span>
    <div class="imp-d"><b>${esc(tituloApi(m))}</b><span class="imp-meta">${esc([FORMATOS[m.format] || m.format, m.seasonYear, x.progreso ? `${x.progreso} ${m.type === "MANGA" ? "cap" : "ep"}` : null, x.nota != null ? `nota ${fmtNota(x.nota)}` : null, x.anio ? `${x.mes ? x.mes + "/" : ""}${x.anio}` : null].filter(Boolean).join(" · "))}</span></div></li>`;
}
