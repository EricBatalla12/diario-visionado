# Diario de visionado / KIROKU 記録

Lee esto antes de nada, y lo primero, «Empezar aquí». **Estado al 26-12-2026: publicada la 1.2.1** (commit y huellas: `git log origin/main` y `web/version.json`; batería: 100 de 100).

**El historial de cada versión** (de la 0.9.9 hacia atrás hasta el 22-11: qué lleva, cómo se hizo, qué se midió, qué
decidió Eric) está en [`docs/historia.md`](docs/historia.md). Antes de tocar algo de una versión anterior, búscalo ahí
(`grep -n palabra docs/historia.md`). Aquí queda lo que sirve para trabajar: el estado, las reglas, las trampas, cómo
se prueba y se publica, y la arquitectura.

## Empezar aquí (21-12-2026)

- **Rediseño por fases: la 1.2 «Lo primero, tu anime» (25-12, publicada desde la rama `fase-0`, sin migración)**. Encargo de Eric en
  cinco fases, todas con su visto bueno. Pruebas `fase0.mjs` a `fase5.mjs`. Lo de antes es el commit `34095a0` (la 1.1).
  - **1.2.1 «Vuelve el color a KIROKU» (26-12, publicada; Eric: «Publica la 1.2.1»)**. Eric: «la web ha perdido mucho
    color», «los tamaños de los botones son al tuntún», «me gusta más como antes pero todo se pisaba»: aspecto de la 1.1 con
    el orden de la 1.2. Sin migración. Pruebas, en `fase2.mjs` y `editar.mjs`. Reglas que mandan sobre las de la fase 2:
    - **Color**: un color por nota (`--rk-*`; copia en `COLOR_R` de `resumen.js`), kanji (`--kanji`), nivel, experiencia, portal, buscador, Buzón
      y accesos de Explorar en naranja; `--adorno` solo para rayas y flechas. Dentro de `.ficha`, `--adorno` y `--crema` son naranja.
    - **Tres tamaños de botón** (`--bt-g` 44, `--bt-n` 36, `--bt-p` 28; punto 10 de `orden.css`), a todos los anchos. Aparte: Invocar,
      +1, Recomendar, los sets y los estados de la ficha (40). **Botón nuevo → a la lista de su tamaño y a la de la zona del dedo.**
    - **Zona del dedo**: hasta 1023 px o con el dedo, un `::after` invisible responde en 44 × 44. `mide.mjs` lo comprueba tocando
      (`elementFromPoint`), 40 si dos zonas se tocan. Un botón de esas listas no puede usar su `::after` para otra cosa.
    - **Cabecera del PC**: pestañas con su corte (punto 12). El nombre, el rango y la palabra «Buzón», solo desde 1440 px (antes 1280):
      si no, «Gente» pisaba el buscador. `fase2.mjs` la mide de 1024 a 1536 px y con un nombre largo.
    - **Rayitas**, encima de todo otra vez (`--rayitas`, negro al 11 %, sin la sombra de los bordes): `.amb-crt` a z 900 y `.ficha::after`
      (Eric, 26-12: «que vuelvan las rayitas sutiles»). En la ficha, la nota y los episodios van juntos (sin el relleno de las cajas).
    - Arranque (`.arranque`): luz naranja y rosa, un color por dato y la barra (`.ar-pie::before`). Lo mira `fase5.mjs`.
    - Ficha: la ✕ va en una tira con el título al bajar (`.ficha.baja`), el contador se centra midiendo el número (`data-v`).
    - Arreglado: «Listo» de Vitrina y Favoritos reabría el diálogo al entrar con el lápiz (`editar.js`); el número del Buzón pisaba el ⋮; y un
      título sin portada tapaba la actividad de Gente (`.cartel-gen` es `absolute`: **hueco nuevo para `cartel()` → con `position: relative`**;
      pasaba también en «En pausa», la Mezcla y Noticias). Lo mira `fase4.mjs`.
  - **Fase 0, fallos (hecha, con visto bueno)**: portadas con `srcset`, AniList que no contesta en 10 s, filtros del Archivo,
    recuentos iguales, página «No encontrado» y nombres accesibles.
  - **Fase 1, recortar (hecha, con visto bueno)**: misiones, de Hoy al Gacha (`#gch-conseguir`, plegadas); ranking de la
    semana oculto (`SEMANA = false` en `social.js`: con `true` vuelve; la base sigue contando); votación solo en Gente, sin
    ventana; **«Recoger todo»** (`loDeHoy`/`recogeTodo` en `vistas/gacha.js`: calendario, adviento y Recuerdo, un aviso) y una
    sola exclamación, en Gacha; Archivo sin cifras; fuera «pozo», «operador» y «expediente» de los textos; 券 y 欠片 escritos;
    logros: 66, cinco en `RETIRADOS` (`blanda`, `dura`, `paleta`, `soltar`, `monte`), que solo ve quien los tiene, y cuatro nuevos.
    **Dato, moneda o botón nuevo → con texto en español; el kanji solo adorna.**
  - **Fase 2, sistema visual y navegación (hecha, con visto bueno)**, prueba `fase2.mjs` (360, 390, 768, 1024 y 1440 px). Reglas:
    - Color: ver la 1.2.1, justo encima de la fase 0 (la 1.2 lo apagó y a Eric no le gustó).
    - Una sola sans, Chakra Petch (`--f-mono` y `--f-texto` apuntan a `--f-hud`; la JetBrains ya no se baja). Serif, títulos.
    - Brillo (`box-shadow`/`text-shadow` de color) solo en EX y en cartas SSR, brillantes y Eclipse; chispas del Gacha, igual.
    - **Corte en 1024 px** (antes 720 para el menú): hasta 1023, barra de abajo; desde 1024, `.cab` y `.nav` en la misma fila de
      64 px (la barra se monta encima con `margin-top: -64px` y `pointer-events: none`). El buscador, solo la lupa hasta 1139
      (1379 visitando). El dibujo de la pestaña elegida ya no se cambia por el kanji.
  - **Fase 3, Archivo, Ranking, Explorar y buscador (hecha, con visto bueno)**, prueba `fase3.mjs` (`mide.mjs`: contraste y 44 px, común con la 2):
    - Archivo: a la vista, estado, búsqueda y orden; lo demás en `.ar-mas` («Filtros», para todos los anchos) y, puesto, en chips
      (`chipQuita` de `ui.js`, `data-quita`). Tres por fila en el móvil (dos hasta 340 px). `tramos()`: un mes con menos de 4
      títulos va con su trimestre, y si no llega, con su año (el trimestre en curso se queda). `.cp-mas`: lo que no cabe en el móvil.
    - Ranking: un globo (`.tier-globo`) con el título al pasar el ratón o el foco; con el dedo, el primer toque lo enseña y el segundo abre.
    - Explorar: dos accesos, «Para ti» (`para-ti.js`: el cálculo está en su cabecera; un día en `pti:<usuario>`), «Siguientes
      temporadas» (antes «Continúa») y Populares con chips. Al llegar desde la ficha (`desdeFicha`), sin las filas.
    - Buscador: `buscarTodo` (anime y manga en una petición, `anime:`/`manga:`: **las imitaciones contestan así**) y etiqueta `.pa-et`.
    - **AniList descuenta del cupo una petición por cada alias** (medido: 10 alias, 10; una lista con `id_in`, 1). `recomendaciones()` va ya en lista.
  - **Fase 4, resto de secciones (hecha, con visto bueno)**, prueba `fase4.mjs` (también a 1440 × 720):
    - Gacha en PC: `.altar` de 250 a 380 px según el alto (`--alto`) e `.invocar-x` justo debajo (hijo directo de `.gacha`, ya no del `aside`).
    - Álbum en pestañas (`.al-pest`, `data-seccion`: cartas, sets, busca); las cifras, en los filtros (`#al-mas`), con chips que se quitan.
    - Gente: por afinidad (`porAfinidad`; sin medallas ni puestos, tú al final, los cerrados antes) y la actividad en la columna ancha,
      **solo la de tus amigos** (Eric, 25-12); sin amigos, no enseña la de otros. En el móvil, primera pestaña. La lista va en `.ops-lado`:
      ojo con las reglas `.ops-lado .panel`, que también cogen las tarjetas.
    - Visita: el menú es siempre el tuyo (teclas 1-6 también) y debajo va `#visita-franja` (antes `#visita-movil`), a todos los anchos:
      nombre, `.visita-pest` (Archivo, Perfil, Cartas, Comparar) y una sola ✕. En su perfil, solo Listas, Amigos y Escribir.
    - Noticias abre en «De lo que tienes» (o «Todas»); Buzón del móvil, «Ajustes» junto al título y pestañas de dos en dos; Apoyar, sin
      barra ni cifra a 0 € («Hacen falta 25 €»).
  - **Fase 5, entrada y demo (hecha, con visto bueno)**, prueba `fase5.mjs`:
    - Entrada (`pantallaEntrada` en `acceso.js`, `.ac-portada`; Eric: «lo más atractiva posible»): la frase, «Probar sin cuenta» en
      naranja, Discord y Google debajo, y a la derecha (arriba en el móvil) el Archivo de verdad y tres cartas. Son capturas de la
      demo, `web/img/acceso-*.webp`: **se rehacen con `node herramientas/capturas-acceso.mjs`** si cambia cómo se ven (fuera de
      `version.json`, como `og.png`). Sale al momento, sin esperar a Supabase; el proveedor apagado se quita después.
    - Demo: `alDia()` en `visita.py` deja a los amigos con lo último en diez días y lo tuyo hasta «ayer»; `supabase.js` mueve también mes
      y año. Las sagas van puestas (`visita-sagas.mjs`, AniList de verdad): la posición, en `herramientas/visita-sagas.json`, y las
      cadenas enteras, en `web/visita/sagas.json` (sin ellas «Siguientes temporadas» eran 20 consultas). Repetirlo si cambian los títulos. La franja de visita, en una línea; «Empezar de nuevo», en el ⋮.
    - Contadores: **`siHay(n)` de `ui.js` para el número de un chip o pestaña** (a cero, no sale). Perfil sin nada visto: `.id-nada`
      («Marcar lo que ya he visto»). Se quedan: tickets, «0/66», episodios, Adviento, Comparar y Estadísticas.
  - Pendiente: el correo personal de Eric en Privacidad (`CONTACTO`), por uno del proyecto (lo da él); y que Privacidad habla del
    ranking de la semana (oculto) y de «Echar un vistazo sin cuenta» (ahora «Probar sin cuenta»): preguntarle antes de tocarla.

