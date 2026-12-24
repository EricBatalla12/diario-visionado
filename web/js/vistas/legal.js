// Privacidad y aviso legal (1.0, P). Se ve sin cuenta (#/privacidad), como el
// enlace público: app.js la abre antes de mirar la sesión. Los enlaces la abren
// en otra pestaña, así no se mezcla con la sesión de la web.
//
// Lo que dice está sacado del código y de la base de datos (18-12-2026): qué se
// guarda (esquema.sql), quién lo ve (las reglas de lectura), con quién se habla
// (la CSP de index.html) y qué borra «Borrar cuenta». Si cambia algo de eso,
// hay que cambiar esto. No es asesoría legal: que lo revise alguien que sepa.
import { esc } from "../ui.js";
import { sesionGuardada } from "../nube.js";
import { CONTACTO } from "../config.js";
import { estilos } from "../estilos.js";

await estilos();

export const ACTUALIZADO = "24 de diciembre de 2026";
const contacto = () => CONTACTO?.discord
  ? `por Discord, a <b>${esc(CONTACTO.discord)}</b>`
  : `por Discord (falta poner el usuario en <code>config.js</code>)`;

// El nombre entero si está puesto en config.js; si no, solo «Eric»
const quien = () => !CONTACTO.nombre || CONTACTO.nombre.startsWith("[RELLENAR") ? "Eric" : esc(CONTACTO.nombre);

// Lo que falta por rellenar en config.js («[RELLENAR: …]») solo se ve en local
const LOCAL = /^(localhost|127\.)/.test(location.hostname);
const dato = (v, pon) => !v ? "" : v.startsWith("[RELLENAR") ? (LOCAL ? ` <mark>${esc(v)}</mark>` : "") : pon(esc(v));

