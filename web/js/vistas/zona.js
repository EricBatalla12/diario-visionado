// ZONA +18 艶 (0.9.8) — la vista (#/zona la tuya, #/zona/@alias la de otro).
// Los datos y las reglas, en ../zona.js.
//
// Lo pidió Eric el 12-12 («quiero hacer ya la zona para adultos») y vio la
// maqueta antes (docs/ideas/maqueta-alcoba/): el mismo KIROKU pero vino y rosa,
// con cursiva, el logo con un corazón y sin las rayitas. Se entra por el menú ⋮
// (no hay pestaña: no se ve aunque alguien mire tu pantalla). Mientras estás
// dentro, la cabecera, las pestañas y el pie de KIROKU se esconden
// (<html data-zona>, lo pone app.js) y los atajos de teclado no hacen nada.
//
// Lleva su propio archivo, Viendo y estadísticas, con notas y comentarios (los
// ven también los elegidos) y se puede exportar. Sin Gacha, ranking, logros ni
// XP. Las portadas van con velo (desenfocadas) hasta pulsarlas; el velo se
// puede quitar (ajuste de cada uno). La primera vez se confirma la edad (una
// vez por cuenta).
import { esc, aviso, ESTADOS, MESES, genero, tituloApi, tipoDe, fmtNota, formato } from "../ui.js";
import * as Z from "../zona.js";
import * as A from "../almacen.js";
import { perfilPorAlias } from "../nube.js";
import { buscarZona } from "../anilist.js";

// Su hoja y su letra (Cormorant Garamond, solo aquí), antes de pintar nada
let hoja = null;
const estilos = () => hoja ||= new Promise((ok) => {
  const f = document.createElement("link");
  f.rel = "stylesheet";
  f.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&display=swap";
  document.head.append(f);
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = "/css/zona.css";
  l.onload = l.onerror = () => ok();
  document.head.append(l);
});
await estilos();