- **1.0.3, publicada el 24-12**, hecha en `seguridad-y-pulido` (sale de `pruebas`; un commit por punto; `publica.sh` sube los
  commits que haya). Las migraciones
  `2027-01-03-notas-y-cambios.sql` y `2027-01-04-gacha-servidor.sql`, ejecutadas (comprobadas desde fuera el 24-12). Lleva:
  - De la lista de Eric (24-12): Gacha del móvil con el altar grande e Invocar pegado abajo (`.invocar-x`; lo del día, en la tira
    `.gch-hoy`); ficha por cajas y Recomendar (`.rc-banda`) encima de las notas; **quitados Traducir y el reto del año** (67
    logros; `reto.js` y `traducir.js` ya no existen: lo de abajo que hable de ellos es historia); Archivo del móvil siempre a
    dos por fila (sin ⊞); mezcla discreta; aviso de terminado con portada; «Tus meses», solo Visto y Revisto. Prueba `arreglos.mjs`.
  - `segura.js`: siempre https y sin punto final, antes que nada (el login volvía a otro origen y fallaba a la primera; deducido,
    sin confirmar con quien le pasaba).
  - Notas por episodio: editar (`kiroku_nota_edita`) y puntuar (`notas_ep.nota`, 0-10 en medios, opcional; con ella el texto puede
    ir vacío); la web lo enseña si `kiroku_notas` trae `puntua`. Intercambios en el chat: `mensajes.cambio` (copia de las dos
    cartas), `kiroku_escribe(…, p_cambio)`, «Responder» en Buzón → Intercambios (solo amigos), `.msj-tratos` arriba del chat.
    `fake-sinpuntua` imita la base sin la migración. Pruebas `pg_notas_cambios.sql`, `notas.mjs`, `cambio-chat.mjs`.
  - Seguridad (`docs/seguridad.md`): `secretos.sh`, `pg_permisos.sql` (todas las tablas con dos usuarios: una tabla nueva entra
    sola), `pg_carrera.sh`, copia semanal cifrada (`herramientas/copia/`, `docs/copias.md`, `copia_bd.sh`; la monta Eric).
  - Repaso: `#/terminos` (en `legal.js`), título y descripción por vista (`DESCRIPCION` en `app.js`: **vista nueva → la suya**),
    `img/og.png`, favicon, `robots.txt`, `sitemap.xml`, 404 propia (`worker/no-encontrada.js`), `repaso.mjs` (13 pantallas).
    `CONTACTO` de `config.js`, puesto (Eric, 24-12: nombre y correo públicos en Privacidad y Términos).
  - **«Tu registro» en pestañas** (Eric, 24-12, modelo 1): `.rgp` (`data-rgp` com/ap/cu/mas) y paneles `.rgv` (`#rgv-…`).
  - **El Gacha se sortea en la base** (Eric, 24-12: «haz ya lo del gacha»; plan en `docs/ideas/gacha-servidor.md`). Tablas
    `gacha_pozo`, `gacha_sets` y `gacha_estado` (nadie las lee ni escribe a mano), `kiroku_tira`, `kiroku_adviento_abre`,
    `kiroku_sets` y, solo admin, `kiroku_pozo_guarda`/`kiroku_pozo_estado`; por dentro siguen `kiroku_invoca` y
    `kiroku_adviento`. El pozo lo rellena **el navegador del admin** (`pozo.js`, de fondo, 20 s después de entrar: pozo cada 30
    días, sets cada semana, lo terminado que falte; se ve y se fuerza en Admin → Uso). Sin migración o sin rellenar, la web
    sortea como antes (`tiraDeAqui`, `regaloDeAqui`): igual en la visita. Orden:
    1. `2027-01-04-gacha-servidor.sql` (hecho). 2. Se publica (hecho, 24-12). 3. Eric entra y espera a que Admin →
    Uso diga «Listo». 4. Pasados unos días (que nadie siga en la versión vieja), `2027-01-05-gacha-cierra.sql`: **hasta esa,
    el Gacha se puede seguir falseando**. Al ejecutarla, pasar su contenido a `esquema.sql` (ahora no lo lleva).
    **Set nuevo o cambio de orden en `SETS`** → también en `kiroku_sets_banner`; tasas o piedad → también en
    `kiroku_rareza_azar`/`kiroku_tira`. Pruebas `pg_gacha_servidor.sql` (sola o la última: cierra lo viejo), `pg_carrera.sh` y
    `gacha-servidor.mjs`; en la imitación, `fake-pozo=1` y `fake-cerrado=1`.
  - **Las cuatro ideas del 24-12** (Eric: «haz las ideas»); migración `2027-01-06-historial-errores-imagen.sql`, ejecutada
    (Eric, 24-12; comprobada desde fuera. La web va con y sin ella; en la imitación, `fake-sin106=1`):
    - **Fuentes en KIROKU**: `web/fuentes/*.woff2` y `web/css/fuentes.css`, hechos por `fuentes.py` (baja de Google solo si cambian
      los caracteres; en dos tandas: con más de unos 500 caracteres Google manda la fuente entera). `js/fuentes.js` ya no existe.
      Un título en japonés sale con la letra del dispositivo.
    - **Historial del Gacha**: tabla `gacha_historial` (200 por persona, solo la lee su dueño), que rellenan `kiroku_invoca` y
      `kiroku_adviento` (`kiroku_apunta_tirada`); `tras` = a la cuántas salió la SSR. `cargaHistorial` en `vistas/gacha.js`. Lo de
      antes de la migración no está. Si se toca `kiroku_invoca`, no perder esa línea.
    - **Admin → Errores**: `fallos.js` (en `modulepreload`) manda lo que se rompe a `kiroku_fallo` (tabla `fallos_web`, agrupado, **sin
      quién**, 300 y 30 días); limpia correos, alias, direcciones e ids, y no manda red ni extensiones (`RUIDO`), 5 por visita. En
      local, solo en `/_prueba/`. Los nuevos suman al número del ⋮ del admin (`fallosNuevos`).
    - **Enlace público al compartir**: `/p/alias` y `/p/alias.jpg` en `worker/perfil.js` (etiquetas og; a una persona la lleva a
      `/#/p/alias` con `js/al-perfil.js`). La imagen la dibuja el navegador del dueño (`imagen-perfil.js`, solo con lo de
      `kiroku_publico`) al activar o copiar el enlace y cada semana; tabla `imagenes_publicas`, que se vacía al apagarlo.
      **Sin probar en Discord ni WhatsApp de verdad** (hace falta publicar).
    - Pruebas `pg_historial.sql`, `historial.mjs`, `fallos.mjs`, `enlace.mjs` (con `IMG=1`, portadas de verdad).
  - **Tres ideas más del 24-12** (Eric: «3, 4 y 5»):
    - **Solo en mis plataformas**: `web/js/verlo.js` (de ahí sale también «Dónde verlo» de la ficha). Casilla en Explorar (solo
      anime y sin estudio; `filtros.plat`, en la consulta `licensedById_in` con los ids de `IDS`, y luego se quita aquí lo que solo
      está en otra zona) y en «¿Qué veo hoy?» (`pref.plat`; dónde está cada pendiente, `enlaces()` de 50 en 50, 14 días en
      `kiroku:donde`). Las elegidas, en ese navegador (`kiroku:mis-plataformas`), sin migración. Prueba `plataformas.mjs`
      (`REAL=1`, AniList de verdad).
    - **Pruebas en GitHub** (`.github/workflows/pruebas.yml`, en cada push; no publica ni frena la publicación): la batería en seis
      partes (`PARTE=2/6`, `OTRA=1` repite la que falle), la base de datos (cada `pg_*.sql` sola, `BASE=HEAD`; sin `pg_test` ni
      `pg_banner`) y sintaxis, secretos, `visita.py` y `version.py`. `web/_prueba/` no va en git: allí la hace `prepara.py` (con
      `datos/semilla.json`), sin modo demo (`demo.mjs` no corre). **Prueba nueva → en `TODAS` de `todo.sh`.** Rutas fijas, no:
      `WEB` de `lib.mjs`.
    - **Admin**: el texto de cada pestaña, plegado («¿Qué es esto?», `.adm-que`).
    - Con las letras de verdad en las pruebas salieron dos desbordes, arreglados: las pestañas del perfil en el móvil y, en Gente,
      un nombre largo se comía las insignias (`.opt-nom`).
  - **Publicado el 24-12 por la noche** (`9845e15`, huellas `d4c11110c33a21fd`, 91 de 91): cabecera del perfil sin nada repetido (fuera `.id-kanji-mini` y
    `.id-amigo`; el kanji del rango junto al nombre, solo con foto) y la minifoto (`.id-avatar .emblema`) arriba, que tapaba el
    nivel. En Comparar, «Pendiente de los dos» es ahora **«Para ver juntos»** (`#cp-juntos`, el primero; sorteo con `elige()` y las
    notas de ambos, sin lo no estrenado y sin manga si hay otra cosa). `comparar.mjs`. Va también `gacha.mjs` (altar al 90 %).
  - **Ocho de interfaz (25-12, publicado; Eric: «haz las ocho»)**, prueba `interfaz.mjs`: radar con el número debajo del género y
    el ancho según el más largo; Ranking del móvil en rejilla (cinco por fila); `.ex-casillas` y los filtros de Explorar en una
    fila desde 1280; **lo elegido, siempre naranja** (`--c` de `.chip`; los estados ponen el suyo); en Explorar, «＋» sobre la
    portada (`.t-anade`) y, ya apuntado, su estado arriba a la izquierda (`.t-ya`); perfil desde 1000 px con cifras y botones a la
    derecha; Gente del móvil con filtro y buscador en una fila; «Tasas» despegado.
  - **Ficha sin cajas (25-12, publicado; Eric eligió «las líneas» entre tres modelos)**: título y línea hasta el borde
    (`.ficha .fi-sec .p-tit::before`). «Añadir la saga» una sola vez: la línea de arriba (`.sg-aviso`) y, si no falta ninguna
    canon, el botón de Temporadas. Notas por episodio plegadas (`data-nt-abre`/`data-nt-cierra`; sin empezar y sin notas, no sale).
    «＋» sobre la portada en «Si te gustó esto»; el Ranking, con un podio (`.ic-rank`) en vez de 格. Eric no quiso traducir
    las etiquetas de AniList. **Pide ideas que quiten, no que añadan** (carga visual y mecánica).
  - **Menos carga (25-12; Eric: «5, 7, 9 y 10»)**, prueba `aligera.mjs`: Hoy sin «Esta semana» si no hay nada tuyo (`ponCal`) y sin la
    frase de deslizar; móvil sin `#op` arriba; Buzón con `hay` por pestaña (Recibidas y Enviadas son «Recomendaciones», `#bz-env`
    debajo; `enviadas` en la dirección sigue valiendo); los tres botones de la ficha, en «Más» (sin AniList, «Vincular» fuera).
    No quiso (de momento): quitar cifras del Archivo, etiqueta «Visto», rayas, kanji, teletipo, ni el calendario automático.
  - **1.1 «Todo en su sitio» (25-12; Eric: «haz esto para toda la web», «cambia todo siguiendo lo de ahora y publica»)**. Antes hubo
    maquetas (`docs/ideas/rediseno/`: A, B y diez estilos) y no quiso ninguna: «pierdo mucho la esencia». **No rehacer de cero, remodelar
    lo que hay.** Lo hecho va en **`web/css/orden.css`** (con `html body` delante porque `aparte.css` se carga después):
    - Cada sección es título en serif, kanji naranja y una línea, sin caja (`.panel` de la lista del punto 8; siguen con caja las
      cosas: una persona, una lista, un diálogo, el Adviento, Favoritos, Reseña y el perfil con banner, `.fondo`). **Panel nuevo →
      decidir si entra en esa lista.** `--f-mono` es ahora Chakra Petch (desde la fase 2, también el teletipo). Etiquetas sin mayúsculas ni
      letras separadas (punto 0). Portadas mayores en Hoy y la ficha; banner con alto fijo (`aspect-ratio: auto`, o se sale).
    - **Volver a como era**: quitar el `<link>` de `css/orden.css` de `web/index.html` y publicar (o la etiqueta de git
      `antes-de-ordenar`, que es lo publicado justo antes). «Visto atemporal» y los arreglos no dependen de esa hoja.
    - **Visto atemporal de un toque** (Eric): `data-sinfecha` en el alta de la ficha y «∞» en el buscador (`.pa-atemp`); en Explorar, el
      aviso de «＋» lleva «∞ Ya lo vi» (`avisaPendiente`). Lo que aún se emite queda en Viendo, con fecha.
    - Arreglado de paso: la caja de escribir del chat salía encima de los mensajes (desde la 1.0.3) y en Comparar las dos barras
      iban del mismo color. Prueba nueva `orden-interfaz.mjs` (19 pantallas a 300, 390, 1024 y 1400 px y con texto grande).
  - Archivo: al repintar, cada mes contaba 32 px de más y la página saltaba (estaba ya en la 1.0.2; `cuentas.mjs`).
  - El repo de GitHub es público: recomendado ponerlo privado.

- **Publicada la 1.0** el 21-12 (Eric: «prefiero que salga ya la 1.0, y así la gente va probando, pon un disclaimer de
  que pueden haber bugs»): commit `879152a`, huellas `1756278db0381b22`, 96 de 96. Batería entera antes: 72 de 72 (dos
  pruebas puestas al día: `offline`, por la imitación en `/visita/`, y `v095`, por el texto del admin). Las once
  migraciones de la 1.0 pasadas con `--migracion` (todas enteras). Comprobado desde fuera: `/`, `/visita/` (se abre y
  funciona), `/api/noticias` (65 de las 4 fuentes) y `/api/cal/…` (404 con uno inventado). La nota de novedades lleva
  «Antes de nada»: puede haber fallos, contarlos por Discord. Noticias publicadas con las cuatro fuentes (Eric: «Publicarlas
  ya»).
- **Publicado el 21-12 (noche, 2.ª)**: commit `d6ea3f6`, huellas `6a27589469486d3f`, 97 de 97; batería 78 de 78 (`cambios.mjs`
  leía el primer `.buzon-n`: ahora `#btn-buzon .buzon-n`). Lleva esto:
  - **Apartados propios** (Eric: «quita el de disfrute y pon que se puedan poner más»): de serie, Historia, Animación,
    Música y Personajes; los tuyos con «＋ Añadir» (`x:Nombre`, 1-30 letras, hasta 10 por título; sugiere los que ya
    usas y unos de ejemplo). «disfrute» se sigue leyendo (lo puntuado antes, como uno propio). `APARTADOS`,
    `listaApartados`, `claveApartado`, `nombreApartado`, `MAX_APARTADOS` en `ui.js`; `filasAp`/`ideasAp` en `ficha.js`.
    Migración `2027-01-01-apartados-propios.sql` (ejecutada por Eric el 21-12, `listo` true): solo cambia `kiroku_apartados_validos`, así que
    `comprueba-migracion.sh` da OK aunque no esté: **publicar solo con su `listo` true de Eric** (si no, guardar uno
    propio da 23514 y la cola reintenta). Pruebas `pg_apartados.sql` y `apartados.mjs`. **Ojo**: una web vieja
    abierta que guarde los apartados de un título borra los propios de ese título (los filtra); lo tapa la recarga.
  - **Aviso de versión nueva** (Eric: «que le salga que tiene que recargar»): franja `.vn-franja` con «↻ Recargar»
    (guarda antes la cola) y «Luego» (hasta la siguiente versión); se mira cada 10 min (`version.js`; `version.mjs`).
  - ~~Botón 便 Mensajes en la cabecera~~ (`#btn-msj`): **quitado el 22-12** (Eric: «junta el mensaje y buzón»; ver la
    tercera tanda de la 1.0.2). El Buzón avisa con `kiroku:cabecera` al cambiar de pestaña (`mensajes.mjs`).
- **Publicado el 21-12 (madrugada)**: commit `3939af8`, huellas `315b1bdaa9ea1576`, 97 de 97; batería 78 de 79 + `mezcla`
  (fallaba a veces por `p.click` sobre un nodo repintado: ahora pulsa con `evaluate`). Lleva:
  - **Cambiar de pestaña en el móvil** (Eric: «lo he notado un poco lento»): medido con CPU ×4 y 500 títulos, ~500 ms
    con la View Transition (y sin responder a los toques mientras dura) frente a 35-120 ms sin ella; `calcula` son 4 ms.
    Ahora, con `pointer: coarse`, sin View Transition: la vista entra con un fundido CSS de 160 ms (`.vista.entra`), y
    la cascada de cartas del Archivo es más corta (.28 s, 14 ms, máx. 12). En el ordenador, igual que antes. `barra.mjs`.
  - **«Otros operadores» plegado con uno de verdad a la vista** (Eric: «que se vea bien que es la zona de
    comentarios»): un amigo que haya comentado, si no el comentario con más me gusta, si no alguien con nota (y «Aún
    nadie lo ha comentado»); tapado si no lo has terminado. Nadie más lo tiene: lo dice (`.fo-nadie`). Clases `fo-asom*`.
  - **Anime de la temporada más compacto** (Eric): texto en dos líneas y candidatos en una fila que se desliza
    (`.vo-lista` flex, 76 px), con tu voto el primero (`votacion.mjs` lo mira). `vuelo.mjs` ya espera el fundido en el móvil.
  - **Noticias más visuales** (Eric: «que puedas seguir a ciertos periódicos, que sea más visual»): las que hablan de
    algo tuyo llevan su portada («◆ Lo tienes», abre tu ficha: `conectaTuyo`) y borde naranja (`.nw-sigo`); el filtro se
    llama «De lo que tienes» (sin el rombo doble); chips «Sigues» por web (`kiroku:noticias-fuentes`, en ese navegador;
    sin elegir, las de español o lo de «También en inglés» de antes). `nombresDe` da entradas, no títulos.
- **Publicada la 1.0.1 el 21-12**: commit `570a2e8`, huellas `82f3e32ea222b51a`, 98 de 98; batería 79 de 80 + `misiones`
  (esperaba 27 s; la racha del diario a los 9 s de entrar retrasa el guardado de logros: ahora 31 s). Lleva:
  - **Logros de lo nuevo (Z)**: «話 Diario de a bordo» (`notaep`, primera nota por episodio), «響 Eco» (`reacc`,
    primera reacción) y «続 Constancia» (`constan`, 4 semanas seguidas en el diario): 68 logros. Los apunta `hitos.js`
    (`kiroku:hitos:<id>`, en ese navegador; `marca()` lanza `kiroku:hitos` y `app.js` recalcula sin repintar):
    `notas.js` al escribir, `reacciones.js` al reaccionar, `diario.js` al leer tu diario y `revisaRacha` al entrar
    (una vez al día). Migración `2027-01-02-logros-nuevos.sql` (ejecutada por Eric el 21-12, `listo` true): el techo de tickets, de 65 a 68.
    Prueba `hitos.mjs`; `pg_obsequios` acepta 65 o 68.
  - **Filtro «蝕 Eclipse» en el álbum** (Eric), con cuántas hay (`album.mjs`).
  - **Nota 1.0.1** (Eric: «con los fixes y pequeños añadidos»): `id: "1.0.1"`, `VERSION = "1.0.1"`; lo de después de
    publicar la 1.0 sale de la nota de la 1.0 y va aquí (apartados propios, Mensajes arriba, versión nueva, noticias…).
