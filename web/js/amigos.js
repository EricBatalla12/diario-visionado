// AMIGOS 友達 (0.9.4, B10): solicitudes que hay que aceptar y la lista de
// amigos. La privacidad («todos / amigos / nadie» para el archivo, los
// comentarios, las recomendaciones y las fotos) la impone la base de datos;
// aquí solo se lleva quién es quién para pintar botones y el buzón.
//
// Se lee con el sondeo del buzón (recos.js): al arrancar, al volver a la
// pestaña y cada pocos minutos. La lista de amigos es privada: solo la ves tú.
import { esc, aviso, pregunta, queFallo } from "./ui.js";
import { yoMismo } from "./almacen.js";
import { amistades, pideAmistad, aceptaAmistad, quitaAmistad, hay094 } from "./nube.js";

let filas = null;      // null = sin leer (o la base de datos aún no tiene amigos)
let hay = false;       // la base de datos tiene la tabla
const oyentes = new Set();
export const escucha = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());

// Cada fila, vista desde mí: el otro, si la pedí yo y si está aceptada
const deFila = (f) => {
  const yo = yoMismo().id, mia = f.de === yo;
  return { otro: mia ? f.perfil_para : f.perfil_de, id: mia ? f.para : f.de, mia, aceptada: f.aceptada, creado: f.creado };
};
const todas = () => (filas || []).map(deFila).filter((f) => f.otro);
export const hayAmigos = () => hay && hay094();
export const leido = () => filas !== null;
export const amigos = () => todas().filter((f) => f.aceptada).sort((a, b) => a.otro.nombre.localeCompare(b.otro.nombre, "es"));
export const recibidas = () => todas().filter((f) => !f.aceptada && !f.mia);
export const enviadas = () => todas().filter((f) => !f.aceptada && f.mia);
export const cuenta = () => recibidas().length;
export const esAmigo = (id) => todas().some((f) => f.id === id && f.aceptada);
// 'amigos' | 'enviada' | 'recibida' | null
export function relacion(id) {
  const f = todas().find((x) => x.id === id);
  return !f ? null : f.aceptada ? "amigos" : f.mia ? "enviada" : "recibida";
}

let enCurso = null;
export function lee() {
  if (!hay094()) return Promise.resolve();
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const antes = filas ? new Set(recibidas().map((f) => f.id)) : null;
    try {
      const l = await amistades();
      hay = l !== null;
      filas = l || [];
    } catch { return; } finally { enCurso = null; }
    // Aviso de solicitudes nuevas desde la última lectura (no al arrancar)
    const nuevas = antes ? recibidas().filter((f) => !antes.has(f.id)) : [];
    if (nuevas.length === 1) aviso(`${nuevas[0].otro.nombre} quiere ser tu amigo.`, { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/buzon/amigos"; } });
    else if (nuevas.length > 1) aviso(`${nuevas.length} solicitudes de amistad nuevas.`, { tipo: "logro", accion: "Ver", alPulsar: () => { location.hash = "#/buzon/amigos"; } });
    avisa();
  })();
  return enCurso;
}

// ── Acciones ─────────────────────────────────────────────────────────────
let ocupado = false;
async function haz(fn) {
  if (ocupado) return;
  ocupado = true;
  try { await fn(); } catch (err) { aviso(queFallo(err)); }
  ocupado = false;
  await lee();
}
export const pide = (p) => haz(async () => {
  const r = await pideAmistad(p.id);
  aviso(r === "amigos" ? `${p.nombre} y tú ya sois amigos.` : `Solicitud enviada a ${p.nombre}.`);
});
export const acepta = (p) => haz(async () => { await aceptaAmistad(p.id); aviso(`${p.nombre} y tú ya sois amigos.`); });
// Rechazar, cancelar o dejar de ser amigos (con confirmación en lo último)
export const quita = (p, que) => haz(async () => {
  if (que === "amigos" && !await pregunta(`¿Dejar de ser amigo de ${p.nombre}?`, { texto: "Dejaréis de ver lo que solo enseñáis a los amigos.", si: "Dejar de ser amigos", peligro: true })) return;
  await quitaAmistad(yoMismo().id, p.id);
  aviso({ amigos: `Ya no eres amigo de ${p.nombre}.`, enviada: "Solicitud cancelada.", recibida: "Solicitud rechazada." }[que] || "Hecho.");
});

// ── Botón para un perfil (perfil de otro, archivo cerrado, Gente) ────────
// `p`: { id, alias, nombre }. Devuelve "" si no toca (tú mismo, sin amigos).
export function boton(p, { corto = false } = {}) {
  if (!hayAmigos() || !p || p.id === yoMismo().id) return "";
  const r = relacion(p.id), d = `data-amistad="${esc(p.id)}" data-nombre="${esc(p.nombre)}"`;
  if (r === "amigos") return `<button class="btn am-boton am-si" ${d} data-que="amigos" title="Pulsa para dejar de ser amigos"><i>友</i>${corto ? "Amigos" : "Sois amigos"}</button>`;
  if (r === "enviada") return `<button class="btn am-boton am-espera" ${d} data-que="enviada" title="Pulsa para cancelarla"><i>待</i>${corto ? "Enviada" : "Solicitud enviada"}</button>`;
  if (r === "recibida") return `<span class="am-par"><button class="btn primario am-boton" ${d} data-que="acepta"><i>友</i>Aceptar amistad</button><button class="btn" ${d} data-que="recibida">Rechazar</button></span>`;
  return `<button class="btn am-boton" ${d} data-que="pide"><i>＋</i>${corto ? "Amistad" : "Pedir amistad"}</button>`;
}
// Conecta los botones de `raiz`; `despues` se llama al terminar (para repintar)
export function conecta(raiz, despues = () => {}) {
  raiz.querySelectorAll("[data-amistad]").forEach((b) => b.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const p = { id: b.dataset.amistad, nombre: b.dataset.nombre }, que = b.dataset.que;
    b.disabled = true;
    if (que === "pide") await pide(p);
    else if (que === "acepta") await acepta(p);
    else await quita(p, que);
    despues();
  }));
}