const COR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.2 0 3.8 1.3 5.3 3.2 1.5-1.9 3.1-3.2 5.3-3.2 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>`;
const PESTANAS = { archivo: "Archivo", viendo: "Viendo", estadisticas: "Estadísticas" };
const ORDEN_ESTADOS = ["visto", "viendo", "pausa", "pendiente", "revisto", "abandonado"];

// Estado de la vista. `sujeto` es el perfil cuya zona se ve (tú u otro).
let yo = null, sujeto = null, lista = [], ajus = null, permis = { doy: [], tengo: [] };
let pestana = "archivo", filtro = "todo", tipoBusca = "ANIME", abiertos = new Set(), cargando = null, raizActual = null;

const propio = () => sujeto && yo && sujeto.id === yo.id;
const total = (e) => (e.tipo === "manga" ? e.media?.chapters : e.media?.episodes) || null;
const unidad = (e) => (e.tipo === "manga" ? "cap" : "ep");
const portada = (e) => e.media?.coverImage?.large || e.media?.coverImage?.extraLarge || null;
const avatar = (p) => `<span class="zn-av">${esc((p?.nombre?.[0] || p?.alias?.[0] || "?").toUpperCase())}</span>`;

export async function pinta(raiz, { param } = {}) {
  raizActual = raiz;
  yo = A.yoMismo();
  const alias = (param || "").replace(/^@/, "").toLowerCase() || yo?.alias;
  // Un repintado de KIROKU (algo cambió en el archivo normal) no toca la zona
  // ya pintada: perdería lo que estás escribiendo
  const ya = raiz.querySelector(":scope > .zn[data-listo]");
  if (ya && ya.dataset.alias === alias && !cargando) return;
  if (cargando?.alias === alias) return;
  const turno = cargando = { alias };
  raiz.innerHTML = `<div class="zn zn-cargando" data-alias="${esc(alias)}"><div class="cargando"><span></span>Abriendo…</div></div>`;
  try {
    if (Z.hay() && !Z.tengo()) await Z.lee(yo.id);
    if (!Z.tengo()) { if (cargando === turno) cerrada(raiz, alias, "Esta zona no está habilitada en tu cuenta."); return; }
    if (!ajus) ajus = await Z.ajustes(yo.id);
    if (!ajus.edad) { if (cargando === turno) edad(raiz, alias); return; }
    const p = alias === yo.alias ? yo : await perfilPorAlias(alias);
    if (!p) { if (cargando === turno) cerrada(raiz, alias, `No hay nadie con el alias @${alias}.`); return; }
    if (p.id !== yo.id && !(await Z.puedeVer(p.id))) { if (cargando === turno) cerrada(raiz, alias, `@${alias} no te ha dejado pasar a su zona (o no la tiene).`); return; }
    const [l, pm] = await Promise.all([Z.entradasDe(p.id), p.id === yo.id ? Z.permisos(yo.id) : Promise.resolve(permis)]);
    if (cargando !== turno) return;
    if (!sujeto || sujeto.id !== p.id) { abiertos = new Set(); filtro = "todo"; }
    sujeto = p; lista = l; permis = pm;
    cargando = null;
    dibuja(raiz);
  } catch (err) {
    if (cargando === turno) { cargando = null; cerrada(raiz, alias, "No se pudo abrir: " + err.message); }
  }
}

const marca = () => `<header class="zn-cab">
    <a class="zn-marca" href="#/zona" aria-label="Tu zona +18"><span class="zn-kj">記録</span><span class="zn-nom">KIROKU</span><span class="zn-cor">${COR}</span></a>
    <a class="zn-salir" href="#/hoy">Volver a KIROKU</a></header>`;

function cerrada(raiz, alias, texto) {
  cargando = null;
  raiz.innerHTML = `<div class="zn" data-alias="${esc(alias)}"><div class="zn-kanji" aria-hidden="true">艶</div>${marca()}
    <div class="zn-vacio"><span class="zn-cor grande">${COR}</span><p>${esc(texto)}</p><a class="zn-btn" href="#/hoy">Volver a KIROKU</a></div></div>`;
}

// La primera vez: confirmar la edad (se guarda en la cuenta, no en el navegador)
function edad(raiz, alias) {
  cargando = null;
  raiz.innerHTML = `<div class="zn" data-alias="${esc(alias)}"><div class="zn-kanji" aria-hidden="true">艶</div>${marca()}
    <div class="zn-edad"><div class="zn-edad-caja" role="dialog" aria-modal="true" aria-labelledby="zn-edad-t">
      <span class="zn-cor grande">${COR}</span>
      <h2 id="zn-edad-t">Antes de entrar</h2>
      <p>Aquí hay títulos para adultos. Entra solo si tienes 18 años o más.</p>
      <button class="zn-btn lleno" data-zn-edad>Tengo 18 o más, entrar</button>
      <a class="zn-btn sutil" href="#/hoy">Volver a KIROKU</a>
      <small>Solo te lo preguntamos la primera vez.</small>
    </div></div></div>`;
  const b = raiz.querySelector("[data-zn-edad]");
  b.focus();
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { ajus = await Z.ponAjustes(yo.id, { edad: new Date().toISOString() }); pinta(raiz, { param: alias === yo.alias ? null : "@" + alias }); }
    catch (err) { b.disabled = false; aviso("No se pudo guardar: " + err.message); }
  });
}

// ── La zona ──────────────────────────────────────────────────────────────
function dibuja(raiz) {
  const pr = propio();
  raiz.innerHTML = `<div class="zn" data-listo data-alias="${esc(sujeto.alias)}" data-velo="${ajus.velo ? 1 : 0}">
    <div class="zn-kanji" aria-hidden="true">艶</div>
    ${marca()}
    <nav class="zn-pest" role="tablist">${Object.entries(PESTANAS).map(([k, t]) => `<button role="tab" data-zn-p="${k}" aria-selected="${pestana === k}">${t}</button>`).join("")}</nav>
    ${pestana === "archivo" ? entrada(pr) : ""}
    <div id="zn-cuerpo">${cuerpo(pr)}</div>
    ${pr ? `<footer class="zn-pie">
      <button class="zn-btn sutil" data-zn-exporta>Exportar la zona (JSON)</button>
      <span>Nada de esto sale en tu perfil, en Gente, en el ranking ni en el enlace público.</span></footer>` : ""}
  </div>`;
  conecta(raiz);
}

function entrada(pr) {
  if (!pr) return `<section class="zn-intro"><div><h1>La zona de ${esc(sujeto.nombre)}</h1>
      <p>@${esc(sujeto.alias)} te ha dejado pasar. Lo que ves aquí no sale en ningún otro sitio de KIROKU.</p></div>
      <div class="zn-quien"><h3>Tú</h3><div class="zn-fila"><button class="zn-chip" data-zn-vete>Dejar de ver su zona</button><a class="zn-chip" href="#/zona">Ir a la mía</a></div></div></section>`;
  return `<section class="zn-intro"><div><h1>Lo tuyo,<br>a puerta cerrada</h1>
      <p>Esta parte no sale en tu perfil, ni en Gente, ni en el ranking, ni en el enlace público. No da XP ni cartas.</p></div>
    <div class="zn-quien"><h3>Quién puede verla</h3>
      <div class="zn-fila">${permis.doy.length ? permis.doy.map((x) => `<span class="zn-chip on">${avatar(x.perfil)}@${esc(x.perfil.alias)}<button data-zn-quita="${esc(x.perfil.id)}" aria-label="Quitar a @${esc(x.perfil.alias)}">×</button></span>`).join("") : `<span class="zn-chip on">Solo tú</span>`}
        <button class="zn-chip mas" data-zn-deja aria-expanded="false">＋ Dejar pasar a alguien</button></div>
      <form class="zn-deja" hidden><input id="zn-deja-alias" placeholder="@alias" autocomplete="off" aria-label="Alias de quien quieres dejar pasar"><button class="zn-btn lleno">Dejar pasar</button>
        <small>Solo podrá verla si también tiene la zona habilitada.</small></form>
      ${permis.tengo.length ? `<h3 class="zn-h3-2">Te dejan pasar</h3><div class="zn-fila">${permis.tengo.map((x) => `<a class="zn-chip" href="#/zona/@${esc(x.perfil.alias)}">${avatar(x.perfil)}@${esc(x.perfil.alias)}</a>`).join("")}</div>` : ""}
    </div></section>`;
}

function cuerpo(pr) {
  if (pestana === "viendo") return viendo(pr);
  if (pestana === "estadisticas") return estadisticas();
  return archivo(pr);
}

function archivo(pr) {
  const n = (k) => lista.filter((e) => e.estado === k).length;
  const vis = lista.filter((e) => filtro === "todo" || e.estado === filtro)
    .sort((a, b) => ORDEN_ESTADOS.indexOf(a.estado) - ORDEN_ESTADOS.indexOf(b.estado) || Date.parse(b.editado) - Date.parse(a.editado));
  return `<section class="zn-sec">
    <header><h2>Archivo</h2><span>${lista.length} ${lista.length === 1 ? "título" : "títulos"}</span>
      ${pr ? `<div class="zn-der"><button class="zn-int" role="switch" aria-checked="${!ajus.velo}" data-zn-velo><i></i>Quitar el velo de las portadas</button></div>` : ""}</header>
    ${pr ? `<div class="zn-busca"><label class="zn-campo"><span aria-hidden="true">⌕</span><input id="zn-busca" type="search" placeholder="Añadir un título…" autocomplete="off" aria-label="Buscar en AniList para añadir"></label>
      <div class="zn-tipos" role="radiogroup" aria-label="Qué buscar">${[["ANIME", "Anime"], ["MANGA", "Manga"]].map(([k, t]) => `<button class="zn-chip ${tipoBusca === k ? "on" : ""}" data-zn-tipo="${k}" role="radio" aria-checked="${tipoBusca === k}">${t}</button>`).join("")}</div>
      <ul class="zn-res" id="zn-res" hidden></ul></div>` : ""}
    <div class="zn-fila zn-filtros">${[["todo", "Todo", lista.length], ...ORDEN_ESTADOS.map((k) => [k, ESTADOS[k].nombre, n(k)])].filter(([k, , c]) => k === "todo" || c)
      .map(([k, t, c]) => `<button class="zn-chip ${filtro === k ? "on" : ""}" data-zn-f="${k}">${esc(t)} <small>${c}</small></button>`).join("")}</div>
    ${vis.length ? `<div class="zn-rejilla">${vis.map(carta).join("")}</div>`
      : `<div class="zn-vacio"><p>${lista.length ? "Nada con ese filtro." : pr ? "Aún no hay nada. Busca arriba un título para añadirlo." : "Aún no hay nada."}</p></div>`}
  </section>`;
}

const arco = (e, clase = "") => {
  const img = portada(e);
  return `<button class="zn-arco ${clase} ${abiertos.has(e.id) ? "ve" : ""}" data-zn-arco="${esc(e.id)}" aria-label="${esc(e.titulo)}">${img
    ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<b>${esc(e.titulo[0] || "?")}</b>`}</button>`;
};