// `cual`: "privacidad" (con el aviso legal) o "terminos"
export function abre(cual = "privacidad") {
  document.body.classList.add("en-publico");
  const term = cual === "terminos";
  document.title = `${term ? "Términos de uso" : "Privacidad y aviso legal"} · KIROKU 記録`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", term ? "Las normas para usar KIROKU: tu cuenta, lo que escribes, el Gacha y qué pasa si algo falla." : "Qué guarda KIROKU de ti, para qué, cuánto tiempo, quién lo ve y cómo borrarlo.");
  let caja = document.getElementById("publico");
  if (!caja) { caja = document.createElement("div"); caja.id = "publico"; caja.className = "publico"; document.body.append(caja); }
  const s = (titulo, jp, cuerpo) => `<section class="panel lg-sec"><h2 class="p-tit"><span>${titulo}</span><i>${jp}</i></h2>${cuerpo}</section>`;
  caja.innerHTML = `<header class="pb-cab"><a class="logo" href="${location.pathname}" aria-label="KIROKU"><span class="logo-kanji">記録</span><span class="logo-t"><b>KIROKU</b></span></a>
    <a class="btn primario" href="${location.pathname}">${sesionGuardada() ? "Ir a mi archivo" : "Entrar"}</a></header>
  <main class="pb-cuerpo lg">${term ? terminos(s) : `
    <h1 class="vista-tit"><span>Privacidad</span><i>個人情報</i></h1>
    <p class="lg-intro">KIROKU es un proyecto personal y no comercial: un archivo de lo que ves y lees, con datos de AniList. Aquí está, sin letra pequeña, qué guarda de ti, quién lo ve y cómo borrarlo. Última revisión: ${ACTUALIZADO}.</p>

    ${s("Quién está detrás", "責任者", `<p>KIROKU lo hace y lo mantiene <b>${quien()}</b> (en KIROKU, @ratixx_batalla), que es el responsable de tus datos. Para cualquier cosa sobre ellos (verlos, corregirlos, borrarlos o preguntar), escríbele ${contacto()}${dato(CONTACTO.correo, (v) => ` o a <a href="mailto:${v}">${v}</a>`)}. Contesta en un mes como mucho.</p>`)}

    ${s("Para qué, y cuánto tiempo", "目的", `<ul class="lg-l">
      <li><b>Para que KIROKU funcione</b>: guardar tu archivo, enseñárselo a quien tú dejes y todo lo que haces en la web. Es lo que pides al crear la cuenta (la base legal es ese acuerdo).</li>
      <li><b>Para que no se abuse de ella</b>: reportes, avisos, bloqueos, baneos y registros técnicos (interés legítimo).</li>
      <li><b>Mientras tengas la cuenta.</b> Al borrarla se borra todo al momento. En las copias de seguridad (cifradas, y solo por si algo se rompe) puede quedar hasta unos dos meses más. El uso de AniList se borra a los 90 días.</li>
      <li>No se venden ni se ceden datos, no hay publicidad ni se toman decisiones automáticas sobre ti.</li>
    </ul>`)}

    ${s("Qué se guarda", "記録", `<ul class="lg-l">
      <li><b>Tu cuenta</b>: al entrar con Discord (o Google), el identificador de esa cuenta, su nombre, su foto y el correo, si te lo da. De eso, KIROKU solo enseña el nombre y la foto que elijas.</li>
      <li><b>Tu perfil</b>: alias, nombre, foto o personaje, escaparate, marco, título, banner, tus ajustes de privacidad y la fecha de alta.</li>
      <li><b>Tu archivo</b>: lo que apuntas (títulos, estado, nota y nota por apartados, comentario, episodios, fechas), tus listas, logros, cartas del Gacha, misiones y lo del ranking de la semana.</li>
      <li><b>Tu diario</b>: qué día y a qué hora subes los episodios de cada título o lo terminas (desde la 1.0). Quien puede ver tu archivo ve el día; la hora, solo tú. Lo que apuntas como «∞ Atemporal» no entra.</li>
      <li><b>Tus notas por episodio</b>: el texto, la puntuación si la pones, el título, el episodio y cuándo la escribiste o la editaste. Las lee quien puede ver tus comentarios y ya ha llegado a ese episodio; las borras tú cuando quieras (y el admin, si hace falta).</li>
      <li><b>Tus reacciones</b> (🔥 😭 😂 😱 ❤️) a lo que terminan otros: a qué y cuándo. Quien terminó el título ve quién ha reaccionado; los demás, solo cuántas hay de cada una.</li>
      <li><b>Los géneros que no quieres ver</b> (Explorar → 🚫 Géneros fuera): solo los ves tú; se guardan en tu cuenta para que valgan en todos tus dispositivos.</li>
      <li><b>Tu voto del anime de la temporada</b>: qué título votaste en cada temporada (con su título y portada de AniList). Nadie lo ve, ni el admin desde la web: solo se enseña el recuento, y solo al cerrarse. Y qué aniversarios de tu cuenta y qué regalos (como el de la beta) has cobrado.</li>
      <li><b>El calendario en tu móvil</b>, si lo creas (Editar perfil → Privacidad y cuenta): una huella del enlace secreto (no el enlace), cuándo lo creaste y cuándo lo pidió tu calendario por última vez. Quien tenga el enlace ve los títulos que tienes en Viendo (sin manga) y cuándo salen sus episodios; nada más. Lo cambias o lo quitas cuando quieras.</li>
      <li><b>Tus mensajes</b> (Buzón → Mensajes, solo entre amigos): el texto, a quién, cuándo, si ya lo ha leído y, si contestas a un intercambio, las dos cartas. Solo los leéis los dos; si uno borra el suyo, desaparece para los dos, y si alguien bloquea al otro o borra su cuenta, se borra la conversación. <b>No van cifrados</b>: quien administra la base de datos podría leerlos (el admin, desde la web, solo ve los que te reporten). Si reportas uno, se guarda una copia de ese mensaje hasta que el admin lo mire.</li>
      <li><b>A quién has bloqueado</b>: solo lo ves tú (al bloqueado no se le avisa ni puede saberlo desde KIROKU, aunque notará que no te ve).</li>
      <li><b>Lo social</b>: amistades, quién te invitó, recomendaciones, intercambios, me gusta, reportes de spoilers, los avisos y baneos del admin, las fotos que subas (3 como mucho) y, si la escribes, tu opinión del ranking.</li>
      <li><b>Uso de AniList</b>: cuántas peticiones hace tu navegador a AniList cada día, cuántas fallan y la versión de KIROKU, para ver si se acerca al límite. Se borra a los 90 días.</li>
      <li><b>Errores de la web</b>: si algo se rompe en tu navegador, el mensaje del error, en qué pantalla, la versión y el tipo de navegador. Sin decir de quién. Se borran a los 30 días sin repetirse.</li>
      <li><b>En tu navegador</b>: tus preferencias, una caché de AniList y una copia de tu archivo para usar KIROKU sin conexión. No salen de tu dispositivo.</li>
    </ul>
    <p>No hay publicidad, ni seguimiento, ni analítica de terceros, ni cookies de rastreo. La sesión se guarda en el almacenamiento de tu navegador.</p>
    <p><b>Echar un vistazo sin cuenta</b> no guarda nada en ningún servidor: la cuenta de ejemplo vive solo en esa pestaña de tu navegador y se borra al cerrarla. Solo se habla con AniList (portadas y fichas).</p>`)}

    ${s("Quién lo ve", "公開", `<ul class="lg-l">
      <li>Por defecto, tu perfil y tu archivo los ve <b>cualquiera con cuenta</b> en KIROKU. En <b>Editar perfil → Privacidad y cuenta</b> eliges, para tu archivo, tus comentarios, tus fotos y quién te recomienda: todos, solo tus amigos o solo tú. Lo impone la base de datos, no la web.</li>
      <li>Además, cada título puede ser <b>«Solo yo»</b> (el candado de su ficha): ese no lo ve nadie más, ni en Gente, ni en la actividad, ni en tu enlace público, ni en el ranking, el diario, las notas o las reacciones. También lo impone la base de datos.</li>
      <li>Sin cuenta, nadie ve nada, salvo el <b>enlace público</b> de tu perfil si tú lo activas (un resumen, sin comentarios ni archivo, y una imagen con tu nota media y tus favoritos para cuando se comparte; al apagarlo se borra).</li>
      <li>Desde la web, el admin (Eric) lee los comentarios y los mensajes reportados (solo el mensaje reportado, nunca la conversación), para ocultarlos o borrarlos, avisar o banear, y ve de cada cuenta la fecha de alta, cuándo entró por última vez, cuántas entradas, cartas y amigos tiene y el uso de AniList; lo que tienes en «solo tú», no. Como responsable, tiene acceso técnico a la base de datos.</li>
    </ul>`)}

    ${s("Con quién se habla", "外部", `<ul class="lg-l">
      <li><b>Supabase</b> guarda las cuentas, la base de datos y las fotos.</li>
      <li><b>Cloudflare</b> sirve la web (y guarda registros técnicos de las peticiones, como cualquier servidor).</li>
      <li><b>AniList</b>: tu navegador le pide directamente las fichas, portadas y búsquedas, así que AniList ve tu dirección IP. KIROKU no le manda nada tuyo.</li>
      <li><b>Calendario</b>: si lo creas, tu calendario (Google, Apple…) le pide a KIROKU el enlace cada pocas horas, y KIROKU le pregunta a AniList cuándo salen los episodios (sin mandarle nada tuyo, solo los números de los títulos).</li>
      <li><b>Noticias</b>: los titulares los lee KIROKU de Ramen Para Dos, AnmoSugoi, MyAnimeList y Anime News Network. Las fotos de las de MyAnimeList y AnmoSugoi se cargan desde sus webs (ven tu dirección IP, como AniList), y al pulsar una noticia se abre su web.</li>
      <li><b>Discord o Google</b>, solo al iniciar sesión.</li>
      <li><b>YouTube</b> o <b>TikTok</b>, solo si pulsas un tráiler o un vídeo (antes no se carga nada). Los enlaces a Crunchyroll, Netflix, JustWatch… solo se abren si los pulsas.</li>
      <li><b>Ko-fi</b>, si apoyas a KIROKU: KIROKU solo apunta la cantidad, sin tu nombre ni tu correo.</li>
    </ul>
    <p>Algunos de estos servicios son de empresas de fuera de la Unión Europea.</p>`)}

    ${s("Tus derechos", "権利", `<ul class="lg-l">
      <li><b>Llevártelo</b>: menú ⋮ → Tus datos → Exportar copia (JSON).</li>
      <li><b>Corregirlo</b>: todo lo tuyo se cambia desde la propia web.</li>
      <li><b>Borrarlo</b>: menú ⋮ → <b>Borrar cuenta</b>. Antes de confirmar puedes descargar tu archivo. Se borran tu cuenta de acceso (el identificador de Discord o Google y su correo), tu perfil, tu archivo, tus fotos y todo lo tuyo de KIROKU, al momento y sin vuelta atrás. Los registros técnicos de Cloudflare se borran solos a los pocos días.</li>
      <li>Si crees que algo no se hace bien, puedes reclamar ante la <b>Agencia Española de Protección de Datos</b> (aepd.es).</li>
    </ul>
    <p>Para tener cuenta hay que tener <b>al menos 14 años</b>; si tienes menos, no la crees. Si crees que hay una cuenta de alguien menor de esa edad, avisa y se borra. La zona +18 solo la abre el admin, a mayores de edad, y pide confirmarlo.</p>`)}

    <h1 class="vista-tit lg-h"><span>Aviso legal</span><i>法的</i></h1>
    ${s("Sobre KIROKU", "記録", `<ul class="lg-l">
      <li>KIROKU es un proyecto personal de Eric, sin ánimo de lucro. Las aportaciones de Ko-fi son voluntarias y pagan lo que cuesta mantenerlo. Contacto: ${contacto()}.</li>
      <li>Los datos de anime y manga (títulos, portadas, sinopsis, notas) son de <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a> y de sus autores. KIROKU no tiene relación con AniList, ni con los estudios, editoriales o plataformas que aparecen: sus nombres y marcas son de sus dueños.</li>
      <li>Cada uno es responsable de lo que escribe. Los comentarios con spoilers u ofensivos se pueden reportar, y el admin puede ocultarlos o banear a quien los escriba.</li>
      <li>KIROKU se ofrece tal cual, sin garantías: puede fallar o cambiar. Exporta tu copia de vez en cuando.</li>
    </ul>`)}`}
  </main>
  <p class="pb-pie"><a href="#/${term ? "privacidad" : "terminos"}">${term ? "Privacidad y aviso legal" : "Términos de uso"}</a> · Datos de anime y manga: <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a></p>`;
}

