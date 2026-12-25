// Notas del parche: lo que cambia en KIROKU, en palabras de quien lo usa.
// El primero de la lista es el último. Para un parche nuevo, se añade arriba
// con un `id` nuevo (la fecha): a quien ya había entrado le sale el aviso de
// "Novedades" una vez y la marca de NUEVO en el menú hasta que lo abre.
//
// Si un parche es largo, `resumen` (unas diez frases) es lo que se ve, y las
// secciones enteras quedan en «Ver todo».
//
// En los textos, **así** va en negrita; el resto se escapa al pintar.

// La versión de KIROKU sale de aquí (`version` del primero). El arranque no carga
// este archivo: usa novedad.js, que version.py pone al día.
export { VERSION, esBeta, visto, marcaVisto, hayNuevo } from "./novedad.js";

export const PARCHES = [
  {
    id: "1.1",
    version: "1.1",
    fecha: "diciembre de 2026",
    titulo: "Todo en su sitio",
    jp: "序",
    secciones: [
      { titulo: "La interfaz, ordenada", ico: "調", items: [
        "**Toda la web, más despejada**: cada sección es su título, su kanji y una línea, sin cajas dentro de cajas.",
        "**Portadas más grandes** en **Hoy** y en la **ficha**.",
        "Textos que se leen mejor: menos mayúsculas, menos letra diminuta y una letra menos.",
        "**Logros** y **Ranking** sin recuadros: lo que brilla son los hexágonos y las portadas.",
      ] },
      { titulo: "Nuevo", ico: "新", items: [
        "**Visto atemporal** de un toque: al añadir algo desde su ficha, o con **∞** en el buscador, entra como visto y sin fecha.",
        "En **Explorar**, al pulsar **＋** el aviso lleva **∞ Ya lo vi**, por si ya lo habías visto.",
      ] },
      { titulo: "Arreglado", ico: "直", items: [
        "En los **mensajes**, la caja de escribir vuelve a estar debajo de la conversación.",
        "En **Comparar**, tus barras y las de la otra persona ya no salen del mismo color.",
      ] },
    ],
  },
  {
    id: "1.0.3",
    version: "1.0.3",
    fecha: "diciembre de 2026",
    titulo: "Más a mano",
    jp: "手",
    secciones: [
      { titulo: "Nuevo", ico: "新", items: [
        "**Notas por episodio**: puedes **editarlas** y, si quieres, **puntuar el episodio** de 0 a 10. Vale también solo la puntuación, y no cambia la nota del título.",
        "**Contesta a un intercambio por mensaje**: en **Buzón → Intercambios**, **Responder** abre el chat con las dos cartas a la vista, y ahí mismo aceptas o rechazas (si sois amigos).",
        "**Tu enlace público se ve al compartirlo**: en Discord o WhatsApp sale una imagen con tu nota media, tus cifras y tus favoritos. Se activa en **Editar perfil → Privacidad**.",
        "**Historial del Gacha**: las 200 últimas cartas que te han salido, y a la cuántas salió cada SSR.",
        "**Solo en mis plataformas**: marca las que tienes (Crunchyroll, Netflix…) y **Explorar** y **¿Qué veo hoy?** te enseñan solo eso.",
        "**Para ver juntos**: en **Comparar**, lo que los dos tenéis pendiente sale lo primero, con un botón que elige uno al azar.",
        "En el **perfil de otra persona**, botón **Ranking** para ver el suyo.",
        "**Términos de uso**, y **Privacidad** explica para qué se usa cada dato y cuánto tiempo.",
      ] },
      { titulo: "Cambios", ico: "調", items: [
        "**Gacha** en el móvil: la carta, mucho más grande, y los botones de **Invocar** siempre a la vista. Lo que puedes recoger hoy, arriba.",
        "**La ficha**, más despejada: secciones sin cajas, **Recomendar** a lo ancho y **Dejar nota** abre el formulario solo cuando lo pides.",
        "**Explorar**: el **＋** va sobre la portada, y lo que ya tienes lleva su estado, como en el Archivo.",
        "Lo que tienes elegido se marca siempre en naranja, y en el ordenador el **perfil** ocupa menos.",
        "**Tu registro**, en pestañas: **Comentario**, **Apartados**, **Fecha** y **Más**.",
        "**Buzón** más corto: lo que te recomiendan y lo que has mandado van juntos, y solo salen las pestañas que tienen algo.",
        "En la ficha, **Vínculo**, **AniList** e **Imagen** están ahora dentro de **Más**. Y en **Hoy**, «Esta semana» solo sale si hay algo tuyo.",
        "**Archivo** en el móvil: las cartas van siempre de dos en dos.",
        "Cuando termina un anime que sigues, el aviso lleva su portada y dura más.",
        "Fuera el botón de **Traducir** y el **reto del año**.",
      ] },
      { titulo: "Arreglado", ico: "直", items: [
        "Al entrar con Discord o Google desde una dirección sin https, a veces daba error a la primera.",
        "**Tus meses** solo cuenta lo que tienes en Visto y Revisto.",
        "En un **Archivo** largo, al puntuar algo y cerrar la ficha la página ya no salta de sitio.",
        "Si AniList está caído, te lo dice claro.",
        "KIROKU ya no pide nada a Google para las letras, y si algo se rompe, me entero solo (sin saber de quién).",
      ] },
    ],
  },
  {
    id: "1.0.2",
    version: "1.0.2",
    fecha: "diciembre de 2026",
    titulo: "Más limpio",
    jp: "整",
    // Lo principal: es lo que se ve; las secciones enteras, en «Ver todo»
    resumen: [
      "KIROKU **abre más deprisa** y gasta **menos batería**.",
      "**Seis pestañas** abajo, con dibujo: **Tier** se llama ahora **Ranking** y va dentro del **Archivo** (▦ ☰ 格).",
      "Tu **Perfil**, en tres pestañas: **Escaparate**, **Estadísticas** y **Logros**.",
      "**Gente** en el móvil también va por pestañas: Gente, Actividad, Semana y Temporada.",
      "**Mensajes y Buzón, en un solo botón** arriba.",
      "**¿La siguiente?** Al terminar algo con continuación, te la ofrece con **＋ Pendiente**.",
      "En **Hoy**, un solo **+1** por título: **mantenlo pulsado** para ponerte al día.",
      "**La ficha**, más corta y del color de la portada; en el móvil, deslízala hacia abajo para cerrarla.",
      "**El buscador** recuerda lo último que abriste, y con **@alias** te lleva a su perfil.",
      "**Letra más grande** en el móvil, y aún más en **⋮ → Ajustes → Texto más grande**.",
    ],
    secciones: [
      { titulo: "Más cómodo y más rápido", ico: "快", items: [
        "En el móvil, **letra más grande** donde se quedaba pequeña: las cartas del Archivo, las cifras del Perfil, el Gacha y las pestañas.",
        "**Gente** en el móvil va por pestañas: **Gente**, **Actividad**, **Semana** y **Temporada** (cuando hay votación). Ya no hay que bajar seis pantallas.",
        "**Explorar** recuerda por dónde ibas si cambias de pestaña y vuelves.",
        "En **Hoy**, al tocar algo de **Viendo** la ficha se abre en los episodios. Y si esta semana no sale nada tuyo, ocupa una sola línea.",
        "En la ficha, **Borrar** pasa a **Más opciones**, y el contador de episodios va en el centro.",
        "KIROKU **abre más deprisa**: si no ha salido una versión nueva, usa la copia que ya tienes guardada en vez de volver a preguntar por cada archivo.",
        "Gasta **menos batería**: el brillo de las cartas EX da una vuelta cada pocos segundos en vez de sin parar, y la barra de experiencia se mueve sin repintarse.",
        "En **Gacha**, en el móvil, los sets van en una fila que se desliza y los botones de invocar se ven sin bajar.",
        "En la **Actividad**, el me gusta, las reacciones y la fecha van en una sola línea.",
        "Menos repetido: con un estado elegido en el **Archivo**, las cartas no lo vuelven a decir; y la barra de experiencia del **Perfil**, sin frase debajo.",
        "En **Logros**, los seis que tienes más cerca; el resto, en **Ver los demás**.",
        "Si algo falla, te lo dice con palabras normales, y las **Noticias** llevan un botón de **Reintentar**.",
        "El **Buzón** lleva sus pestañas en una sola fila, y los filtros ya no llevan un rombo de adorno.",
        "Los logros que casi tienes (más del 80 %) se ven en naranja. Y el **Tutorial** está ahora en **⋮ → Ayuda**.",
        "En el **Perfil**, en el móvil, la cabecera se queda en una línea en **Estadísticas** y **Logros**. Y el **Archivo** solo cuenta los registros cuando filtras.",
      ] },
      { titulo: "Cambios", ico: "調", items: [
        "Tu **Perfil** va en tres pestañas: **Escaparate**, **Estadísticas** (con tu diario) y **Logros**. En el móvil ya no hay que bajar tanto.",
        "**Editar perfil**: en el **Escaparate** ves arriba cómo queda, y cada recuadro lleva un **✎** para cambiarlo (también en tu perfil). **Privacidad** y **Cuenta** son ahora una sola pestaña, con un índice arriba.",
        "Menos texto: las pistas de cómo se usa algo salen los primeros días y luego se van, y las explicaciones largas van plegadas («¿Qué enseña?», «¿Qué cuenta?»).",
        "Menos kanji repetidos: fuera de las cajas del escaparate, de los botones de Privacidad y de las pestañas de Editar perfil.",
        "En **Gente**, el enlace para invitar va plegado mientras no tengas a nadie a medias.",
        "**Seis pestañas** abajo: **Tier** se llama ahora **Ranking** y va dentro del **Archivo**, como tercera vista junto a cartas y lista (▦ ☰ 格).",
        "El **menú ⋮**, en grupos: arriba lo de cada día y, plegados, **Ajustes**, **Tus datos** (deshacer, importar, exportar…) y **Ayuda**.",
        "**La ficha, más corta**: el mes va en un desplegable, «Tipo» y «Tu título» en **Más opciones**, la sinopsis en cuatro líneas con **Ver más**, y un **?** al lado de ∞ Atemporal que lo explica.",
        "**Hoy**: un solo botón **+1** por título; si te faltan varios episodios ya salidos, **mantenlo pulsado** para ponerte al día. La semana sin episodios ocupa una línea, y Todo / Anime / Manga solo sale si apuntas manga.",
        "Al entrar sale **una ventana como mucho**: lo demás, la próxima vez.",
        "En el **perfil de otra persona**, arriba, vuestra afinidad y cuántos tenéis en común, con **Comparar**.",
        "En **Explorar**, lo que ya tienes lleva el color de su estado. En el móvil, los filtros de Explorar y del Archivo van detrás de **Filtros**, con cuántos tienes puestos.",
        "**Logros**: primero los que te faltan; los conseguidos, en el móvil, en una rejilla compacta (tócalos para ver cuál es).",
        "Las preguntas de «¿Seguro?» usan la ventana de KIROKU y no la del navegador.",
        "Un **tutorial** más corto (cuatro pasos), **Novedades** con solo la última abierta, **Gacha** con menos letreros y un solo contador de tickets, y el buscador dice «Buscar anime o manga».",
        "**Mensajes y Buzón, en un solo botón** arriba: su número cuenta los dos y, si tienes mensajes sin leer, te lleva a ellos.",
        "**¿La siguiente?** Al terminar algo que tiene continuación, el aviso te la ofrece con **＋ Pendiente**.",
        "**El buscador recuerda**: vacío, enseña las últimas fichas que abriste; y si escribes **@alias**, te lleva a su perfil.",
        "**Archivo**: botón **↑** para volver arriba, en el móvil **⊞ cartas de dos en dos** y las cifras en una línea pequeña.",
        "En **⋮ → Ajustes**, **Texto más grande** (sin usar el zoom del navegador). La Zona +18 también va ahí.",
        "**Sin conexión**, una franja fina arriba te lo dice mientras dure.",
        "**La ficha**: un halo del color de la portada, un destello al darla por vista, los personajes en una fila con la foto redonda y, en el móvil, **deslízala hacia abajo** para cerrarla. Con menos letras: el título alternativo en una línea (tócalo para verlo entero), ★ y ♥ en vez de «AniList» y «Popularidad», etiquetas sin porcentaje y solo un punto verde al guardar.",
        "En el **perfil**, un brillo tenue del color de tu número uno detrás del escaparate.",
        "Menos texto en general: las cartas de Explorar con una línea de datos, las del Archivo sin «Anime», Hoy y el Gacha con frases más cortas, y fuera el «OPERADOR ·» del perfil.",
        "En el móvil, las pestañas de abajo llevan un **dibujo**; el kanji, solo en la que estás. Y cambiar de pestaña es un poco más rápido: empieza a cargar en cuanto la tocas.",
        "Mientras carga Explorar, cartas en gris en vez de «Consultando AniList…».",
        "Todavía menos letreros: en la ficha (sin «Episodios» ni «Cuándo» encima de lo que ya se entiende), en el Gacha, las Noticias, el Buzón, los Mensajes, Aspecto (la explicación, plegada) y el buscador (Anime / Manga, sin kanji).",
      ] },
      { titulo: "Arreglos", ico: "修", items: [
        "En el móvil, los datos de la ficha (formato, episodios, temporada…) salían con huecos y puntos sueltos.",
        "En **Gente**, «Afinidad» salía sola cuando no hay nada que comparar.",
        "Los filtros del **Ranking** y los de **Explorar** no quedaban alineados con lo demás.",
        "Las notas van siempre con **coma**, y tu **nota media** es la misma en el Archivo, el Perfil y Gente.",
        "El número de los filtros («Amigos 7») quedaba más alto que la palabra.",
        "En el **Ranking**, en lo que no tiene portada, la nota tapaba el nombre.",
        "En Editar perfil, los botones de la lista del escaparate van alineados.",
        "«En pausa» de Hoy salía desordenado: ahora va por lo último que tocaste.",
        "En el móvil, la fila «Cuándo» de la ficha ya no se sale de la pantalla, y los estados (Visto, Viendo…) van en dos filas de tres para que no se corten.",
      ] },
    ],
  },
  {
    id: "1.0.1",
    version: "1.0.1",
    fecha: "diciembre de 2026",
    titulo: "Arreglos y pequeños añadidos",
    jp: "直",
    secciones: [
      { titulo: "Nuevo", ico: "新", items: [
        "**Apartados a tu gusto** en la nota por apartados: con **＋ Añadir** pones los tuyos (Construcción de mundo, Relaciones, Opening…), hasta 10 por título. **Disfrute** ya no sale de serie; lo que ya habías puntuado se queda.",
        "**便 Mensajes** tiene su propio botón arriba, junto al buzón, con los que no has leído.",
        "**Noticias**: eliges qué webs **sigues**, y las que hablan de algo de tu archivo llevan su **portada** («◆ Lo tienes»), que abre tu ficha.",
        "Filtro **蝕 Eclipse** en el álbum del Gacha.",
        "Tres **logros** nuevos: **話 Diario de a bordo** (tu primera nota en un episodio), **響 Eco** (tu primera reacción) y **続 Constancia** (4 semanas seguidas en tu diario).",
        "**Ya terminados**, en Explorar: quita los que no te interesan con **✕**, o todos con **Quitar todos** (siguen en Pendiente).",
        "Si hay una **versión nueva** y tienes KIROKU abierto, sale un aviso con **↻ Recargar**.",
      ] },
      { titulo: "Cambios", ico: "調", items: [
        "**Otros operadores**, en la ficha, va plegado, con pestañas **Amigos** y **Todos**, y ya plegado enseña a alguien que lo ha comentado.",
        "**Anime de la temporada**: la votación sale una vez al día al entrar mientras no hayas votado, y el panel de Gente es más compacto.",
        "El **reto del año** ya no lleva barra: solo la meta, y al empezar el año siguiente te dice si lo cumpliste.",
      ] },
      { titulo: "Arreglos", ico: "修", items: [
        "En el móvil, **cambiar de pestaña es mucho más rápido** (antes tardaba casi medio segundo y no respondía mientras tanto).",
        "En el ordenador, la barra de pestañas y el pie ya no tapan el menú **⋮**.",
        "En el móvil, la cabecera del **Archivo** es más compacta, y en **Cuenta** un correo largo ya no saca los botones de la pantalla.",
      ] },
    ],
  },
  {
    id: "1.0",
    version: "1.0",
    fecha: "diciembre de 2026",
    titulo: "KIROKU 1.0",
    jp: "壱",
    secciones: [
      { titulo: "Antes de nada", ico: "⚠", items: [
        "La 1.0 trae **muchas cosas nuevas a la vez**, y aunque está probada, **puede haber fallos**. Si ves algo raro (algo que no se guarda, una pantalla que no carga, un botón que no hace nada), cuéntalo por Discord a **ratixx_batalla**, con qué hacías y en qué móvil o navegador. Se irá arreglando sobre la marcha.",
        "**Gracias por estar en la beta**: si tenías cuenta antes de la 1.0, al entrar te esperan **10 tickets** para el Gacha y, para siempre, la insignia **創 Fundador** junto a tu nombre.",
      ] },
      { titulo: "Tu archivo", ico: "蔵", items: [
        "Estado nuevo, **En pausa** 休止: para lo que dejas a medias con idea de volver. En Hoy sale plegado con «Retomar», y sumar un episodio lo retoma solo. Al importar de AniList o MyAnimeList, lo que tenías en pausa llega en pausa.",
        "**Tu diario**, en el Perfil: un mapa del año con los días que viste algo, tus semanas seguidas y a qué hora sueles ver. Toca un día para ver qué viste. Empieza a contar desde ahora.",
        "**Reto del año**, en Hoy: eliges cuántos títulos terminar (o cuántas horas ver) en el año, y al empezar el siguiente KIROKU te dice si lo cumpliste. Cuenta también lo que ya llevas. Cumplirlo da el logro nuevo **誓 Palabra cumplida**.",
        "**Nota por apartados** (en Tu registro, «› Por apartados»): Historia, Animación, Música y Personajes, de 0 a 10. La nota sigue a la media mientras no la cambies a mano. En Comparar sale «Os encanta a los dos».",
        "**🔒 Solo yo**: un título puede quedar solo para ti, sin que salga en tu perfil, en Gente, en Comparar ni en el ranking.",
        "Ordenar el Archivo por **Episodios** cuenta todos los del título (con sagas, la suma).",
        "Las **sagas** distinguen lo que es canon: las OVA y los especiales salen pero no cuentan para terminarla, y una peli que cuenta lo mismo que una serie vale por ella. Cada ficha dice qué es («Canon · temporada 2 de 4», «Especial»…).",
      ] },
      { titulo: "Fichas", ico: "詳", items: [
        "**Notas por episodio**: deja una nota en el episodio al que has llegado y lee las de los demás hasta donde vas tú; las de más adelante se quedan cerradas para que no te destripen nada. Se puede contestar. Al llegar a un episodio con notas, te avisa en Hoy.",
        "**Tráiler** dentro de la ficha, y la **sinopsis en español**: en Chrome de ordenador la traduce el propio navegador, sin mandarla a ningún sitio; en los demás, un enlace a Google Translate.",
        "**Si te gustó esto**: al final de la ficha, 6 recomendaciones de la gente de AniList, sin lo que ya tienes, con «＋ Pendiente».",
        "**Lo que opinan los demás**: en «Otros operadores» salen sus comentarios, con me gusta. Si aún no lo has terminado, los que avisan de spoiler salen tapados.",
        "El **formato, la temporada, el estudio y los géneros** de la ficha llevan a Explorar con ese filtro puesto.",
        "**共有 Compartir como imagen** (en Tu registro): una imagen para historias con la portada, tu nota, el estado y, si quieres, tu comentario.",
      ] },
      { titulo: "Explorar", ico: "探", items: [
        "**混 Haz una mezcla**: elige 2 o 3 títulos de tu archivo y KIROKU junta lo que la gente recomienda de cada uno, con lo que sale en más de uno arriba.",
        "**🚫 Géneros fuera**: marca los géneros que no quieres ver y no te saldrán en Explorar, en Esta temporada ni en la mezcla.",
        "«Ocultar lo que ya tengo» ya no deja la lista vacía: busca hasta llenarla.",
      ] },
      { titulo: "Gente", ico: "友", items: [
        "**Mensajes** entre amigos, en el Buzón (o «Escribir» en su perfil). Solo de dos en dos, y se pueden borrar y reportar. No van cifrados: lo dice la ayuda.",
        "**Reacciones**: 🔥 😭 😂 😱 ❤️ a lo que terminan tus amigos, en la actividad y en su ficha.",
        "**Bloquear** a alguien (⋮ en su perfil): deja de verte, de escribirte y de recomendarte. Se deshace en Privacidad.",
        "**票 Anime de la temporada**: las dos últimas semanas de cada temporada, en Gente, votas tu favorito de lo que has visto de ella. Votar da 1 ticket, y al cerrar sale el podio.",
        "**記念 Aniversario**: el día que tu cuenta cumple un año, un resumen de ese año, 5 tickets y una insignia con los años junto a tu nombre.",
      ] },
      { titulo: "Hoy y el móvil", ico: "今", items: [
        "**Noticias** de anime en Hoy y en ⋮ → Noticias de anime, de webs en español (y en inglés si quieres). Solo el titular y un enlace a la web que la publicó.",
        "**Calendario en tu móvil** (Editar perfil → Cuenta): un enlace para Google Calendar o el calendario del iPhone con los episodios de lo que estás viendo.",
        "**Instalar KIROKU** en el ⋮, para tenerlo como una app.",
        "En el móvil, la barra de abajo ya no desaparece al cambiar de pestaña, el ⋮ queda fijo y todo cabe también en pantallas estrechas o con la letra grande.",
      ] },
      { titulo: "Cuenta", ico: "鍵", items: [
        "Ya se puede **entrar con Google**, y enlazarlo con tu cuenta de Discord en Editar perfil → Cuenta.",
        "**Privacidad y aviso legal** (en el pie y en el ⋮): qué se guarda, quién lo ve y cómo borrarlo.",
        "**Borrar la cuenta** lo borra ya todo, también los datos con los que entrabas, y antes te deja **descargar tu archivo**.",
        "Las cuentas nuevas empiezan con **«¿Qué has visto ya?»**: tocas lo que ya viste de lo más popular y entra en tu archivo de golpe. Y quien aún no tiene cuenta puede **echar un vistazo** con un archivo de ejemplo.",
      ] },
      { titulo: "Retoques", ico: "調", items: [
        "Apuntar algo como **Visto** desde el buscador abre su ficha en la nota, para puntuarlo al momento.",
        "**Borrar** un título es al momento, con Deshacer durante 8 segundos.",
        "Al ver el archivo de otro, una franja dice **«Estás viendo a…»**, con ✕ para volver al tuyo.",
        "En «Carta despertada», tocar fuera o Esc pasa a la siguiente.",
        "Las normas salen al apuntar tu primer título y el aviso del ranking al cumplir el mes, no nada más entrar.",
      ] },
    ],
  },
  {
    id: "2026-12-20",
    version: "0.9.10",
    fecha: "diciembre de 2026",
    titulo: "Navidad en KIROKU",
    jp: "冬",
    secciones: [
      { titulo: "Calendario de adviento", ico: "冬", items: [
        "Del **20 de diciembre al 6 de enero**, en Hoy, una **casilla cada día**: ábrela y te llevas **2 tickets**. Cada una solo se abre su día, como un calendario de adviento de verdad.",
        "El **25** y el **6** traen un regalo especial: **una carta brillante** de una que aún no tengas brillante. Esas dos se pueden abrir **cualquier día hasta el 6 de enero**, por si no entras en Navidad o en Reyes.",
        "Abre **10 casillas** y te llevas la insignia **«Navidad 2026»** 冬 junto a tu nombre. Solo se consigue este año.",
      ] },
      { titulo: "Gacha", ico: "雪", items: [
        "Nuevo set **Invierno** 雪: las 30 más populares con paisajes nevados (Frieren, Vinland Saga, Mushishi, Tokyo Godfathers…). Es banner mientras dura el evento y después se queda en el álbum.",
        "Complétalo y, además de sus 3 tickets, te llevas el marco **Nieve** (Editar perfil → Aspecto). No pide brillante.",
      ] },
      { titulo: "Ambiente", ico: "✦", items: [
        "**Nieve** en la cabecera y gorro en el logo hasta Reyes. Si tienes las animaciones apagadas, la nieve se queda quieta; con «Rayitas de pantalla» apagadas, no sale.",
      ] },
    ],
  },
  {
    id: "2026-12-15",
    version: "0.9.9",
    fecha: "diciembre de 2026",
    titulo: "Retoques",
    jp: "調",
    secciones: [
      { titulo: "Explorar", ico: "探", items: [
        "La pestaña **Temporada** ahora es **Explorar**: se abre con todo AniList y sus filtros, y **«Esta temporada»** es un botón grande arriba (con ◀ ▶ para otras temporadas).",
        "**«Cargar más»** añade lo nuevo sin volver a cargar lo de antes: va mucho más rápido.",
      ] },
      { titulo: "Gente y ranking", ico: "友", items: [
        "**Carga más rápido**, y al volver sale al momento.",
        "En el móvil, un **índice arriba** para ir directo al ranking, a invitar o a la actividad.",
        "El **ranking de la semana** pide ahora **un mes** de cuenta (antes, una semana), también a las cuentas que ya existían. Al entrar sale un aviso para jugar limpio, con un hueco para opinar del ranking si quieres.",
      ] },
      { titulo: "Perfil", ico: "人", items: [
        "El **nombre** se cambia en Editar perfil → Aspecto (ya no pulsándolo en el perfil, que se cambiaba sin querer).",
        "La **foto de perfil** va aparte de la minifoto: puede ser la de tu cuenta o **cualquier personaje** de un título del que tengas la brillante. Cambiar o quitar la minifoto ya no te deja sin foto.",
        "**Cuatro marcos nuevos**: Sombra (oscuro y discreto), Tinta, Carmesí y Jade.",
        "Los logros de **títulos en el archivo** (Coleccionista, Archivista, Alejandría) cuentan como el Archivo: cada saga es un título. Los que ya tenías no se pierden.",
      ] },
      { titulo: "Hoy y sagas", ico: "今", items: [
        "En el calendario, **«¡Solo una semana más!»** y **«Último episodio»**; en Viendo, cuándo acaba lo que se emite.",
        "Al añadir una saga, **«Nota y comentario por temporada»** destaca más y deja puntuar cada una con su propia barra.",
      ] },
      { titulo: "Gacha", ico: "運", items: [
        "Un set solo sale **completo** si tienes todas sus cartas ahora (si cambias una, deja de estarlo; el premio cobrado se queda).",
        "Lo que consigues sale solo de **«La busco»**, y deja el hueco libre.",
        "La ceremonia de la **Eclipse** ya no queda tapada por los avisos en el móvil.",
      ] },
      { titulo: "Para todos", ico: "全", items: [
        "**Rayitas de pantalla** (menú ⋮): quita las líneas finas del fondo si te molestan.",
        "Fuera el aviso de que la hora del móvil va adelantada (KIROKU lo sigue corrigiendo solo).",
        "En el móvil, **ninguna página es más ancha que la pantalla** (el Álbum se podía desplazar de lado).",
        "Apoyar KIROKU tiene un **segundo objetivo**: 25 para subirla a la Play Store.",
        "Si KIROKU se actualiza mientras lo tienes abierto, **se pone al día solo** al volver a la pestaña o a la app (nunca a mitad de algo: si estás escribiendo o con una ficha abierta, espera a que cambies de pestaña).",
        "La barra de Apoyar **se actualiza sola** con cada café de Ko-fi (lo que pase del primer objetivo va al segundo), y la mascotita ya no tapa el texto.",
      ] },
    ],
  },
  {
    id: "2026-12-14",
    version: "0.9.8",
    fecha: "diciembre de 2026",
    titulo: "Zona +18 (beta)",
    jp: "艶",
    secciones: [
      { titulo: "Zona +18", ico: "艶", items: [
        "**Zona +18**: un apartado aparte, con su propio archivo, Viendo y estadísticas, para títulos para adultos. Nada de lo que hay ahí sale en tu perfil, en Gente, en el ranking, en las estadísticas ni en el enlace público.",
        "De momento es una **función exclusiva de algunos usuarios**, los **partners**, que han ayudado a KIROKU: está en **beta**, y los partners tienen prioridad para usar lo que está en beta.",
        "Si la tienes, está en el **menú ⋮**. La primera vez se confirma la edad, las portadas salen **difuminadas** hasta pulsarlas (se puede quitar) y, por defecto, **solo la ves tú**: tú eliges a quién dejar pasar.",
      ] },
    ],
  },
  {
    id: "2026-12-13",
    version: "0.9.7",
    fecha: "diciembre de 2026",
    titulo: "Pulido",
    jp: "磨",
    secciones: [
      { titulo: "Toda la web", ico: "全", items: [
        "**Más limpia**: los títulos de cada apartado se leen mejor, los botones van en letra normal y sobran menos adornos. Lo de siempre (negro, naranja y kanji) sigue ahí.",
        "Al abrir una carta, su **portada vuela hasta la ficha**, y vuelve a su sitio al cerrarla. Cambiar de pestaña también es más suave.",
        "Si tienes las **Animaciones** en «Nunca» (menú ⋮), todo va como antes, sin movimiento.",
        "En el móvil, **botones más grandes** para acertar con el dedo, y los avisos largos se quedan lo que se tarda en leerlos.",
      ] },
      { titulo: "Hoy", ico: "今", items: [
        "El **resumen del año** ocupa una franja fina en vez de media pantalla.",
        "En el móvil, **Viendo** enseña los 4 primeros y el resto con «Ver los N»: la semana y lo demás quedan más a mano.",
        "Al sumar un episodio, la barra **avanza** en vez de saltar.",
      ] },
      { titulo: "Gente", ico: "友", items: [
        "**Lo primero es la gente**: el ranking de la semana y «Invita a un amigo» pasan a la columna de al lado (en el móvil, debajo).",
        "En el **ranking de la semana**, lo que marcas como visto **«∞ Atemporal»** (lo que viste hace tiempo) ya no suma. Si lo pasas a Atemporal después de marcarlo, se quita lo que había sumado. Lo que estás viendo sin fecha sigue contando.",
      ] },
      { titulo: "Álbum", ico: "札", items: [
        "**Ordenar por nombre** y **buscador de cartas**: escribe parte del título (vale en inglés, en japonés o como lo tengas en tu archivo) y salen solo esas.",
      ] },
    ],
  },
  {
    id: "2026-12-12",
    version: "0.9.6",
    fecha: "diciembre de 2026",
    titulo: "Sin huecos",
    jp: "隙間",
    secciones: [
      { titulo: "Gente", ico: "友", items: [
        "**Ranking de la semana**: quién ha visto más **episodios**, leído más **capítulos** y **terminado** más títulos de lunes a domingo, con el ganador de la semana pasada. Con el filtro **Amigos**, solo entre vosotros. Lo que importas y la primera semana de una cuenta no cuentan.",
        "**Invita a un amigo**: en Gente tienes tu enlace (tu código es tu **@alias**). Cuando tu invitado llegue a **10 títulos**, **5 tickets para cada uno**. Si te invitaron, puedes decir quién en tus 7 primeros días.",
      ] },
      { titulo: "Perfil", ico: "人", items: [
        "**El escaparate ya no deja huecos**: los widgets se colocan en columnas según lo que ocupa cada uno, en el orden que elijas, y encajan hasta el final.",
        "**Viendo ahora** enseña más: los 6 últimos y el resto con **«Ver más»**. En **Editar perfil → Escaparate** eliges si salen todos, **solo anime** o **solo manga**.",
        "La **foto de personaje** (la minifoto, también como foto de perfil) ya no sale con la cabeza cortada.",
      ] },
      { titulo: "Intercambios", ico: "換", items: [
        "Las propuestas del **Buzón** enseñan las dos cartas y, debajo, **cuántas tienes de la que te piden** (y cuántas te quedarían) y si **la que recibes es nueva** para tu álbum o ya la tienes.",
      ] },
      { titulo: "Apoyar KIROKU", ico: "応", items: [
        "**♥ Apoyar** tiene ahora su propio apartado, con lo que se hace con lo que llega y el **objetivo del momento**: un dominio propio para KIROKU. Se apoya por **Ko-fi**.",
      ] },
      { titulo: "Arreglos", ico: "修", items: [
        "En el menú ⋮ salía «Admin» a todo el mundo (no hacía nada): ya no.",
      ] },
    ],
  },
  {
    id: "2026-12-11",
    version: "0.9.5",
    fecha: "diciembre de 2026",
    titulo: "Intercambios a la vista",
    jp: "交換",
    secciones: [
      { titulo: "Intercambios", ico: "換", items: [
        "Cuando aceptan o rechazan tu propuesta **te llega un aviso**: «Diste X a Fulano y te llegó Y». En el **Buzón → Intercambios** tienes también los hechos en estos 7 días.",
        "**El límite, claro**: son 3 intercambios cada 7 días por persona. El buzón dice cuántos llevas y cuándo se libera el siguiente, y si la otra persona ya ha llegado a 3, la propuesta lo dice antes de que pulses Aceptar (antes salía un error sin decir de quién era).",
        "**«La busco»** dice **quién tiene** cada carta que buscas, con enlace a su álbum. Y en el álbum de otro, el filtro **★ Lo buscas** deja solo las suyas que tú buscas.",
      ] },
      { titulo: "Gente y perfil", ico: "友", items: [
        "En **Gente**, filtro **Amigos** (el ranking entre vosotros) y un buscador por **@alias** o nombre.",
        "**Personajes del escaparate**: busca por el título o por el **nombre del personaje**; así llegas también a los secundarios. Siguen saliendo solo los de tus cartas despertadas.",
      ] },
      { titulo: "Archivo", ico: "蔵", items: [
        "Con **⧉ Sagas**, una saga de la que has terminado unas temporadas y te falta la siguiente ya no sale en **Viendo**: está en **Pendiente**. En Viendo queda solo lo que de verdad estás viendo.",
      ] },
      { titulo: "Uso de AniList", ico: "通", items: [
        "Para saber si AniList se queda corto, tu navegador cuenta **cuántas peticiones** le hace cada día (solo el número: ni qué buscas ni qué miras).",
      ] },
    ],
  },
  {
    id: "2026-12-10",
    version: "0.9.4",
    fecha: "diciembre de 2026",
    titulo: "Amigos",
    jp: "友",
    secciones: [
      { titulo: "Amigos", ico: "友", items: [
        "**Amigos**: pide amistad desde el perfil de cualquiera. Cuando la acepte, os veis lo que solo enseñáis a los amigos. Las solicitudes y tu lista están en el **Buzón**, y la lista solo la ves tú.",
        "**Privacidad nueva**: tu archivo, tus comentarios, quién te recomienda y tus fotos, cada uno para **todos**, solo tus **amigos** o **solo tú** (Editar perfil → Privacidad).",
        "Las listas de antes («pueden ver mi archivo» y «pueden recomendarme») se han convertido en **solicitudes de amistad**. Hasta que se respondan, todo sigue como estaba.",
        "**Editar perfil → Cuenta**: con qué entras. Desde ahí enlazas Google (o Discord) a tu cuenta y entras con cualquiera de los dos.",
      ] },
      { titulo: "Comentarios", ico: "筆", items: [
        "**Me gusta** en los comentarios, en la ficha de otro y en la actividad de Gente. En los tuyos ves cuántos y de quién.",
        "**Sin spoilers**: cualquier comentario se puede reportar (⚑ Spoiler). Si lo es, se oculta y quien lo escribió recibe un aviso o un baneo: mientras dure, sin comentarios, recomendaciones, me gusta ni amigos. Al entrar te lo recordamos una vez.",
      ] },
      { titulo: "Gente", ico: "比", items: [
        "**Afinidad** que dice algo: antes casi todos salíais entre el 86 y el 98 %. Ahora mide si os gustan **más las mismas cosas**, aunque uno puntúe más alto: 50 % es ni fu ni fa, y con pocas notas en común se queda cerca del 50 %.",
      ] },
      { titulo: "Arreglos", ico: "直", items: [
        "**Explorar** vuelve a funcionar: AniList cambió cómo trata los filtros vacíos y salía «No se pudo hablar con AniList».",
      ] },
    ],
  },
  {
    id: "2026-12-08b",
    version: "0.9.3",
    fecha: "diciembre de 2026",
    titulo: "Explorar, fotos y ayuda",
    jp: "探索",
    secciones: [
      { titulo: "Encontrar", ico: "探", items: [
        "**Explorar**, en Temporada: todo AniList con filtros (anime o manga, género, año, formato, estado, país y orden), de 24 en 24 y con «Ocultar lo que ya tengo».",
        "**Buscador** más listo: primero lo que mejor coincide con lo que escribes y, entre eso, lo mejor valorado. Tu archivo sale al momento, AniList a partir de 2 letras, y lo ya buscado no se vuelve a pedir.",
        "En la ficha, **JustWatch**: te dice dónde verlo en España, también lo que AniList no sabe.",
      ] },
      { titulo: "Perfil", ico: "写", items: [
        "**Fotos de eventos**: hasta 3, con su pie, en Editar perfil → Fotos. Se reducen antes de subirlas y pierden los datos de la cámara (también la ubicación). Tú eliges quién las ve, y salen en tu escaparate como polaroids.",
      ] },
      { titulo: "Ayuda", ico: "質", items: [
        "**Preguntas frecuentes** en el menú ⋮, con buscador: cómo subir de nivel, cómo se consiguen tickets, qué es cada carta, quién ve tu archivo…",
        "La carta **Eclipse** brilla a su manera: corona de oro que gira, destello y halo.",
      ] },
    ],
  },
  {
    id: "2026-12-08",
    version: "0.9.2",
    fecha: "diciembre de 2026",
    titulo: "Perfil y Gacha",
    jp: "蝕",
    secciones: [
      { titulo: "Gacha", ico: "運", items: [
        "**Carta Eclipse** (蝕): 1 de cada 1000. Sale a pantalla completa y te da **insignia** junto a tu nombre, **aura** en Gente, una **entrada** al visitar tu perfil y un **pedestal** en tu vitrina.",
        "**Calendario**: un ticket al día y, el séptimo, 5 tickets y 10 fragmentos. No se pierde por saltarte días.",
        "**Más tickets**: 2 por título terminado (antes 1), 3 por saga completa, 1 por logro y 1 por cada 10 notas.",
        "**Intercambio** sin repetidas: puedes dar tu única copia (y si es brillante, va brillante). Al proponer salen primero las que el otro busca y las que no tiene. La Eclipse única no se cambia.",
        "**Buscar una carta** para «La busco», con la rareza que tendría.",
      ] },
      { titulo: "Perfil", ico: "人", items: [
        "**Ocho vitrinas** para tus cartas: abanico, rejilla, expositor, carrusel, podio, mesa, escalera y cascada.",
        "Los **carruseles giran solos**, en 3D, y se paran al pasar el ratón (con las animaciones quitadas, quietos).",
        "**Favoritos** con cuatro estilos: número uno, carrusel, estantería y ranking.",
        "Widget nuevo: **Personajes**, tus favoritos de las cartas despertadas, con su **ficha** (papel, de qué título, edad, cumpleaños y cuántos lo tienen de favorito en AniList) o en carrusel, galería o medallas.",
        "Tu **minifoto** puede ser también tu **foto de perfil**.",
        "**Editar perfil** más corto: Aspecto, Escaparate y Privacidad (que junta quién te ve, quién te recomienda y el enlace público).",
        "Fuera los **fondos** de perfil: se queda el banner.",
        "El **resumen del año** ahora son **historias**: una pantalla por cifra (horas, títulos, género, mes, estudio, tu top 5, tu nota y tu carta más rara) que se pasan tocando o deslizando, y al final la imagen para compartir. Sale en diciembre y la primera semana de enero, a lo grande en Hoy.",
        "El **buscador** de arriba vuelve a ser de una línea.",
      ] },
    ],
  },
  {
    id: "2026-12-03",
    version: "0.9.1",
    fecha: "diciembre de 2026",
    titulo: "Arreglos y móvil",
    jp: "調整",
    secciones: [
      { titulo: "Cuentas claras", ico: "数", items: [
        "**Una saga cuenta como un título** en todas partes: en el Archivo los estados ya suman el total, y una saga de la que vas por la segunda temporada está en Viendo.",
        "Lo terminado se llama **Vistos** en todas partes (Archivo, Perfil, Gente y enlace público), y en Gente sale cuántos ha visto cada uno, en vez del total.",
        "Menos cifras repetidas: fuera **Días** y **Reparto** del Perfil (está en el Archivo) y «En emisión en tu archivo» de Temporada (está en Hoy).",
        "**Visto es visto entero**: al marcarlo se completan los episodios, si le quitas uno vuelve a Viendo, y lo que aún se emite se queda en Viendo, al día.",
        "**Doraemon y Shin-chan** (las series) siguen en tu archivo, pero ya no suman horas, experiencia ni logros. Sus películas, sí.",
        "**Hallyu** pide ahora 5 manhwa terminados. Quien ya lo tenía, lo conserva.",
      ] },
      { titulo: "Más a mano", ico: "手", items: [
        "**⏭ Al día**: en Hoy y en la ficha, marca de golpe todo lo que ya ha salido.",
        "Se puede **añadir directamente como Abandonado**, y los botones de añadir llevan el color de cada estado.",
        "**Borrar** está arriba, junto a «Tu registro», y pide confirmación.",
        "Al añadir una saga entera, cada temporada puede llevar **su nota y su comentario**.",
        "La caja del **comentario** es más grande, crece al escribir y cuenta los caracteres.",
        "En el móvil, **bajar por la ficha ya no cambia la nota**: se pone tocando la barra o arrastrando en horizontal.",
        "Al añadir algo desde el archivo de otro, **la página ya no salta** arriba.",
        "Al visitar a alguien: filtro **«No lo he visto»** y el orden dice «Su nota».",
      ] },
      { titulo: "Más bonito", ico: "飾", items: [
        "**Desplegables** propios en toda la web, en vez de los del navegador.",
        "Cabecera nueva: el **buscador** se ve más y tu **perfil** destaca, con el porcentaje del nivel.",
        "Menú ⋮ más corto: lo de cada día arriba e importar y exportar plegado.",
        "La pestaña de los demás se llama **Gente** también en el PC; al visitar a alguien, sus **Cartas**; en tu Perfil, **Tus meses**; y en el Archivo el tipo se elige con botones, como en Hoy.",
        "Tier list con fila **Sin nota** y filtros que se deslizan en el móvil.",
        "En el móvil, el **perfil** ocupa menos y en **Operadores** el banner se ve entero.",
        "El aviso de **episodio nuevo** sale con su portada y dura más. En Hoy, lo que tienes por ver se ve mejor.",
      ] },
      { titulo: "Por dentro", ico: "⚙", items: [
        "Si la hora de tu dispositivo va desfasada, la sesión se renueva sola y te avisa, en vez de fallar con «JWT expired».",
        "Si tienes las animaciones quitadas en el sistema, KIROKU te pregunta si quieres verlas.",
        "KIROKU pasa a ser la **beta 0.9.1**: aún quedan cambios grandes por llegar.",
      ] },
    ],
  },
  {
    id: "2026-11-30",
    fecha: "30 de noviembre de 2026",
    titulo: "Tu perfil, a tu manera",
    jp: "自分",
    secciones: [
      { titulo: "Editar perfil", ico: "✎", items: [
        "Un botón en tu perfil (y en el menú ⋮) con todo por pestañas: **aspecto, escaparate, privacidad, recomendaciones y enlace público**. En el perfil ya no queda ningún ajuste.",
        "En Aspecto ves **cómo va quedando** mientras lo cambias, y los **banners** tienen su propia fila para ponerlos con un toque.",
      ] },
      { titulo: "Escaparate con widgets", ico: "♛", items: [
        "Elige qué enseñas y en qué orden: **favoritos, vitrina de cartas, la busco, viendo ahora, lo último, una reseña, tu colección, logros** y **una lista**. Se guarda solo.",
        "**La busco** en tu perfil: las cartas que quieres. Si a quien te visita le sobra alguna, se lo dice y puede proponerte el cambio.",
        "**Los favoritos** lucen el primero a lo grande sobre su banner, y **las cartas** van en abanico. Pulsa cualquiera para abrir su ficha.",
      ] },
      { titulo: "Y además", ico: "⚙", items: [
        "**Pulir** una carta baja a **50 fragmentos** (antes 60), y en el Gacha se ve cuántos te faltan. **Canjear** fragmentos pregunta antes.",
        "La cabecera enseña tu **nota media**, y al visitar a otro tienes a mano **Comparar** y **Cartas**.",
        "Tu **enlace público** luce los mismos favoritos y el abanico.",
      ] },
    ],
  },
  {
    id: "2026-11-29b",
    fecha: "29 de noviembre de 2026",
    titulo: "Recuerdos",
    jp: "記憶",
    secciones: [
      { titulo: "El Recuerdo del día", ico: "憶", items: [
        "La tirada gratis pasa a ser el **Recuerdo**: una carta de algo que **ya has terminado**, así que nace despertada. Con los tickets sigues descubriendo lo que no conoces.",
        "Sale brillante **1 de cada 50** veces (lo normal es 1 de cada 200), y cada 7 días seguidos es SR o más. Si ya tienes las cartas de todo lo tuyo, sale del pozo con más SSR.",
        "Sustituye a la tirada del día y a **la de la semana, que se va**. Si no lo has usado, la pestaña del Gacha lleva una **exclamación**.",
      ] },
      { titulo: "Cartas despertadas", ico: "覚", items: [
        "**Cada carta despertada te da su banner** para el perfil: tienes la carta y has terminado el título. Se pone en Perfil → Aspecto.",
        "**Despertar**: termina un título del que ya tenías la carta y verás su ceremonia. **1 de cada 5 sale brillante**, una vez por carta.",
        "Las que ya tenías y habías terminado están despertadas desde hoy. Y quien llevara un banner lo conserva hasta que lo cambie.",
      ] },
      { titulo: "Brillantes", ico: "✦", items: [
        "**La primera brillante abre todos los marcos y fondos** (antes, 1 y 3). El título propio sigue en 5. No se gastan.",
        "**Minifoto**: con la brillante de un título, un personaje suyo junto a tu avatar. Se ve en tu perfil, en Operadores y en tu enlace público.",
        "**Pulir**: con 60 fragmentos, una carta despertada que elijas pasa a brillante.",
      ] },
      { titulo: "Con los demás", ico: "⇄", items: [
        "**Intercambio de cartas**: en el álbum de otro operador, pulsa **⇄** en una de sus repetidas y elige cuál le das. Repetida por repetida, de la misma rareza y tres por semana. Nadie pierde su carta ni su brillo. Se contesta en el **buzón**.",
        "**Regala al recomendar 🎁**: si tienes repetida la carta de un título, puede ir con la recomendación. Si la otra persona lo termina, **ganas un ticket**. Si la descarta, vuelve a ti.",
        "**La busco ☆**: apunta hasta 12 cartas que quieres y los demás lo verán en tu álbum, con las que te pueden dar.",
        "En el álbum, filtros de **Repetidas** y, en el de otro, **Te faltan**.",
      ] },
      { titulo: "Y además", ico: "⚙", items: [
        "**Animaciones** en el menú ⋮: según el sistema, siempre o nunca. Si tu equipo las tiene quitadas, con «Siempre» vuelven.",
        "**Anime o manga** en Hoy: un filtro para «Viendo» y «Esta semana».",
        "**El tutorial** recorre ahora todas las secciones, por capítulos. En el menú ⋮, cuando quieras.",
      ] },
    ],
  },
  {
    id: "2026-11-29",
    fecha: "29 de noviembre de 2026",
    titulo: "Hoy, misiones y listas",
    jp: "今日",
    secciones: [
      { titulo: "Cada día", ico: "✦", items: [
        "**Pestaña Hoy**, la que se abre al entrar: lo que tienes a medias con su botón **+1**, los **episodios de la semana** de lo que sigues y **¿Qué veo hoy?**, que elige entre tus pendientes según el tiempo y las ganas que tengas.",
        "En el móvil, **desliza una carta a la derecha** para sumar un episodio o un capítulo sin abrirla.",
        "Aviso cuando **sale un episodio** de lo que estás viendo.",
        "**Misiones semanales**: tres por semana, 2 tickets del Gacha cada una. Se cobran solas.",
        "**KIROKU se abre sin conexión** con una copia de tu archivo. Lo que cambies se guarda en el dispositivo y se envía al volver.",
      ] },
      { titulo: "Tu perfil", ico: "♛", items: [
        "**El banner de un título como fondo de tu perfil**: en Aspecto, elige entre los de tu archivo. Con 2 brillantes; los demás fondos, con 3.",
        "**Escaparate**: 5 favoritos y 5 cartas arriba del todo.",
        "**Las cartas brillantes desbloquean aspecto**: marco del avatar con 1, fondo del perfil con 3 (2 si es un banner) y título propio con 5. No se gastan.",
        "**Los logros ya no se pierden**: lo que consigues se queda.",
        "**Resumen del año 総集編**: horas, géneros, lo mejor y tu carta más rara, en una imagen para guardar o compartir. En Perfil.",
        "**Enlace público** (apagado de serie): quien lo tenga ve un resumen de tu perfil sin cuenta. Ni comentarios ni tu archivo título a título.",
      ] },
      { titulo: "Con los demás", ico: "⇄", items: [
        "**Listas propias** («para ver con amigos», «top Ghibli»), con apuntes y numeradas si quieres. Eliges quién las ve. Se añade desde la ficha con **☰ Listas**.",
        "**Comparar**: al visitar a otro operador, en qué coincidís, dónde discrepáis y qué le encantó que no tienes.",
        "**Trae tu lista de AniList** con tu nombre de usuario, **o la de MyAnimeList** con el archivo que da su página. En el menú ⋮.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "**Tirada de la semana** en el Gacha: una carta gratis cada semana, con **diez veces más suerte de brillante** (1 de cada 20). Y si te queda alguna tirada gratis, la pestaña lleva una **exclamación**.",
        "**Dónde verlo**: la ficha de un anime dice en qué plataformas está, con su enlace. Las que no suelen funcionar en España quedan tras **＋**.",
        "**Operadores**: tarjetas más alargadas, y quien lleva un banner en su perfil lo luce ahí. Los tres con más experiencia llevan el número en oro, plata y bronce.",
        "En la ficha, **Otros operadores** enseña estado y nota, sin los comentarios. **Listas** va junto a Recomendar.",
        "En el Gacha, el set **Manhwa** pasa a 50 cartas y **Manhua**, a 40. Si ya lo habías completado, conservas el premio.",
        "**La semana de Hoy** luce las portadas grandes. En el móvil es una tira que se desliza y empieza en hoy.",
        "**¿Qué veo hoy?** ocupa una sola fila, con dos desplegables.",
        "En el perfil, la **configuración** va a la izquierda y el **aspecto**, a la derecha y con muestras más grandes.",
        "**Deshacer** deshace lo que dice su aviso, aunque después hayas cambiado otra cosa.",
        "La **ficha se cierra pulsando fuera**, y lo que escribes en el comentario se guarda también si la cierras enseguida.",
        "Marcar **todos los episodios de un pendiente** de golpe lo pasa a Visto.",
        "Los textos grises **se leen mejor**, y en el iPhone los campos ya no hacen zoom al tocarlos. Botones pequeños más fáciles de acertar.",
        "El **álbum del Gacha** se carga de 60 en 60 cartas, y los sets de la semana cambian el lunes también en verano.",
        "El tutorial enseña a **mantener pulsada una carta** para cambiarle el estado.",
      ] },
      { titulo: "Arreglos", ico: "✚", items: [
        "La **barra de episodios** de los títulos de más de 60 se quedaba gris: vuelve a llenarse del color del estado.",
        "Al **invocar en el móvil**, la pantalla sube al portal y se ve toda la animación: antes te quedabas abajo, en los botones.",
        "**Añadir la saga** sale en menos de un segundo: antes podía tardar varios. Y a las sagas de 9 temporadas o más ya no les falta la última.",
        "La **cabecera del perfil en el móvil** respira: la barra, las cifras y los botones van a todo el ancho. El marco de avatar ya encaja con la foto.",
        "Un cambio hecho mientras KIROKU se actualizaba, o en otro dispositivo, **podía perderse**. Ya no. Tampoco si cierras la pestaña antes de que se envíe.",
        "Si un registro no se puede guardar, los demás **se guardan igual** y te dice cuál falla.",
        "Filtrar el Archivo mientras llegaban datos te sacaba del campo, y **Quitar filtros** desactivaba Sagas.",
        "Pulsar Intro muy rápido en el buscador añadía el título **sin vincular** a AniList.",
        "El Gacha a veces **aparecía encima de otra sección**, y volver rápido de un perfil ajeno lo dejaba a la vista.",
        "Si falla la entrada con Discord, el aviso sale **en español** y dice qué hacer.",
        "Más **seguridad** al ver archivos y recomendaciones de otros operadores.",
      ] },
    ],
  },
  {
    id: "2026-11-28e",
    fecha: "28 de noviembre de 2026",
    titulo: "Cartas coleccionables",
    jp: "図鑑",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**El Gacha ahora es de cartas**: cada invocación saca anime o manga de AniList (dos pozos, cada uno con su álbum) como una **carta coleccionable**, con su rareza por la nota de AniList, su tipo y su número de colección.",
        "**Tickets**: se ganan viendo. **2 por cada nivel** (también los que ya tenías) y **1 por cada título terminado**. La **tirada del día** sigue siendo gratis, y cada 7 días seguidos es SR o más.",
        "**Descubre**: lo que no tienes en el archivo sale como **NUEVA**, con su sinopsis y un botón para **apuntarlo a pendientes**. Lo que ya terminaste sale **despertado 覚醒**, con marco dorado; y si terminas algo de lo que tienes carta, se despierta.",
        "**Invocar ×10** con una SR o más asegurada, y SSR segura si llevas 30 invocaciones sin ninguna. Las **repetidas dan fragmentos**: con 5, un ticket.",
        "**Álbum 図鑑** con filtros y **sets** (Leyendas, Studio Ghibli, Los 90, Manhwa…). Cada semana dos sets tienen su propio banner, y **completar un set da 3 tickets**.",
        "**3 logros nuevos**: Mazo, Set completo y Despertar. Y puedes ver el álbum de otros operadores desde su perfil.",
        "**Invocar luce más**: el portal se tiñe del color de lo mejor que viene, cada carta sale con un estallido de su rareza y, si te toca una **brillante ✦** (1 de cada 200 cartas), el altar entero lo celebra.",
      ] },
      { titulo: "A saber", ico: "ℹ", items: [
        "El Gacha de pendientes («¿qué veo ahora?») se ha ido: su sitio lo ocupan las cartas.",
        "Las cartas, los tickets gastados, la piedad y la racha se guardan en tu cuenta: ahora van igual en el móvil y en el ordenador. La racha de la tirada del día empieza de cero.",
      ] },
    ],
  },
  {
    id: "2026-11-28d",
    fecha: "28 de noviembre de 2026",
    titulo: "El Gacha se pone serio",
    jp: "ガチャ",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**Banners temáticos**: además del pozo completo, cada semana hay dos temáticos (Algo corto, Noche de peli, Para leer, Joyas olvidadas, Lo mejor valorado…). **Cambian cada lunes.**",
        "**SSR garantizado**: a la décima invocación sin SSR, la siguiente es SSR seguro. Lo que te falta sale debajo de Invocar.",
        "**Tirada del día**: una invocación gratis al día con más suerte de SR y SSR, y una **racha 🔥** de días seguidos. Si un día no tiras, la racha vuelve a empezar.",
      ] },
      { titulo: "A saber", ico: "ℹ", items: [
        "La racha y el SSR garantizado se guardan en cada dispositivo: en el móvil y en el ordenador van por separado.",
      ] },
    ],
  },
  {
    id: "2026-11-28c",
    fecha: "28 de noviembre de 2026",
    titulo: "Arrastrar, importar y sagas a la vista",
    jp: "移動",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**Mantén pulsada una carta** del Archivo: se levanta y abajo salen cajas con los estados y ∞ Atemporal. **Suéltala en una** para cambiarle el estado sin abrir la ficha. Una saga apilada cambia todas sus temporadas, y todo se deshace con un toque.",
        "**Importar una lista de texto**: en ⋮, sube un **.txt** o pega tu lista (un título por línea, con nota o estado si quieres). KIROKU busca cada título en AniList y te deja revisar lo que ha encontrado antes de importar.",
        "Si un título es parte de una **saga**, la ficha lo avisa arriba, con un botón para **añadir la saga entera** de una vez.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "**7 logros nuevos** (61 en total): Paleta completa, Ensayista, Viajero en el tiempo, Recién salido, Paciencia infinita, Hallyu y Espíritu del bosque.",
        "**Mano blanda** y **Mano dura** ahora cuentan notas (10 de 9 o más / 10 por debajo de 6), así que se pueden tener las dos.",
      ] },
    ],
  },
  {
    id: "2026-11-28b",
    fecha: "28 de noviembre de 2026",
    titulo: "Más niveles y logros",
    jp: "実績",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**12 títulos de nivel nuevos**, de Curioso (NV 1) a **Dios del registro** (NV 100), pasando por Senpai, Maestro del maratón, Leyenda viva o Entidad multiversal.",
        "**29 logros nuevos** (54 en total): capítulos de manga leídos, pelis, **sagas completas**, rachas del mes, más géneros, estudios, notas y el nivel 60.",
        "Si desbloqueas varios logros a la vez, un solo aviso los junta todos. Cada logro da experiencia, así que es posible que subas algún nivel nada más entrar.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "**Nota a la saga** y **Añadir la saga** usan la misma barra de nota que Tu registro.",
      ] },
      { titulo: "Arreglos", ico: "✚", items: [
        "El **10** de la nota volvía a verse transparente, y el brillo del número dibujaba una caja. Ahora brilla limpio, y el 10 en dorado.",
        "La barra de nota ya no cambia de ancho al empezar a arrastrar.",
        "En la gráfica de **Sincronía**, «Tú» y «AniList» ya no se montan sobre los números.",
      ] },
    ],
  },
  {
    id: "2026-11-28",
    fecha: "28 de noviembre de 2026",
    titulo: "La consola de registro",
    jp: "操作盤",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**Tu registro** es ahora una consola. La nota se pone **arrastrando la barra**, que se llena del color de tu rango (siguen − y ＋ para afinar, y se puede escribir).",
        "Los **estados** son un raíl: una luz se desliza hasta el que eliges y la consola se tiñe de su color.",
        "Cada **episodio es un segmento**: pulsa uno para marcar hasta ahí (pulsar el último lo desmarca).",
        "El **comentario** parece una terminal.",
      ] },
      { titulo: "Móvil", ico: "▯", items: [
        "Archivo más compacto: **tres cartas por fila**, los seis estados a la vista sin deslizar y tipo, año, género y orden recogidos tras el botón **⚙**.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "KIROKU **recuerda lo que pide a AniList** (fichas, temporadas y sagas): la segunda vez se abren al momento y AniList se satura menos.",
      ] },
      { titulo: "Arreglos", ico: "✚", items: [
        "Los títulos largos en **Últimas** del Gacha ya no se salen del panel.",
        "En **Sincronía** del Perfil, las listas caben y la diferencia va en la misma línea que el título.",
      ] },
    ],
  },
  {
    id: "2026-11-23b",
    fecha: "23 de noviembre de 2026",
    titulo: "Sagas de un golpe",
    jp: "一括",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**⧉ Añadir la saga**, en la sección Temporadas de la ficha: apunta todas las temporadas de golpe, como vistas o pendientes, con **una nota para toda la saga** y el año en que la viste (o ∞ Atemporal). Ideal para pasar a KIROKU todo lo que ya habías visto. Se deshace de una vez.",
        "Si ya tienes todas las temporadas, **⧉ Nota a la saga** les pone a todas la misma nota.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "Con **⧉ Sagas** activo, los contadores de **Todos, Visto, Viendo…** del Archivo cuentan cada saga como un título, igual que la cifra de Títulos.",
      ] },
    ],
  },
  {
    id: "2026-11-23",
    fecha: "23 de noviembre de 2026",
    titulo: "Sagas, avisos y móvil",
    jp: "連作",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**Sagas**: las temporadas de un mismo anime se juntan en una sola carta apilada en el Archivo. Tócala para ver sus temporadas; el botón **⧉ Sagas** lo desactiva. Cada saga cuenta como un título.",
        "Sección **Temporadas** en la ficha: la saga entera en orden, con tu estado y tu nota en cada una, y **＋** para apuntar las que te faltan.",
        "**Tier list por sagas** (⧉ Sagas): una portada por saga con la nota media de sus temporadas.",
        "**Continúa**, en Temporada: la siguiente temporada de lo que sigues, en emisión, con fecha o anunciada.",
        "**Ya terminados**: si tenías en pendientes un anime en emisión, KIROKU te avisa cuando termina, con **▶ Empezar** en Temporada y la etiqueta **✓ Completo** en su carta.",
        "Progreso por **capítulos** en manga, manhwa y manhua; los manhwa y manhua salen con su nombre.",
        "Elegir **cuándo lo viste**: el año con ◀ ▶, los 12 meses a la vista y **∞ Atemporal** para lo que no tiene fecha.",
        "Ya no puedes **recomendar** algo que el otro ya ha visto, está viendo o abandonó (si lo tiene pendiente, sí: es un empujón).",
        "**Tutorial guiado** para quien llega nuevo; se repite en ⋮ → Ver el tutorial.",
        "Este apartado de **Novedades**.",
      ] },
      { titulo: "Móvil", ico: "▯", items: [
        "Pestañas **abajo**, como una app, y cabecera más compacta.",
        "Menos información y botones más pequeños en archivo, ficha, perfil, Temporada y Gacha.",
        "«En emisión en tu archivo» se puede **plegar**.",
        "El botón **Invocar** del Gacha se ve sin bajar.",
        "Se puede **añadir a la pantalla de inicio** y se abre como una app.",
      ] },
      { titulo: "Cambios", ico: "⚙", items: [
        "KIROKU es de **anime, manga, manhwa y manhua**: ya no se añaden series de imagen real (las que tenías siguen ahí). Las pelis de anime siguen como Película y se pueden filtrar.",
        "El **banner** de la ficha se ve entero, sin recortes.",
        "El progreso (**13 / 13**) sale centrado.",
      ] },
      { titulo: "Arreglos", ico: "✚", items: [
        "Las fichas cargan aunque **AniList vaya lento**: lo que abres pasa por delante de lo que se actualiza de fondo, y si AniList se satura se reintenta solo.",
        "Pulsar una **temporada que no tienes** abre su ficha al momento.",
        "En **Operadores**, los títulos cuentan cada saga como uno, igual que en el Archivo.",
        "**Desplegar una saga** es instantáneo, y filtrar el Archivo ya no deja la página en negro un momento.",
      ] },
    ],
  },
  {
    id: "2026-11-22",
    fecha: "22 de noviembre de 2026",
    titulo: "Recomendaciones y privacidad",
    jp: "推薦",
    secciones: [
      { titulo: "Novedades", ico: "✦", items: [
        "**Recomendaciones** entre operadores: «Recomendar a…» desde la ficha y un **buzón** con lo que te mandan. Tú decides quién puede recomendarte y cuántas a la vez.",
        "Logro **Ojo clínico**: 3 recomendaciones tuyas que el otro puntúa con 9 o más.",
        "**Perfil privado**, con la lista de operadores que pueden verlo.",
        "La **nota** se afina con − y ＋ de 0,1 o escribiéndola.",
        "Las cartas de **Temporada** dicen cuántos episodios tendrá cada anime.",
      ] },
      { titulo: "Arreglos", ico: "✚", items: [
        "La letra del rango de la nota vuelve a tener su color.",
      ] },
    ],
  },
];

export const ultimo = () => PARCHES[0];
