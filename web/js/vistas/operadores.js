// 07 · OPERADORES — todos los que usan KIROKU: nivel, cifras, afinidad de
// notas contigo y lo último que han registrado.
import { esc, aviso, fmtNota, ESTADOS, rango } from "../ui.js";
import { yoMismo, propias, coleccionPropia, logrosPropios } from "../almacen.js";
import { directorio, hay094 } from "../nube.js";
import { calcula } from "../stats.js";
import { imagenFiable } from "../sanea.js";
import { afinidad } from "../afinidad.js";
import { claseMarco, tituloPropio, bannerFiable, emblema, insignia } from "../cosmeticos.js";
import { estilos } from "../estilos.js";
import * as amigos from "../amigos.js";
import * as social from "../social.js";

await estilos();

let cache = null, cargado = 0;

// Las filas ligeras del directorio se rehacen como entradas para reutilizar las estadísticas
const comoEntrada = (f) => ({
  uid: f.id, mediaId: f.media_id, titulo: f.titulo, tipo: f.tipo, estado: f.estado, nota: f.nota == null ? null : +f.nota,
  comentario: f.comentario || "", progreso: f.progreso || 0, anio: f.anio, mes: f.mes, generos: f.generos || [],
  editado: Date.parse(f.editado), cover: imagenFiable(f.cover),
  media: f.media_id ? { episodes: f.episodes, duration: f.duration, genres: f.genres || [], studio: f.studio,
    seasonYear: f.seasonYear, status: f.status, averageScore: f.averageScore, saga: f.sagaId ? { id: f.sagaId } : null } : null,
});

const hace = (t) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

