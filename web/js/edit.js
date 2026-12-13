// El edit de la Eclipse (Eric, 13-12: «que la Eclipse tenga una vitrina
// apartada y con un botón de play se inicie un TikTok; antes, una animación
// muy guapa de la Eclipse acercándose»).
//
// · El vídeo lo pone el admin (Admin → Usuarios) y solo es un enlace: TikTok
//   o YouTube. En la base de datos va la red y el id del vídeo (tabla `edits`,
//   kiroku_edit), nunca un archivo: Supabase gratis no da para vídeos y
//   alojar clips de anime sería repartirlos.
// · Se ve con el reproductor oficial de cada uno (TikTok: player/v1; YouTube:
//   youtube-nocookie, que no deja cookies hasta que se le da a reproducir), y
//   se le habla por postMessage para que empiece solo y con sonido al acabar
//   la animación.
// · La animación: la carta es el sol, la luna la tapa, sale la corona con el
//   anillo de diamante y la sombra de la luna se abre en la pantalla 9:16 del
//   vídeo. Tocar la salta; sin animaciones, directo a la pantalla.
// · Los enlaces cortos de TikTok (vm.tiktok.com, los de «Compartir») los
//   convierte el Worker (/api/tiktok): el navegador no puede seguirlos.
// · Medido el 13-12: TikTok tiene un cupo diario por conexión para su
//   reproductor (429 «request quota exceeded» hasta las 00:00 UTC). Si salta,
//   se dice y se deja el enlace para verlo en TikTok.
//
// Sin la migración 2026-12-18-edit-eclipse.sql no hay tabla: `hay()` da false,
// la vitrina sale sin botón y el admin, sin el campo.
import { sb, traduce } from "./nube.js";
import { esc, reducido } from "./ui.js";

let con = true;
const sinTabla = (e) => ["PGRST205", "PGRST202", "42P01"].includes(e?.code) || /Could not find the (table|function)/.test(e?.message || "");
const falla = (error) => { if (sinTabla(error)) { con = false; return true; } return false; };
export const hay = () => con;

