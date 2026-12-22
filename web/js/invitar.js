// Invitaciones con recompensa (0.9.6). El código es el @alias de quien invita:
// va en el enlace (?inv=alias) o se escribe al registrarse (o en los 7 primeros
// días, desde Gente). Cuando el invitado llega a 10 títulos que no sean
// pendientes, 5 tickets para cada uno. Todo lo comprueba y lo cobra la base de
// datos (kiroku_invitaciones); aquí solo se guarda el enlace hasta el registro
// y se avisa.
import { invitaciones, invitadoPor, hay096 } from "./nube.js";
import { aplicaGacha, yoMismo, propias, escucha as escuchaArchivo } from "./almacen.js";
import { aviso, esc, queFallo } from "./ui.js";

const CLAVE = "kiroku:inv";
const VALE = 30 * 864e5;   // el enlace se recuerda 30 días en este navegador
export const TITULOS = 10, TICKETS = 5, TOPE = 10;
const valido = (a) => /^[a-z0-9_]{3,20}$/.test(a);

// Al arrancar, antes que nada: ?inv=alias se guarda y se quita de la dirección
export function capturaEnlace() {
  const q = new URLSearchParams(location.search);
  if (!q.has("inv")) return;
  const alias = String(q.get("inv") || "").toLowerCase().replace(/^@/, "");
  if (valido(alias)) try { localStorage.setItem(CLAVE, JSON.stringify({ alias, t: Date.now() })); } catch {}
  q.delete("inv");
  const resto = q.toString();
  history.replaceState(null, "", location.pathname + (resto ? `?${resto}` : "") + location.hash);
}
// El alias del enlace que abriste (si es de hace menos de 30 días)
export function delEnlace() {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (x && valido(x.alias) && Date.now() - x.t < VALE) return x.alias;
  } catch {}
  return null;
}
const olvida = () => { try { localStorage.removeItem(CLAVE); } catch {} };
// Lo que se escribe al registrarse se apunta al arrancar (hace falta el perfil)
export function guardaEscrito(alias) {
  const a = String(alias || "").trim().toLowerCase().replace(/^@/, "");
  try { if (valido(a)) localStorage.setItem(CLAVE, JSON.stringify({ alias: a, t: Date.now(), escrito: true })); else if (!a) localStorage.removeItem(CLAVE); } catch {}
}
const escrito = () => { try { return Boolean(JSON.parse(localStorage.getItem(CLAVE) || "null")?.escrito); } catch { return false; } };
export const enlace = (alias) => `${location.origin}${location.pathname}?inv=${encodeURIComponent(alias)}`;

let estado = null, leyendo = null;
const oyentes = new Set();
export const escucha = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const actual = () => estado;
const avisa = () => oyentes.forEach((f) => { try { f(estado); } catch {} });
const arroba = (p) => p ? `@${p.alias}` : "quien te invitó";

// Lee el estado (y la base de datos cobra lo que ya esté cumplido)
export function lee() {
  if (!hay096()) return Promise.resolve(null);
  leyendo ||= invitaciones().then((e) => {
    estado = e;
    if (e?.ahora?.length) { if (e.gacha) aplicaGacha({ gacha: e.gacha }); cumplidas(e); }
    avisa();
    return e;
  }).catch(() => estado).finally(() => { leyendo = null; });
  return leyendo;
}

// Las que se acaban de cobrar: un aviso por cada una
function cumplidas(e) {
  const yo = yoMismo();
  for (const id of e.ahora) {
    if (id === yo.id) { aviso(`¡Invitación cumplida! Ya tienes ${TITULOS} títulos: +${TICKETS} tickets para ti y para ${arroba(e.invita)}.`, { dura: 9000, accion: "Al Gacha", alPulsar: () => { location.hash = "#/gacha"; } }); continue; }
    const p = e.invitados.find((x) => x.id === id);
    if (!p) continue;
    // Las cobradas por orden: de la undécima en adelante, solo para el invitado
    const puesto = e.invitados.filter((x) => x.cobrada).sort((a, b) => Date.parse(a.cobrada) - Date.parse(b.cobrada)).findIndex((x) => x.id === id) + 1;
    aviso(puesto > TOPE ? `@${p.alias} ha llegado a ${TITULOS} títulos: ${TICKETS} tickets para @${p.alias} (tú ya cobraste ${TOPE} invitaciones).`
      : `@${p.alias} ha llegado a ${TITULOS} títulos: +${TICKETS} tickets para ti y para @${p.alias}.`, { dura: 9000, accion: "Al Gacha", alPulsar: () => { location.hash = "#/gacha"; } });
  }
}

// Apuntar quién te invitó (al registrarte, desde el enlace o a mano)
export async function apunta(alias, { callado = false } = {}) {
  const a = String(alias || "").trim().toLowerCase().replace(/^@/, "");
  if (!valido(a)) throw new Error("El alias va en minúsculas, números o _, de 3 a 20 caracteres.");
  const p = await invitadoPor(a);
  olvida();
  if (!p) return null;
  if (!callado) aviso(`Te ha invitado @${p.alias}. Cuando tengas ${TITULOS} títulos, ${TICKETS} tickets para cada uno.`, { dura: 8000 });
  await lee();
  return p;
}