export function pinta(raiz) {
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Gente</span><i>仲間</i></h1>
    <p class="vista-sub">Todos los que usan KIROKU. Pulsa a alguien para ver su archivo.</p>
    <button class="btn vista-accion" data-copia>⧉ Copiar enlace para invitar</button>
  </header>
  <div id="op-cuerpo"><div class="cargando"><span></span>Consultando el registro de operadores…</div></div>`;
  raiz.querySelector("[data-copia]").addEventListener("click", async () => {
    const url = location.origin + location.pathname;
    try { await navigator.clipboard.writeText(url); aviso("Enlace copiado: pásaselo a quien quieras."); } catch { aviso(url); }
  });
  carga(raiz.querySelector("#op-cuerpo"));
}

async function carga(caja) {
  try {
    if (!cache || Date.now() - cargado > 60000) { cache = await directorio(yoMismo().id); cargado = Date.now(); }
  } catch (err) {
    caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudo leer el registro.</p><p class="tenue">${esc(err.message)}</p></div>`;
    return;
  }
  if (!caja.isConnected) return;
  const yo = yoMismo();
  const porUsuario = new Map(cache.perfiles.map((p) => [p.id, []]));
  for (const f of cache.filas) porUsuario.get(f.usuario)?.push(comoEntrada(f));
  // Lo tuyo se toma de memoria, que va al día aunque la cola no haya guardado aún
  porUsuario.set(yo.id, propias());
  // Ojo clínico: entradas con 9+ que vienen de una recomendación de cada uno
  const aciertos = new Map();
  // (las tuyas, de memoria: puntuar algo que te recomendaron cuenta al momento)
  const suma = (por, nota) => { if (por && nota != null && +nota >= 9) aciertos.set(por, (aciertos.get(por) || 0) + 1); };
  for (const f of cache.filas) if (f.usuario !== yo.id) suma(f.recomendado_por, f.nota);
  for (const e of propias()) suma(e.recomendadoPor, e.nota);

  // Colección del Gacha de cada uno (la tuya, de memoria)
  const colec = new Map(cache.perfiles.map((p) => [p.id, { cartas: [], premios: [] }]));
  for (const c of cache.cartas) colec.get(c.usuario)?.cartas.push({ mediaId: c.media_id, eclipse: Boolean(c.eclipse) });
  for (const g of cache.gachas) if (colec.has(g.usuario)) colec.get(g.usuario).premios = g.premios || [];
  const mia = coleccionPropia();
  colec.set(yo.id, { cartas: mia.cartas, premios: mia.gacha?.premios || [] });

  const logros = new Map(cache.perfiles.map((p) => [p.id, new Set()]));
  for (const l of cache.logros || []) logros.get(l.usuario)?.add(l.logro);
  if (logrosPropios()) logros.set(yo.id, logrosPropios());

  const ops = cache.perfiles.map((p) => {
    const lista = porUsuario.get(p.id) || [];
    const s = calcula(lista, { aciertos: aciertos.get(p.id) || 0, coleccion: colec.get(p.id), logros: logros.get(p.id) });
    const ultima = lista.reduce((a, e) => Math.max(a, e.editado || 0), 0);
    const viendo = lista.filter((e) => e.estado === "viendo").sort((a, b) => b.editado - a.editado).slice(0, 4);
    // Privado y sin permiso: la base de datos no ha mandado sus entradas
    // (0.9.4: «nadie» = cerrado también a los amigos)
    const bloqueado = p.id !== yo.id && p.privado && (p.ve_archivo === "nadie" || !cache.recibidos.has(p.id));
    // Vistos (decisión de Eric, 3-12): títulos terminados, cada saga como uno
    const eclipse = (p.id === yo.id ? coleccionPropia() : colec.get(p.id))?.cartas.some((c) => c.eclipse) || false;
    return { p, s, eclipse, titulos: s.titulosVistos, ultima, viendo, bloqueado, af: p.id === yo.id || bloqueado ? null : afinidad(propias(), lista), soyYo: p.id === yo.id };
  }).sort((a, b) => (a.bloqueado - b.bloqueado) || (b.s.op.xp - a.s.op.xp));

  const nombres = new Map(cache.perfiles.map((p) => [p.id, p]));
  const feed = cache.filas.filter((f) => f.usuario !== yo.id && f.estado !== "pendiente").slice(0, 24);
  const conAmigos = amigos.hayAmigos();
  if (!conAmigos) filtro.solo = "todos";

  caja.innerHTML = `
  <div class="ops-filtros">
    ${conAmigos ? `<div class="chips" role="group" aria-label="Quién sale">${[["todos", "Todos"], ["amigos", "友 Amigos"]].map(([k, t]) => `<button class="chip ${filtro.solo === k ? "on" : ""}" data-solo="${k}" aria-pressed="${filtro.solo === k}">${t}${k === "amigos" ? ` <small>${amigos.amigos().length}</small>` : ""}</button>`).join("")}</div>` : ""}
    <label class="campo-busca ops-busca"><span>@</span><input type="search" data-ops-busca placeholder="Buscar por @alias o nombre" value="${esc(filtro.q)}" autocomplete="off" aria-label="Buscar por alias o nombre"></label>
  </div>
  <div class="ops">
    <section class="ops-lista"></section>
    <aside class="panel esquinas ops-feed">
      <h2 class="p-tit"><span>Actividad</span><i>活動</i></h2>
      ${feed.length ? `<ol class="feed">${feed.map((f) => { const p = nombres.get(f.usuario); const es = ESTADOS[f.estado];
        return `<li><a href="#/@${esc(p.alias)}" class="feed-av">${avatar(p)}</a>
          <div><p><a href="#/@${esc(p.alias)}">${esc(p.nombre)}</a> · <span style="color:${es.color}">${es.nombre.toLowerCase()}</span>
          ${f.nota != null ? `<b class="${rango(+f.nota).clase}">${fmtNota(+f.nota)}</b>` : ""}</p>
          <p class="feed-t">${esc(f.titulo)}</p>${f.comentario ? `<p class="feed-c">«${esc(f.comentario.slice(0, 120))}»</p><span class="feed-mg" data-feed-mg="${esc(f.id)}" data-dueno="${esc(f.usuario)}"></span>` : ""}
          <small>${hace(Date.parse(f.editado))}</small></div></li>`; }).join("")}</ol>`
        : `<p class="tenue">Aún no hay actividad de otros operadores. Pásales el enlace.</p>`}
    </aside>
  </div>`;
  // Solo se repinta la lista: el campo no pierde el foco al escribir
  const lista = caja.querySelector(".ops-lista");
  const pintaLista = () => {
    const q = norm(filtro.q.trim().replace(/^@/, ""));
    // Con «Amigos», el puesto es entre ellos (y tú); buscando, el de siempre
    const base = filtro.solo === "amigos" ? ops.filter((o) => o.soyYo || amigos.esAmigo(o.p.id)) : ops;
    const vis = base.map((o, i) => [o, i]).filter(([o]) => !q || norm(o.p.alias).includes(q) || norm(o.p.nombre).includes(q));
    lista.innerHTML = vis.map(([o, i]) => tarjeta(o, i)).join("")
      || `<div class="vacio"><div class="vacio-jp">${q ? "無" : "友"}</div><p>${q ? `Nadie con «${esc(filtro.q.trim())}»${filtro.solo === "amigos" ? " entre tus amigos" : ""}.` : "Aún no tienes amigos en KIROKU."}</p>
        ${!q && filtro.solo === "amigos" ? `<p class="tenue">Entra en el perfil de alguien y pulsa «Pedir amistad».</p>` : ""}</div>`;
  };
  pintaLista();
  // Si aún no se han leído los amigos, se pinta otra vez al llegar
  if (!amigos.leido()) amigos.lee().then(() => { if (lista.isConnected) pintaLista(); });
  caja.querySelectorAll("[data-solo]").forEach((b) => b.addEventListener("click", () => {
    filtro.solo = b.dataset.solo; guardaFiltro();
    caja.querySelectorAll("[data-solo]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    pintaLista();
  }));
  caja.querySelector("[data-ops-busca]").addEventListener("input", (ev) => { filtro.q = ev.target.value; guardaFiltro(); pintaLista(); });
  megustaFeed(caja);
}

