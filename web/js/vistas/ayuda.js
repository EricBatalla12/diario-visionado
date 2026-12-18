// AYUDA 質問 — preguntas frecuentes (0.9.3, punto 26). Fuera de la barra de
// pestañas: se abre desde el menú ⋮ (#/ayuda). Las cifras salen de las
// constantes del código, para que no se queden viejas si cambian.
//
// En las respuestas, **así** va en negrita; el resto se escapa al pintar.
import { esc } from "../ui.js";
import { RAREZAS, PIEDAD, FRAG_TICKET, TICKETS_NIVEL, TICKETS_SET, PULIR, BRILLO_DESPERTAR, TICKETS_TERMINADO, TICKETS_SAGA, NOTAS_TICKET, CALENDARIO } from "../gacha.js";
import { TICKETS_MISION } from "../misiones.js";
import { LOGROS } from "../stats.js";
import { TITULOS as INV_TITULOS, TICKETS as INV_TICKETS, TOPE as INV_TOPE } from "../invitar.js";
import { estilos } from "../estilos.js";

await estilos();   // su CSS va en aparte.css

const tasas = RAREZAS.map((r) => `${r.nombre} ${r.tasa} %`).join(", ");
export const PREGUNTAS = [
  { tema: "Lo básico", jp: "基本", l: [
    ["¿Qué es KIROKU?", "Un archivo de lo que ves y lees: anime, manga (también manhwa y manhua) y pelis de anime. Apuntas qué has visto, qué estás viendo y qué quieres ver, le pones nota y un comentario, y KIROKU saca tus estadísticas, tu nivel, tus logros y tus cartas."],
    ["¿De dónde salen los datos de los títulos?", "De **AniList**: portadas, episodios, estudios, géneros, cuándo sale el próximo episodio y dónde verlo. Tu archivo (lo que tú apuntas) se guarda en tu cuenta de KIROKU, no en AniList."],
    ["¿Cómo añado algo?", "Con el **buscador** de arriba (o la tecla **/** en el ordenador): escribe el título y elige Pendiente, Viendo o Visto. También desde **Explorar** (y su botón **Esta temporada**), o desde el archivo de otro. Si AniList no lo tiene, se puede añadir a mano."],
    ["¿Qué significa cada estado?", "**Pendiente**: lo quieres ver. **Viendo**: a medias. **Visto**: terminado entero (al marcarlo se completan los episodios; si le quitas uno, vuelve a Viendo). **Revisto**: lo has vuelto a ver. **Abandonado**: lo dejaste."],
    ["¿Qué son las letras de la nota (EX, S, A…)?", "El rango de tu nota: **EX** es el 10, **S+** de 9,5, **S** de 9, **A** de 8, **B** de 7, **C** de 6, **D** de 5 y **F** por debajo. Solo el 10 brilla en oro."],
    ["¿Qué es una saga?", "Las temporadas de una misma serie, en orden. En el Archivo salen apiladas en una carta y **cuentan como un título** en todas partes, en un solo estado: **Viendo** si estás con alguna temporada, **Visto** si las has terminado todas y **Pendiente** si te falta alguna por empezar. Si te falta alguna en tu archivo, la ficha te avisa y puedes añadir la saga entera de una vez."],
    ["¿Puedo traer mi lista de AniList o MyAnimeList?", "Sí: menú ⋮ → Importar y exportar. De AniList basta con tu nombre de usuario; de MyAnimeList, el XML que exportas desde su web. También se puede pegar una lista de títulos en texto."],
    ["¿Funciona sin conexión?", "Sí, una vez que has entrado con conexión: se guarda una copia en el navegador. Lo que cambies sin red se envía al volver, y si otro dispositivo cambió lo mismo, gana el otro y se te avisa."],
    ["¿Se puede instalar como una app?", "Sí. En el móvil, «Añadir a la pantalla de inicio» desde el navegador; en el ordenador, el icono de instalar de la barra de direcciones."],
    ["¿Por qué no está en la Play Store?", "Porque KIROKU es una web: se instala desde el navegador (la pregunta de arriba) y funciona igual que una app. Para subirla a la Play Store hay que darse de alta como desarrollador en Google, y eso cuesta 25 $. Es el segundo objetivo de **Apoyar KIROKU** (menú ⋮): si se consigue, saldrá también en la tienda."],
  ] },
  { tema: "Nivel y logros", jp: "経験", l: [
    ["¿Cómo subo de nivel?", "Con experiencia: **10 por episodio**, **40 por título terminado**, **5 por nota**, **5 por comentario** y **100 por logro**. El nivel n pide 25·n² de experiencia: los primeros suben rápido y a partir del 30 cuesta de verdad."],
    [`¿Cuántos logros hay?`, `**${LOGROS.length}**, y todos se pueden tener a la vez. Una vez conseguido, un logro es tuyo aunque luego cambies algo del archivo.`],
    ["¿Por qué Doraemon o Shin-chan no me suman horas?", "Sus series son tan largas que se comían todas las cifras: siguen en tu archivo, pero no suman horas, episodios, experiencia ni logros. Sus películas sí cuentan."],
  ] },
  { tema: "Gacha y cartas", jp: "ガチャ", l: [
    ["¿Qué es el Gacha?", "Una forma de descubrir títulos: cada invocación saca **cartas coleccionables** de AniList, con su rareza según la nota de AniList. Hay dos pozos, anime y manga, cada uno con su álbum."],
    ["¿Cómo consigo tickets?", `**${TICKETS_NIVEL} por cada nivel**, **${TICKETS_TERMINADO} por título terminado**, **${TICKETS_SAGA} por saga completa**, **1 por logro**, **1 por cada ${NOTAS_TICKET} notas**, ${TICKETS_SET} por completar un set, ${TICKETS_MISION} por cada misión de la semana, 2 por casilla del adviento de Navidad (del 20-12 al 6-1), los del calendario (${CALENDARIO.slice(0, 6).join(" + ")} y ${CALENDARIO[6]} el séptimo día), **${INV_TICKETS} por cada amigo que invites** (cuando llegue a ${INV_TITULOS} títulos) y canjeando fragmentos.`],
    ["¿Qué probabilidad tiene cada rareza?", `${tasas}. Si llevas **${PIEDAD - 1} tiradas sin SSR**, la siguiente lo es (piedad), y una invocación ×10 trae al menos una SR.`],
    ["¿Qué es el Recuerdo del día?", "La tirada gratis de cada día: sale de lo que has terminado de ese pozo, y es más fácil que sea brillante (1 de cada 50). Si ya tienes todas o no has terminado nada, sale del pozo normal con más SSR."],
    ["¿Qué son las cartas brillantes?", `Una versión especial de la carta, con foil de arcoíris. Salen 1 de cada 200 invocaciones, 1 de cada 50 en el Recuerdo y 1 de cada ${BRILLO_DESPERTAR} al despertar. También se puede **pulir** una carta despertada con **${PULIR} fragmentos**.`],
    ["¿Y la carta Eclipse?", "La más rara: **1 de cada 1000** tiradas, en cualquier rareza. Sale con su propia ceremonia y te da una insignia 蝕 junto a tu nombre, aura en Gente y un pedestal en tu vitrina."],
    ["¿Qué es despertar una carta?", "Cuando terminas un título del que ya tenías la carta, la carta **despierta** (sello 覚醒): su banner pasa a ser tuyo para el perfil y, a veces, sale brillante. Lo que sacas ya visto nace despierto."],
    ["¿Qué hago con las repetidas?", `Cada repetida da **1 fragmento**; ${FRAG_TICKET} fragmentos son un ticket. También puedes **cambiarlas**: en el álbum de otro, propones una de tus cartas por una suya de la misma rareza (3 intercambios cada 7 días: el Buzón dice cuántos llevas y cuándo se libera el siguiente), o **regalarlas**: al recomendar ese título a alguien, marca «Regalar tu carta repetida» (si lo termina, ganas un ticket).`],
    ["¿Qué es el calendario de adviento?", "El evento de Navidad, del **20 de diciembre al 6 de enero**: en Hoy hay una casilla por día que da **2 tickets** y solo se abre ese día. La del **25** y la del **6** dan **una carta brillante** de una que aún no tengas brillante, y se pueden abrir cualquier día hasta el 6 de enero (desde el Gacha, del pozo que tengas elegido). Con **10 casillas** abiertas, la insignia «Navidad 2026». En el Gacha está el set **Invierno**: complétalo y te llevas el marco **Nieve**, que se queda aunque acabe el evento."],
    ["¿Qué es «La busco»?", "Una lista de cartas que quieres, para que quien las tenga repetidas te las proponga en un cambio. Se apunta desde el álbum."],
  ] },
  { tema: "Perfil y gente", jp: "仲間", l: [
    ["¿Quién ve mi archivo?", "Por defecto, cualquiera con cuenta. En **Editar perfil → Privacidad** eliges, para tu archivo, tus comentarios, quién te recomienda y tus fotos: **todos**, solo tus **amigos** o **solo tú**. Tus comentarios nunca los ve quien no puede ver tu archivo."],
    ["¿Cómo hago amigos?", "Entra en el perfil de alguien (desde **Gente**) y pulsa «Pedir amistad». Cuando la acepte, os veis lo que solo enseñáis a los amigos. Las solicitudes y tu lista están en el **Buzón**, pestaña Amigos, y tu lista solo la ves tú."],
    ["¿Puedo poner spoilers en los comentarios?", "**No.** Otros operadores leen tus comentarios y quizá aún no lo han visto: cuenta qué te pareció, no qué pasa. Cualquiera puede reportar un comentario (⚑ Spoiler) y el admin puede ocultarlo, avisarte o **banearte**: mientras dure, tus comentarios no se ven y no puedes comentar, recomendar, dar me gusta, reportar ni pedir amistad. Tu archivo y tu Gacha siguen igual. Si te ocultan uno, al reescribirlo sin spoilers vuelve a verse."],
    ["¿Cómo invito a alguien?", `En **Gente**, «Invita a un amigo»: copia tu enlace y pásaselo. Tu código es tu **@alias**, así que también vale que lo escriba al registrarse (o en **Gente**, en sus 7 primeros días). Cuando llegue a **${INV_TITULOS} títulos** que no sean pendientes, **${INV_TICKETS} tickets para cada uno**. Cobras como mucho ${INV_TOPE} invitaciones; quien invitas, siempre.`],
    ["¿Cómo funciona el ranking de la semana?", "En **Gente**, «Esta semana»: quién ha visto más **episodios**, leído más **capítulos** y **terminado** más títulos, de lunes a domingo (hora de España). Lo cuenta la base de datos al guardar lo que avanzas, así que no se puede inflar: volver a subir lo que ya contó no suma, y **no cuentan las importaciones, el primer mes de cada cuenta (hasta entonces no sales en el ranking) ni lo que marcas como Visto o Revisto «∞ Atemporal»** (es lo que ya viste hace tiempo; si lo pasas a Atemporal después, se quita lo que sumó esa semana). Lo que estás viendo sin fecha sí cuenta. Salen las personas cuyo archivo puedes ver; con el filtro Amigos, solo tus amigos y tú."],
    ["¿Qué es la afinidad?", "Lo que coincidís en gustos, con los títulos que habéis puntuado los dos: si os gustan **más las mismas cosas**, aunque uno puntúe todo más alto. **50 %** es ni fu ni fa; por encima, gustos parecidos; por debajo, distintos. Con pocas notas en común se queda cerca del 50 %, y hacen falta al menos 3."],
    ["¿Qué es el enlace público?", "Una página de tu perfil (resumen y escaparate) que puede ver cualquiera sin cuenta. Está apagado hasta que lo enciendes, y no enseña tu archivo ni tus comentarios."],
    ["¿Cómo funcionan las recomendaciones?", "Desde la ficha de un título, «Recomendar» se lo manda a otro operador con un mensaje; le llega a su **buzón** (受, arriba). Cada uno decide quién le puede recomendar y cuántas pendientes acepta de cada persona."],
    ["¿Cómo cambio lo que sale en mi perfil?", "**Editar perfil**: el aspecto (marco, minifoto, título, banner) y el **escaparate**, con los widgets que quieras y en el orden que quieras: favoritos, vitrina de cartas, personajes, lo que estás viendo, una reseña, una lista…"],
    ["¿Puedo subir fotos?", "Sí, **hasta 3 fotos de eventos** (un salón del manga, una quedada…) con su pie, en Editar perfil → Fotos. Se reducen en tu navegador antes de subirlas y pierden los datos de la cámara, también la ubicación. Tú eliges quién las ve: todos, tus amigos o solo tú."],
    ["¿Qué es el resumen del año?", "En diciembre y la primera semana de enero, tu año en KIROKU en pantallas que se pasan como historias: horas, títulos, género, tu top 5, tu nota y tu carta más rara. Al final, una imagen para compartir (se hace en tu navegador)."],
  ] },
  { tema: "Cuenta y datos", jp: "記録", l: [
    ["¿Puedo entrar con Discord y con Google?", "Cuando Google esté activado en KIROKU, sí: en **Editar perfil → Cuenta** lo enlazas y entras a la misma cuenta con cualquiera de los dos (la pestaña dice si ya se puede). Si ya te habías hecho otra cuenta con Google, primero hay que borrar aquella."],
    ["¿Puedo sacar una copia de mi archivo?", "Sí: menú ⋮ → Importar y exportar → Exportar copia (JSON). Sirve también para volver a importarlo."],
    ["¿Cómo borro mi cuenta?", "Menú ⋮ → **Borrar cuenta**. Borra tu perfil, tu archivo, tus cartas y todo lo tuyo, y no se puede deshacer."],
    ["He cambiado algo sin querer", "Casi todo se puede **deshacer**: en el aviso que sale al cambiarlo o desde el menú ⋮ → Deshacer último cambio."],
    ["Las animaciones me molestan (o no las veo)", "Menú ⋮ → **Animaciones**: según tu sistema, siempre o nunca. Si tu sistema las tiene quitadas, KIROKU tampoco las enseña salvo que elijas «siempre»."],
    ["Algo no carga o va lento", "Casi siempre es AniList, que a veces limita las peticiones por minuto. Espera un poco y vuelve a intentarlo; lo ya visto se guarda en tu navegador unos días y no hace falta pedirlo otra vez."],
    ["¿Qué datos de uso se guardan?", "Solo **cuántas peticiones** hace tu navegador a AniList cada día (cuántas fallan y cuántas se ahorran con lo guardado), el día que entras y la versión de KIROKU. Ni qué buscas ni qué miras. Sirve para saber si AniList se queda corto. Se borra a los 90 días o al borrar la cuenta."],
  ] },
];

