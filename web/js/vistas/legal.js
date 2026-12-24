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

export const ACTUALIZADO = "18 de diciembre de 2026";
const contacto = () => CONTACTO?.discord
  ? `por Discord, a <b>${esc(CONTACTO.discord)}</b>`
  : `por Discord (falta poner el usuario en <code>config.js</code>)`;

export function abre() {
  document.body.classList.add("en-publico");
  document.title = "Privacidad y aviso legal · KIROKU 記録";
  let caja = document.getElementById("publico");
  if (!caja) { caja = document.createElement("div"); caja.id = "publico"; caja.className = "publico"; document.body.append(caja); }
  const s = (titulo, jp, cuerpo) => `<section class="panel lg-sec"><h2 class="p-tit"><span>${titulo}</span><i>${jp}</i></h2>${cuerpo}</section>`;
  caja.innerHTML = `<header class="pb-cab"><a class="logo" href="${location.pathname}" aria-label="KIROKU"><span class="logo-kanji">記録</span><span class="logo-t"><b>KIROKU</b></span></a>
    <a class="btn primario" href="${location.pathname}">${sesionGuardada() ? "Ir a mi archivo" : "Entrar"}</a></header>
  <main class="pb-cuerpo lg">
    <h1 class="vista-tit"><span>Privacidad</span><i>個人情報</i></h1>
    <p class="lg-intro">KIROKU es un proyecto personal y no comercial: un archivo de lo que ves y lees, con datos de AniList. Aquí está, sin letra pequeña, qué guarda de ti, quién lo ve y cómo borrarlo. Última revisión: ${ACTUALIZADO}.</p>

    ${s("Quién está detrás", "責任者", `<p>KIROKU lo hace y lo mantiene <b>Eric</b> (en KIROKU, @ratixx_batalla), que es el responsable de tus datos. Para cualquier cosa sobre ellos (verlos, corregirlos, borrarlos o preguntar), escríbele ${contacto()}.</p>`)}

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
      <li><b>En tu navegador</b>: tus preferencias, una caché de AniList y una copia de tu archivo para usar KIROKU sin conexión. No salen de tu dispositivo.</li>
    </ul>
    <p>No hay publicidad, ni seguimiento, ni analítica de terceros, ni cookies de rastreo. La sesión se guarda en el almacenamiento de tu navegador.</p>
    <p><b>Echar un vistazo sin cuenta</b> no guarda nada en ningún servidor: la cuenta de ejemplo vive solo en esa pestaña de tu navegador y se borra al cerrarla. Solo se habla con AniList (portadas y fichas).</p>`)}

    ${s("Quién lo ve", "公開", `<ul class="lg-l">
      <li>Por defecto, tu perfil y tu archivo los ve <b>cualquiera con cuenta</b> en KIROKU. En <b>Editar perfil → Privacidad y cuenta</b> eliges, para tu archivo, tus comentarios, tus fotos y quién te recomienda: todos, solo tus amigos o solo tú. Lo impone la base de datos, no la web.</li>
      <li>Además, cada título puede ser <b>«Solo yo»</b> (el candado de su ficha): ese no lo ve nadie más, ni en Gente, ni en la actividad, ni en tu enlace público, ni en el ranking, el diario, las notas o las reacciones. También lo impone la base de datos.</li>
      <li>Sin cuenta, nadie ve nada, salvo el <b>enlace público</b> de tu perfil si tú lo activas (un resumen, sin comentarios ni archivo).</li>
      <li>Desde la web, el admin (Eric) lee los comentarios y los mensajes reportados (solo el mensaje reportado, nunca la conversación), para ocultarlos o borrarlos, avisar o banear, y ve de cada cuenta la fecha de alta, cuándo entró por última vez, cuántas entradas, cartas y amigos tiene y el uso de AniList; lo que tienes en «solo tú», no. Como responsable, tiene acceso técnico a la base de datos.</li>
    </ul>`)}

    ${s("Con quién se habla", "外部", `<ul class="lg-l">
      <li><b>Supabase</b> guarda las cuentas, la base de datos y las fotos.</li>
      <li><b>Cloudflare</b> sirve la web (y guarda registros técnicos de las peticiones, como cualquier servidor).</li>
      <li><b>AniList</b>: tu navegador le pide directamente las fichas, portadas y búsquedas, así que AniList ve tu dirección IP. KIROKU no le manda nada tuyo.</li>
      <li><b>Calendario</b>: si lo creas, tu calendario (Google, Apple…) le pide a KIROKU el enlace cada pocas horas, y KIROKU le pregunta a AniList cuándo salen los episodios (sin mandarle nada tuyo, solo los números de los títulos).</li>
      <li><b>Noticias</b>: los titulares los lee KIROKU de Ramen Para Dos, AnmoSugoi, MyAnimeList y Anime News Network. Las fotos de las de MyAnimeList y AnmoSugoi se cargan desde sus webs (ven tu dirección IP, como AniList), y al pulsar una noticia se abre su web.</li>
      <li><b>Discord o Google</b>, solo al iniciar sesión. <b>Google Fonts</b>, para la letra.</li>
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
    <p>Para tener cuenta hay que tener <b>al menos 14 años</b>. La zona +18 solo la abre el admin, a mayores de edad, y pide confirmarlo.</p>`)}

    <h1 class="vista-tit lg-h"><span>Aviso legal</span><i>法的</i></h1>
    ${s("Sobre KIROKU", "記録", `<ul class="lg-l">
      <li>KIROKU es un proyecto personal de Eric, sin ánimo de lucro. Las aportaciones de Ko-fi son voluntarias y pagan lo que cuesta mantenerlo. Contacto: ${contacto()}.</li>
      <li>Los datos de anime y manga (títulos, portadas, sinopsis, notas) son de <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a> y de sus autores. KIROKU no tiene relación con AniList, ni con los estudios, editoriales o plataformas que aparecen: sus nombres y marcas son de sus dueños.</li>
      <li>Cada uno es responsable de lo que escribe. Los comentarios con spoilers u ofensivos se pueden reportar, y el admin puede ocultarlos o banear a quien los escriba.</li>
      <li>KIROKU se ofrece tal cual, sin garantías: puede fallar o cambiar. Exporta tu copia de vez en cuando.</li>
    </ul>`)}
  </main>
  <p class="pb-pie">Datos de anime y manga: <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a></p>`;
}