// Términos de uso (24-12). Borrador propio, sin copiar de nadie: que lo revise alguien que sepa.
function terminos(s) {
  return `
    <h1 class="vista-tit"><span>Términos de uso</span><i>利用規約</i></h1>
    <p class="lg-intro">Lo que aceptas al usar KIROKU. Última revisión: ${ACTUALIZADO}.</p>
    ${s("Qué es", "記録", `<p>Un proyecto personal y gratuito de <b>${quien()}</b> para apuntar el anime y el manga que ves. No es una empresa ni vende nada. Lo que se aporte por Ko-fi es voluntario, no se devuelve y no da ninguna ventaja dentro de KIROKU.</p>`)}
    ${s("Tu cuenta", "登録", `<ul class="lg-l">
      <li>Hace falta tener al menos 14 años.</li>
      <li>Se entra con Discord o Google: cuídalas, porque quien entre en ellas entra en tu KIROKU.</li>
      <li>La borras cuando quieras (menú ⋮ → Borrar cuenta), y antes puedes descargar tu archivo.</li>
    </ul>`)}
    ${s("Lo que escribes y subes", "投稿", `<ul class="lg-l">
      <li>Es tuyo. Solo dejas que KIROKU lo guarde y se lo enseñe a quien tú elijas.</li>
      <li>Marca los spoilers. Nada de insultos, acoso, contenido ilegal, publicidad ni fotos de otra persona sin su permiso.</li>
      <li>Lo que incumpla esto se puede reportar. El admin puede ocultarlo, borrarlo, avisarte o banearte, y verás el motivo. Si no estás de acuerdo, escríbele ${contacto()}.</li>
    </ul>`)}
    ${s("Uso limpio", "規則", `<ul class="lg-l">
      <li>No entres en lo de otros, no satures el servicio y no uses programas que jueguen o escriban por ti.</li>
      <li>El Gacha es un juego: los tickets y las cartas no se compran, no valen dinero y no se pueden cambiar por nada de fuera. Lo que se consiga con trampas se puede quitar.</li>
    </ul>`)}
    ${s("Qué se puede esperar", "保証", `<ul class="lg-l">
      <li>KIROKU se ofrece tal cual: puede fallar, cambiar o cerrar. Si cierra, se avisará en la web con tiempo para que descargues lo tuyo.</li>
      <li>Las fichas, portadas y notas medias son de AniList: pueden tener errores.</li>
      <li>Si cambian estos términos de forma que se note, se dirá en Novedades. Se rigen por la ley española, y nada de aquí te quita los derechos que esa ley te da.</li>
    </ul>`)}`;
}
