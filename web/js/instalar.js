// «Instalar KIROKU» (1.0, S; Eric lo pidió dos veces). La web ya se podía
// instalar (manifest.webmanifest), pero no se decía en ningún sitio.
// · Chrome y Android avisan con `beforeinstallprompt`: se guarda y el botón abre
//   el aviso de instalar de verdad.
// · El iPhone (Safari) no tiene ese aviso: tres pasos (Compartir → Añadir a la
//   pantalla de inicio).
// · Si ya está instalada (se abre como app), no sale nada.
// Va en el menú ⋮ y, una sola vez, en Hoy (en el móvil).
import { aviso } from "./ui.js";

let aviso_ = null;      // el evento del navegador, para lanzarlo al pulsar
const oyentes = new Set();
export const alCambiar = (fn) => (oyentes.add(fn), () => oyentes.delete(fn));
const avisa = () => oyentes.forEach((fn) => fn());

addEventListener("beforeinstallprompt", (ev) => { ev.preventDefault(); aviso_ = ev; avisa(); });
addEventListener("appinstalled", () => { aviso_ = null; avisa(); aviso("KIROKU instalado. Ya lo tienes entre tus apps."); });

export const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// Si tiene sentido ofrecerlo: con el aviso del navegador o en un iPhone
// En la visita (1.0, AA) no: instalaría la web de verdad, no la visita
export const puede = () => !location.pathname.startsWith("/visita/") && !instalada() && (Boolean(aviso_) || esIOS());

export async function abre() {
  if (aviso_) {
    const e = aviso_;
    aviso_ = null;
    try { await e.prompt(); const r = await e.userChoice; if (r?.outcome !== "accepted") aviso_ = e; } catch {}
    avisa();
    return;
  }
  explica();
}

// Sin aviso del navegador: los pasos a mano
function explica() {
  const ios = esIOS();
  const pasos = ios
    ? ["Pulsa <b>Compartir</b> (el cuadrado con la flecha, abajo en Safari).", "Baja y elige <b>«Añadir a la pantalla de inicio»</b>.", "Pulsa <b>Añadir</b>: KIROKU queda con su icono, como una app."]
    : ["Abre el menú del navegador (<b>⋮</b> o <b>⋯</b>).", "Busca <b>«Instalar KIROKU»</b> o <b>«Añadir a la pantalla de inicio»</b>.", "Confírmalo: KIROKU queda con su icono, como una app."];
  const d = document.createElement("dialog");
  d.className = "aviso-modal inst-pasos";
  d.setAttribute("aria-labelledby", "inst-tit");
  d.innerHTML = `<div class="am-cab"><i aria-hidden="true">装</i><h2 id="inst-tit">Instalar KIROKU</h2></div>
    <p>KIROKU es una web, pero se instala como una app: se abre a pantalla completa y funciona sin conexión.</p>
    <ol class="inst-l">${pasos.map((x, i) => `<li><b class="inst-n">${i + 1}</b><span>${x}</span></li>`).join("")}</ol>
    ${ios ? "" : `<p class="tenue">Si tu navegador no lo ofrece, prueba desde Chrome.</p>`}
    <div class="fi-acc"><button class="btn primario" data-ok>Entendido</button></div>`;
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.querySelector("[data-ok]").addEventListener("click", () => d.close());
  d.showModal();
}

// La franja de Hoy: una vez, en el móvil, si se puede instalar
const CLAVE = "kiroku:instalar-visto";
export function franja() {
  if (!puede() || !matchMedia("(max-width: 900px)").matches) return "";
  try { if (localStorage.getItem(CLAVE)) return ""; } catch { return ""; }
  return `<div class="inst-franja"><i aria-hidden="true">装</i><span><b>Instala KIROKU</b><small>Con su icono, a pantalla completa y sin conexión.</small></span>
    <button class="btn primario" data-instala>Instalar</button><button class="inst-x" data-instala-no aria-label="No, gracias">✕</button></div>`;
}
export function conecta(raiz) {
  const f = raiz.querySelector(".inst-franja");
  if (!f) return;
  const fuera = () => { try { localStorage.setItem(CLAVE, "1"); } catch {} f.remove(); };
  f.querySelector("[data-instala]").addEventListener("click", () => { fuera(); abre(); });
  f.querySelector("[data-instala-no]").addEventListener("click", fuera);
}