function carta(e) {
  const t = total(e);
  return `<article class="zn-carta">${arco(e)}
    <button class="zn-tit" data-zn-abre="${esc(e.id)}">${esc(e.titulo)}</button>
    <p class="zn-meta"><span>${esc(ESTADOS[e.estado]?.nombre || e.estado)}</span>${e.progreso || t ? `<span>${e.progreso || 0}${t ? `/${t}` : ""} ${unidad(e)}</span>` : ""}${e.nota != null ? `<span class="zn-nota">${fmtNota(e.nota).replace(".", ",")}</span>` : ""}</p></article>`;
}

function viendo(pr) {
  const l = lista.filter((e) => e.estado === "viendo").sort((a, b) => Date.parse(b.editado) - Date.parse(a.editado));
  return `<section class="zn-sec"><header><h2>Viendo</h2><span>${l.length} ${l.length === 1 ? "título" : "títulos"}</span></header>
    ${l.length ? `<div class="zn-viendo">${l.map((e) => { const t = total(e), pct = t ? Math.min(100, (e.progreso / t) * 100) : 0;
      return `<article class="zn-vd">${arco(e)}<div><button class="zn-tit" data-zn-abre="${esc(e.id)}">${esc(e.titulo)}</button>
        <p class="zn-ep">${e.tipo === "manga" ? "Capítulo" : "Episodio"} ${e.progreso || 0}${t ? ` de ${t}` : ""}</p>
        ${t ? `<div class="zn-barra"><i style="width:${pct}%"></i></div>` : ""}
        ${pr ? `<button class="zn-btn lleno zn-mas1" data-zn-mas1="${esc(e.id)}">＋1 ${e.tipo === "manga" ? "capítulo" : "episodio"}</button>` : ""}</div></article>`; }).join("")}</div>`
      : `<div class="zn-vacio"><p>Nada en Viendo.</p></div>`}</section>`;
}