- **Publicada el 22-12 la 1.0.2 «Más limpio»** (Eric: «con esto acabamos por hoy, hazlo todo, pasa las pruebas y
  publica»): batería entera (83) y luego las 55 que corrieron antes de los últimos cambios, todas en verde salvo las
  puestas al día por textos cambiados (`ajustes`, `recuerdos`, `pausa`, `mensajes`, `estrecho`, `buscador`, repetidas
  solas en verde) y `anchura`/`edit` (desbordes arreglados, repetidas en verde). Commit y huellas: ver `git log`.
- **Lo que lleva la 1.0.2 (21/22-12): Editar perfil y la 1.0.2 «Más limpio»** (nota `id: "1.0.2"`, `VERSION = "1.0.2"`):
  - Editar perfil (Eric: «alinear los botones», «el escaparate arriba», «lápiz», «juntar cuenta y privacidad»): la
    lista de widgets con `subgrid` (`.ed-pie`, `.ed-mueve`, anchos fijos); el escaparate encima del editor y repintado
    al momento (`repintaPrevia`, `html()` usa el `borrador`); ✎ en cada caja de tu escaparate (`.wg-lapiz`, a
    `#/perfil/editar-escaparate:<widget>`, `enfoca()` marca la fila con `.ed-destaca`, abre su diálogo y limpia la
    dirección); Privacidad y Cuenta en la pestaña `privacidad` («Privacidad y cuenta», índice `.ed-indice`;
    `editar-cuenta` sigue valiendo por `ANTES`). Prueba `editar.mjs`.
  - 1.0.2 (Eric: «quita los kanjis de las cajas del escaparate» y las ideas): Mensajes y Buzón con SVG y nombre en
    ≥ 1280 px (`.bz-txt`); Perfil en pestañas Escaparate · Estadísticas (con el diario) · Logros (`.pf-pest`,
    `.pf-tab`, `#/perfil/logros|cifras`, se recuerda en la sesión; sin escaparate, empieza en Estadísticas);
    `pista(clave, html)` en `ui.js` (los primeros 5 días, `kiroku:pista:*`) en Hoy, Gacha, Buzón y Noticias;
    explicaciones plegadas `details.pv-mas` (enlace público, otra cuenta de Google, «¿Qué cuenta?» del ranking,
    invitar `.inv-plegable`); sin kanji en las cajas del escaparate, botones de Privacidad, pestañas de Editar y
    títulos fuera de un panel (`:not(.panel) > .p-tit > i`). Prueba `limpia.mjs`; `diario.mjs` va a `#/perfil/cifras`.
  - **Más de la 1.0.2 (22-12, sin publicar; Eric: «la 1.0.2 no la saques hasta que hagamos todo lo que tenemos
    pensado»)**, las cuatro tandas de ideas que Eric aprobó:
    - Perfil: logros que faltan arriba y «Conseguidos» en rejilla de kanji en el móvil (`.logros-hechos`, aviso al
      tocar); XP en una línea (el resto, en el `title`); cifras sin Logros; en el de otro, «N % de afinidad · M en común
      · Comparar ▸» arriba (`.id-afin`).
    - Menú ⋮: lo de cada día arriba y tres grupos plegados «Ajustes», «Tus datos» (Deshacer, Actualizar, importar,
      exportar) y «Ayuda»; al final, versión y «Datos de AniList» (`.menu-ver`, `#menu-version`). El pie del ordenador,
      solo con Guardado.
    - Gente en el móvil sin cifras en la tarjeta (`.opt-resto` oculto); teletipo solo en Hoy (CSS con `:has`).
    - Ficha: estados solo con la palabra; «Tipo» y «Tu título» en `details.reg-mas`; el mes es un `<select id="fi-mes">`
      (antes 12 `data-mes`); sinopsis en 4 líneas con «Ver más» (`.fi-sinopsis.corta`); «?» de Atemporal (`.cu-que`) a
      `#/ayuda/atemporal` (la ayuda busca lo que va tras `/ayuda/`). «Otros operadores» se llama «Qué opina la gente».
    - Hoy: semana sin episodios en una línea (`.cal-vacia`); Todo/Anime/Manga solo si tienes manga; un solo +1: con
      episodios salidos por ver, **mantenerlo pulsado** pone al día (`data-aldia-n`, `aldiaDe`; la ficha sigue con «⏭ Al
      día»); al entrar, **una ventana como mucho** (`avisosEnSuMomento`: cada aviso devuelve true si sale); títulos de
      panel a 18 px en el móvil.
    - «Gente» en vez de «operadores» en los textos (queda de adorno en la entrada, Apoyar y Berserk); Archivo con
      «Filtros N» en el móvil; Explorar igual (`.ex-btn-filtros`, `exAbiertos`); avisos más cortos; **tutorial de 4
      pasos** (`varios.mjs` y `tutorial.mjs` cuentan 4); Gacha sin kanji en pestañas, pozos y Sets; un solo contador de
      tickets; vacíos con botón (Hoy → Explorar, Gente → invitar o «Ver a todos», Buzón → Gente).
    - **Tier se llama «Ranking» y ya no va en la barra** (6 pestañas; teclas 1-6): es la tercera vista del Archivo
      (▦ ☰ 格; `ponModo` de `archivo.js`), la ruta sigue siendo `#/tier` y en la barra se enciende Archivo. El chip de la
      semana en Gente: «La semana».
    - «Buscar anime o manga»; Novedades con solo la última abierta (`details.pc-plegado`); sin los números de las
      pestañas del ordenador; confirmaciones con `pregunta()` de `ui.js` en vez de `confirm()` (menos en el admin, que
      usa también `prompt`). **En las pruebas**, `p.on("dialog")` acepta también `pregunta` (lo hace `lib.mjs`).
    - Explorar: lo tuyo con el borde y el botón del color de su estado (`.t-tuyo`, `botonYa`).
    - «Ficha de algo que no tienes con tres botones»: ya lo hacía (`alta()` en `ficha.js`). Escaparate de serie para
      cuentas nuevas: ya lo hacía (`DE_SERIE` de `escaparate.js`, se rellena solo). «Viendo» por lo que toca: ya lo
      hacía (`ordena` de `vistas/hoy.js`).
  - **Tercera tanda de la 1.0.2 (22-12, sin publicar; Eric: «añádelas todas y ponte a hacerlo todo»)**. Prueba
    `fresco.mjs` (en `todo.sh` tras `pulido`):
    - **Mensajes y Buzón, un solo botón** (`#btn-msj` fuera de los dos `index.html`): `pintaBuzon` suma los mensajes y
      pone `href` a `#/buzon/mensajes` si hay sin leer; Mensajes es la primera pestaña del Buzón. `mensajes.mjs` y
      `limpia.mjs`, al día.
    - Precarga: `pointerdown`/`pointerover` en cualquier pestaña carga su módulo (`precargaGente` en `app.js`).
    - **«¿La siguiente?»** (`siguiente.js`, en `modulepreload`): `revisa()` tras cada recálculo (`app.js`, junto a
      `despertar.revisa`); lo que pasa a Visto/Revisto (1-3 a la vez; la primera vuelta solo toma nota), la siguiente
      canon de la saga que no tengas (`sagas`, `papeles`), aviso con «＋ Pendiente».
    - Buscador: vacío, las 5 últimas fichas tuyas abiertas (`recientes()` de `ficha.js`, `kiroku:fichas-recientes`);
      `@alias` → `#/@alias` (clase `persona` en `paleta.js`).
    - Archivo: «↑» (`.a-arriba`, en `app.js`, solo en Archivo tras 2,5 pantallas), ⊞ en el móvil (`f.grandes`,
      `#coleccion.grandes`), cifras en una línea en el móvil, sin «Anime» en las cartas (`tipoTipo`: 📖/🎬), y fuera
      el «¿Venías de la versión local…?».
    - Explorar: cartas grises al cargar (`ESQUELETO`, clases `esqueleto`/`esq-carta`); una línea de datos (formato y
      año; estudio y géneros, en el `title`).
    - Comentario: el contador solo desde 500 letras. ⋮ → Ajustes: **Texto más grande** (`ponTextoGrande` en `ui.js`,
      `<html data-texto="grande">` → `body { zoom: 1.12 }`) y la Zona +18. Sin conexión: `html.sin-red` →
      `body::before` (franja fina arriba).
    - Ficha: halo `radial-gradient` con `--tinte`, destello al pasar a Visto (`.destello`), personajes en fila con foto
      redonda (`.fi-pers`), deslizar hacia abajo cierra en el móvil (`deslizaParaCerrar`), `.fi-alt` en una línea
      (tocar → `.entera`), ★/♥ con `redondo()`, etiquetas sin %, «● guardado» solo el punto (`.solo-lector`).
      En el móvil, «Cuándo» en dos líneas (`.cu-cab` con `flex-wrap`) y los estados en dos filas de tres, el elegido
      relleno de su color y sin `.reg-luz` (Eric: «se sale el texto»; `fresco.mjs` mira que no se corte ninguno).
    - Perfil: sin «OPERADOR ·» (también en `publico.js`), sin el segundo «Comparar», `.id-afin` a lo ancho en el móvil,
      brillo del color del favorito tras el escaparate (`.escaparate.con-fav`, `--fav`).
    - Hoy: con Manga elegido no sale el calendario; «Nada tuyo en emisión»; «Tu 2026» sin cifras. Gacha: ×10 «10
      tickets», Recuerdo «Gratis»/«Vuelve en…» (lo largo en el `title`), Sets «+5 券», fuera el párrafo de fragmentos.
    - Pestañas del móvil: SVG de línea (`ICONOS` en `app.js`), kanji solo en la encendida (`.pe-kj`).
    - Arreglado de paso: «En pausa» de Hoy ordenaba con `Date.parse(número)` → NaN (salía desordenado).
    - Más texto fuera (22-12, Eric: «añádelas todas»): subtítulos del Gacha y Noticias; «en inglés, de AniList» de la
      sinopsis; vacíos de Buzón, intercambios («Pulsa ⇄…»), Mensajes y Gente (solo el botón); La busco con `pista()`;
      Listas, ejemplos en el `placeholder`; en la ficha, «Episodios» y «Cuándo» solo para lectores (`.solo-lector`),
      «Más opciones» y «Por apartados» sin subtítulo; Editar escaparate sin su frase; Aspecto, explicación plegada
      (`details.cs-como`); mezcla vacía «Nada nuevo con estos.»; Comparar «Aún no hay notas para comparar.»; buscador
      «Anime»/«Manga» sin kanji; comentario de la zona «Lo que te pareció».
    - `anchura.mjs` (que quita la red de `.vista`): el brillo del favorito salía un 10 % por los lados (ahora `inset` 0
      en horizontal) y con ⊞ la fila de herramientas del Archivo no cabía: por debajo de 360 px el buscador va en su
      fila, y por debajo de 300 «Filtros» solo con ⚙.
- **Después de la 1.0.2 (22-12, publicado el 22-12; Eric: «añádelas todas»)**: la ficha sin el kanji de cada
  título de sección (`.ficha .p-tit > i`); barra de XP del perfil sin «faltan… para el NV» (va en el `title`); Archivo
  con un estado elegido sin la etiqueta en cada carta (`#coleccion.un-estado`); «Viendo» de Hoy abre la ficha en los
  episodios (`abreEnEpisodios` de `ficha.js`); Explorar recuerda dónde estabas al volver de otra pestaña
  (`RECUERDA`/`posiciones`/`vuelveA` en `app.js`; `cambiaVista(y)`, también con View Transition). Ya estaban y no se
  tocaron: avisos encima de la barra del móvil, portadas con `decoding="async"`, zona/admin/resumen cargados al usarlos.
  Prueba: `fresco.mjs`.
- **Quinta tanda (22-12, publicado el 22-12; Eric: «haz todo lo que has dicho»)**, en la nota de la
  **1.0.2** (Eric, 22-12: «todo esto se añadirá al parche de la 1.0.2»; mismo `id`, así que no saca el aviso de
  novedades a quien ya la vio; sección «Más cómodo y más rápido»). Mirado con capturas a 390, 300 y 1400 px:
  - Ficha: `.fi-meta` en el móvil con el punto **delante** (`li::before`, recortado al empezar línea) y sin duración
    (`.fi-dura`); contador de episodios centrado; **Borrar en «Más opciones»** (el 9-12 Eric lo quiso rojo y arriba
    porque se perdía; sigue rojo).
  - Gente ≤ 1320 px: `.ops-indice` son pestañas (`zona`, `data-zona` en `.ops` y `.ops-filtros`; Invitar va con la
    gente); «Votar ahora» pulsa la suya. Sin nada en común, no sale «Afinidad»; con pocas notas, solo en ancho.
  - Hoy: sin episodios, una línea (`.cal-nada-l`; ya no hay `.cal-vacia`).
  - Móvil: **nada de texto por debajo de 10 px** (bloque al final de `aparte.css`; lo mira `fresco.mjs`). En las cartas
    pequeñas del Archivo no va el año de estreno (`.cp-anio`).
  - Medido (CPU ×4, 500 títulos, en local): en reposo, Archivo 6-7 % (el brillo `foil` de las EX; sin él, 2 %) y Perfil
    4 % (`rayas`, la barra de XP, que anima `background-position`; sin ella, 0,2 %). Arreglado en la sexta.
- **Sexta tanda (22-12, publicado el 22-12; Eric: «Todas y dame mas ideas»)**, en la misma nota:
  - Reposo (misma medida): Perfil 0,1 % (`rayas` va en un `::before` con `transform`) y Archivo 2-3 % (el `foil` de las
    EX solo existe con `#vista.brilla-ex`, que `app.js` pone 4 s de cada 16; un descanso dentro de los `@keyframes`
    gasta lo mismo que sin parar). Las brillantes (`foil 6s` y `7s`) siguen sin parar.
  - **Abrir desde la copia** (`sw.js`): al navegar pregunta solo `version.json` (3 s como mucho); si es la versión de la
    copia, todo sale de ella (`deCopia`: pestaña → caché); si no, o si no contesta, la red como antes. **En
    localhost no se usa** (`LOCAL`): saldría lo viejo al editar. Pasan siempre a la red `no-store`, `reload` y `/api/`.
    Prueba `copia.mjs` (copia la web y finge que no es local). **Sin probar en producción ni en un iPhone.**
  - **`novedad.js`** (nuevo): lo mínimo de las novedades para arrancar (`ULTIMO`, `VERSION`, `esBeta`, `hayNuevo`,
    `marcaVisto`). La línea de `ULTIMO` la escribe `version.py` con el primer parche de `parches.js`, que ya solo se carga
    en `#/novedades`: **tras tocar el primer parche, pasar `version.py`** (`--mira` y `parche.mjs` fallan si está viejo).
  - `cargaAparte` ya no adelanta admin, zona, novedades, ayuda, apoyar, listas ni noticias (178 KB con `parches.js`).
  - Actividad: `.feed-pie` (me gusta, reacciones y fecha en una línea). Gacha en el móvil: altar según el alto (`--alto`),
    sets en una fila que se desliza y, por debajo de 740 px de alto, Invocar delante de los sets. Buscador de Gente a lo
    ancho y «La que viene» a la derecha.