// Filtro de Gente (0.9.5): todos o solo amigos, y lo que buscas. Se recuerda
// en este navegador (lo buscado, solo mientras dure la pestaña)
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const filtro = { solo: "todos", q: "" };
try { filtro.solo = localStorage.getItem("kiroku:gente") === "amigos" ? "amigos" : "todos"; filtro.q = sessionStorage.getItem("kiroku:gente-q") || ""; } catch {}
const guardaFiltro = () => { try { localStorage.setItem("kiroku:gente", filtro.solo); sessionStorage.setItem("kiroku:gente-q", filtro.q); } catch {} };

// Me gusta en los comentarios de la actividad (0.9.4): llegan después
async function megustaFeed(caja) {
  const huecos = [...caja.querySelectorAll("[data-feed-mg]")];
  if (!huecos.length || !hay094()) return;
  const mapa = await social.deEntradas(huecos.map((h) => h.dataset.feedMg));
  for (const h of huecos) if (h.isConnected) megustaFeed1(h, mapa);
}
function megustaFeed1(h, mapa) {
  h.innerHTML = social.botonMegusta(h.dataset.dueno, h.dataset.feedMg, mapa.get(h.dataset.feedMg) || []);
  social.conectaMegusta(h, (b, ok, si) => {
    if (!ok) return;
    const l = mapa.get(h.dataset.feedMg) || [], yo = yoMismo();
    mapa.set(h.dataset.feedMg, si ? [{ usuario: yo.id }, ...l] : l.filter((x) => x.usuario !== yo.id));
    megustaFeed1(h, mapa);
  });
}

// El banner que lleve puesto en su perfil; si no lleva, nada
const bannerDe = (p) => p.fondo === "banner" ? bannerFiable(p.banner) : null;
// Todas las tarjetas son iguales; los tres primeros solo llevan su metal en el
// número, el borde de arriba y el de la foto
const METAL = ["金", "銀", "銅"];