function cuentas() {
  const hechos = lista.filter((e) => e.estado !== "pendiente");
  const eps = hechos.filter((e) => e.tipo !== "manga").reduce((a, e) => a + (e.progreso || 0), 0);
  const caps = hechos.filter((e) => e.tipo === "manga").reduce((a, e) => a + (e.progreso || 0), 0);
  const min = hechos.filter((e) => e.tipo !== "manga").reduce((a, e) => a + (e.progreso || 0) * (e.media?.duration || 24), 0);
  const notas = lista.filter((e) => e.nota != null);
  const gen = new Map();
  for (const e of hechos) for (const g of e.media?.genres || e.generos || []) gen.set(g, (gen.get(g) || 0) + 1);
  return { titulos: hechos.length, eps, caps, horas: Math.round(min / 60), media: notas.length ? notas.reduce((a, e) => a + e.nota, 0) / notas.length : null,
    generos: [...gen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6) };
}

function estadisticas() {
  const s = cuentas(), cifra = (n, uno, varios) => `<em>${n.toLocaleString("es-ES")} ${n === 1 ? uno : varios}</em>`;
  const quien = propio() ? "Llevas" : `${esc(sujeto.nombre)} lleva`;
  const frase = !s.titulos ? `<p>${propio() ? "Aún no has terminado ni empezado nada aquí." : "Aún no hay nada empezado aquí."}</p>`
    : `<p>${quien} ${cifra(s.titulos, "título", "títulos")}${s.eps ? `, ${cifra(s.eps, "episodio", "episodios")}` : ""}${s.caps ? ` y ${cifra(s.caps, "capítulo", "capítulos")}` : ""}${s.horas ? `, unas ${cifra(s.horas, "hora", "horas")}` : ""}.
      ${s.media != null ? `La nota media es un <em>${fmtNota(Math.round(s.media * 10) / 10).replace(".", ",")}</em>` : ""}${s.generos[0] ? `${s.media != null ? " y" : ""} lo que más se repite es <em>${esc(genero(s.generos[0][0]).toLowerCase())}</em>.` : s.media != null ? "." : ""}</p>`;
  const max = s.generos[0]?.[1] || 1;
  const porEstado = ORDEN_ESTADOS.map((k) => [k, lista.filter((e) => e.estado === k).length]).filter(([, n]) => n);
  return `<section class="zn-sec"><header><h2>Estadísticas</h2><span>solo de esta zona</span></header>
    <div class="zn-stats"><div class="zn-panel zn-frase">${frase}</div>
      <div class="zn-panel"><h3>Por género</h3>${s.generos.length ? s.generos.map(([g, n]) => `<div class="zn-gen"><span>${esc(genero(g))}</span><div class="zn-barra"><i style="width:${(n / max) * 100}%"></i></div><span>${n}</span></div>`).join("") : `<p class="zn-tenue">Sin datos aún.</p>`}
        ${porEstado.length ? `<h3 class="zn-h3-2">Por estado</h3><div class="zn-fila">${porEstado.map(([k, n]) => `<span class="zn-chip">${esc(ESTADOS[k].nombre)} <small>${n}</small></span>`).join("")}</div>` : ""}</div></div></section>`;
}