- **Séptima tanda (22-12, publicado el 22-12; Eric: «todas»)**, también en la nota de la 1.0.2:
  - **Errores**: `legible(err)` (tras «No se pudo…: ») y `queFallo(err)` (frase sola) en `ui.js`; **no enseñar
    `err.message`**. Lo que escribe la web, en español, sale tal cual (lo reconoce `NUESTRO`, por palabras: un error nuevo
    nuestro sin ninguna de ellas saldría como «prueba otra vez»); lo técnico va a la consola.
  - Logros que faltan, por cercanía: seis y «Ver los demás» (`todosLogros`). Buzón: `.bz-pest`, una fila en el móvil, sin
    la frase de cada pestaña. Rombo de `.chip` solo en `.filtros > .chips` (los estados del Archivo). Noticias con
    «Reintentar». Ranking, Explorar y «Banner del perfil», alineados. Todo en `fresco.mjs`.
- **Octava tanda (22-12, publicado el 22-12; Eric: «hazlas todas»)**, también en la nota de la 1.0.2:
  - Novedades: un parche largo lleva `resumen` (unas diez frases, lo que se ve) y las secciones enteras en «Ver todo (N)»
    (`details.pc-todo`). La 1.0.2 lo usa: **lo nuevo va en `secciones`, y en `resumen` solo lo que de verdad se note**.
  - Ranking sin portada: `.tier-c span` pisaba también los `span` del cartel (el título salía bajo la nota): ahora
    `.tier-c > span`. Logros con el 80 % o más: clase `casi` (naranja). Tutorial, en ⋮ → Ayuda (arriba, cuatro
    botones). Listas vacías, un solo botón (`.vista-accion[hidden]`). Botones del perfil sin kanji (`.id-acc .btn i`).
    Todo en `fresco.mjs`.
  - Después (Eric: «haz la 4 y la 5»): `.resultado-cuenta` solo al filtrar («12 de 121»); cabecera del perfil en una
    línea en el móvil fuera del Escaparate (`.id-op.corta`; sin escaparate no se encoge). Notas siempre con coma
    (`fmtNota`) y la media con dos decimales (`fmtMedia` de `ui.js`): **las casillas de nota tienen que entender la coma**.
    Logros, solo el recuento de la pestaña. Propuestas sin aprobar: vincular
    de golpe lo que no tiene portada, cartas sin portada con el título una vez, y estados sin kanji en el ordenador.
- **Siguiente, aprobado por Eric (22-12: «primero publicamos»), sin empezar**: (1) visitando a otro en el móvil, la pestaña
  elegida sale naranja sobre cian y no se lee (`body.visitando .pestana.on`), y «Comparar» no tiene dibujo en `ICONOS`;
  (2) Comparar en el móvil: «121 registros» se parte (`.cp-op small`); (3) Gacha: recoger los tickets del día arriba
  mientras haya algo; (4) notas por episodio: quitar la frase de abajo y el «0/500» hasta cerca del límite; (5) actividad:
  «＋ Reaccionar» solo con una carita; (6) Gacha: nombres de los sets cortados («Todo» y dos líneas).
- **La batería, sobre una copia** (`cp` de `web herramientas worker supabase datos wrangler.jsonc` y `sed` de la ruta): así se
  puede seguir editando mientras corre. Tarda algo más de una hora.
- **Quedan del plan**: I (edit de la Eclipse para todos, tras probar TikTok), U (copias: dónde).
- **Publicado el 21-12 (noche)**: commit `648e501`, huellas `02469efc50bb5ed3`, 97 de 97; batería entera 78 de 78; con
  `--migracion 2026-12-31-obsequios.sql`. Lleva todo lo de abajo (M, Z-Fundador, V y los arreglos del 21-12).
- **M, Z-Fundador y V (21-12)**: migración `2026-12-31-obsequios.sql` (ejecutada por Eric el 21-12, `listo` true, y comprobada desde fuera):
  tabla `obsequios (usuario, motivo, tickets, creado, cobrado)` sin lectura directa y `kiroku_obsequios()`, que apunta
  el regalo «beta» (10 tickets) a las cuentas creadas antes del 22-12-2026 00:00 de Madrid y cobra **todo** lo pendiente
  a `gacha.extra_tickets` (los regalos futuros, una fila a mano desde el SQL Editor). Sube también el techo de tickets
  de 64 a 65 logros (faltaba «Palabra cumplida»). Insignia **創 Fundador** (`esFundador`/`insigniaFundador` en
  `cosmeticos.js`, de `perfiles.creado`; cabecera, perfil y Gente; clase `insignia-fu`). Presentación (`presentacion.js`):
  sale cuando se cobra el «beta» por primera vez (una vez por cuenta, en cualquier navegador), seis pantallas con el
  visor `historias()` de `resumen.js` (sacado del resumen del año, que lo usa igual) y el regalo al final; tapa el aviso
  de novedades (`presentacion()` en `app.js`, nunca en la visita ni en una cuenta nueva). Otros regalos: un aviso
  corto. **`lib.mjs` pone `fake-sinobsequios=1`** (si no, cada prueba cobraría 10 tickets y saldría la presentación);
  `presentacion.mjs` lo quita. Pruebas `pg_obsequios.sql` y `presentacion.mjs`; demo «壱 Presentación de la 1.0».
- **Arreglos del 21-12**: el menú ⋮ en el ordenador lo tapaban la barra de pestañas y el pie desde la
  nieve de la 0.9.10 (`.cab > :not(.nieve) { z-index: 1 }` encerraba el menú): con el menú abierto, `.cab-der` sube a
  60; y con la ventana baja se desliza (prueba `menu.mjs`). La votación de la temporada (Eric: «que salga más tiempo, o
  que tengas que entrar sí o sí»): ventana en el centro al entrar, con «Votar ahora» (a Gente, en la votación) y «Hoy
  no», **una vez al día** mientras esté abierta y no hayas votado (`kiroku:voto-aviso:<temporada>:<día>`). En la visita no sale; **`lib.mjs` la da por vista hoy** (`votoAviso: true` en
  `abre()` para que salga: `votacion.mjs`). El reto del año, **sin barra ni cuentas** (Eric, 21-12: «simplemente a final
  de año te dice si lo has completado»): mientras dura, solo la meta; al entrar el año siguiente, una ventana con el
  resultado (`revelaSiToca`, una vez por reto y navegador); en enero, el resultado en Hoy y en el escaparate; el logro
  «Palabra cumplida» también espera al final del año (`paraStats` solo da años terminados); `guarda` deja el del año
  pasado. «Otros operadores» de la ficha (Eric, 21-12): **plegado** de entrada, con pestañas **Amigos** (la de entrada si
  alguno lo tiene) y **Todos**, en rejilla (`fo-plegable`, `fo-pest`; prueba `otros.mjs`). «Ya terminados» de Explorar: «✕» y
  «Quitar todos», con Deshacer, siguen en Pendiente (`kiroku:terminados-fuera:<id>`, en ese navegador; `terminados.mjs`).
  Móvil (`estrecho.mjs`): cabecera del Archivo compacta (estados en una fila que se desliza, herramientas en otra, ⧉ y 🔒
  solo con icono, la vista en un botón) y en Cuenta el correo largo se parte (el botón bajaba fuera de la pantalla). **Sin probar con gente de verdad**: casi todo lo de la
  1.0 (solo en la página de pruebas y en Docker); estar atentos a lo que cuenten.

## Antes (18-12-2026 por la tarde)

- **Publicada la 0.9.10 «Navidad en KIROKU»** el 18-12: commit `3504b66`, huellas `e05af00047087529`, 78 de 78
  comprobadas. Migración `2026-12-19-navidad.sql` ejecutada por Eric y comprobada desde fuera (`kiroku_adviento`,
  `gacha.adviento`, `adviento_tickets` → 42501). Lleva también el edit de la Eclipse solo para el admin y este
  CLAUDE.md adelgazado. El evento empieza solo el 20-12.
