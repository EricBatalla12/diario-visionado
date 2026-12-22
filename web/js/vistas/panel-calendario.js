// Editar perfil → Cuenta → «Calendario en tu móvil» (1.0, E). Un enlace secreto
// (/api/cal/<token>.ics) para suscribirse desde Google Calendar o el iPhone: los
// próximos episodios de lo que tienes en Viendo. La base de datos guarda solo la
// huella del token, así que el enlace se enseña una vez, al crearlo; si lo
// pierdes, se cambia (el de antes deja de valer). Sin la migración, no sale.
import { esc, aviso, pregunta, legible, queFallo } from "../ui.js";
import { calendarioEstado, calendarioCrea, calendarioQuita } from "../nube.js";

const CAB = `<h2 class="p-tit"><span>Calendario en tu móvil</span><i>暦</i></h2>`;
const fecha = (iso) => iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : "";
const enlaces = (token) => {
  const url = `${location.origin}/api/cal/${token}.ics`, webcal = url.replace(/^https?:/, "webcal:");
  return { url, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
};

export async function panel(caja) {
  if (!caja) return;
  caja.innerHTML = `${CAB}<div class="cargando"><span></span>Mirando…</div>`;
  let estado;
  try { estado = await calendarioEstado(); }
  catch (err) { caja.innerHTML = `${CAB}<p class="ac-error">▲ No se pudo leer: ${esc(legible(err))}</p>`; return; }
  if (!caja.isConnected) return;
  if (!estado) { caja.hidden = true; return; }   // sin la migración
  let nuevo = null, ocupado = false;
  const pinta = () => {
    const e = nuevo && enlaces(nuevo);
    caja.innerHTML = `${CAB}
      <p class="priv-nota cal-que">Los episodios de lo que tienes en <b>Viendo</b>, en el calendario de tu móvil, con aviso cuando sale cada uno.</p>
      ${e ? `<div class="cal-nuevo" data-cal-nuevo>
          <p class="cal-ojo"><b>Este es tu enlace.</b> Solo se enseña ahora: guárdalo o añádelo ya. No lo compartas: quien lo tenga ve lo que tienes en Viendo.</p>
          <div class="cal-url"><input readonly value="${esc(e.url)}" aria-label="Enlace de tu calendario" data-cal-url><button class="btn" data-cal-copia>Copiar</button></div>
          <div class="fi-acc cal-acc">
            <a class="btn primario" href="${esc(e.google)}" target="_blank" rel="noopener" data-cal-google>＋ Google Calendar</a>
            <a class="btn" href="${esc(e.webcal)}" data-cal-webcal>＋ iPhone, Mac u Outlook</a>
          </div>
          <p class="priv-nota cal-ayuda">En Android, con Google Calendar: abre el enlace de Google en el navegador (desde la app no se pueden añadir calendarios por enlace). En el iPhone: Ajustes → Calendario → Cuentas → Añadir cuenta → Otra → Añadir calendario suscrito, y pega el enlace.</p>
        </div>` : ""}
      ${estado.tiene ? `<p class="cal-estado" data-cal-estado>✓ Tienes un enlace desde el ${esc(fecha(estado.creado))}${estado.usado ? ` · tu calendario lo pidió por última vez el ${esc(fecha(estado.usado))}` : " · aún no lo ha pedido ningún calendario"}.</p>
        <div class="fi-acc"><button class="btn" data-cal-cambia>↺ Cambiar el enlace</button><button class="btn peligro" data-cal-quita>Quitarlo</button></div>
        <p class="priv-nota">Si lo has perdido o se lo has pasado a alguien, cámbialo: el de antes deja de valer.</p>`
      : `<div class="fi-acc"><button class="btn primario" data-cal-crea>暦 Crear mi enlace</button></div>`}`;
  };
  pinta();
  const crea = async (cambia) => {
    if (cambia && !await pregunta("¿Cambiar el enlace?", { texto: "El de ahora deja de valer: tendrás que añadir el nuevo a tu calendario.", si: "Cambiarlo" })) return;
    ocupado = true;
    try {
      nuevo = await calendarioCrea();
      estado = { tiene: true, creado: new Date().toISOString(), usado: null };
      aviso(cambia ? "Enlace cambiado: el de antes ya no vale." : "Enlace creado: añádelo a tu calendario.");
    } catch (err) { aviso(queFallo(err)); }
    ocupado = false; pinta();
    caja.querySelector("[data-cal-nuevo]")?.scrollIntoView({ block: "nearest" });
  };
  caja.onclick = async (ev) => {
    if (ocupado) return;
    if (ev.target.closest("[data-cal-crea]")) return crea(false);
    if (ev.target.closest("[data-cal-cambia]")) return crea(true);
    if (ev.target.closest("[data-cal-copia]")) {
      const i = caja.querySelector("[data-cal-url]");
      try { await navigator.clipboard.writeText(i.value); aviso("Enlace copiado."); }
      catch { i.select(); aviso("Selecciónalo y cópialo a mano."); }
      return;
    }
    if (ev.target.closest("[data-cal-quita]")) {
      if (!await pregunta("¿Quitar el enlace?", { texto: "Tu calendario dejará de recibir los episodios.", si: "Quitarlo", peligro: true })) return;
      ocupado = true;
      try { await calendarioQuita(); nuevo = null; estado = { tiene: false, creado: null, usado: null }; aviso("Enlace quitado."); }
      catch (err) { aviso(queFallo(err)); }
      ocupado = false; pinta();
    }
  };
}