function avatar(p) {
  return p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((p.nombre[0] || "?").toUpperCase())}</span>`;
}

// Por qué no se ve (0.9.4: amigos; antes, la lista de privacidad)
function privTexto(p) {
  if (p.ve_archivo === "nadie") return `<b>Archivo cerrado</b>@${esc(p.alias)} no enseña su archivo a nadie.`;
  if (!amigos.hayAmigos()) return `<b>Perfil privado</b>Solo pueden verlo los operadores que @${esc(p.alias)} añada. Pídele acceso.`;
  const r = amigos.relacion(p.id);
  return `<b>Solo sus amigos</b>${r === "enviada" ? "Ya le has pedido amistad: falta que acepte." : r === "recibida" ? "Te ha pedido amistad: acéptala en el Buzón." : "Pídele amistad desde su perfil."}`;
}

function tarjeta({ p, s, eclipse, titulos, ultima, viendo, af, soyYo, bloqueado }, i) {
  if (bloqueado) return `<a class="op-tarjeta panel bloqueado" href="#/@${esc(p.alias)}" style="--i:${i}">
    <div class="opt-av">${avatar(p)}<span class="opt-nv opt-candado">非公開</span></div>
    <div class="opt-d">
      <h3>${esc(p.nombre)}</h3>
      <p class="opt-alias">@${esc(p.alias)}</p>
      <p class="opt-priv">${privTexto(p)}</p>
    </div>
  </a>`;
  const etiqueta = p.privado ? `<small class="opt-privado">${soyYo ? (p.ve_archivo === "nadie" ? "solo tú" : p.ve_archivo === "amigos" ? "solo amigos" : "privado") : amigos.esAmigo(p.id) ? "solo amigos · sois amigos" : "privado · tienes acceso"}</small>` : "";
  return `<a class="op-tarjeta panel ${soyYo ? "soy-yo" : ""} ${eclipse ? "aura-eclipse" : ""} ${bannerDe(p) ? "con-banner" : ""} ${METAL[i] ? `metal metal-${i + 1}` : ""}" href="#/${soyYo ? "perfil" : "@" + esc(p.alias)}" style="--i:${i}">
    ${bannerDe(p) ? `<div class="opt-banner"><img src="${esc(bannerDe(p))}" alt="" loading="lazy"></div>` : ""}
    <div class="opt-puesto">${METAL[i] ? `<i>${METAL[i]}</i>` : ""}#${i + 1}</div>
    <div class="opt-av ${claseMarco(p)}">${avatar(p)}<span class="opt-nv">NV ${s.op.nivel}</span>${emblema(p)}</div>
    <div class="opt-d">
      <h3>${esc(p.nombre)} ${insignia(eclipse)} ${soyYo ? `<small class="opt-tu">TÚ</small>` : ""}</h3>${etiqueta}
      ${tituloPropio(p) ? `<p class="opt-titulo">«${esc(tituloPropio(p))}»</p>` : ""}
      <p class="opt-alias">@${esc(p.alias)} · ${esc(s.op.rango.nombre)} <i>${s.op.rango.jp}</i></p>
      ${af ? `<div class="opt-af"><span>Afinidad</span>${af.pct == null
        ? `<em>${af.enComun ? `${af.enComun} en común · faltan notas` : "nada en común aún"}</em>`
        : `<div class="opt-af-b"><span style="width:${af.pct}%"></span></div><b>${af.pct}%</b><em>${af.n} notas en común</em>`}</div>` : ""}
    </div>
    <div class="opt-resto">
      <dl class="opt-cifras"><div><dt>Vistos</dt><dd>${titulos}</dd></div><div><dt>Horas</dt><dd>${Math.round(s.horas)}</dd></div>
        <div><dt>Media</dt><dd>${s.media == null ? "—" : fmtNota(+s.media.toFixed(2))}</dd></div><div><dt>Logros</dt><dd>${s.logros.filter((l) => l.hecho).length}</dd></div></dl>
      ${viendo.length ? `<div class="opt-viendo"><span>Viendo</span>${viendo.map((e) => (e.cover || e.media?.coverImage?.large) ? `<img src="${esc(e.cover || e.media.coverImage.large)}" alt="" title="${esc(e.titulo)}" loading="lazy">` : `<i title="${esc(e.titulo)}">${esc(e.titulo[0])}</i>`).join("")}</div>` : ""}
      <small class="opt-ult" title="Última actividad">${ultima ? hace(ultima) : "Sin actividad"}</small>
    </div>
  </a>`;
}