- **Ahora: la 1.0**, en `pruebas`, por el orden de `docs/ideas/plan-1.0.md` (Eric, 18-12: «sigue con el resto»).
  - **Hecho el 18-12 en `pruebas` (sin commitear)**: AH (Explorar con «Ocultar lo que ya tengo» pide tandas hasta
    tener 12, como mucho 6; `siguiente()` en `vistas/temporada.js`), AE (en «carta despertada», tocar fuera o Esc =
    Siguiente; `despertar.js`), AF (tráiler: botón en la fila de la ficha y `youtube-nocookie` al pulsar; Dailymotion,
    enlace; `pintaTrailer` en `ficha.js`) y AG (formato, temporada, estudio y géneros de la ficha llevan a Explorar:
    `ir()` en `vistas/temporada.js`; estudio con `Studio(id){ media }` sin adultos ni música, `CAMPOS` pide ya el
    `id` del estudio; franja «Estudio ✕»). Pruebas: `explorar.mjs` (AH), `recuerdos.mjs` (AE), `trailer.mjs` e `ir.mjs`
    (nuevas, en `todo.sh`).
  - **También el 18-12**: AD (comentarios de la gente en «Otros operadores» de la ficha: `otrosDe()` lee `entradas_ver`
    y los perfiles aparte; me gusta y ⚑ Spoiler; tapados si no lo has terminado; prueba `comentarios.mjs`), AK
    (los 6 retoques del test: Visto desde el buscador abre la ficha en la nota, `abreEnNota`; «Añadir la saga»
    discreto; «✓ Guardado» bajo el comentario; franja «Estás viendo a… ✕», fija en el móvil; Recomendar baja al
    formulario; Borrar al momento con Deshacer 8 s; prueba `ak.mjs`), L (⋮ fijo y centrado en el móvil, `anchura.mjs`
    con letra grande), K (normas al apuntar el primer título y aviso del ranking al cumplir el mes:
    `avisosEnSuMomento` en `app.js`; una cuenta nueva solo ve el tutorial; `v099.mjs` y `ak.mjs`) y S (`instalar.js`:
    «Instalar KIROKU» en el ⋮ y una franja una vez en Hoy en el móvil; prueba `instalar.mjs`).
  - **P (privacidad y aviso legal)**: `vistas/legal.js` en `#/privacidad`, se ve sin cuenta (`app.js` la abre antes de
    mirar la sesión); enlaces (en otra pestaña) en el pie, el ⋮, la entrada y el registro. Sacado del código el 18-12:
    si cambia qué se guarda, quién lo ve o con quién se habla, cambiar el texto. Contacto: Discord `ratixx_batalla`
    (`CONTACTO` en los dos `config.js`; `legal.mjs` falla si se vacía). Que lo revise alguien que sepa.
  - **Borrar cuenta borra también la de acceso** (Eric, 18-12: «haz lo que veas»): migración
    `2026-12-20-borrar-cuenta.sql` (ejecutada el 20-12), `kiroku_borra_cuenta()` borra la fila de `auth.users` de quien
    llama y la cascada el resto (antes se quedaban id de Discord, nombre, foto y correo). Sin la función, la web
    borra el perfil como antes (`borraCuenta` en `nube.js`). Probado en Docker (`pg_borrar.sql`) y en la web
    (`borrar.mjs`); **sin comprobar en el Supabase de verdad** que el dueño de la función pueda borrar en
    `auth.users` (si no, la web cae a lo de antes sin romperse).
  - **N, W, X y B (18-12, noche)**: N orden «Episodios» del Archivo (Eric: «que cuenten siempre todos los caps»: el
    total del título, también en Viendo; sin total, lo que llevas; con Sagas, la suma; `comparador()` en
    `vistas/archivo.js`; `orden.mjs`). W sinopsis **en español por defecto** (Eric) con «⋮ → Sinopsis: En español /
    Original» (`kiroku:sinopsis`): con la API Translator del navegador ya descargada se traduce sola; si hay que
    descargarla, con el botón «Traducir»; sin ella (móviles, Safari, Firefox), inglés y enlace a Google Translate;
    caché 30 días (`traducir.js`; `traducir.mjs`). **Solo Chrome de ordenador la tiene**. Eric (18-12): **nada de
    traducir en servidores** (ni Workers AI ni la API de Google): «si hay cupos por detrás prefiero no hacerlo». X: en Chrome Android la letra grande es zoom de página, así que `anchura.mjs`
    pasa también 300 y 244 px (`ANCHOS`); por debajo de 340 px la barra de abajo va solo con kanji y el logo sin
    texto, y se arreglaron Privacidad, buzón, Comparar, Gente, admin, Gacha, logros y zona. B «En pausa»
    (`pausa`, 休止): migración `2026-12-21-pausa.sql` (ejecutada el 20-12; cambia `entradas_estado_check` y
    `adulto_entradas_estado_check`, y el enlace público cuenta su progreso), `ESTADOS` en `ui.js`, raíl de 6,
    arrastrar con 7 cajas, Hoy «En pausa (N)» plegado con «Retomar», importar (AniList PAUSED y MAL on-hold → pausa),
    saga con una en pausa → pausa, sumar un episodio lo retoma; `pg_pausa.sql`, `pausa.mjs`. **Ojo**: una web
    vieja abierta que lea una entrada en pausa no conoce el estado (la recarga sola de la 0.9.9 lo tapa).
  - **C, diario con fechas (18-12, noche)**: tabla `visionados` que rellena la base de datos desde `kiroku_guarda`
    (`kiroku_apunta_diario`: cada vez que sube el progreso y al terminar; Atemporal no, e importar tampoco; bajar el
    progreso recorta lo de hoy) y `kiroku_diario(usuario, desde)` para leerlo (regla del archivo; **la hora solo en el
    tuyo**). Migración `2026-12-22-diario.sql` (ejecutada el 20-12). En la web, `diario.js`: «Tu diario» en el Perfil
    (mapa de 53 semanas, semanas seguidas, «tu hora», tocar un día). Pruebas `pg_diario.sql` y `diario.mjs`; modo demo
    «La 1.0». Detalle y lo decidido por Claude, en el punto C de `plan-1.0.md`. **Al hacer D (privacidad por título),
    taparlo también en `kiroku_diario`.**
  - **A, notas por episodio (20-12)**: tabla `notas_ep` (sin lectura directa) y `kiroku_nota_escribe`,
    `kiroku_notas(media)` y `kiroku_nota_borra`: solo se escribe y se lee en un episodio al que **tú** has llegado
    (`kiroku_llego`, con tu archivo), de quien puede ver tus comentarios; con respuestas de un nivel. Migración
    `2026-12-23-notas.sql` (ejecutada el 20-12). En la web, `notas.js`: sección en la ficha (`#fi-notas`), punto en la
    fila de episodios, y aviso en Hoy al llegar (`alLlegar` desde `progreso.suma`; «Leer» → `abreEnNotas`). Pruebas
    `pg_notas.sql` y `notas.mjs`; demo «Notas por episodio». Las dos preguntas del plan las decidió Claude (sí a
    contestar; las lee quien ve tus comentarios): en el punto A de `plan-1.0.md`.
  - **F y H-bloquear (20-12)**: migración `2026-12-24-reacciones-bloqueos.sql` (ejecutada el 20-12). Reacciones
    (`reacciones.js`): 🔥 😭 😂 😱 ❤️ a lo que otro terminó, en la actividad de Gente y en su ficha; quién, en tu ficha;
    aviso al entrar (no en el Buzón: decidido por Claude). Bloquear (`bloqueos.js`): ⋮ → «Bloquear a @alias» en su
    perfil, se deshace en Privacidad; va **dentro de** `kiroku_visibles`, `kiroku_puede_ver`, `kiroku_acepta_recos`,
    `kiroku_ve_fotos`, `kiroku_zona_lee`, `kiroku_pide_amistad` y la regla de `perfiles` (con `kiroku_con_bloqueo()`), así
    que todo lo que ya las usaba queda tapado. Al admin no se le bloquea. **Al añadir algo social nuevo, que pase por
    esas reglas.** Pruebas `pg_bloqueos.sql` y `reacciones.mjs`; demo «Reacciones». Detalle en F y H de `plan-1.0.md`.
  - **D, privacidad por título (20-12)**: columna `entradas.solo_yo` («Solo yo»). Migración
    `2026-12-25-privacidad-titulo.sql` (ejecutada). Tapado en: la regla de lectura de `entradas`, `entradas_ver`
    (columna nueva al final), `kiroku_ve_comentario` (me gusta y reportar), `kiroku_publico` (cifras, favoritos,
    géneros), `kiroku_cuenta_semana` (como Atemporal: no cuenta y quita lo de esta semana), `kiroku_diario`,
    `kiroku_notas` (con `kiroku_solo_yo`, también las respuestas) y `kiroku_reacciona`/`kiroku_reacciones` (al
    taparlo no se borran: al destaparlo vuelven). `kiroku_guarda`: sin la clave (web vieja) lo deja como estaba. Todo
    lo de la web que lee a otros pasa por esas (Gente, actividad, Comparar, «quién lo ha visto», escaparate). Web:
    botón «🔓 Visible / 🔒 Solo yo» en Tu registro (con nota y Deshacer), 🔒 en la carta y filtro «🔒 Solo yo» en tu
    Archivo; sin la columna (`haySoloYo()` en `nube.js`, 42703) no sale. Pruebas `pg_privtitulo.sql` (repasa todas
    las consultas) y `privtitulo.mjs`; `pg_094` borra la vista antes de reaplicar la migración vieja de amigos.
    **Se escapa todavía**: la marca de carta despertada (la tabla `cartas` la lee quien ve tu archivo) y lo que
    metas tú en una lista visible. **Al añadir algo que lea entradas de otro, que mire `solo_yo`.**
  - **Migraciones de la 1.0, EJECUTADAS por Eric el 20-12** (las seis dieron `listo = true`, y comprobadas desde fuera
    con `comprueba-migracion.sh`, más `kiroku_publico` y `entradas_ver.solo_yo` a mano): `2026-12-20-borrar-cuenta.sql`,
    `2026-12-21-pausa.sql`, `2026-12-22-diario.sql`, `2026-12-23-notas.sql`, `2026-12-24-reacciones-bloqueos.sql` y
    `2026-12-25-privacidad-titulo.sql`, y después `2026-12-26-preferencias.sql` y `2026-12-27-apartados.sql` (H), `2026-12-28-calendario.sql` (E) y
    `2026-12-29-temporada-aniversario.sql` (AB y AC) y `2026-12-30-mensajes.sql` (O). La web publicada (0.9.10) va con ellas; al publicar, pasarlas igualmente con
    `publica.sh --migracion …` (las vuelve a comprobar). Una migración nueva de la 1.0 ya va aparte.
  - **G, «Haz una mezcla» (20-12, sin migración)**: en Explorar, botón «混 Haz una mezcla»: 2 o 3 de tu archivo y
    junta las recomendaciones de AniList de cada uno (`recomendaciones()` en `anilist.js`, una consulta con alias, 7 días
    en caché `rec:ID`); fuera lo tuyo, los +18 y las temporadas de la misma saga; arriba lo que sale en más de uno, cada
    carta con «Por A y B» (`mezclar()` y `pintaMezcla` en `vistas/temporada.js`). Prueba `mezcla.mjs`. Detalle en G
    de `plan-1.0.md`.
  - **H, lo que quedaba (20-12)**: «Borrar cuenta» es ahora un diálogo con «⬇ Descargar mi archivo» (el JSON de
    exportar) y el alias (`borraCuenta` en `app.js`; `borrar.mjs`). «Géneros que no quiero ver»: botón «🚫 Géneros
    fuera» en Explorar; van en la consulta (`genre_not_in`, `gn` en `explorar()`) y se esconden en la web en «Esta
    temporada», la mezcla y los de un estudio (`escondido()`); no en el Gacha ni en tu archivo. Se guardan en la tabla
    privada `preferencias` (`preferencias.js`), migración `2026-12-26-preferencias.sql` (ejecutada por Eric el
    20-12 y comprobada desde fuera: tabla y columna); sin ella, solo en ese navegador. Pruebas `pg_preferencias.sql` y `generos.mjs`.
  - **H, nota por apartados (20-12)**: los cinco del plan (Eric: «Los cinco del plan»): Historia, Animación, Música,
    Personajes y Disfrute, de 0 a 10 en medios puntos. Columna `entradas.apartados` (jsonb, con
    `kiroku_apartados_validos` en un check), al final de `entradas_ver` y en `kiroku_guarda` (sin la clave, una web de
    antes la deja como estaba; con null, se quitan). Migración `2026-12-27-apartados.sql` (ejecutada por Eric el 20-12 y comprobada desde fuera: columna, función y `entradas_ver.apartados`). Web:
    `APARTADOS`, `apartadosDe` y `mediaApartados` en `ui.js`; «› Por apartados» plegado en Tu registro (`apartadosReg`
    y su enganche en `conectaRegistro`): la nota sigue a la media mientras no la cambies a mano, «Ponerla como nota»;
    en lo de otro, barras en solo lectura (`apartadosAjeno`); en Comparar, «Os encanta a los dos» (8,5 o más de cada
    uno, `porApartados`). Sin la columna (`hayApartados()` en `nube.js`, 42703) no sale. Importar/exportar los lleva.
    Pruebas `pg_apartados.sql` y `apartados.mjs`; demo «Nota por apartados». `pg.sh` admite `YA="…"` (las ya
    ejecutadas, una sola vez): la de «Solo yo» no se puede volver a ejecutar encima de esta (la vista tiene una columna
    más).
  - **T, compartir un título como imagen (20-12, sin migración)**: «共有 Compartir como imagen» en Tu registro abre
    `compartir.js` (se carga al pulsar): imagen de 1080 × 1920 con la portada, la nota y su rango, el estado, los
    apartados y, si quieres («Con mi comentario»), el comentario; Guardar (PNG) y Compartir (`navigator.share`, solo si
    `canShare` con archivos). Usa las piezas de dibujo de `resumen.js` (exportadas: `F`, `C`, `imagen` con `conCors`…).
    Prueba `compartir.mjs` (con `IMG=1`, portadas de verdad; guarda los PNG en `$S`).
  - **E, calendario en el móvil (20-12)**: Editar perfil → Cuenta → «Calendario en tu móvil»
    (`vistas/panel-calendario.js`; `cuenta` en `editar.js` va ahora con `partes`): enlace secreto
    `/api/cal/<64 hex>.ics`, se enseña **una sola vez** al crearlo, con Copiar, «Google Calendar» (`?cid=webcal…`) y
    `webcal:`; «Cambiar el enlace» (el viejo da 404) y «Quitarlo». Base de datos: tabla `calendarios` (solo la huella
    `sha256`) y `kiroku_cal_crea`/`_quita`/`_estado` y `kiroku_ics(p_token)` (esta también para anon: la llama el
    Worker; lo de Viendo sin manga, 100 como mucho, apunta `usado` una vez por hora). Migración
    `2026-12-28-calendario.sql` (ejecutada por Eric el 20-12 y comprobada desde fuera: tabla, funciones, y `kiroku_ics` con un token inventado da «kiroku_ics: token» → el Worker, 404); sin ella el panel no sale (`calendarioEstado()` → null). Worker:
    `calendario()` e `ics()` en `worker/index.js` (AniList de 50 en 50, `private, max-age=3600`; 404/405/502/503).
    Pruebas `pg_calendario.sql` y `calendario.mjs` (el Worker en Node y la web, de punta a punta). Probado contra AniList
    de verdad (10 episodios de 3 títulos); **sin probar** en Google Calendar ni en un iPhone de verdad.
  - **J, noticias (20-12, sin migración)**: `/api/noticias` en el Worker lee los RSS de Ramen Para Dos, AnmoSugoi,
    MyAnimeList y Anime News Network (`FUENTES`, `leeRss`, `recogeNoticias`): titular, resumen de 240 letras, fecha,
    foto (solo de `cdn.myanimelist.net` e `img.anmosugoi.com`, que van en la CSP) y enlace; nunca el artículo. Sin KV,
    en la memoria del Worker 30 min; **con KV** (`env.NOTICIAS`, sin crear) y un Cron (`scheduled`, sin poner en
    `wrangler.jsonc`), de ahí. Web: `noticias.js` (una petición, 10 min en `kiroku:noticias`; «De lo que sigues» por
    título, `nombresDe`), panel «Noticias» en Hoy (5, solo si hay) y `#/noticias` (⋮ → Noticias de anime; «También en
    inglés», `kiroku:noticias-idioma`). En local no hay Worker: el modo demo tiene «報 Noticias» con unas inventadas.
    Prueba `noticias.mjs` (RSS inventados con la forma de los de verdad; `REAL=1` lee los de verdad: 65 en 1,7 s el
    20-12). Eric (21-12): «publicarlas ya»; escribe a Ramen Para Dos y AnmoSugoi después. Ojo: la clase `.mini` ya existe
    (las noticias usan `nw-mini`; `nt-` es de las notas).
  - **AB, anime de la temporada, y AC, aniversario (20-12)**: migración `2026-12-29-temporada-aniversario.sql` (ejecutada por
    Eric el 20-12 y comprobada desde fuera: las dos tablas, la columna y las tres funciones). Columna `gacha.extra_tickets` (en `kiroku_techo_tickets`, `G.tickets` → `porExtra` y el desglose del
    Gacha «Votaciones y aniversarios»; `nube.gachaDe` la pide con `conExtra`). AB: tabla `votos_temporada` (sin lectura
    directa; un voto por persona y temporada, con la ficha de AniList al votar), `kiroku_vota`, `kiroku_votacion(t)` y
    `kiroku_votaciones()`; `kiroku_temporada_de`/`_fin` (internas). Abre las **dos últimas semanas** de cada temporada
    (fin − 13 días hasta el fin, hora de Madrid), uno de lo tuyo de esa temporada en Visto/Revisto/Viendo (sin manga),
    se cambia mientras está abierta, el primer voto da 1 ticket; podio solo al cerrar y con **3 votos o más** (Eric,
    20-12: total de votos). Decidido por Claude: votan las cuentas creadas antes de abrirse (y no los baneados); el
    recuento no se ve hasta cerrar; borrar una cuenta quita su voto también de las cerradas. Web: `votacion.js`, panel
    en Gente (`.ops-voto`, chip «票 Temporada» en el índice del móvil), aviso al entrar una vez por temporada
    (`avisosEnSuMomento`). AC: tabla `aniversarios` y `kiroku_aniversario()`: 5 tickets por año, el día o los 30
    siguientes. Web: `aniversario.js` (aviso con títulos, terminados, horas y nota media de lo apuntado ese año) e
    `insigniaAnios`/`aniosDe` en `cosmeticos.js` (cabecera, perfil y Gente; sale de `perfiles.creado`). Clases `vo-`
    (`vt-` ya existe) y `aniv-`. Pruebas `pg_temporada.sql` y `votacion.mjs`; demo: «票 Anime de la temporada:
    abierta / cerrada» y «記念 Aniversario».
  - **O, mensajes entre amigos (20-12)**: migración `2026-12-30-mensajes.sql` (ejecutada por Eric el 20-12, `listo` true, y
    comprobada desde fuera: las dos tablas y las nueve funciones). Solo entre amigos y de
    dos en dos (Eric, 20-12). Tabla `mensajes` (sin lectura directa) y `kiroku_escribe` (amigos, sin bloqueo, sin
    baneados en ningún lado; 1-1000 letras; 300 al día y 20 por minuto), `kiroku_conversaciones`, `kiroku_mensajes(con,
    antes)` (50 en 50; marca leído lo del otro), `kiroku_sin_leer`, `kiroku_mensaje_borra` (lo tuyo, para los dos),
    `kiroku_reporta_mensaje` → tabla `reportes_msj` (copia del texto) → admin: `kiroku_reportes_mensajes` y
    `kiroku_modera_mensaje` (descarta/borra/avisa/banea; avisos `mensaje` y `mensaje_baneo`, nuevo check de `avisos`);
    `kiroku_reportes_abiertos` los cuenta; `kiroku_bloquea` borra la conversación. Si dejáis de ser amigos, se lee y no
    se escribe (`motivo`). Web: `mensajes.js` (estado con el sondeo del buzón, conversación abierta cada 6 s), pestaña
    «Mensajes» del Buzón (`#/buzon/mensajes/<alias>`; con una conversación abierta el Buzón no se repinta, solo los
    números: `numeros()` en `vistas/buzon.js`), «Escribir» en el perfil de un amigo y en Buzón → Amigos, el número del
    icono del buzón, «X te ha escrito» con «Leer», mensajes reportados en el admin. Clases `msj-` (`ms-` ya existe). Sin la
    migración, ni pestaña ni botón (`hayMensajes()`). Pruebas `pg_mensajes.sql` y `mensajes.mjs`; demo «便 Mensajes».
    **Ojo al probar en el panel del navegador**: con la pestaña en segundo plano la transición de vista se queda a medias
    (`vt-vista`) y no se repinta: probar en puppeteer.
  - **AA, «Echar un vistazo sin cuenta» (20-12, sin migración)**: botón en la pantalla de entrada (`.ac-visita` en
    `acceso.js`) → `/visita/#/hoy`. Es `web/visita/index.html`, **generado** por `herramientas/visita.py` desde
    `web/index.html` (`publica.sh` lo rehace; `visita.py --mira` y `visita.mjs` fallan si está viejo): primero
    `aislar.js` (no es módulo) cambia `localStorage` por `sessionStorage` y quita IndexedDB, así que la visita no toca tu
    sesión ni tu copia y se borra al cerrar la pestaña; un mapa de importación cambia supabase-js por
    `/visita/supabase.js` (siembra `datos.json` con las fechas movidas a hoy y da la imitación) y `config.js` por
    `/visita/config.js`; la CSP no lleva Supabase. **La imitación (`fake-sb.js`) vive ahora en `web/visita/`**
    (versionada y publicada); `_prueba/fake-sb.js` solo la reexporta. `datos.json` sale de `demo.json` con
    `visita.py --datos`: sin los comentarios de Eric (lleva unos escritos para la visita), «Visitante» en vez de Eric,
    solo lo que tiene ficha, amigos, mensajes, una recomendación, reacciones y diario. En la web, `visita.js`
    (`enVisita()`, la franja `.vis-franja` con «Empezar de nuevo» y «Crear mi cuenta», ⋮ «Salir de la visita»); se
    esconden instalar, invitar, enlace público, Cuenta (con un panel propio) y Borrar cuenta. Fuera de la copia sin
    conexión (`version.py` y `sw.js` se saltan `/visita/`). Prueba `visita.mjs` (también mira que el localStorage, la
    IndexedDB y el service worker de la web de verdad no se tocan y que no sale ni una petición a Supabase).
    **Sin probar en Safari ni Firefox** (que dejen cambiar `localStorage`; si no, `aislar.js` manda a la entrada).
  - **Q, arranque rápido (20-12, sin migración)**: `arranque-rapido.js`, «¿Qué has visto ya?» al crear la cuenta (en
    `app.js`, antes del tutorial) y desde el archivo vacío (`data-arranque-rapido` en `vacio()` de `vistas/archivo.js`):
    las dos primeras tandas de `explorar()` sin filtros (anime y manga, 48 cada uno, sin lo que ya tienes), tocar marca y
    «Apuntar» hace un `anadeLote` con Visto, **sin año** (∞ Atemporal: fuera del ranking) y los episodios completos, con
    Deshacer. Una vez por cuenta (`kiroku:arranque-rapido:<id>`). Clases `qa-`. Prueba `rapido.mjs`.
  - **AI, «Si te gustó esto» (20-12, sin migración)**: al final de la ficha (`pintaGusto` en `ficha.js`, `#fi-gusto`), 6
    recomendaciones de AniList (`recomendaciones()`, la de la mezcla), sin lo tuyo, sus relaciones, los géneros
    escondidos ni otra temporada de una que ya sale (`claveSerie`). Se piden al llegar ahí: `IntersectionObserver` con
    `root` la ficha (se desplaza por dentro; con la ventana no saltaba en el móvil). Clases `gu-`. Prueba `gusto.mjs`.
  - **Y, reto del año (21-12, sin migración)**: `reto.js`. Panel en Hoy (`#hoy-reto`), widget «Reto del año» del escaparate
    (de serie: `DE_SERIE` lo lleva; sin reto no sale) y logro `reto` «誓 Palabra cumplida» (65 logros; `calcula` recibe
    `reto`). Se guarda en `perfiles.escaparate.rt` = `[[año, meta, "t"|"h"]]`, hasta dos (en diciembre, el siguiente).
    Cuenta lo apuntado con ese año, como `datosDelAnio` del resumen. Clases `rt-`. Prueba `reto.mjs` (finge la fecha).
  - **Nota de novedades de la 1.0 (21-12)**: primer parche de `parches.js`, `id: "1.0"` (único; no cambiarlo al publicar),
    `fecha: "diciembre de 2026"` (Eric, 21-12: «que salga ya la 1.0»), «Antes de nada» con el aviso de que puede haber fallos (Discord) y siete apartados con todo lo de la 1.0 que se nota. `VERSION =
    "1.0"` y `esBeta()`: la «β» del pie, el arranque y Novedades solo sale en las 0.x. Falta, si se hacen: M (regalo de la
    beta) y Z («Fundador»). Si las noticias (J) no salen, quitar su línea.