const texto = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function pinta(raiz) {
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Preguntas frecuentes</span><i>質問</i></h1>
  </header>
  <label class="campo-busca ay-busca"><span>⌕</span><input type="search" placeholder="Buscar en la ayuda…" autocomplete="off" aria-label="Buscar en la ayuda"></label>
  <div class="ay-temas">${PREGUNTAS.map((g, i) => `
    <section class="panel ay-tema" data-tema="${i}">
      <h2 class="p-tit"><span>${esc(g.tema)}</span><i>${g.jp}</i></h2>
      ${g.l.map(([q, r]) => `<details class="ay-p"><summary>${esc(q)}</summary><p>${texto(r)}</p></details>`).join("")}
    </section>`).join("")}</div>
  <p class="ay-nada tenue" hidden>No hay ninguna pregunta con eso.</p>
  <p class="ay-pie tenue">¿Falta algo? Las novedades de cada parche están en el menú ⋮ → Novedades, y el recorrido guiado, en ⋮ → Tutorial.</p>`;
  const q = raiz.querySelector(".ay-busca input");
  q.addEventListener("input", () => {
    const t = norm(q.value.trim());
    let hay = 0;
    raiz.querySelectorAll(".ay-tema").forEach((s) => {
      let n = 0;
      s.querySelectorAll(".ay-p").forEach((d) => {
        const si = !t || norm(d.textContent).includes(t);
        d.hidden = !si; if (si) n++;
        d.open = Boolean(t) && si && t.length >= 3;
      });
      s.hidden = !n; hay += n;
    });
    raiz.querySelector(".ay-nada").hidden = hay > 0;
  });
}