// ── Lo que se pulsa ──────────────────────────────────────────────────────
function conecta(raiz) {
  const z = raiz.querySelector(".zn");
  z.addEventListener("click", async (ev) => {
    const t = ev.target.closest("button, a");
    if (!t || !z.contains(t)) return;
    const d = t.dataset;
    if (d.znP) { pestana = d.znP; dibuja(raiz); return; }
    if (d.znF) { filtro = d.znF; repintaCuerpo(raiz); return; }
    if (d.znArco) {
      // Con velo, la primera vez se descubre; luego abre la ficha
      if (ajus.velo && !abiertos.has(d.znArco)) { abiertos.add(d.znArco); t.classList.add("ve"); return; }
      abreFicha(d.znArco); return;
    }
    if (d.znAbre) { abreFicha(d.znAbre); return; }
    if (d.znMas1) { masUno(raiz, d.znMas1, t); return; }
    if (d.znTipo) { tipoBusca = d.znTipo; z.querySelectorAll("[data-zn-tipo]").forEach((b) => { b.classList.toggle("on", b === t); b.setAttribute("aria-checked", b === t); }); busca(raiz, true); return; }
    if (d.znAnade) { anade(raiz, +d.znAnade, t); return; }
    if ("znVelo" in d) {
      const antes = ajus.velo;
      ajus = { ...ajus, velo: !antes };
      z.dataset.velo = ajus.velo ? 1 : 0; t.setAttribute("aria-checked", !ajus.velo);
      try { ajus = await Z.ponAjustes(yo.id, { velo: ajus.velo }); }
      catch (err) { ajus = { ...ajus, velo: antes }; z.dataset.velo = antes ? 1 : 0; t.setAttribute("aria-checked", !antes); aviso("No se pudo guardar: " + err.message); }
      return;
    }
    if ("znExporta" in d) { exporta(); return; }
    if ("znDeja" in d) { const f = z.querySelector(".zn-deja"); f.hidden = !f.hidden; t.setAttribute("aria-expanded", !f.hidden); if (!f.hidden) f.querySelector("input").focus(); return; }
    if (d.znQuita) {
      const x = permis.doy.find((p) => p.perfil.id === d.znQuita);
      try { await Z.quitaPase(yo.id, d.znQuita); permis = await Z.permisos(yo.id); dibuja(raiz); aviso(`@${x?.perfil.alias || "?"} ya no ve tu zona.`); }
      catch (err) { aviso("No se pudo quitar: " + err.message); }
      return;
    }
    if ("znVete" in d) {
      try { await Z.quitaPase(sujeto.id, yo.id); aviso(`Ya no ves la zona de @${sujeto.alias}.`); location.hash = "#/zona"; }
      catch (err) { aviso("No se pudo: " + err.message); }
    }
  });
  z.querySelector(".zn-deja")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const inp = ev.target.querySelector("input"), alias = inp.value.trim().replace(/^@/, "").toLowerCase();
    if (!alias) return;
    try {
      const p = await perfilPorAlias(alias);
      if (!p) { aviso(`No hay nadie con el alias @${alias}.`); return; }
      if (p.id === yo.id) { aviso("Tu zona ya la ves tú: elige a otra persona."); return; }
      await Z.dejaPasar(p.id);
      permis = await Z.permisos(yo.id);
      dibuja(raiz);
      aviso(`@${p.alias} ya puede ver tu zona (si también la tiene habilitada).`);
    } catch (err) { aviso("No se pudo: " + err.message); }
  });
  conectaBusca(raiz);
}