- Antes: `f9ec081` (la 0.9.9 y todo lo del 13-12), huellas `24601665a657bfa9`.
- **Sin versionar, a propósito**: la línea de `.gitignore` de `video/.chrome-perfil/`.
- **Local, sin versionar**: `docs/ideas/` (todos los planes) y, en `web/_prueba/demo.js`, el botón «✦ Cuenta nueva
  (sin datos)».
- **Hecho el 17-12: adelgazar este CLAUDE.md** (AL de `plan-1.0.md`): de 113 KB a lo que hay; el historial, a
  `docs/historia.md`, movido tal cual.
- **Evento de Navidad, 0.9.10 (publicado el 18-12).** Eric (18-12): «sacamos
  primero el evento», del **20-12 al 6-1**; la 1.0 después (entera no cabía en dos días).
  - Lo hecho: adviento (`web/js/adviento.js`: fechas en hora de Madrid con el reloj corregido, tira en Hoy y en el
    Gacha, casilla normal = 2 tickets solo su día; el 25 y el 6 = carta brillante de una que no tengas brillante, se
    abren en el Gacha con la animación de la brillante y valen hasta el 6-1), `kiroku_adviento` + `kiroku_dia_madrid`
    (la prueba la sustituye para fingir la fecha), columnas `gacha.adviento` y `adviento_tickets` (en
    `kiroku_techo_tickets` y `G.tickets`), set `invierno` (`tag_in: ["Snowscape"]`, `evento: true`: banner solo
    durante el evento, fuera de la rotación; Tokyo Godfathers es el 28.º, comprobado), marco `nieve` (pide el set
    Invierno, no brillante; `kiroku_cosmeticos`), insignia «Navidad 2026» con 10 casillas (cabecera y perfil; **no**
    en Gente), nieve en la cabecera y gorro en el logo (`<html data-navidad>`, solo `transform`; sin rayitas no sale,
    sin animaciones queda quieta), exclamación en la pestaña Hoy con casilla por abrir, nota `2026-12-20` (VERSION
    0.9.10), pregunta en la ayuda, grupo «Navidad (0.9.10)» del modo demo (finge la fecha con `demo:fecha`).
  - Pruebas: `pg_navidad.sql` (pg.sh, 69 ✓), `navidad.mjs` (en `todo.sh`), `lib.mjs` admite `fecha` (finge `Date`).
    `pg.sh` con todas las pruebas: falla `pg_edit` por orden (sola, en verde) y `pg_banner` (falla igual en `f9ec081`:
    es de antes de la regla de la carta despertada, sin arreglar).
  - **Reposo de Hoy en el móvil (CPU ×4, `medir-nieve.mjs`)**: sin evento 0,1 %; con nieve 0,1 %. El latido de la
    casilla por abrir con `box-shadow` animado subía a 2,4 %: ahora anima solo la opacidad de un `::after`.
  - Decidido por Claude (para que Eric lo vea): el marco Nieve no pide brillante; el regalo sale del pozo elegido en
    el Gacha; abrir el 25 una carta que ya tenías sin brillo la pone brillante y da un fragmento (como una repetida).
- **Después, la 1.0**, por el orden de `docs/ideas/plan-1.0.md`, que tiene la lista entera arriba y cómo hacer cada
  punto, de la A a la AJ. Lo último (17-12, de Eric):
  - AE: tocar fuera en «carta despertada».
  - AF: tráiler en la ficha (`detalle()` ya pide `trailer`, sin usar).
  - AG: estudio, temporada, géneros y formato de la ficha llevan a Explorar (estudio con `Studio(id){ media }`,
    comprobado).
  - AH: **error** de Explorar vacío con «Ocultar lo que ya tengo» (`vistas/temporada.js` ~317: filtra después de pedir
    una sola tanda). AH y AE podrían ir con el evento.
  - Decidido por Eric (17-12): AE pasa a la siguiente carta, AF tráiler dentro de la ficha, AG sí (estudio, temporada,
    géneros, formato) y AI «Si te gustó esto» sí. Eric dijo sí a AK (pulir lo del test). Sin decidir: AJ (tráiler en
    la carta del Gacha). Todas las propuestas, con su estado: `docs/ideas/propuestas.md`.
- **Apuntado por Eric el 20-12, «luego vemos esto»** (sin mirar aún):
  - ~~En el móvil, al cambiar de pestaña desaparece la barra de abajo~~ (arreglado el 20-12 en `pruebas`: la transición
    entre vistas pintaba la vista por encima de la barra y la cabecera; ahora llevan su propia capa, `kiroku-nav` y
    `kiroku-cab` en `kiroku.css`; prueba `barra.mjs`). Sin probar en un móvil de verdad.
  - ~~Sagas: que los OVA y las pelis salgan pero no cuenten~~ (hecho el 20-12 en `pruebas`, sin migración). Eric
    (20-12): las ONA cuentan, y las pelis canon también. Medido en AniList: las pelis canon van como PREQUEL/SEQUEL
    (Mugen Ressha-hen, Kurenai Densetsu, JJK 0) y las de resumen o no canon, con otra relación (ni entran). Regla
    (`papelDe`/`unidadesSaga`/`resumenSaga` en `stats.js`, `papeles()` en `anilist.js`): canon «c» = TV, TV_SHORT,
    ONA, MOVIE, manga; especial «e» = OVA, SPECIAL, ONE_SHOT, salen pero no cuentan; alternativa «a» = la que es
    ALTERNATIVE de otra canon de la saga, anterior en estreno (la peli y la serie de Mugen Ressha-hen): con ver una
    basta. `media.saga` lleva ahora `p` y `a`, y `de` = las canon; lo guardado antes se recalcula solo al arrancar
    (`sinSaga`). Caché de nodos en `kiroku:nodos-saga:v3` (guarda `alt`). Se ve en la ficha (etiqueta «Canon ·
    temporada N de M», «Especial · no cuenta para la saga», «Versión alternativa de «X»») y en su lista de
    Temporadas. Carta del Archivo: «N de M · K vistas · +E especiales». Prueba `canon.mjs`; pregunta en la ayuda.
    Pega: se fía de cómo enlaza AniList.
- **Pendiente de Eric**:
  - Hacer el test de usabilidad con su hermana (`docs/ideas/test-usabilidad.md`; modo demo → «✦ Cuenta nueva»).
  - Probar TikTok de verdad (el reproductor daba 429 por cupo diario de la IP de casa; ver «Edit de la Eclipse» en la
    historia). YouTube dentro de KIROKU sí funciona.
  - Las preguntas del plan: tickets e insignia del regalo de la beta (M); si «ordenar por episodios» cuenta los del
    título o los vistos (N); si el chat es solo entre amigos y si hay grupos (O); mínimo de votos de la temporada (AB);
    dónde guardar las copias de seguridad (U).
  - Pelis con fechas de España (lista del 13-12, punto 2): sin empezar; AniList solo da la de Japón; haría falta TMDB
    (clave de Eric). Esperando a que diga dónde lo vio y si quiere TMDB.
  - Confirmar `listo = true` de `2026-12-10-comentarios-cerrados.sql` y `2026-12-11-admin-y-cambios.sql`; desactivar
    el proveedor **Email** en Supabase (Authentication → Providers); rotar los secrets; borrar
    `supabase/migraciones/.~lock.2026-12-10-comentarios-cerrados.sql#` (lo dejó LibreOffice). Más en «Pendientes
    menores», abajo.
- **Para pensar, sin hacer** (lista del 12-12, C): quitar los rankings («de momento nada, déjalo como idea»); CI con
  GitHub Actions (`todo.sh` y `pg.sh` en cada push); preguntar a los usuarios si va distinto en Safari, Chrome y Brave.
- **Sin probar**: deslizar, sin conexión y compartir en un **iPhone**; el vuelo y las transiciones de vista en Safari y
  Firefox; un XML de MAL de verdad; Recuerdo, despertar, regalos, intercambio, amigos, me gusta, reportes y moderación
  con cuentas reales (solo en la página de pruebas y en Docker).
- Para enseñarle cosas a Eric: **modo demo** de la página de pruebas (botón DEMO, ver «Probar en local»).

## Migraciones

Todas las de `supabase/migraciones/` (hasta `2026-12-18-edit-eclipse.sql`) están **ejecutadas** por Eric y
comprobadas desde fuera, salvo las dos de las que falta confirmar `listo = true` (arriba). Qué hace cada una, en la
historia (busca el nombre del archivo). Cómo se hace una nueva, en «Arquitectura» (`supabase/esquema.sql`).

## Antes de publicar

**Publicar = `bash herramientas/publica.sh -m "mensaje" [--migracion supabase/migraciones/X.sql] --coautor "…"`**
(desde el 18-12; `--seco` para ver qué entraría sin hacer nada). Hace todo: comprueba la migración desde fuera,
`fuentes.py`, `version.py`, elige qué entra (lo versionado salvo `.gitignore`, y lo nuevo de `web/`, `herramientas/`,
`supabase/` y `worker/`), busca secretos, commit en la rama actual, push a `main` solo si es avance rápido, espera a
Cloudflare y comprueba todas las huellas. Una migración sola: `bash herramientas/comprueba-migracion.sh archivo.sql`
(lee del `.sql` lo que crea; las funciones, con los nombres de sus parámetros, porque sin ellos Supabase contesta
PGRST202 exista o no). **Probado solo en seco el 18-12**: la primera publicación de verdad con él, mirar la salida.

Antes, las pruebas: `bash herramientas/pruebas/todo.sh` (46 pruebas el 13-12; `arranque` y `medir` van aparte; la batería
entera tarda más de los 10 minutos de una llamada: lanzarla por tandas, `todo.sh nombre…`, o de fondo). Si hay
migración, también `pg.sh` (ver «Probar en local»).