// Tras arrancar: el estado, el enlace pendiente (si aún se puede) y vigilar el
// archivo para cobrar en cuanto llegues a los 10
export async function arranca() {
  if (!hay096() || location.pathname.startsWith("/visita/")) return;   // en la visita (1.0, AA) no se invita
  const e = await lee();
  if (!e) return;
  const pendiente = delEnlace();
  if (pendiente) {
    const aMano = escrito();
    // Lo del enlace, sin avisar si falla; lo escrito al registrarse, sí
    if (!e.invita && Date.parse(e.plazo) > Date.now() && pendiente !== yoMismo().alias)
      await apunta(pendiente).catch((err) => { olvida(); if (aMano) aviso(`${queFallo(err)} Puedes apuntarlo desde Gente.`, { dura: 9000 }); });
    else olvida();
  }
  escuchaArchivo(() => {
    const x = estado;
    if (!x?.invita || x.mia?.cobrada || leyendo) return;
    if (propias().filter((p) => p.estado !== "pendiente").length >= TITULOS) lee();
  });
}

// ── Panel de Gente ───────────────────────────────────────────────────────
const avatar = (p) => p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="av-ini">${esc((p.nombre?.[0] || "?").toUpperCase())}</span>`;
const barra = (n) => `<span class="inv-barra" role="img" aria-label="${Math.min(n, TITULOS)} de ${TITULOS} títulos"><i style="width:${Math.min(100, n / TITULOS * 100)}%"></i></span>`;

export function panel(e = estado) {
  if (!e || location.pathname.startsWith("/visita/")) return "";
  const yo = yoMismo(), url = enlace(yo.alias);
  const cobradas = e.invitados.filter((x) => x.cobrada).length;
  const puede = !e.invita && Date.parse(e.plazo) > Date.now();
  // 22-12 (Eric: Gente más corta): el enlace y la lista, plegados; abiertos si
  // tienes invitados a medias o aún puedes decir quién te invitó
  const abierto = puede || e.invitados.some((x) => !x.cobrada) || (e.invita && !e.mia?.cobrada);
  return `<section class="panel inv" aria-labelledby="inv-tit">
    <div class="inv-cab"><i class="inv-jp" aria-hidden="true">招</i>
      <div><h2 class="inv-tit" id="inv-tit">Invita a un amigo</h2>
      <p>Cuando llegue a <b>${TITULOS} títulos</b>, <b>${TICKETS} tickets</b> para cada uno.</p></div></div>
    <details class="pv-mas inv-plegable" ${abierto ? "open" : ""}><summary>Mi enlace${e.invitados.length ? ` y mis invitados (${e.invitados.length})` : ""}</summary>
    <div class="inv-enlace"><input readonly value="${esc(url)}" aria-label="Tu enlace para invitar" data-inv-url>
      <button class="btn" data-inv-copia>Copiar</button>${navigator.share ? `<button class="btn" data-inv-comparte>Compartir</button>` : ""}</div>
    <p class="inv-nota">Tu código es tu alias, <b>@${esc(yo.alias)}</b>: también vale que lo escriba al registrarse.</p>
    ${e.invitados.length ? `<ul class="inv-lista">${e.invitados.map((p) => `<li class="${p.cobrada ? "hecha" : ""}">
        <a href="#/@${esc(p.alias)}" class="inv-av">${avatar(p)}</a><a href="#/@${esc(p.alias)}" class="inv-alias">@${esc(p.alias)}</a>
        ${p.cobrada ? `<b class="inv-ok">✓ +${TICKETS}</b>` : `${barra(p.cuenta)}<small>${p.cuenta}/${TITULOS}</small>`}</li>`).join("")}</ul>
      <p class="inv-nota">${cobradas ? `Llevas ${cobradas} de ${TOPE} invitaciones cobradas.` : "Cuentan los títulos que no son pendientes."}${cobradas >= TOPE ? " Ya no sumas más tickets por invitar, pero tus invitados sí." : ""}</p>` : ""}
    ${e.invita ? `<p class="inv-mia">Te invitó <a href="#/@${esc(e.invita.alias)}">@${esc(e.invita.alias)}</a>
        ${e.mia?.cobrada ? `<b class="inv-ok">✓ cumplida</b>` : `${barra(e.mia?.cuenta || 0)}<small>${e.mia?.cuenta || 0}/${TITULOS} títulos</small>`}</p>`
      : puede ? `<form class="inv-form" data-inv-form><label for="inv-quien">¿Te invitó alguien?</label>
        <span class="campo-busca"><span>@</span><input id="inv-quien" name="alias" maxlength="21" autocomplete="off" spellcheck="false" placeholder="su alias"></span>
        <button class="btn" type="submit">Apuntar</button></form>` : ""}
    </details>
  </section>`;
}

export function conectaPanel(caja, repinta) {
  const url = caja.querySelector("[data-inv-url]")?.value;
  caja.querySelector("[data-inv-copia]")?.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(url); aviso("Enlace copiado."); }
    catch { caja.querySelector("[data-inv-url]").select(); aviso("Cópialo a mano: está seleccionado."); }
  });
  caja.querySelector("[data-inv-comparte]")?.addEventListener("click", () => {
    navigator.share({ title: "KIROKU 記録", text: `Apunta tu anime y manga conmigo en KIROKU. Con mi enlace, ${TICKETS} tickets para cada uno cuando tengas ${TITULOS} títulos.`, url }).catch(() => {});
  });
  caja.querySelector("[data-inv-form]")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget, b = f.querySelector("button");
    b.disabled = true;
    try { await apunta(f.alias.value); repinta(); }
    catch (err) { aviso(queFallo(err)); b.disabled = false; }
  });
}
