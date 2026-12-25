// LISTAS — las tuyas (crear, editar, ordenar, compartir) y, al visitar a otro
// operador, las que deja ver. `#/listas`, `#/listas/<id>`, `#/@alias/listas…`
import { esc, aviso, pregunta, cartel, formato, ESTADOS, rango, fmtNota, tipoDe, legible, queFallo } from "../ui.js";
import { esPropio, sujetoActual, yoMismo, porMedia, anade } from "../almacen.js";
import { refrescar } from "../anilist.js";
import { abrePrevia } from "../ficha.js";
import * as paleta from "../paleta.js";
import * as L from "../listas.js";
import { estilos } from "../estilos.js";

await estilos();

const enlaceLista = (l, dueno) => l.ve === "enlace" && dueno.publico ? `${location.origin}/#/p/${dueno.alias}/${l.id}` : `${location.origin}/#/@${dueno.alias}/listas/${l.id}`;
let editando = null;   // id de la lista que se está editando

export function pinta(raiz, ctx) {
  const propio = esPropio(), dueno = sujetoActual(), id = ctx.param || null;
  const base = propio ? "#/listas" : `#/@${dueno.alias}/listas`;
  if (!L.hay()) { raiz.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>Las listas aún no están disponibles.</p></div>`; return; }
  raiz.innerHTML = `<header class="vista-cab"><h1 class="vista-tit"><span>Listas</span><i>名簿</i></h1>
    ${propio ? `<button class="btn primario vista-accion" data-nueva>＋ Lista nueva</button>` : `<p class="vista-sub">Las listas de ${esc(dueno.nombre)}.</p>`}</header>
    <div id="ls-cuerpo"><div class="cargando"><span></span>Leyendo las listas…</div></div>`;
  const caja = raiz.querySelector("#ls-cuerpo");
  const repinta = () => { if (raiz.dataset.vista === "listas" && caja.isConnected) carga(); };
  raiz.querySelector("[data-nueva]")?.addEventListener("click", () => formulario(null, (l) => { location.hash = `${base}/${l.id}`; }));
  const carga = async () => {
    // Las propias, si ya están en memoria, al momento: un repintado por algo
    // que llega solo no te saca del apunte que estás escribiendo
    if (propio && L.enMemoria()) return muestra(L.enMemoria());
    let ls;
    try { ls = await L.deUsuario(dueno.id); }
    catch (err) { if (caja.isConnected) caja.innerHTML = `<div class="vacio"><div class="vacio-jp">断</div><p>No se pudieron leer las listas.</p><p class="tenue">${esc(queFallo(err))}</p></div>`; return; }
    if (caja.isConnected) muestra(ls);
  };
  const muestra = (ls) => {
    const l = id && ls.find((x) => x.id === id);
    if (id && !l) { caja.innerHTML = `<div class="vacio"><div class="vacio-jp">無</div><p>Esa lista no existe o es privada.</p><div class="vacio-acc"><a class="btn primario" href="#/hoy">Ir a Hoy</a><a class="btn" href="${base}">◀ Todas las listas</a></div></div>`; return; }
    // Sin listas, un solo botón: el del hueco vacío
    const nueva = raiz.querySelector("[data-nueva]"); if (nueva) nueva.hidden = !ls.length;
    caja.innerHTML = l ? detalle(l, dueno, propio, base) : indice(ls, propio, base);
    l ? conectaDetalle(caja, l, { propio, dueno, base, repinta, abreFicha: ctx.abreFicha }) : caja.querySelector("[data-nueva2]")?.addEventListener("click", () => raiz.querySelector("[data-nueva]").click());
  };
  carga();
}

export function portadas(l, n = 4) {
  return `<span class="ls-pila">${l.items.slice(0, n).map((x) => `<span style="background:${x.k || "var(--panel-3)"}">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy">` : ""}</span>`).join("") || "<span></span>"}</span>`;
}
function indice(ls, propio, base) {
  if (!ls.length) return `<div class="vacio"><div class="vacio-jp">空</div><p>${propio ? "Aún no tienes listas." : "No tiene listas a la vista."}</p>
    ${propio ? `<p class="tenue">Se comparten con un enlace.</p><button class="btn primario" data-nueva2>＋ Crear la primera</button>` : ""}</div>`;
  return `<div class="ls-indice">${ls.map((l) => `<a class="ls-tarjeta panel" href="${base}/${l.id}">${portadas(l)}
    <span class="ls-t"><b>${esc(l.nombre)}</b><small>${l.items.length} título${l.items.length === 1 ? "" : "s"}${propio ? ` · ${L.VE[l.ve].ic} ${L.VE[l.ve].nombre.toLowerCase()}` : ""}</small>${l.descripcion ? `<em>${esc(l.descripcion)}</em>` : ""}</span></a>`).join("")}</div>`;
}

function detalle(l, dueno, propio, base) {
  const ed = propio && editando === l.id;
  const tengo = l.items.filter((x) => { const e = porMedia(x.id); return e && e.estado !== "pendiente"; }).length;
  return `<div class="ls-cab panel esquinas">
    <a class="enlace" href="${base}">◀ Todas las listas</a>
    <h2>${esc(l.nombre)}</h2>
    ${l.descripcion ? `<p>${esc(l.descripcion)}</p>` : ""}
    <p class="ls-meta">${propio ? "" : `De <a href="#/@${esc(dueno.alias)}">${esc(dueno.nombre)}</a> · `}${l.items.length} título${l.items.length === 1 ? "" : "s"} · ${propio ? `${L.VE[l.ve].ic} ${L.VE[l.ve].nombre}` : `tienes vistos ${tengo}`}</p>
    <div class="fi-acc">${propio ? `<button class="btn ${ed ? "primario" : ""}" data-edita>${ed ? "✓ Listo" : "✎ Editar"}</button><button class="btn" data-anade>＋ Añadir título</button><button class="btn" data-ajustes>⚙ Ajustes</button>` : ""}
      ${l.ve !== "yo" ? `<button class="btn" data-copia>⧉ Copiar enlace</button>` : ""}<span class="hueco"></span>${propio ? `<button class="btn peligro" data-borra>Borrar</button>` : ""}</div>
  </div>
  ${l.items.length ? `<ol class="ls-items ${l.numerada ? "numerada" : ""} ${ed ? "editando" : ""}">${l.items.map((x, i) => item(x, i, l, ed)).join("")}</ol>`
    : `<div class="vacio"><div class="vacio-jp">空</div><p>La lista está vacía.</p>${propio ? `<p class="tenue">Añade títulos desde aquí o con «☰ Listas» en la ficha de cualquiera.</p>` : ""}</div>`}`;
}

function item(x, i, l, ed) {
  const m = L.aMedia(x), e = porMedia(x.id), r = e ? rango(e.nota) : null;
  return `<li data-id="${x.id}">
    ${l.numerada ? `<span class="ls-n">${i + 1}</span>` : ""}
    <button class="ls-abre" data-abre="${x.id}"><span class="ls-img">${cartel({ titulo: x.t, media: m, tipo: tipoDe(m) })}</span>
      <span class="ls-d"><b>${esc(x.t)}</b><small>${esc([formato(m), x.y].filter(Boolean).join(" · "))}${e ? ` · <i style="color:${ESTADOS[e.estado].color}">${ESTADOS[e.estado].nombre}</i>` : ""}</small>${x.n && !ed ? `<em>${esc(x.n)}</em>` : ""}</span></button>
    ${r && !ed ? `<span class="ls-nota ${r.clase}" title="Tu nota">${fmtNota(e.nota)}</span>` : ""}
    ${ed ? `<input class="ls-apunte" id="ls-apunte-${x.id}" data-apunte="${x.id}" maxlength="140" value="${esc(x.n)}" placeholder="Apunte…" aria-label="Apunte de «${esc(x.t)}»">
      <span class="ls-mueve"><button data-sube="${x.id}" ${i ? "" : "disabled"} aria-label="Subir «${esc(x.t)}»">▲</button><button data-baja="${x.id}" ${i < l.items.length - 1 ? "" : "disabled"} aria-label="Bajar «${esc(x.t)}»">▼</button><button data-quita="${x.id}" aria-label="Quitar «${esc(x.t)}»">✕</button></span>`
      : !e ? `<button class="ls-pend" data-pend="${x.id}" title="Añadir a tus pendientes">＋ Pendiente</button>` : ""}
  </li>`;
}

function conectaDetalle(caja, l, { propio, dueno, base, repinta, abreFicha }) {
  // Los cambios seguidos (ordenar) se guardan juntos al parar
  let items = l.items, t = null;
  const guarda = (nuevos, ms = 600) => {
    items = nuevos; l.items = nuevos;
    clearTimeout(t);
    t = setTimeout(async () => { try { await L.cambia(l.id, { items }); } catch (err) { aviso("No se pudo guardar la lista: " + legible(err)); await L.propias(true).catch(() => {}); repinta(); } }, ms);
  };
  const repintaItems = () => { const ol = caja.querySelector(".ls-items"); if (ol) ol.innerHTML = items.map((x, i) => item(x, i, l, editando === l.id)).join(""); };
  caja.onclick = async (ev) => {
    const b = (k) => ev.target.closest(`[data-${k}]`);
    if (b("edita")) { editando = editando === l.id ? null : l.id; return repinta(); }
    if (b("anade")) return paleta.abre({ lista: { nombre: l.nombre, tiene: (id) => Boolean(L.enMemoria()?.find((x) => x.id === l.id)?.items.some((x) => x.id === id)), pon: async (m) => { const si = await L.alterna(l.id, L.aItem(m)); aviso(si ? `«${L.aItem(m).t}» a «${l.nombre}».` : `Quitado de «${l.nombre}».`); repinta(); return si; } } });
    if (b("ajustes")) return formulario(l, repinta);
    if (b("copia")) {
      const u = enlaceLista(l, propio ? yoMismo() : dueno);
      try { await navigator.clipboard.writeText(u); aviso(l.ve === "enlace" && propio && !yoMismo().publico ? "Enlace copiado. Para que se vea sin cuenta, activa el enlace público en tu Perfil." : "Enlace copiado."); } catch { aviso(u); }
      return;
    }
    if (b("borra")) {
      if (!await pregunta(`¿Borrar la lista «${l.nombre}»?`, { texto: "No borra nada de tu archivo.", si: "Borrar", peligro: true })) return;
      const copia = L.nueva(l);
      try { await L.borra(l.id); location.hash = base; aviso(`Lista «${l.nombre}» borrada.`, { accion: "Deshacer", alPulsar: async () => { try { const n = await L.crea(copia); location.hash = `${base}/${n.id}`; } catch (err) { aviso(queFallo(err)); } } }); }
      catch (err) { aviso("No se pudo borrar: " + legible(err)); }
      return;
    }
    for (const [k, d] of [["sube", -1], ["baja", 1]]) if (b(k)) {
      const i = items.findIndex((x) => x.id === +b(k).dataset[k]), n = [...items];
      if (!n[i + d]) return;
      [n[i], n[i + d]] = [n[i + d], n[i]];
      guarda(n); repintaItems();
      caja.querySelector(`[data-${k}="${n[i + d].id}"]`)?.focus();
      return;
    }
    if (b("quita")) { guarda(items.filter((x) => x.id !== +b("quita").dataset.quita)); return items.length ? repintaItems() : repinta(); }
    if (b("pend")) {
      const id = +b("pend").dataset.pend, boton = b("pend");
      boton.disabled = true;
      try {
        const [m] = await refrescar([id]);
        if (!m) throw new Error("AniList no lo encuentra");
        const e = porMedia(id) || anade({ mediaId: id, media: m, titulo: items.find((x) => x.id === id)?.t || "", tipo: tipoDe(m), estado: "pendiente" });
        aviso(`«${e.titulo}» a pendientes.`);
      } catch (err) { aviso("No se pudo añadir: " + legible(err)); boton.disabled = false; }
      return;
    }
    if (b("abre")) { const id = +b("abre").dataset.abre, e = porMedia(id); return e ? abreFicha(e.uid) : abrePrevia(L.aMedia(items.find((x) => x.id === id))); }
  };
  caja.oninput = (ev) => {
    const a = ev.target.closest("[data-apunte]");
    if (a) guarda(items.map((x) => x.id === +a.dataset.apunte ? { ...x, n: a.value } : x), 900);
  };
}

// ── Crear o ajustar ──────────────────────────────────────────────────────
let dlg = null;
export function formulario(l, alAcabar) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar";
    dlg.setAttribute("aria-label", "Lista");
    document.body.append(dlg);
  }
  const v = l || { nombre: "", descripcion: "", numerada: false, ve: "operadores" };
  dlg.innerHTML = `<form class="imp-caja panel ls-form" method="dialog">
    <header class="imp-cab"><h2 class="p-tit"><span>${l ? "Ajustes de la lista" : "Lista nueva"}</span><i>名簿</i></h2><button type="button" class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <label class="campo"><span>Nombre</span><input name="nombre" maxlength="60" required value="${esc(v.nombre)}" autocomplete="off" placeholder="Para ver con amigos, Top Ghibli…"></label>
    <label class="campo"><span>Descripción</span><textarea name="descripcion" rows="2" maxlength="280">${esc(v.descripcion)}</textarea></label>
    <label class="ic-rellena"><input type="checkbox" name="numerada" ${v.numerada ? "checked" : ""}> Numerada (un top)</label>
    <div class="campo"><span>Quién la ve</span><div class="priv-modo ls-ve">${[["yo", "Solo yo", "Nadie más"], ["operadores", "Gente", "Quien pueda ver tu archivo"], ["enlace", "Enlace público", "También sin cuenta, desde tu enlace"]].map(([k, n, d]) => `<button type="button" data-ve="${k}" class="${v.ve === k ? "on" : ""}" aria-pressed="${v.ve === k}"><i>${L.VE[k].ic}</i><b>${n}</b><small>${d}</small></button>`).join("")}</div></div>
    <div class="fi-acc"><button class="btn primario" type="submit">${l ? "Guardar" : "Crear"}</button><button type="button" class="btn" data-cierra>Cancelar</button></div></form>`;
  const f = dlg.querySelector("form");
  let ve = v.ve;
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.querySelectorAll("[data-ve]").forEach((b) => b.addEventListener("click", () => { ve = b.dataset.ve; dlg.querySelectorAll("[data-ve]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); }));
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const datos = { nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim(), numerada: f.numerada.checked, ve };
    if (!datos.nombre) return f.nombre.focus();
    const boton = f.querySelector("[type=submit]");
    boton.disabled = true;
    try { const r = l ? await L.cambia(l.id, datos) : await L.crea({ ...datos, items: [] }); dlg.close(); if (l) Object.assign(l, r); alAcabar?.(r); }
    catch (err) { aviso("No se pudo guardar: " + legible(err)); boton.disabled = false; }
  });
  dlg.showModal();
  f.nombre.focus();
}

// ── Desde la ficha: en qué listas está y añadirlo ────────────────────────
export async function enFicha(caja, m, titulo) {
  if (!caja || !m?.id || !L.hay()) return;
  let abierto = false;
  const pinta = () => {
    const ls = L.enMemoria();
    const dentro = ls ? ls.filter((l) => l.items.some((x) => x.id === m.id)) : [];
    caja.innerHTML = `<section class="fi-sec ls-ficha"><button class="btn" data-ls-abre aria-expanded="${abierto}">☰ Listas${dentro.length ? ` <small>${dentro.length}</small>` : ""}</button>
      ${abierto ? `<div class="ls-ops">${!ls ? `<div class="cargando"><span></span>Leyendo tus listas…</div>` : ls.map((l) => { const si = dentro.includes(l); return `<button class="chip ${si ? "on" : ""}" data-ls="${l.id}" aria-pressed="${si}">${si ? "✓ " : ""}${esc(l.nombre)}</button>`; }).join("") + `<button class="chip" data-ls-nueva>＋ Nueva</button>`}</div>` : ""}</section>`;
  };
  pinta();
  caja.onclick = async (ev) => {
    if (ev.target.closest("[data-ls-abre]")) {
      abierto = !abierto; pinta();
      if (abierto && !L.enMemoria()) { try { await L.propias(); } catch (err) { aviso(queFallo(err)); abierto = false; } if (caja.isConnected) pinta(); }
      return;
    }
    const meter = async (id, nombre) => { try { const si = await L.alterna(id, L.aItem(m, titulo)); aviso(si ? `«${titulo || L.aItem(m).t}» a «${nombre}».` : `Quitado de «${nombre}».`); } catch (err) { aviso(queFallo(err)); } if (caja.isConnected) pinta(); };
    const b = ev.target.closest("[data-ls]");
    if (b) { b.disabled = true; return meter(b.dataset.ls, L.enMemoria().find((x) => x.id === b.dataset.ls)?.nombre || ""); }
    if (ev.target.closest("[data-ls-nueva]")) formulario(null, (l) => meter(l.id, l.nombre));
  };
}