**Recordar en cada pieza**: módulo que haga falta al arrancar → `modulepreload` en `index.html`; HTML → copiarlo a
`_prueba` (la visita sale sola: `visita.py`); kanji nuevo → `fuentes.py`; servicio nuevo → CSP (los dos `index.html`); campo nuevo en `media` → `CAMPOS`
de `sanea.js`; datos de otro → limpiarlos; tabla o función nueva → su `grant`; columna nueva → que la web vaya con y sin
ella (`COLS_PERFIL` en `nube.js`); `deshaz(op)`; clase CSS nueva → que no exista ya (chocaron `wg-logros`, `rz`,
`.hoy`, `.vacio`, `.mas`, `.mini`); set nuevo en `SETS` → también en `kiroku_premio`; misión nueva → también en
`kiroku_mision_cobra`; regla nueva de la base de datos → también en `fake-sb.js` (ahora en `web/visita/`); logro nuevo → que no choque con
ninguno; paso nuevo del tutorial → cambiar la cuenta en `varios.mjs`; novedad que cueste provocar → su botón en el
modo demo; algo que anime por JS → mirar `reducido()`; pregunta de la ayuda → repasar el texto si cambia la regla.

## Reglas y decisiones de Eric que siguen valiendo

- **Todos los logros se tienen que poder tener a la vez** (28-11). Al añadir uno, comprobar que no choque.
- **Ranking de la semana**: lo guardado como Visto o Revisto **sin año** («∞ Atemporal») no cuenta y quita lo que ese
  título sumó esa semana; lo que está en Viendo sin año sí cuenta; volver a ponerle año no lo cuenta otra vez (10-12).
  Las cuentas de menos de **30 días** no entran (13-12). Detalle en la historia (0.9.7 y B14).
- **Logros de títulos** (Coleccionista, Archivista, Alejandría) cuentan como el Archivo: saga = 1, pendientes incluidos
  (`s.titulos`, 13-12).
- **Saga mixta → Pendiente**: Viendo solo si alguna temporada está en Viendo (`estadoSaga`, 9-12).
- **Sagas, qué cuenta** (20-12): TV, ONA y pelis canon (las de la cadena precuela/secuela) sí; OVA y especiales salen
  pero no cuentan; una versión alternativa vale por la suya. Solo especiales → el estado de ellos.
- **AniList**: no mandar nunca un filtro a null (desde el 9-12 da 500/400 o lista vacía). Todo lo normal filtra
  `isAdult: false`; solo la zona +18 busca adultos (`buscarZona`, sin caché).
- **Zona +18**: nunca sale en Gente, la actividad, el enlace público, las estadísticas normales ni el directorio; sin
  Gacha, ranking, logros ni XP; la impone la base de datos (tabla `funciones`), no la web.
- **Edit de la Eclipse**: solo el admin hasta la 1.0 (`conEdit()`); solo enlaces de TikTok y YouTube, sin archivos.
- **Cosas que Eric quitó** (no volver a proponerlas igual): cartas boca abajo que se voltean en el Gacha; dial redondo,
  «carta de rango» y «relieve» del registro; podio de peldaños y tarjetas altas en Operadores; temas por título; tienda
  o moneda nueva; el nombre «Alcoba» de la zona; el amigo invisible del evento; el +1 / AL DÍA de Hoy (se queda como
  está).
- **No empezar sin que lo pida**: las ideas aparcadas (abajo), las siete del 9-12 (`docs/ideas/ideas-9-12.md`), la red
  social, títulos pasados, personajes y openings, notificaciones push.
- **Novedades**: lo que se note lleva su nota en `parches.js`; lo que sale el mismo día va en el parche de ese día. Un
  `id` nuevo saca el aviso a todos: si Eric pide meterlo en uno ya publicado, no cambiar el `id`.

## Trampas

CSS:
- `.menu button { display: flex }` le ganaba a `[hidden]`: un `display` propio pisa `hidden`.
- `--rc` (color de rango) lo ponen `.r-ex`, `.r-s`…; los valores por defecto van en `:where(.clase) { --rc: … }`.
- `.reg-segs span` le ganaba a `.reg-lleno` (por eso `.reg-segs.continua .reg-lleno`).
- `grid-area: dial` solo en `.reg-cuerpo > .reg-dial`: en otra rejilla, un área desconocida crea columnas fantasma.
- `#fn-num` es un `<input>`: `background-clip: text` no funciona dentro; el brillo va en `.dial-centro` con
  `filter: drop-shadow`.
- Una rejilla con `max-height` encoge filas con `aspect-ratio`: `grid-auto-rows: max-content`. Columnas de rejilla con
  contenido largo: `minmax(0, 1fr)` y `min-width: 0` (el Álbum medía 1030 px en el móvil).
- En `aparte.css`, las reglas de móvil de un bloque van **detrás** de él.
- `.vista.anima` relanza la entrada de todas las cartas en cualquier repintado: los repintados internos quitan `anima`.
- Clases que ya existen y chocaron: `.hoy` y `.vacio` (en el admin, `adm-hoy`, `adm-sin`), `.mas` (Sincronía; el de
  Explorar es `.cargar-mas`), `.mini` (Sincronía; la carta pequeña es `.kc-mini`), `wg-<id>` (de cada widget del
  escaparate), `data-busca-carta` (botón de «La busco»; el buscador del álbum es `data-filtra-carta`).
- El brillo `foil` va a saltos (`steps`): a 60 por segundo una EX era el 44 % de CPU. `content-visibility` en Explorar
  lo empeoraba (quitado); en el Archivo, las alturas de `.grupo` se guardan al repintar o la página saltaba > 1000 px.
- Los avisos tapaban la Eclipse en el móvil: `body:has(.eclipse-capa) .avisos { visibility: hidden }`.

Datos y red:
- Fichas: comparar con `mismaFicha`/`igual`, nunca `JSON.stringify` (jsonb cambia el orden de las claves).
- `c.brilla` (salió brillante en esta tirada) frente a `c.brillante` (la carta lo es).
- AniList manda el 429 **sin CORS** (en el navegador, fallo de red); anidar relaciones da `edges: []` más allá de un
  nivel. El CDN de portadas solo manda CORS si la petición lleva `Origin` (`conCors`, ver «Probar en local»).
- `generate_series` da timestamptz: en JSON el día llega como `2026-12-09T00:00:00+00:00` (`diaDe` coge 10 letras).
- Con View Transitions la vista nueva se pinta un fotograma después: «ir a X (ms)» de `medir.mjs` no se compara con lo
  de antes del 10-12.

Pruebas:
- `pg.sh` con todas las pruebas juntas da fallos en `pg_096`, `pg_097` y `pg_099` (dependen del orden o de la fecha);
  solas pasan. Sin investigar.
- `vuelo.mjs` va justa de tiempos con la máquina cargada: si falla en la batería, lanzarla sola.
- En puppeteer, `lib.mjs` vuelve a sembrar la base si `sessionStorage` queda vacío: dejar `__listo`.
- Las que miran el calendario dependen del día: no dar por hecho que hoy hay episodios.

## Qué es

- `diario-visionado.html`: el diario original (artifact de claude.ai). Ya no se toca.
- `web/`: **KIROKU**, la web de verdad. Estática, sin compilación, módulos ES.
  Estética de terminal friki (negro, naranja `#ff6b1a`, kanji, serif enorme,
  cartas holográficas). Datos de anime/manga de la API GraphQL de **AniList**.
  Cuentas y base de datos en **Supabase**; alojada en **Cloudflare Workers**.

## Producción

- Web: <https://kiroku.el-grimorio.workers.dev> (Worker `kiroku` de Cloudflare,
  conectado al repo; **cada push a `main` publica solo** en ~50 s).
  Deploy command en Cloudflare: `npx wrangler deploy --assets=./web --name=kiroku --compatibility-date=2025-09-01`.
- Supabase: `https://ihxokfwwoxzrynhfoips.supabase.co`. La clave *publishable* está en
  `web/js/config.js` (es pública). **Nunca** pedir ni guardar la secret/service_role.
- Login: **Discord y Google** (Google activado por Eric el 20-12, comprobado en `/auth/v1/settings`; sin confirmar «Allow manual linking»). El proveedor Email sigue activo (desactivarlo). Antes: la pantalla de acceso solo
  enseña los proveedores activos (consulta `/auth/v1/settings`).
- URL Configuration de Supabase: Site URL = la de Cloudflare; Redirect URLs = esa
  `/**` y `http://localhost:8640/**`.
- Usuarios reales: `@ratixx_batalla` (Eric) y `@maza`, al menos (comprobado el 23-11). En el navegador de la
  app de Claude hay sesión de «Estrella» en `localhost:8640` (29-11): es de verdad, no de pruebas.
- Certificado: Let's Encrypt para `*.el-grimorio.workers.dev`, lo renueva Cloudflare solo
  (el del 23-11 caduca el 5-1-2027). Comprobado bien: cadena hasta ISRG Root X1, SCTs, TLS 1.2/1.3.
- **iPhone "conexión no segura" / `ERR_SSL_PROTOCOL_ERROR`**: es la dirección con un **punto
  final** (`…workers.dev.`). El 28-11 se vio de dónde sale: la **Site URL de Supabase tenía el
  punto** (quitado por Eric y comprobado el 29-11), y Supabase manda ahí los errores de login (comprobado: `/auth/v1/callback` sin estado o
  con uno inventado redirige a `https://kiroku.el-grimorio.workers.dev./?error=…`). Pasó al
  iniciar sesión con Discord desde la app instalada en el iPhone (`flow_state_already_used`).
- **AniList** puede bajar el límite a **30 peticiones/min** (así el 23-11; se ve en
  `X-RateLimit-Limit`). Manda el 429 **sin cabeceras CORS**: en el navegador es un fallo de red.

## Probar en local

- Servidor: `.claude/launch.json` → `kiroku` (python http.server en 8640, carpeta `web`).
  Usa el **Supabase real**. El navegador cachea: recargar con `fetch(url,{cache:'reload'})`.
- Página de pruebas con Supabase de imitación: `web/_prueba/index.html`
  (gitignored). `fake-sb.js` imita supabase-js en localStorage y aplica las mismas
  reglas que `esquema.sql` (al cambiar una función allí, cambiarla también aquí). Sesiones falsas:
  `discord`, `google`, `tercero`. `web/_prueba/semilla.json` es copia de la semilla.
- **`herramientas/pruebas/`** (versionadas): Chrome sin cabeza (el de `~/.cache/hyperframes/chrome` y el
  `puppeteer-core` de `~/.npm/_npx`) con la página de pruebas. `todo.sh [nombre…]` las lanza; las capturas y
  registros van a `$S`. Contestan por AniList (o con `REAL=1` usan la de verdad) y simulan el dedo, la red
  caída y otro dispositivo. Un cambio de comportamiento lleva su prueba aquí. Las
  que miran el calendario dependen del día (la de `hoy` falló un lunes a las 00:20): no dar por hecho que hoy hay episodios. `medir.mjs` y `arranque.mjs`
  comparan con una copia de la web en `$S/base` (`git archive` de un commit + `_prueba/`). Lo que esté en
  el scratchpad se pierde al reiniciar: no dejar ahí las pruebas.
- En la página de pruebas, `localStorage["fake-sinfase2"]="1"`, `["fake-sinbanner"]`, `["fake-sinrecuerdos"]`,
  `["fake-sinfotos"]` o `["fake-sin094"]` imitan la base de datos sin esas migraciones (sin `fake-sin094`, la
  imitación es la de después de las dos de la 0.9.4: leer `entradas.comentario` o hacer upsert da 42501).
  `["fake-sinenlazar"]` imita Supabase sin «manual linking». Para enseñarle algo a Eric ahí, poner los
  datos con `window.__fakeReset(db)` y recargar (escribir `fake-sb-db` a mano no vale: la página lo pisa con lo suyo).
- Base de datos: `pg.sh` monta Docker con `pg_prep.sql` (réplica de Supabase), instala de cero y actualiza desde el
  `esquema.sql` de `main` + las migraciones que le digas, compara la estructura y lanza las pruebas en las dos
  (`pg_094`, `pg_fotos`, `pg_092`, `pg_recuerdos`; `pg_test.sql` es de las viejas: imprime sin ✓/✗). Una consulta no ve
  lo que cambia una función llamada dentro de ella: acción y comprobación, en dos sentencias (`\gset`).
- Reglas de la base de datos: probarlas en Docker `postgres:16-alpine` con una
  réplica mínima de Supabase (roles `anon`/`authenticated` creados con `DO ... exception`,
  `auth.users`, `auth.uid()` leyendo `request.jwt.claim.sub`). Probar instalación
  nueva (`esquema.sql` ×2) y actualización (esquema de HEAD + migración ×2).
- La CLI de Supabase (`npx supabase`) la bloquea la política de permisos: no usarla.
- Con el panel del navegador: Eric usa a veces la web real en una pestaña; probar en una
  **pestaña propia** (`tabs_create`) y no recargar la suya. Antes de cada script, comprobar que
  la pestaña está en `/_prueba/` (`location.pathname`): Eric puede llevarla a la web real en
  local (`localhost:8640/`, Supabase de verdad) y ahí no se prueba nada.
- Si el panel está **oculto**, no avanzan animaciones, transiciones, `requestAnimationFrame`
  ni el desplazamiento suave (`behavior: "smooth"`): terminar con
  `document.getAnimations().forEach(a => a.finish())` antes de medir, y no fiarse de capturas
  ni de scrolls suaves. Las medidas con `getBoundingClientRect` sí valen.
- `web/_prueba/index.html` es una **copia** de `web/index.html` (con el import map de
  imitación, que cambia `/js/vendor/supabase.js` por `fake-sb.js`, y rutas absolutas `/css/…`, `/js/…`; **sin `<base>`**: con `<base href="/">` cada
  enlace `#/…` llevaba a `/#/…`, la web real, quitado el 28-11): lo que cambie en el HTML (menú ⋮, `#fichero`…) hay que copiarlo también ahí.
- Cada recarga de pruebas gasta cupo de AniList, salvo lo que está en la caché de `cache.js`
  (para forzar una petición, borrar las claves `kiroku:c:*` y `kiroku:nodos-saga:v3`). En la página de pruebas los filtros (p. ej. `agrupa`) se guardan en
  `localStorage` (`kiroku:filtros`) y pueden haberse quedado cambiados.
- Validar una consulta de PostgREST sin sesión: `42501` = se ha entendido, `PGRST100` = sintaxis mal.
- **Modo demo** (`web/_prueba/demo.js`, se carga antes que la web): botón verde DEMO abajo a la izquierda. «Cargar
  datos de demo» = `demo.json` + escaparate, personajes, calendario en el 6, 48 fragmentos; luego un botón por novedad
  (Eclipse, brillante, día 7, Recuerdo, 49 fragmentos, despertar, intercambio y regalo de Kai, resumen, enlace público,
  aviso de novedades) y por estilo del escaparate. Cambia la base de imitación y recarga; lo que hay que hacer tras
  recargar va en `sessionStorage["demo:*"]`. En puppeteer está oculto salvo `localStorage["demo:pruebas"]`.
  **Al añadir una novedad que cueste provocar, añadirle su botón aquí.**