const repintaCuerpo = (raiz) => {
  const c = raiz.querySelector("#zn-cuerpo"); if (!c) return;
  const foco = document.activeElement?.id, valor = raiz.querySelector("#zn-busca")?.value;
  c.innerHTML = cuerpo(propio());
  // El cuerpo lleva el buscador: lo escrito se queda
  const b = raiz.querySelector("#zn-busca");
  if (b && valor) b.value = valor;
  if (foco === "zn-busca") b?.focus();
  conectaBusca(raiz);
};
// El buscador va dentro del cuerpo: al repintarlo se vuelve a conectar
function conectaBusca(raiz) {
  const inp = raiz.querySelector("#zn-busca");
  if (!inp || inp.dataset.conectado) return;
  inp.dataset.conectado = "1";
  let espera = 0;
  inp.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(() => busca(raiz), 500); });
  inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); clearTimeout(espera); busca(raiz); } if (ev.key === "Escape") { inp.value = ""; busca(raiz); } });
}

// Buscar en AniList (con lo marcado como adulto)
let busqueda = null, ultima = "";
async function busca(raiz, forzar = false) {
  const inp = raiz.querySelector("#zn-busca"), res = raiz.querySelector("#zn-res");
  if (!inp || !res) return;
  const q = inp.value.trim();
  if (q.length < 2) { res.hidden = true; res.innerHTML = ""; ultima = ""; return; }
  if (!forzar && q === ultima) return;
  ultima = q;
  busqueda?.abort();
  const ctl = busqueda = new AbortController();
  res.hidden = false;
  res.innerHTML = `<li class="zn-tenue">Buscando…</li>`;
  try {
    const l = await buscarZona(q, tipoBusca, { signal: ctl.signal });
    if (ctl !== busqueda) return;
    resultados = new Map(l.map((m) => [m.id, m]));
    res.innerHTML = l.length ? l.map((m) => { const ya = lista.find((e) => e.media_id === m.id);
      return `<li><button data-zn-anade="${m.id}"><span class="zn-arco mini ${ajus.velo ? "" : "ve"}">${m.coverImage?.large ? `<img src="${esc(m.coverImage.large)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span>
        <span class="zn-res-t"><b>${esc(tituloApi(m))}</b><small>${esc([formato(m), m.seasonYear || m.startDate?.year, m.isAdult ? "+18" : ""].filter(Boolean).join(" · "))}</small></span>
        <em>${ya ? "Ya está" : "Añadir"}</em></button></li>`; }).join("") : `<li class="zn-tenue">Nada con «${esc(q)}».</li>`;
  } catch (err) {
    if (err.name === "AbortError" || ctl !== busqueda) return;
    res.innerHTML = `<li class="zn-tenue">AniList no responde: ${esc(err.message)}</li>`;
  }
}
let resultados = new Map();

async function anade(raiz, id, boton) {
  const ya = lista.find((e) => e.media_id === id);
  if (ya) { abreFicha(ya.id); return; }
  const m = resultados.get(id);
  if (!m) return;
  boton.disabled = true;
  try {
    const { isAdult, ...media } = m;
    const e = await Z.guarda({ media_id: m.id, media, titulo: tituloApi(m).slice(0, 120) || "Sin título", tipo: tipoDe(m), estado: "pendiente",
      generos: (m.genres || []).slice(0, 20), progreso: 0, anio: null, mes: null, nota: null, comentario: "" });
    lista.push(e);
    const inp = raiz.querySelector("#zn-busca"); if (inp) inp.value = "";
    busca(raiz);
    filtro = "todo";
    repintaCuerpo(raiz);
    aviso(`«${e.titulo}» añadido a la zona como Pendiente.`);
    abreFicha(e.id);
  } catch (err) { boton.disabled = false; aviso("No se pudo añadir: " + err.message); }
}

// +1 en Viendo; al llegar al total pasa a Visto con la fecha de hoy
async function masUno(raiz, id, boton) {
  const e = lista.find((x) => x.id === id);
  if (!e) return;
  const t = total(e), prog = (e.progreso || 0) + 1;
  if (t && prog > t) return;
  const hoy = new Date(), fin = t && prog >= t;
  boton.disabled = true;
  try {
    const n = await Z.guarda({ ...e, progreso: prog, ...(fin ? { estado: "visto", anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 } : {}) });
    Object.assign(e, n);
    repintaCuerpo(raiz);
    if (fin) aviso(`«${e.titulo}» terminado: pasa a Visto.`);
  } catch (err) { boton.disabled = false; aviso("No se pudo guardar: " + err.message); }
}

function exporta() {
  const datos = { kiroku: "zona", version: 1, exportado: new Date().toISOString(), alias: yo.alias,
    entradas: lista.map(({ usuario, ...e }) => e) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `kiroku-zona-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  aviso(`Exportados ${lista.length} títulos de la zona.`);
}

// ── La ficha de la zona ──────────────────────────────────────────────────
// Un <dialog> propio (la ficha de KIROKU va con el archivo normal).
let dlg = null;
function dialogo() {
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.className = "zn-ficha";
  dlg.setAttribute("aria-label", "Ficha de la zona");
  document.body.append(dlg);
  dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  addEventListener("hashchange", () => { if (dlg.open) dlg.close(); });
  return dlg;
}

function abreFicha(id) {
  const e = lista.find((x) => x.id === id);
  if (!e) return;
  const d = dialogo(), pr = propio(), t = total(e), m = e.media || {};
  const anioHoy = new Date().getFullYear();
  const sub = [formato(m), m.seasonYear, t ? `${t} ${unidad(e)}` : null, (m.genres || []).slice(0, 3).map(genero).join(", ")].filter(Boolean).join(" · ");
  d.innerHTML = `<div class="zn-f" data-velo="${ajus.velo ? 1 : 0}">
    <button class="zn-f-x" data-zf-cierra aria-label="Cerrar">×</button>
    <div class="zn-f-cab">${arco(e, "zn-f-arco")}
      <div><h2>${esc(e.titulo)}</h2><p class="zn-tenue">${esc(sub)}</p>
        ${m.siteUrl ? `<a class="zn-enlace" href="${esc(m.siteUrl)}" target="_blank" rel="noopener noreferrer">Ver en AniList</a>` : ""}</div></div>
    ${pr ? `<form class="zn-f-form">
      <fieldset class="zn-f-estados"><legend>Estado</legend>${ORDEN_ESTADOS.map((k) => `<label class="zn-chip ${e.estado === k ? "on" : ""}"><input type="radio" name="estado" value="${k}" ${e.estado === k ? "checked" : ""}>${esc(ESTADOS[k].nombre)}</label>`).join("")}</fieldset>
      <div class="zn-f-dos">
        <label class="zn-f-campo"><span>${e.tipo === "manga" ? "Capítulos" : "Episodios"}</span>
          <span class="zn-f-prog"><button type="button" data-zf-menos aria-label="Uno menos">−</button><input name="progreso" type="number" inputmode="numeric" min="0" max="${t || 100000}" value="${e.progreso || 0}"><button type="button" data-zf-mas aria-label="Uno más">＋</button>${t ? `<em>de ${t}</em>` : ""}</span></label>
        <label class="zn-f-campo"><span>Nota <b data-zf-nota>${e.nota == null ? "sin nota" : fmtNota(e.nota).replace(".", ",")}</b></span>
          <input name="nota" type="range" min="0" max="10" step="0.1" value="${e.nota ?? 0}" ${e.nota == null ? "data-vacia" : ""} aria-label="Nota de 0 a 10">
          <button type="button" class="zn-enlace" data-zf-sin-nota>Quitar la nota</button></label>
      </div>
      <div class="zn-f-dos">
        <label class="zn-f-campo"><span>Año</span><select name="anio"><option value="">∞ Atemporal</option>${Array.from({ length: anioHoy - 1959 }, (_, i) => anioHoy - i).map((a) => `<option ${e.anio === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>
        <label class="zn-f-campo"><span>Mes</span><select name="mes"><option value="">—</option>${MESES.map((x, i) => `<option value="${i + 1}" ${e.mes === i + 1 ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      </div>
      <label class="zn-f-campo"><span>Comentario <small data-zf-cuenta>${(e.comentario || "").length}/600</small></span>
        <textarea name="comentario" maxlength="600" rows="4" placeholder="Lo que te pareció (también lo verán quienes dejes pasar)">${esc(e.comentario || "")}</textarea></label>
      <div class="zn-f-acc"><button class="zn-btn lleno">Guardar</button><button type="button" class="zn-btn sutil" data-zf-cierra>Cerrar</button>
        <button type="button" class="zn-btn peligro" data-zf-borra>Borrar de la zona</button></div>
    </form>` : `<div class="zn-f-lee">
      <p><span class="zn-chip on">${esc(ESTADOS[e.estado]?.nombre || e.estado)}</span>${e.progreso ? ` <span class="zn-tenue">${e.progreso}${t ? `/${t}` : ""} ${unidad(e)}</span>` : ""}${e.nota != null ? ` <span class="zn-nota grande">${fmtNota(e.nota).replace(".", ",")}</span>` : ""}</p>
      ${e.comentario ? `<blockquote>${esc(e.comentario)}</blockquote>` : `<p class="zn-tenue">Sin comentario.</p>`}</div>`}
  </div>`;
  d.querySelectorAll("[data-zf-cierra]").forEach((b) => b.addEventListener("click", () => d.close()));
  d.querySelector("[data-zn-arco]")?.addEventListener("click", (ev) => { abiertos.add(e.id); ev.currentTarget.classList.add("ve"); raizActual?.querySelectorAll(`[data-zn-arco="${CSS.escape(e.id)}"]`).forEach((x) => x.classList.add("ve")); });
  const f = d.querySelector("form");
  if (f) conectaFicha(d, f, e);
  if (!d.open) d.showModal();
}

function conectaFicha(d, f, e) {
  const prog = f.elements.progreso, nota = f.elements.nota, verNota = d.querySelector("[data-zf-nota]"), t = total(e);
  f.querySelectorAll("input[name=estado]").forEach((r) => r.addEventListener("change", () => {
    f.querySelectorAll(".zn-f-estados .zn-chip").forEach((l) => l.classList.toggle("on", l.contains(r) ? r.checked : false));
    // Como en KIROKU: Visto pone el progreso al total
    if (r.value === "visto" && t) prog.value = t;
  }));
  d.querySelector("[data-zf-menos]").addEventListener("click", () => { prog.value = Math.max(0, (+prog.value || 0) - 1); });
  d.querySelector("[data-zf-mas]").addEventListener("click", () => { prog.value = Math.min(t || 100000, (+prog.value || 0) + 1); });
  nota.addEventListener("input", () => { delete nota.dataset.vacia; verNota.textContent = fmtNota(+nota.value).replace(".", ","); });
  d.querySelector("[data-zf-sin-nota]").addEventListener("click", () => { nota.dataset.vacia = ""; nota.value = 0; verNota.textContent = "sin nota"; });
  const com = f.elements.comentario, cuenta = d.querySelector("[data-zf-cuenta]");
  com.addEventListener("input", () => { cuenta.textContent = `${com.value.length}/600`; });
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = f.querySelector(".zn-btn.lleno");
    b.disabled = true;
    const anio = f.elements.anio.value ? +f.elements.anio.value : null;
    try {
      const n = await Z.guarda({ ...e, estado: f.elements.estado.value, progreso: Math.max(0, Math.min(100000, Math.trunc(+prog.value || 0))),
        nota: "vacia" in nota.dataset ? null : Math.round(+nota.value * 10) / 10, anio, mes: anio && f.elements.mes.value ? +f.elements.mes.value : null,
        comentario: com.value.slice(0, 600) });
      Object.assign(e, n);
      d.close();
      if (raizActual) repintaCuerpo(raizActual);
      aviso("Guardado en la zona.");
    } catch (err) { b.disabled = false; aviso("No se pudo guardar: " + err.message); }
  });
  const borra = d.querySelector("[data-zf-borra]");
  borra.addEventListener("click", async () => {
    if (!borra.classList.contains("confirma")) { borra.classList.add("confirma"); borra.textContent = "Pulsa otra vez para borrar"; return; }
    borra.disabled = true;
    try {
      await Z.borra(e.id);
      lista = lista.filter((x) => x.id !== e.id);
      d.close();
      if (raizActual) repintaCuerpo(raizActual);
      aviso(`«${e.titulo}» borrado de la zona.`);
    } catch (err) { borra.disabled = false; aviso("No se pudo borrar: " + err.message); }
  });
}