// ── Los enlaces ──────────────────────────────────────────────────────────
const VALE = { tt: /^\d{8,25}$/, yt: /^[\w-]{11}$/ };
const vale = (v) => Boolean(v && VALE[v.de]?.test(v.id || ""));
// TikTok con la dirección larga; YouTube: Shorts, youtu.be, watch?v= o embed
export function videoDe(url) {
  url = String(url || "").trim();
  let m = url.match(/^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@[\w.-]*\/video\/(\d{8,25})(?:[/?#]|$)/);
  if (m) return { de: "tt", id: m[1] };
  m = url.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:shorts\/|watch\?(?:[^#]*&)?v=|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[/?&#]|$)/);
  if (m) return { de: "yt", id: m[1] };
  return null;
}
export const esCorto = (url) => /^https?:\/\/(?:(?:vm|vt)\.tiktok\.com\/|(?:www\.|m\.)?tiktok\.com\/t\/)[A-Za-z0-9]{4,24}\/?(?:[?#].*)?$/.test(String(url || "").trim());
// Lo que se pega en el admin → { de, id }. Lanza un error con lo que pasa.
export async function resuelve(url) {
  url = String(url || "").trim();
  const v = videoDe(url);
  if (v) return v;
  if (!esCorto(url)) throw new Error("Eso no es un enlace de vídeo. Vale el de TikTok (el de «Compartir» o tiktok.com/@usuario/video/…) o uno de YouTube (Shorts, youtu.be o watch?v=).");
  let r = null;
  try { r = await fetch(`/api/tiktok?u=${encodeURIComponent(url)}`); } catch { /* sin red */ }
  // El Worker contesta siempre en JSON; si no (en local no hay Worker, o sin
  // red), no se puede
  if (!r?.headers.get("content-type")?.includes("json")) throw new Error("Ahora no se puede abrir el enlace corto (en local no se puede nunca). Ábrelo y pega la dirección larga.");
  const d = await r.json().catch(() => null);
  if (r.ok && VALE.tt.test(d?.id || "")) return { de: "tt", id: d.id };
  throw new Error("Ese enlace corto no lleva a un vídeo de TikTok. Ábrelo y pega la dirección larga.");
}
export const sitio = (v) => v.de === "tt" ? "TikTok" : "YouTube";
export const enlace = (v) => v.de === "tt" ? `https://www.tiktok.com/@/video/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
const ORIGEN = { tt: "https://www.tiktok.com", yt: "https://www.youtube-nocookie.com" };
const fuente = (v) => v.de === "tt"
  ? `${ORIGEN.tt}/player/v1/${v.id}?autoplay=0&music_info=0&description=0&rel=0&native_context_menu=0&closed_caption=0`
  : `${ORIGEN.yt}/embed/${v.id}?enablejsapi=1&playsinline=1&rel=0&controls=1&origin=${encodeURIComponent(location.origin)}`;

// ── Los datos ────────────────────────────────────────────────────────────
// El edit de alguien (o null)
export async function de(usuario) {
  if (!con || !usuario) return null;
  const { data, error } = await sb.from("edits").select("red, video").eq("usuario", usuario).maybeSingle();
  if (error) { if (falla(error)) return null; throw traduce(error); }
  const v = data ? { de: data.red, id: data.video } : null;
  return vale(v) ? v : null;
}
// Para el admin: quién tiene la Eclipse (usuario → id del título) y los edits
// puestos (usuario → { de, id }). null sin la migración.
export async function paraAdmin() {
  if (!con) return null;
  const [e, c] = await Promise.all([sb.from("edits").select("usuario, red, video"), sb.rpc("kiroku_eclipses")]);
  for (const { error } of [e, c]) if (error) { if (falla(error)) return null; throw traduce(error); }
  return {
    edits: new Map(e.data.map((x) => [x.usuario, { de: x.red, id: x.video }]).filter(([, v]) => vale(v))),
    eclipses: new Map(c.data.map((x) => [x.usuario, x.media_id])),
  };
}
// Poner (v = { de, id }) o quitar (v = null). Solo el admin.
export async function pon(usuario, v) {
  const { error } = await sb.rpc("kiroku_edit", { p_usuario: usuario, p_red: v ? v.de : null, p_video: v ? v.id : null });
  if (error) {
    if (falla(error)) throw new Error("Falta ejecutar la migración 2026-12-18-edit-eclipse.sql.");
    if (/kiroku_edit: el vídeo/.test(error.message)) throw new Error("Ese vídeo no es válido.");
    throw traduce(error);
  }
}

// ── La animación y el reproductor ────────────────────────────────────────
// Cada reproductor habla a su manera: TikTok con objetos {type, value,
// "x-tiktok-player"}; YouTube con texto JSON {event, func}
function manda(f, v, que) {
  if (v.de === "tt") f.contentWindow?.postMessage({ type: que, value: null, "x-tiktok-player": true }, ORIGEN.tt);
  else f.contentWindow?.postMessage(JSON.stringify({ event: "command", func: { play: "playVideo", unMute: "unMute" }[que], args: [] }), ORIGEN.yt);
}
const estrellas = () => Array.from({ length: 70 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--t:${Math.round(Math.random() * 2000)}ms"></i>`).join("");
// Solo portadas de AniList (vienen de una carta, ya saneada, pero por si acaso)
const portadaVale = (u) => /^https:\/\/s\d+\.anilist\.co\/[\w./-]+$/.test(u || "") ? u : "";

// v: el vídeo; nombre: de quién es; portada y titulo: los de su carta Eclipse
export function abre({ v, nombre, portada, titulo }) {
  if (!vale(v)) return;
  document.querySelector("dialog.ecp")?.remove();
  const dlg = document.createElement("dialog"), ya = reducido(), s = sitio(v), p = portadaVale(portada);
  dlg.className = "ecp" + (ya ? " ya abierto" : "");
  dlg.setAttribute("aria-label", `El edit de ${nombre}`);
  dlg.innerHTML = `<div class="ec-cielo" aria-hidden="true">${estrellas()}</div>
    <div class="ecp-escena" ${p ? `style="--portada:url('${esc(p)}')"` : ""}>
      <div class="ecp-corona" aria-hidden="true"></div>
      <div class="ecp-sol" aria-hidden="true"></div>
      <div class="ecp-luna"><span class="ecp-carga" aria-hidden="true">蝕</span>
        <iframe title="Edit de ${esc(nombre)} en ${s}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" src="${esc(fuente(v))}"></iframe></div>
      <div class="ecp-diamante" aria-hidden="true"></div>
      <div class="ecp-filo" aria-hidden="true"></div>
      <div class="ecp-texto" aria-hidden="true"><b>蝕</b><span>El edit de ${esc(nombre)}</span></div>
    </div>
    <button class="ecp-cierra" aria-label="Cerrar">✕</button>
    <button class="ecp-salta">Toca para saltar</button>
    <p class="ecp-pie">${titulo ? `<span>${esc(titulo)}</span>` : ""}<a href="${esc(enlace(v))}" target="_blank" rel="noopener">Ver en ${s}</a></p>`;
  document.body.append(dlg);
  const $ = (q) => dlg.querySelector(q), f = $("iframe"), desde = document.activeElement;
  let listo = false, abierto = ya, empezado = false, error = 0;
  // El fallo se cuenta cuando la pantalla ya está abierta (no dentro de la luna)
  const avisaError = () => {
    if (!error || !abierto || $(".ecp-aviso")) return;
    const a = document.createElement("p");
    a.className = "ecp-aviso";
    a.innerHTML = error === 3002 ? "Toca el vídeo para empezar."
      : [1001, 100, 101, 150].includes(error) ? `Este vídeo ya no está en ${s}, o no deja verlo fuera. <a href="${esc(enlace(v))}" target="_blank" rel="noopener">Ábrelo en ${s}</a>.`
      : `${s} no deja verlo aquí ahora mismo. <a href="${esc(enlace(v))}" target="_blank" rel="noopener">Ábrelo en ${s}</a>.`;
    if (error !== 3002) f.remove();
    $(".ecp-luna").append(a);
  };
  const empieza = () => {
    if (!listo || !abierto || empezado) return;
    empezado = true;
    manda(f, v, "unMute"); manda(f, v, "play");
  };
  const alAbrir = () => { if (abierto) return; abierto = true; dlg.classList.add("abierto"); empieza(); avisaError(); };
  $(".ecp-luna").addEventListener("animationend", (e) => { if (e.animationName === "ecpAbre") alAbrir(); });
  const salta = () => { dlg.classList.add("ya"); alAbrir(); };
  $(".ecp-salta").addEventListener("click", salta);
  $(".ecp-escena").addEventListener("click", () => { if (!abierto) salta(); });
  // YouTube no cuenta nada hasta que se le dice que escuchas
  if (v.de === "yt") f.addEventListener("load", () => f.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), ORIGEN.yt));
  const oye = (e) => {
    if (e.origin !== ORIGEN[v.de] || e.source !== f.contentWindow) return;
    if (v.de === "tt") {
      if (!e.data?.["x-tiktok-player"]) return;
      const { type, value } = e.data;
      if (type === "onPlayerReady") { listo = true; dlg.classList.add("listo"); empieza(); }
      if (type === "onPlayerError") { error = +value?.errorCode || 1; dlg.classList.add("listo"); avisaError(); }
      if (type === "onStateChange" && value === 1) dlg.classList.add("sonando");
    } else {
      let d;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.event === "onReady" || d?.event === "initialDelivery") { listo = true; dlg.classList.add("listo"); empieza(); }
      if (d?.event === "onError") { error = +d.info || 1; dlg.classList.add("listo"); avisaError(); }
      if (d?.event === "infoDelivery" && d.info?.playerState === 1) dlg.classList.add("sonando");
    }
  };
  addEventListener("message", oye);
  const cierra = () => {
    removeEventListener("message", oye);
    dlg.classList.add("fuera");
    setTimeout(() => { if (dlg.open) dlg.close(); dlg.remove(); }, ya ? 0 : 300);
    if (desde?.isConnected) desde.focus({ preventScroll: true });
  };
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); cierra(); });   // Esc
  $(".ecp-cierra").addEventListener("click", cierra);
  dlg.showModal();
  $(".ecp-cierra").focus();
  return dlg;
}