- La imitación (`fake-sb.js`) también hace Storage: `sb.cajon("fotos")` (sube, borra, firma, lista) en
  `localStorage["fake-sb-cajon"]`, con las mismas reglas que `storage.objects`; `fake-sinfotos` imita la base sin la
  migración de fotos. Rellena las columnas nuevas de perfiles viejos (`completaPerfiles`) como haría Postgres.
- `lib.mjs`: `imagenes: true` deja pasar las imágenes de `s*.anilist.co` (capturas con portadas de verdad; con `IMG=1`
  en `escaparate.mjs` y `resumen.mjs`). `pg_prep.sql` imita lo justo de Storage (`storage.buckets`, `storage.objects`,
  `storage.foldername`).
- **Trampa de portadas y canvas**: el CDN de AniList solo manda `Access-Control-Allow-Origin` (y `Vary: Origin`) si la
  petición lleva `Origin`. Una portada ya en caché sin CORS no vale para un canvas: pedirla con `?cors=1` (`conCors` en
  `resumen.js`). En las pruebas no se ve (empiezan sin caché).

## Arquitectura (web/js)

- **De la 0.9.1-0.9.4**: `desplegable.js` (los `<select>`), `carrusel.js` (carrusel 3D del escaparate),
  `fotos.js` (reducir fotos), `amigos.js` (amistades), `social.js` (normas, me gusta, reportes, avisos del admin,
  baneo), `vistas/ayuda.js`, `vistas/panel-fotos.js`, `vistas/panel-cuenta.js` (Editar perfil → Cuenta),
  `vistas/admin.js` (`#/admin`); Storage con `fetch` al final de `nube.js` (el `vendor/supabase.js` propio no trae Storage).

- `app.js` arranque y sesión (sin config → enlace público → login → registro → Hoy), rutas por
  hash (`#/archivo`… y `#/@alias/vista` para visitar), cabecera, teletipo, menú ⋮,
  refrescos de AniList (12 h todo; 3 h lo que se emite), sagas, avisos de arranque.
- `anilist.js` cliente GraphQL con **dos carriles**: lo de pantalla (de dos en dos, sin esperas mientras
  quede cupo) y lo de `{ fondo: true }` (de uno en uno, cada 700 ms, y parado con `X-RateLimit-Remaining`
  ≤ 8 para dejar cupo a lo de pantalla). `sagas(ids)` pide cada título con sus vecinos completos (AniList
  no anida más de un nivel), así que avanza dos temporadas por viaje; `alAvanzar` para ir avisando.
  Probado en `herramientas/pruebas/cola-anilist.mjs` y `sagas.mjs`.
- `cache.js` caché de AniList en `localStorage` con caducidad (publicada el 28-11): una clave
  por respuesta (`kiroku:c:det:ID`, `kiroku:c:tmp:FALL-2026:1`) y un índice con las fechas.
  `detalle()` 3 días (máx. 40), `temporada()` 7 días si ya pasó / 3 h si no (máx. 16 páginas),
  nodos de saga en `kiroku:nodos-saga:v3` 3 días (12 h los que emiten). Todo deja de valer si ya
  salió un episodio que anunciaba (`sinEmitidos`). `refrescar()` no se cachea; `buscar()` sí desde la 0.9.3 (`bus:`, 1 día).
- `stats.js` estadísticas del archivo (`calcula`), experiencia, niveles (`RANGOS_OP`) y
  logros (`LOGROS`, cada uno con `mide(s) → [actual, objetivo]`). Se recalcula siempre desde
  el archivo; lo único guardado son los logros ya conseguidos (tabla `logros`).
- `arrastre.js` mantener pulsada una carta del Archivo para cambiarle el estado (ver «Publicado el 28-11» en `docs/historia.md`).
- `importar.js` importar una lista de texto buscando cada título en AniList (ver «Publicado el 28-11» en `docs/historia.md`).
- `ui.js` catálogos y utilidades: `TIPOS` (anime, manga, peli), `infoTipo` (también la
  vieja `serie`), `tipoDe(m)`, `formato(m)` (Manhwa/Manhua por `countryOfOrigin`),
  `totalDe`/`unidad`/`seLee` (capítulos en manga, episodios en lo demás).
- `nube.js` cliente Supabase (supabase-js 2.118.0 en `vendor/`, flujo PKCE), perfiles,
  lecturas paginadas (`entradas_ver` con `deEntradas`), guardar (`guardaFilas` → `kiroku_guarda`), directorio,
  privacidad (`puedoVer`, y lo viejo `misPermisos`/`concede`/`retira` solo sin la 0.9.4), amigos, me gusta, reportes,
  admin e identidades. Lo que depende de la 0.9.4 mira `hay094()`.
- `almacen.js` archivo en memoria + **cola de guardado** (agrupa, reintenta), deshacer
  por operación, importar/exportar, "sujeto" (tu archivo o el de un amigo en solo lectura).
  Para tocar varias entradas como **una sola operación** de Deshacer: `anadeLote(altas, cambios)`
  y `actualizaVarios(cambios)`.
- `acceso.js` pantallas de login/registro. `ficha.js`, `paleta.js` (buscador).
- `recos.js` recomendaciones: buzón, sondeo, envío y resolución.
- `despertar.js` (ceremonia al terminar un título con carta) y `cambios.js` (intercambios y «La busco»): ver «Recuerdos» en `docs/historia.md`.
- Lo del 29-11 (`progreso`, `deslizar`, `episodios`, `elegir`, `misiones`, `copia`, `cosmeticos`, `listas`,
  `resumen`, `importar-cuentas`, `estilos`, `afinidad`): ver «Publicado el 29-11» en `docs/historia.md`.
- `diario.js` (1.0, C): el diario con fechas del Perfil; lee `nube.diario()` y se vuelve a leer al vaciarse la cola de
  guardado («guardado» llega con `enVuelo` aún a true: no mirar `pendientes()` ahí).
- `reacciones.js` y `bloqueos.js` (1.0, F y H): reacciones con emoji y bloquear; ver «Empezar aquí».
- `notas.js` (1.0, A): notas por episodio en la ficha y el aviso de Hoy; la ficha la importa al abrirse (no al
  arrancar).
- `terminados.js` pendientes en emisión recién terminados; `tutorial.js` recorrido guiado;
  `parches.js` notas de cada parche (datos); `novedad.js`, lo mínimo para arrancar (lo rehace `version.py`).
- **De la 0.9.5-0.9.9**: `uso.js` (uso de AniList por persona), `invitar.js` (invitaciones), `zona.js`,
  `vistas/zona.js` y `css/zona.css` (zona +18, todo `zn-`), `edit.js` (edit de la Eclipse), `version.js` (recarga sola
  con versión nueva), `vistas/apoyar.js` (Apoyar; lee `kiroku_apoyo()`). **Worker**: `worker/index.js` con
  `wrangler.jsonc` en la raíz (`main` y `assets: ./web`): `/api/kofi` (webhook de Ko-fi) y `/api/tiktok` (enlaces
  cortos); lo demás, estático. Detalle de cada uno en la historia.
- `vistas/`: hoy, archivo, perfil (+ `escaparate` y `editar`, que monta `privacidad`, `ajustes-recos`,
  `panel-publico` y `panel-cosmeticos`), tier, temporada, gacha y operadores; fuera de la barra, `buzon` (`#/buzon`),
  `parches` (`#/novedades`), `listas`, `comparar` (solo al visitar) y `publico` (sin sesión).
- `supabase/esquema.sql` estado completo e idempotente; cambios nuevos además en
  `supabase/migraciones/AAAA-MM-DD-nombre.sql`. **El usuario ejecuta la migración en
  el SQL Editor ANTES de publicar** la web que la usa; luego comprobarla desde aquí
  (RPC/tabla/columna nueva con la clave publishable: `42501 permission denied` = existe,
  `PGRST202/PGRST205/42703` = no existe). **Comprobarla siempre antes de publicar, aunque Eric diga que está** (la
  de la semana no lo estaba). Si solo cambia el cuerpo de una función, desde fuera no se ve: acabar la migración con un
  `select … as listo` que tenga que dar `true`.

## Forma de trabajar en este repo

- Commits y publicar: con `herramientas/publica.sh` (arriba), solo cuando Eric lo pida. Hace el commit en `pruebas`
  y empuja ese commit a `main` (antes: rama temporal y `merge --ff-only`; el resultado es el mismo). Ojo: en
  producción `/index.html` redirige (307) a `/`; para comprobar el HTML, pedir `/` con `curl -sL`.
- Lo que no es un arreglo trivial se prueba antes en una rama `pruebas` en local y se le enseña
  a Eric (con capturas de PC y de móvil: sigue la sesión desde el teléfono); se publica cuando lo pide. Lo
  que sale el mismo día se añade al parche de ese día.
- **Novedades** (`web/js/parches.js`, vista `#/novedades`; el último es el de la 1.2): al publicar algo que se note, añadir
  arriba de `PARCHES` un parche con `id` nuevo (la fecha) o ampliar el del día. Un `id` nuevo
  saca el aviso "KIROKU se ha actualizado" y la marca NUEVO del menú ⋮ a quien ya había entrado.
- Sueltos sin versionar a propósito: `kiroku-icono.png` (copia del usuario; el bueno
  está en `docs/marca/`), `datos/archivo-estrella.json` (gitignored, copia de seguridad).


## Ramas e ideas sin publicar

- Rama `diseno-limpio`: la versión "lite" de la interfaz (`limpio.css`), guardada por si
  acaso. Eric se quedó con la original.
- `docs/ideas/` (local, sin versionar): `red-social.md`, `musica-y-personajes.md`
  (AnimeThemes para OP/ED: sin comprobar, no respondía el 22-11), `temporadas.md` (hecho),
  `aviso-terminados.md` (hecho salvo notificaciones push), `nota-parche-pendiente.md` (ya usada),
  `brillantes-y-cartas.md` (hecho lo de la segunda propuesta, salvo los temas) y `titulos-pasados.md`.

## Vídeos promocionales (`video/`, local y sin versionar)

- `video/` no está en git (las capturas pesan ~20 MB por proyecto): falta decidir qué
  versionar y qué ir a `.gitignore`. Tampoco `docs/ideas/` ni la línea de `.gitignore`
  que excluye `video/.chrome-perfil/`.
- Tres proyectos de HyperFrames: `a-la-147`, `b-kiroku-os`, `c-121-titulos`
  (guiones en `video/STORYLINES.md`, cada uno con su `SPEC.md` y `REVIEW.md`).
  Renders en `video/renders/`. Créditos de sonido CC BY en `video/CREDITOS.md`.
- Capturas reales: `node video/captura.mjs --prepara` (necesita el servidor
  `kiroku` en 8640) y luego los grupos; usa la página de pruebas con la semilla.
- Fuentes: `python3 video/comun/fuentes.py` baja solo los caracteres usados en
  las escenas; copiarlas a `assets/fonts/` de cada proyecto.
- Sin música: el catálogo de HyperFrames necesita el CLI `heygen`.
- En las escenas, nada de `tl.call` para cambiar texto: el render salta a cada fotograma
  y no lo ejecuta. Usar elementos apilados y `tl.set` de opacidad.

## Ideas aparcadas

- **Las siete del 9-12** (Eric las eligió de 16): jefe de la semana comunitario, reto de amigo, maratón compartido,
  eventos del Gacha, constelaciones, mascota operadora y radio KIROKU (bloqueada por AnimeThemes). Detalle y notas de
  diseño en `docs/ideas/ideas-9-12.md`. No empezarlas sin que lo pida.
- **Títulos pasados** (Eric, 30-11): elegir en Aspecto entre títulos que ya has llevado o rangos ya superados (por
  aclarar cuál). Ver `docs/ideas/titulos-pasados.md`. No empezarla sin que lo pida.
- **Gacha** (lo que queda tras las cartas): banner de operador (lo que otro puntuó con 9+ y tú
  no has visto), animación especial de SSR.
- **Red social** (seguir perfiles, feed de actividad, publicaciones estilo Twitter):
  propuesta completa en `docs/ideas/red-social.md` (local, sin versionar). Eric la hará si hay usuarios;
  no empezarla sin que lo pida.

## Pendientes menores

- Eric debería **rotar** la secret de Supabase y el secret de Discord (se pegaron en el chat).
- Usuario «Estrella»: se iba a borrar por no tener datos, pero el 29-11 tenía sesión y registros en local.
  Preguntar a Eric antes de tocarlo.
- Google: **activado el 20-12** (textos de `parches.js` `2026-12-10` y de la ayuda ya cambiados en `pruebas`). Sin probar
  entrar con Google ni enlazarlo con una cuenta de verdad.
- La 0.9.4 sin probar con cuentas reales: amigos, me gusta, reportes y moderación solo en la página de pruebas y Docker.
- **AniList con muchos usuarios (decidido el 2-12, sin hacer)**: hoy cada navegador llama a AniList desde su IP, y
  el límite (30/min cuando está degradado) es, hasta donde se sabe, **por IP** (la página de límites de AniList dio 403:
  sin comprobar). Pasarlo todo por un Worker juntaría a todos en las IPs de Cloudflare, con **un solo** límite: peor.
  La solución acordada, para cuando haya usuarios (o fallos al cargar Gacha/Temporada): **primero dominio propio**
  (la Cache API de Workers solo la garantizan en dominios propios, no en `workers.dev`) y luego un Worker como
  **caché compartida con salida**: rutas concretas (`/api/ficha/123`, `/api/temporada/…`, `/api/gacha/…`; nunca un
  proxy abierto), responde de caché; si falta, pide a AniList solo si `X-RateLimit-Remaining` deja margen; si no, o si
  falla, contesta «pregunta tú» y el navegador va directo como ahora (nunca peor que hoy). De paso devuelve el 429 con
  CORS. Solo Gacha, sets, temporada, sagas y fichas por id (las búsquedas casi no se repiten; importar, nada).
  Límites leídos el 2-12: Cache API local a cada centro de datos y sin garantía de duración; KV gratis 100 000
  lecturas y **1000 escrituras al día**; Workers gratis 100 000 peticiones/día y 10 ms de CPU, los estáticos gratis e
  ilimitados (salvo los que pasen por `run_worker_first`), 5 Cron; al pasarse, error 1027, sin cobro. Montarlo:
  `wrangler.jsonc` (`main`, `assets.directory ./web`, `run_worker_first: ["/api/*"]`) y deploy command
  `npx wrangler deploy`; las pruebas, con `wrangler dev`.
- Dominio propio: `kiroku.com` está cogido; libres `kirokuanime.com`, `getkiroku.com`,
  `kiroku.club`, `kiroku.fan`, `kiroku.watch` (RDAP, 21-11-2026). Recomendado comprar en
  Cloudflare y añadirlo como Custom domain del Worker + actualizar URL Configuration.
- Icono de la app de Discord: `docs/marca/kiroku-icono.png` (1024×1024), subirlo en
  General Information → App Icon si no lo ha hecho.
