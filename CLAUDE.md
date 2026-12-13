# Diario de visionado / KIROKU 記録

Lee esto antes de nada. **Estado al 13-12-2026: publicada la 0.9.9 «Retoques»** (lo que lleva, en «0.9.9 «Retoques» publicada», tras la zona +18), **y encima, el mismo día, la foto de perfil aparte** (dentro de la nota de la 0.9.9, por petición de Eric; ver «Lista del 13-12»).

## Lista de Eric del 13-12 (tras publicar la 0.9.9)

1. **Foto de perfil aparte de la minifoto** (Eric, con captura: «que no dependa de la minifoto, que vaya aparte
   porque se bugea bastante; que requiera la brillante»). **Publicado el 13-12** dentro de la nota de la 0.9.9
   (`2026-12-15`, sin id nuevo: Eric pidió meterlo ahí, así que no sale el aviso de novedades; `VERSION` sigue 0.9.9,
   huellas `6facb7269fbba77d`, commit `89379c0`, 75 de 75 comprobadas en la web publicada). Batería antes de publicar: 39 de 40 en verde y `vuelo` sola, en verde
   (con la máquina cargada va justa de tiempos); `pg.sh` con todo, los fallos de orden de siempre en `pg_096`,
   `pg_097` y `pg_099` (las tres solas, en verde). El fallo: la foto de
   personaje solo podía ser la minifoto; al cambiar o quitar la minifoto, el trigger `kiroku_avatar` dejaba la foto
   en blanco y la web seguía enseñando la vieja (`kiroku_emblema` solo devolvía el emblema). Migración
   `2026-12-16-foto-perfil.sql` (también al final de `esquema.sql`; **sin ejecutar**): columna `perfiles.foto`
   (solo la cambia `kiroku_foto(url, media, cuenta)`, con la brillante; con url null vuelve a la de Discord/Google),
   el trigger acepta `foto` (y la minifoto, para la web de antes), a quien llevaba la minifoto de foto se le copia, y
   `kiroku_emblema` devuelve también `avatar_url`. **Migración ejecutada por Eric el 13-12** y comprobada desde fuera
   (`perfiles.foto` y `kiroku_foto` → 42501; inventadas → 42703/PGRST202). Web: `panel-cosmeticos.js` (fila «Foto de perfil»: La de tu
   cuenta / personaje, `data-foto-cuenta` y `data-foto-pj`; `eligeFoto(…, deFoto)`), `ponFotoPerfil` y `hayFoto()`
   (nivel 5 de `COLS_PERFIL`) en `nube.js`, `PIDE.foto`. Sin la migración, la fila de antes, pero ya no se queda con
   la foto borrada. Imitación con `fake-sinfoto`. Pruebas: `pg_foto.sql` (pg.sh con `pg_recuerdos` y `pg_092`: 189 ✓)
   y `foto.mjs` (en `todo.sh`); `gacha092.mjs` cambiada.
2. **Pelis: fechas de España** (Eric: «las pelis salen antes en Japón; que en la web estén para España»). Sin
   empezar: AniList solo da la fecha de Japón (`startDate`, sin países). La fuente sería TMDB (`release_dates` por
   país); necesita clave de Eric y casar cada peli por título y año. Pendiente de que Eric diga dónde lo vio y si
   quiere TMDB.
4. **Apoyar automático** (Eric, 13-12, captura de Ko-fi con 1 € de Zehro: «no funciona bien»; luego «publica y
   automatiza y ponlo en el parche de la 0.9.9»). Lo recaudado se escribía a mano (`llevamos` de `config.js`).
   Ahora: Ko-fi manda un webhook a `/api/kofi` → **`worker/index.js`** (primer código del Worker; `wrangler.jsonc` en
   la raíz con `main` y `assets: ./web`: el deploy command de Cloudflare lo lee) → `kiroku_kofi(token, datos)` con la
   clave publishable → tabla `apoyo` (id de Ko-fi, cantidad, moneda, tipo, fecha; sin nombre ni correo). El token de
   Ko-fi no está en ningún sitio: `apoyo_ajustes` guarda su sha256 y Eric lo pone a mano (cabecera de la migración).
   La web lee `kiroku_apoyo()` (anon; total en euros de Donation y Subscription; el pago de prueba del panel, con id
   `00000000-1111-2222-3333-444444444444`, se ignora, **id sin confirmar**: la ayuda de Ko-fi no lo enseña sin
   sesión). Lo que pasa de la meta 1 va a la 2. Sin migración o sin red, `llevamos` (puesto a 1). La mascota de la
   barra se montaba en el texto: `.ap-barra` con `margin-top: 38px`. Migración `2026-12-17-apoyo.sql` (también al
   final de `esquema.sql`; mete el euro previo como `previo-2026-12-13`). Pruebas: `pg_apoyo.sql` (Docker, en verde)
   y `kofi.mjs` (el Worker en Node con Supabase de imitación, y la página Apoyar; en `todo.sh`); imitación
   `kiroku_apoyo` y `fake-sinapoyo`. Nota en la 0.9.9 («Para todos»). Probado con wrangler 4 (`--dry-run` y `dev`: la
   web y sus cabeceras igual, `/index.html` 307, `/api/kofi` 405/403/400). Migración ejecutada por Eric el 13-12
   (`kiroku_apoyo` da 1 €; tablas 42501). **Publicado** el 13-12 (commit `f16f8c8`, huellas `ed00d03581baa7a1`;
   en producción `/api/kofi` da 405 a GET y 403 con token malo). **Falta**: el token de Ko-fi (Eric no lo encontraba) y poner la URL del
   webhook en Ko-fi; hasta entonces, cada aviso da 403 y no suma.
   Eric puso el token el 13-12; la **Webhook URL no estaba guardada** en Ko-fi (la puso Claude con permiso de Eric,
   desde el panel del navegador con su sesión). Leído en `ko-fi.com/manage/webhooks`: formulario con `data` = JSON;
   `type` = Tip, Subscription, Commission o Shop Order según el texto, pero su ejemplo trae «Donation» (el Worker
   pasa «Tip» a «Donation»); la prueba trae `kofi_transaction_id` 0000…4444 y USD. Migración
   `2026-12-17b-apoyo-pruebas.sql` (ejecutada): la prueba se apunta como «Prueba» (no suma) y `kiroku_apoyo` da
   `pruebas` y `ultimo_aviso`. Registros del Worker encendidos en `wrangler.jsonc`. Commit `5268575`. **Comprobado
   el 13-12 a las 12:39**: «Send single tip test» → `pruebas: 1`, total sigue en 1 €. Funciona de punta a punta.
5. **Recarga sola con versión nueva** (Eric, 13-12: «que si hay una versión nueva al entrar se le recargue»). Al
   abrir ya llegaba la última (Cloudflare: `max-age=0, must-revalidate`; el SW no se mete con red); el hueco era la
   pestaña o la app instalada abierta días. `web/js/version.js`: al arrancar lee el `id` de `version.json`; al volver
   a la pestaña (como mucho cada 2 min) y cada 30 min a la vista, lo vuelve a mirar. Si cambió: recarga al volver si
   no hay `dialog[open]`, `.tuto`, `body.arrastrando`, foco en un campo ni nada sin guardar (`A.pendientes()`, espera
   a `A.guardado`); si no, en el próximo `hashchange`. Nunca con la pestaña a la vista y quieta. Una vez por versión y
   sesión (`sessionStorage["kiroku:version-recargada"]`) y aviso «se ha puesto al día» tras recargar (salvo el de
   novedades). En `_prueba`, apagado salvo `localStorage["kiroku:prueba-version"]`. `modulepreload` en `index.html`.
   Prueba `version.mjs` (en `todo.sh`). Nota en la 0.9.9. Publicado el 13-12 (huellas `8419361c97cba75f`, 76 archivos).
6. **Edit de la Eclipse** (Eric, 13-12: vitrina aparte de la Eclipse con un ▶ que, tras una animación del eclipse,
   reproduce un TikTok que asigna el admin). Decidido: **solo enlaces de TikTok**, sin archivos (Supabase gratis: 1 GB,
   5 GB de bajada al mes, 50 MB por archivo; y alojar clips de anime sería distribuirlos). Reproductor oficial
   `tiktok.com/player/v1/<id>` con `postMessage` (`play`, `unMute`; eventos `onPlayerReady`, `onPlayerError`); hará
   falta `frame-src https://www.tiktok.com` en la CSP; los enlaces cortos (`vm.tiktok.com`) los resolvería el Worker.
   **Maqueta** `web/_prueba/maqueta-eclipse.html` (local; capturas en `docs/ideas/maqueta-eclipse/`): la carta es el
   sol, la luna la tapa, corona y anillo de diamante, y la luna se abre en la pantalla 9:16 del vídeo (~3,8 s; tocar
   salta; sin animaciones, directo). **Sin comprobar que el vídeo se vea**: desde este PC (Chrome sin cabeza y el panel)
   TikTok contesta 429 a `player/api/v1/items` incluso desde example.com (error 2005 TOO_MANY_REQUESTS). Eric la abrió
   en su navegador y le pasa lo mismo. Medido: el 429 dice «request quota exceeded» (`bd-tt-error-code` 42901) con
   `retry-after` hasta las 00:00 UTC, también abriendo el reproductor como página principal (con cookies de TikTok) y
   con otro id de vídeo: es un **cupo diario por IP (o de toda la red de casa)**, no de la maqueta ni de las cookies de
   terceros. En el móvil de Eric con datos (Brave), abrir `player/v1/<id>` suelto da «Mira este vídeo en TikTok» (lo
   mismo que salía aquí con el cupo agotado: no aclara nada). Por eso la maqueta admite también **YouTube** (Shorts,
   youtu.be, watch: `youtube-nocookie.com/embed/<id>?enablejsapi=1`, `postMessage` en texto JSON: `listening`,
   `playVideo`, `unMute`): **probado**, en PC y móvil empieza solo al abrirse la pantalla (`playerState` 1); el sonido,
   sin comprobar (Chrome sin cabeza). Por probar: TikTok en el PC de Eric pasada la medianoche UTC.
   **Eric eligió «los dos» (TikTok y YouTube) y está hecho en `pruebas`, sin commit ni publicar** (13-12 por la tarde):
   migración `2026-12-18-edit-eclipse.sql` (también al final de `esquema.sql`; **sin ejecutar**): tabla `edits (usuario
   pk, red 'tt'|'yt', video = solo el id, puesto, por)` que leen todos los que tienen sesión; solo la cambia
   `kiroku_edit(usuario, red, video)` (admin; `red` null = quitar) y `kiroku_eclipses()` dice al admin quién tiene la
   Eclipse (aunque el archivo esté cerrado; a los demás, nada). Web: `js/edit.js` (enlaces, datos, animación en un
   `<dialog class="ecp">` y los dos reproductores), widget **`eclipse`** del escaparate (`vistas/escaparate.js`: sale el
   primero también en escaparates ya guardados, `puestos()`; si el dueño lo quita se guarda `escaparate.ne = 1` y la
   Eclipse vuelve al pedestal de la vitrina; con el widget puesto, la Eclipse no sale en la de cartas; en el editor
   solo lo ve quien tiene la Eclipse), Admin → Usuarios (`formEdit`/`conectaEdit`: campo a quien tiene la Eclipse,
   chip «蝕 Con Eclipse · N»; lo hecho se dice en el propio formulario porque los avisos tapaban los botones),
   `/api/tiktok?u=` en `worker/index.js` (sigue los cortos `vm|vt.tiktok.com` y `tiktok.com/t/` sin salir de
   tiktok.com; 403 si `sec-fetch-site` no es same-origin), CSP con `frame-src https://www.tiktok.com
   https://www.youtube-nocookie.com` (los dos `index.html`), CSS al final de `aparte.css` (`.wg-eclipse`, `.ecv-*`,
   `.ecp-*`, `.adm-u-e`), línea en la nota de la 0.9.9 (Gacha) y pregunta en la ayuda. Sin la migración, la vitrina
   sale sin botón y el admin sin campo. Imitación: `edits`, `kiroku_edit`, `kiroku_eclipses` y `fake-sinedit` en
   `fake-sb.js`; modo demo «El edit de la Eclipse (13-12)». `lib.mjs` admite `otras(r)` para contestar peticiones de
   fuera. Pruebas: `pg_edit.sql` (pg.sh, 47 ✓) y `edit.mjs` (86 ✓, en `todo.sh`; reproductores de imitación que
   contestan por `postMessage` como los de verdad, y el Worker). **Sin comprobar**: TikTok y YouTube de verdad dentro
   de KIROKU (en local la maqueta sí con YouTube), el sonido, que `tiktok.com/@/video/<id>` (enlace «Ver en TikTok»)
   abra el vídeo (da 200) y un enlace corto real (ninguno a mano; uno inventado da 404 bien).
   Comprobado con la red de verdad (Chrome sin cabeza, página de pruebas): **YouTube dentro de KIROKU funciona** (tras
   la animación, `playerState` 1 y el propio reproductor dice `muted: false, volume: 100`; oírlo, sin comprobar);
   TikTok seguía en el cupo (2005) y sale el aviso con el enlace. Batería relacionada en verde (perfil, escaparate,
   cosm, gacha092, zona, anchura, demo, ayuda, parche, foto, kofi, version, v096, v099). **Reposo** del perfil en el
   móvil (CPU ×4): la Eclipse en el pedestal de antes 6,4-6,5 %; en la vitrina aparte sin edit 7,6-7,7 %, con el botón
   8,9-9,0 % (sin Eclipse, 1,5 %: casi todo es la carta Eclipse, que ya estaba). Girar el botón a saltos no se notó
   (dentro del ruido): se dejó suave.
3. **Investigado el 13-12** (Eric pidió TMDB, la ley española y el plan B, y propuestas de mejora): todo en
   `docs/ideas/investigacion-13-12.md`. En corto: TMDB gratis si no es comercial (Ko-fi, zona gris: preguntarles),
   caché ≤ 6 meses, CORS abierto. El proyecto de ley de menores **decayó** con la disolución de las Cortes
   (RD 806/2026, leído en el BOE); hoy pesa el art. 186 del Código Penal (no exhibir pornografía a menores), y la
   zona +18 por invitación ya lo cubre. Plan B: Shikimori (CORS abierto, cubre casi todo) o MAL oficial; Kitsu
   prohíbe mostrar su contenido fuera; Jikan es scraping de MAL (prohibido). Diez mejoras propuestas, sin empezar.

## Lista de Eric del 12-12 (de sus notas de WhatsApp): A publicada como 0.9.8 y B como 0.9.9, el 13-12. Queda C

Publicada la 0.9.7 (abajo). Lo siguiente, en este orden salvo que Eric diga otra cosa. Cada punto, en `pruebas`, con su
prueba y capturas de PC y móvil, y se publica cuando Eric lo pida.

**A. Zona +18** (Eric: «quiero hacer ya la zona para adultos»; decisiones del 12-12). Antes de escribir código:
leer las condiciones de AniList (API y contenido adulto), Supabase (uso aceptable) y Cloudflare (Workers/estáticos) y
contárselo a Eric; y **enseñarle una maqueta del estilo** antes de montarlo (cargar `frontend-design`).
- **Funciones por usuario** (Eric preguntó si se puede: sí): una tabla `funciones (usuario, funcion, creado, por)` que
  solo cambia el admin con una función `security definer` (como `kiroku_modera`), y cada uno lee las suyas. El panel
  de admin (`vistas/admin.js`, pestaña Usuarios) lleva un botón «Habilitar zona +18» por persona. Lo impone la base
  de datos, no la web: sin la función, las tablas de la zona no dejan leer ni escribir.
- **Qué lleva**: su propio archivo, ficha, Viendo y **estadísticas propias**, todo aparte. **Sin** Gacha, ranking,
  logros ni XP, y **nunca** sale en Gente, la actividad, el enlace público, las estadísticas normales ni el directorio.
  Tablas aparte (`entradas_adulto` o similar), no una columna en `entradas`.
- **Quién lo ve**: gente que elige el dueño, una a una; **por defecto, solo él**. Con su regla de lectura en la base de
  datos (como `kiroku_puede_ver`, pero con la lista de elegidos).
- **Portadas difuminadas hasta pulsar**, con un ajuste para quitarlo (por persona).
- **Estilo más sensual** solo dentro de la zona (Eric: «el estilo de KIROKU debe cambiar a algo más sensual»): paleta,
  letra y fondo propios, sin las rayitas. Propuesta de Claude para la maqueta: burdeos/vino y rosa en vez de negro y
  naranja, serif con cursiva, brillos suaves.
- Títulos de AniList marcados como adultos (`isAdult`): mirar qué filtran hoy las consultas de `anilist.js`.
- Confirmación de mayoría de edad la primera vez que se entra (una vez por cuenta).
- **Por preguntar a Eric**: por dónde se entra (menú ⋮, una pestaña más solo para quien la tenga…); si lleva
  comentarios y notas, y si los elegidos los ven; si se puede exportar.
- **Decisiones de Eric (12-12, tras la maqueta)**: el estilo sí, pero **sin el nombre «Alcoba»**: el logo de KIROKU
  de siempre en rosa y con un corazón; se entra por el **menú ⋮**; lleva **notas y comentarios, y los elegidos los
  ven**; se puede **exportar**.
- **0.9.8 «Zona +18 (beta)» publicada el 13-12** (commit `9c4e5d7`, huellas `2ff5b859c4963c11`, 75 de 75 comprobadas;
  migración ejecutada por Eric, `listo = true`, y comprobada desde fuera: tablas y funciones → 42501). Parche
  `2026-12-14`: según Eric, «función exclusiva de algunos usuarios, los partners, que han ayudado a KIROKU; está en
  beta y los partners tienen prioridad». Lo hecho: migración `2026-12-14-zona-adulta.sql` (también al final
  de `esquema.sql`): `funciones` + `kiroku_funcion` (solo admin), `kiroku_zona_lee(dueno)` (solo responde por quien
  llama), `adulto_entradas` (tope 2000), `adulto_permisos` (tope 50; el invitado puede irse), `adulto_ajustes` (edad y
  velo). Sin la función no se lee ni se escribe nada; quitarla deja los datos sin acceso. Prueba `pg_zona.sql` (51 en
  cada base). Web: `js/zona.js` (datos; nada se guarda en el navegador), `js/vistas/zona.js` (`#/zona`,
  `#/zona/@alias`; su propio `<dialog class="zn-ficha">`), `css/zona.css` (todo `zn-`; con `<html data-zona>` se
  esconden cabecera, pestañas, pie y rayitas; Cormorant se carga solo aquí), `buscarZona` en `anilist.js` (sin
  `isAdult: false` y sin caché), botón en Admin → Usuarios, punto «Zona +18» del ⋮ (`zona.tengo()`), sin atajos de
  teclado dentro y el título de la pestaña sin «Zona». Imitación en `fake-sb.js` (`fake-sinzona` = sin migración) y
  modo demo «Zona +18 (0.9.8)». Prueba `zona.mjs` (104, en `todo.sh`). Capturas en `docs/ideas/zona-098/`.
  **Ojo (12-13, sin investigar)**: `pg.sh` con todas las pruebas juntas (092, 094, 095, 096, 097, fotos, recuerdos)
  da fallos en `pg_096` (el ranking de la semana) **también en el commit publicado, sin la zona**; `pg_096` sola
  pasa. Parece que depende del orden (o de la fecha: se lanzó un domingo pasada la medianoche).
  Sin pregunta en la ayuda (no se pidió). Nadie la tiene aún: Eric se la da en Admin → Usuarios.
- **Condiciones (leídas el 12-12)**:
  - **AniList** (`docs.anilist.co/guide/terms-of-use`, leída en el navegador; con `fetch` da 403): no dice nada del
    contenido adulto. **Pero prohíbe usar la API en servicios que compitan con AniList, «incluidas las listas o
    seguimientos de anime y manga»**, y usarla de copia o almacén de datos. Eso toca a **toda** KIROKU. Eric les
    preguntó el 12-12; contestaron que cumpliría si hiciera falta cuenta de AniList y la lista viviera allí (leerla y
    cambiarla por la API, como las extensiones). Medido: 35 ficheros de la web (~9900 de 13500 líneas) y 28
    funciones o reglas de la base de datos dependen del archivo propio. **Decisión de Eric (12-12): por ahora se deja;
    si KIROKU crece, se replantea.** Riesgo: pueden cortar a todos por el `Origin`. Plan B sin mirar (Kitsu, MAL/Jikan).
    Gratis si se ingresa menos de 150 $/mes (Ko-fi cabe). Límite: 90/min, ahora degradado a 30/min y sin subidas.
  - **Supabase** (`/aup` y `/terms`): no prohíbe contenido adulto legal; solo CSAM, piratería y deepfakes. Sus términos
    dicen que el servicio es para uso profesional, no de consumidor (vale para todo KIROKU).
  - **Cloudflare** (`/terms` y Service-Specific Terms de Developer Platform): no prohíbe contenido adulto legal; prohíbe
    alojar o **enlazar** contenido ilegal. La web solo enlaza portadas de AniList. Página de abuso sin leer.
  - Sin mirar: la ley española de menores en entornos digitales (si exige verificar la edad de verdad).
  - Hoy todo lo de AniList filtra `isAdult: false` (buscar, temporada, explorar, Gacha) y la importación se salta los
    adultos (`importar-cuentas.js`). La zona necesitará su propio buscador con `isAdult: true`.
  - **Maqueta** «Alcoba» (艶): `web/_prueba/maqueta-alcoba.html` (local); capturas en `docs/ideas/maqueta-alcoba/`.
    Vino `#1a0710`, rosa `#ff8fb1`, oro rosa `#d9a27e`; Cormorant Garamond en cursiva (Google Fonts: cabe en la CSP) +
    Zen Kaku; kanji en Shippori Mincho; portadas con **arco** arriba y velo (desenfoque) que se quita al pulsar.

**0.9.9 «Retoques» publicada el 13-12** (Eric: «cuando acabe todo, actualiza el CLAUDE.md y publica»; commit `83548e4` (75 de 75 huellas comprobadas en la web publicada),
parche `2026-12-15`, `VERSION` 0.9.9, huellas `8a2ada454cc475f2`, 75 archivos; `main` y `pruebas` en el mismo commit): toda la
lista B, más dos cosas que pidió Eric el 13-12: **marcos nuevos** (Sombra, el oscuro mínimo;
Tinta, Carmesí y Jade: `MARCOS` en `cosmeticos.js` y `.marco-*` en `kiroku.css`; la base de datos acepta cualquier
nombre de 2-16 letras, sin migración) y **Gente más rápida**. Migración `2026-12-15-ranking-mes.sql` **ejecutada por Eric el 13-12** y comprobada desde fuera
(`ranking_aviso` → 42501, una inventada → PGRST205; va en una transacción, así que también los cuerpos nuevos de
`kiroku_cuenta_semana` y `kiroku_semana`). Lo hecho, por punto:
- B1 `hecho` = tienes todas las cartas del set ahora (`vistas/gacha.js`; título «Premio ya cobrado» si no). B17
  `purgaBusca()` en `cambios.js` (al leer intercambios y cuando cambian tus cartas).
- B2 «Rayitas de pantalla» en el ⋮ (`rayas()`/`ponRayas()` en `ui.js`, `<html data-rayas="no">`, CSS al final de
  `kiroku.css` y `aparte.css`: fondo, rejilla, banner y consola de la ficha, pantallas del resumen). B3 fuera el aviso.
- B4/B7/B8 `vistas/temporada.js`: la pestaña se llama **Explorar** (`探`, ruta `#/temporada`), se abre siempre en
  Explorar; «Esta temporada» (`.ex-esta`) es un filtro que dura hasta recargar; «Ya terminados» y «Continúa» arriba.
  «Cargar más» añade sin repintar (`anadeCartas`). **Medido** (`medir-explorar.mjs`, móvil CPU ×4): cada «Cargar más»
  de 78-420 ms a 30-150; al bajar, ningún fotograma > 50 ms antes ni después (portadas de 1 px; en móvil real, sin medir).
  `content-visibility` se probó y lo empeoraba (media de 17 a 25 ms): **quitado**.
- B5/B6 `ficha.js` `formSaga`: «Nota y comentario por temporada» como botón destacado; al abrirlo (`unaAUna`) se
  esconde la barra de la saga y cada temporada lleva mini portada, barra (`input range`) y cifra; la que no tenga nota
  entra sin nota.
- B9 `.ops-indice` en Gente (≤ 1320 px). B10/B11 `panel-cosmeticos.js`: filas Nombre (`.cs-nombre`, `ponOperador`) y
  Foto de perfil (`data-foto-de`); `#op-nombre` ya no es `contenteditable`.
- B12 Eclipse en el móvil revisada a 390 y 360 (fotogramas): cabe; los avisos la tapaban → `body:has(.eclipse-capa)
  .avisos { visibility: hidden }`. B13 `META_DONAR_2` (25, Play Store) en los dos `config.js`, `.ap-meta-2` y pregunta
  en la ayuda.
- B14 `kiroku_cuenta_semana` 7 → 30 días y `kiroku_semana` no enseña cuentas de < 30 días (ni a sí mismas); tabla
  `ranking_aviso (usuario, leido, opinion ≤ 1000)`: cada uno inserta la suya una vez, la lee él y el admin. Web:
  `social.avisoRanking()` tras las normas (una vez por cuenta; `kiroku:ranking-aviso:<id>`), nota «entra el …» en el
  ranking, pestaña Admin → Opiniones. `lib.mjs` lo da por leído (como las normas). `pg_099.sql` (+ `pg_096` con C a 40
  días). Imitación con `fake-sin099`.
- B15 (Eric, 13-12: «que cuente como el Archivo»): Coleccionista, Archivista y Alejandría miden `s.titulos` (saga = 1,
  pendientes incluidos, como «Todos» del Archivo) y no `s.total` (cada entrada). Su enlace público el 13-12: 279 títulos,
  407 terminados, 53 pendientes, 7 viendo; antes el logro daba ~465. Los logros ya conseguidos no se pierden (tabla `logros`).
- B16 `hoy.js`: `.cal-fin` («¡Solo una semana más!» en el penúltimo, «Último episodio») y `acaba(e)` en Viendo.
- B18 `anchura.mjs` (todas las vistas a 390 y 360, **sin** la red de seguridad): el Álbum medía 1030 px (`.album` y
  `.gacha` sin `minmax(0, 1fr)`) y Comparar 369 a 360 px (cabecera); arreglados, y red `@media (max-width: 720px)
  { .vista { overflow-x: clip } }`.
- Gente: `directorio()` en una sola tanda y páginas de tres en tres (`todasYa` en `nube.js`); con lo ya leído pinta al
  momento y refresca por detrás; precarga al pasar por la pestaña. **Medido** (`medir-gente.mjs`, 10 personas, 4400
  registros, 190 ms por petición, CPU ×4): primera visita 3,2 → 2,1 s; volver, ~90 ms (antes, pasado un minuto, 3 s).
- Pruebas nuevas: `v099.mjs` (60), `anchura.mjs`, `pg_099.sql`; cambiadas `explorar`, `cosm`, `gacha092`, `varios`,
  `invitar` (las cuentas del ranking, de hace más de un mes) y `v095` (lo ya conseguido sale de «La busco»). Batería
  antes de publicar: las **39** de `todo.sh` en verde (1674 ✓); tras el cambio del logro se repitieron `cuentas`,
  `operadores`, `comparar`, `resumen` y `hoy`. `pg.sh` con todo: 687 ✓ y los fallos de siempre de `pg_096`/`pg_097` al ir
  juntas con las demás (ver «Ojo» arriba); solas, en verde. Probado solo en el Chrome de las pruebas, no en Safari ni en
  un móvil de verdad.
  Capturas en `docs/ideas/capturas-099/`. Modo demo: grupo «Lo del 12-12 (0.9.9)».

**B. Arreglos y cambios pedidos** (de las capturas):
1. **Set completo y cartas cambiadas**: si cambias una carta de un set ya completo, el set no debe salir completo.
   Hoy `hecho = premios.includes(s.id)` en `vistas/gacha.js` (~528): que «completo» se mire con las cartas que tienes
   (el premio ya cobrado no se devuelve ni se cobra dos veces).
2. **Ajuste para quitar las rayitas** (líneas de barrido) de toda la web: a la madre de Eric le molestan, y seguramente
   a la gente mayor. En el menú ⋮, como «Animaciones» (`ui.js`, `<html data-…>`). Rayas en `kiroku.css`: fondo (~116),
   banner de la ficha (`.fi-banner::after`), consola de la ficha (~1716) y otras `repeating-linear-gradient`.
3. **Quitar el aviso de la hora** («La hora de tu dispositivo va N min adelantada…»; `alDesfase` en `app.js`). La
   corrección del reloj (`conReintento`/`alDesfase` en `nube.js`) se queda; solo el aviso.
4. **Explorar engloba a Temporada** (decidido el 12-12): la pestaña se abre en Explorar y «Esta temporada» pasa a ser
   un filtro rápido de Explorar, **pero muy visible, un botón importante** (Eric), con En emisión y Continúa encima.
5. **Destacar** en el formulario de saga la línea «Nota y comentario por temporada (si no, vale la de la saga)».
6. **Saga, puntuar una a una**: al elegirlo, quitar la barra de nota de la saga y poner en cada temporada una mini
   portada y su propia barra de nota.
7. **Explorar, «Cargar más»**: carga todo otra vez en vez de solo lo nuevo (Eric cree que **solo en Safari**). Que
   añada lo nuevo sin repintar lo de antes.
8. **Explorar va lento** cuando bajas mucho: medir (`medir.mjs` o uno propio) y aligerar (`content-visibility`, tandas
   como el Archivo, imágenes `loading=lazy`).
9. **Gente en el móvil**: un índice arriba para ir directo a Ranking, Invitar y Actividad sin bajar hasta abajo.
10. **Separar minifoto y foto** en Editar perfil → Aspecto (hoy «Minifoto: Ninguna / Cambiar / Como foto» juntos).
11. **Cambiar el nombre de perfil** (Eric, 12-12): que **no** se pueda pulsando el nombre en Perfil (quitar el
    `contenteditable` de `#op-nombre` en `vistas/perfil.js`) y que haya un **botón o campo en Editar perfil** para
    cambiarlo (el nombre que se ve, no el @alias).
12. **Revisar la animación de Eclipse en el móvil.**
13. **Apoyar / Ko-fi**: un segundo hito, pequeño, de **25** para publicar la app en **Play Store**; y una pregunta en la
    ayuda: por qué no está en Play Store.
14. **Aviso de honestidad del ranking** (Eric, 11-12 y 12-12): al entrar, un aviso que hay que aceptar con «Lo he
    leído»: apunta con sinceridad lo que has visto y pon **Atemporal** lo antiguo para que no cuente; no se participa en
    el ranking hasta pasado **un mes** desde que creas la cuenta (hoy 7 días: cambiarlo en `kiroku_cuenta_semana`,
    migración nueva, y en los textos). **También para las cuentas que ya existen.** Con un cuadro **opcional** para
    dar tu opinión sobre el ranking de operadores (guardarla donde la lea el admin: tabla nueva, solo escribir).
15. **Logro Alejandría** («500 títulos en el archivo»): a Eric le marca 465/500 y no le cuadra. Mide `s.total`
    (`stats.js` ~216): comprobar qué cuenta frente a lo que enseña el Archivo (pendientes, sagas como uno…).
16. **Calendario de Hoy**: si al título le queda un episodio, avisarlo («¡Solo una semana más!»); y en Viendo, la fecha
    en que acaba, discreta.
17. **«La busco»**: cuando consigues una carta que buscabas, que se quite de la lista. Hoy solo se oculta al pintar
    (`cambios.js` ~172) y sigue ocupando sitio de los 12.
18. **Móvil: páginas más anchas que la pantalla** (Eric, 12-12, captura del Álbum en su móvil): en algunas vistas se
    puede alejar el zoom (y se ve mal, todo pequeño) o desplazar de lado. Pasa porque algo es más ancho que la pantalla
    (en el Álbum, seguramente el panel «La busco» con «Quién las tiene» y sus enlaces largos sin cortar). Hacer una
    prueba que recorra **todas** las vistas y pestañas a 390 y 360 px (también Álbum con «La busco» lleno, Editar
    perfil, buzón, admin, ficha) y falle si `scrollWidth` > ancho o si algún elemento se sale; arreglar cada uno
    (`min-width: 0`, `overflow-wrap: anywhere` en enlaces/alias largos) y, de red de seguridad, `overflow-x: clip` en
    el contenedor de la vista.

**C. Para pensar, sin hacer**:
- **Quitar los rankings** (el orden de Gente y el de la semana): «de momento nada, déjalo como idea» (Eric, 12-12).
- **CI con GitHub Actions** (lanzar `todo.sh` y `pg.sh` en cada push) y **plantear el Worker** de la caché de AniList
  (ver «Pendientes menores»): estudiar si renta y contárselo.
- **Eric**: preguntar a los usuarios si la web va distinto en Safari, Chrome y Brave.
- (Hecho: era el punto 18.)


- **0.9.6 «Sin huecos» publicada el 10-12**, commit `d5e74e8`, huellas `31ff41b0532d3f18` (72 de 72 comprobadas; ver su sección abajo). Migración `2026-12-12-invitaciones-y-semana.sql`
  ejecutada por Eric y comprobada desde fuera el 10-12 (`invitaciones`, `semana`, `semana_marcas`, `gacha.invitaciones`,
  `kiroku_invitaciones`, `kiroku_invitado_por`, `kiroku_semana` → 42501; va en una transacción, así que también los
  cuerpos nuevos de `kiroku_guarda` y `kiroku_techo_tickets`). `DONAR` = `https://ko-fi.com/ratixx` (Ko-fi de Eric, 10-12).
- **0.9.7 «Pulido» publicada el 10-12** (Eric: «acaba lo que tengas que acabar y publica directamente»): commit «La 0.9.7:
  …», `VERSION` 0.9.7, parche `2026-12-13`, huellas `4929f09e1093af25` (72 archivos). Migración
  `2026-12-13-semana-atemporal.sql` ejecutada por Eric (`listo = true`) y comprobada desde fuera (`semana_marcas.lunes`,
  `sumado`, `sumo_term` → 42501; una inventada → 42703). Qué lleva, abajo. **Sin la fase A** (variables y botones
  comunes en todo el CSS): no se nota y toca todo el CSS; queda para la 0.9.8 si Eric la quiere.
- **Regla del ranking (Eric, 10-12)**: lo que se guarda como Visto o Revisto **sin año** («∞ Atemporal») no cuenta, y
  quita lo que ese título sumó esa semana (la web guarda primero con el año de hoy y luego se cambia a Atemporal; por
  eso `semana_marcas` guarda `lunes`, `sumado` y `sumo_term`). Lo que está en Viendo sin año **sí** cuenta (sus +1 son
  de ahora: Viendo no pone año). Volver a ponerle año no lo cuenta otra vez. En `esquema.sql`, la migración y
  `fake-sb.js`; pruebas `pg_097.sql` (y `pg_096.sql` con año en lo Visto) y el final de `invitar.mjs`. `pg.sh`: 581 ✓.
- **Lo que lleva la 0.9.7** (hecho el 10-12):
  - **Muestra de Hoy** (fases B y C): títulos de panel en serif y minúscula con el contador al lado y el kanji de
    marca de agua (`.hoy .p-tit`), escuadras solo en Viendo, botones y chips de Hoy sin mayúsculas espaciadas,
    resumen del año en una franja fina y **sin el brillo en bucle** (era casi todo el reposo de Hoy: 3,4 → 0,2 %),
    en el móvil Viendo enseña 4 + «Ver los N» (`visibles()`), fundido al entrar en Hoy, pulsar con muelle,
    la barra y la cifra del +1 se mueven (`animaProgreso`) y la portada **vuela a la ficha y vuelve** con View
    Transitions (`abreVolando`; envuelve `close()` y Esc solo en esa apertura; `.ficha.vuela`). Variables nuevas
    `--d-*` y `--c-*` en `:root`. Punto 8 (+1 / AL DÍA): **Eric decidió el 10-12 dejarlo como está**. UXKIN (el servidor del plugin UI Design Review) es de pago y Eric no lo tiene: usar `ui-review` sin él. Capturas de antes y
    después en `docs/ideas/capturas-097/`. Prueba del vuelo: `vuelo.mjs`.
  - **Álbum del Gacha** (pedido por Eric el 10-12): orden «Nombre» y buscador por nombre (título de la carta, romaji,
    inglés, nativo y tu título del archivo; sin tildes; todas las palabras). Atributo `data-filtra-carta`
    (**`data-busca-carta` ya era el botón de «La busco»**). Prueba `album.mjs` (en `todo.sh`).
  - **Gente** (Eric, 10-12: «lo primero y más importante debe ser la gente»; el sitio, a criterio de Claude): la
    semana e invitar salen de arriba y van a la columna de al lado (`.ops-lado`: semana, invitar y actividad); en PC
    ancho la semana va con chips (una categoría cada vez); en el móvil, debajo de la gente.
  - **0.9.7, fase B en toda la web** (Eric dijo «sigue» el 10-12): `.p-tit` general como el de Hoy (serif, contador al
    lado, kanji de marca de agua si el título va directo en un `.panel`, botón detrás a la derecha); `.btn` y `.chip`
    sin mayúsculas espaciadas (y los botones propios del bloque final de `kiroku.css`); pestañas sin katakana; logo sin
    subtítulo (en los dos `index.html`); teletipo a 120 s y más tenue; perfil sin código de barras ni «✎ Editar» en el
    escaparate (lo hace «Editar perfil»; `cosm.mjs` entra por la dirección); escuadras solo en el panel principal de
    cada vista; fuera los subtítulos de Gente y Novedades.
  - **0.9.7, fase C en toda la web**: el vuelo de la portada está en `ficha.js` (`abre`, `cierraBonito`: ✕, fuera y Esc;
    vale desde cualquier carta de `#vista`; nombre `kiroku-portada`); entre pestañas, `cambiaVista` en `app.js` con
    View Transitions solo de `#vista` (`html.vt-vista`); `.btn` y `.chip` se hunden al pulsar. **Ojo al medir**: con la
    transición, la vista nueva se pinta un fotograma después, así que «ir a X (ms)» de `medir.mjs` ya no se compara
    con lo de antes.
  - **0.9.7, fase D** (Eric: «Fase D y apaga», 10-12 por la noche; Claude la hizo solo y apagó el PC al acabar):
    en el móvil táctil, lo que se toca mide al menos 40 px (`.btn`, `.chip` y los que fijaban su alto aparte; el «me
    gusta» de la actividad, con área invisible mayor); botones y chips del móvil a 13 / 12,5 px (en minúscula, 11,5 se
    quedaba pequeño); avatares pequeños redondos con la inicial (actividad, otros operadores, privacidad, recos, buzón;
    los hexágonos grandes se quedan); foco naranja en los campos que lo quitaban; bordes que se funden en las listas que
    se deslizan de lado (`animation-timeline: scroll()`, solo donde hay soporte); avisos sin `dura` duran según lo
    largo del texto (`duraAviso` en `ui.js`, de 4,6 a 12 s). **Medido y sin tocar**: la barra de abajo no tapa nada
    en ninguna vista; las portadas no mueven la página (layout shift ≤ 0,034, y es del texto al cargar las fuentes);
    sin fundido al cargar las portadas (necesitaba JS en cada imagen, y si fallaba se quedaban invisibles); los vacíos
    ya usan casi todos `.vacio`. Prueba nueva `vuelo.mjs` (en `todo.sh`). Capturas de antes y después de cada vista en
    `docs/ideas/capturas-097/` (14 MB, sin versionar).
  - Batería antes de publicar: las **36** de `todo.sh` en verde; tras la regla del ranking se repitieron `invitar`,
    `parche`, `ayuda`, `operadores` y `demo`. Probado solo en el Chrome de las pruebas: el vuelo y las transiciones en
    Safari y Firefox, sin probar (sin soporte, todo va como antes).
- **Antes, v0.9.6** (`d5e74e8`); y antes, **v0.9.5**, último commit `d2101d9` (saga mixta → Pendiente), huellas `315c019fe2761d94` (70 de 70
  comprobadas). `main` y `pruebas` están en el mismo commit; en el árbol solo queda sin commitear, a propósito, la
  línea de `.gitignore` (ver abajo) y este `CLAUDE.md` si no se ha commiteado después.
- Commits del 9-12: `7a24795` (0.9.1–0.9.4 juntas), `b23e73e` (arreglo de Explorar), `2635aa4` (0.9.5) y `d2101d9`.
  Notas en `parches.js`: `2026-12-03`, `2026-12-08`, `2026-12-08b`, `2026-12-10` y `2026-12-11` (el último, v0.9.5).
- **Ideas apuntadas por Eric el 9-12** (jefe de la semana, reto de amigo, maratón compartido, eventos del Gacha,
  constelaciones, mascota operadora y radio): en `docs/ideas/ideas-9-12.md`, con notas de diseño sin decidir. **No
  empezar ninguna sin que Eric lo pida** (la recomendación de Claude fue el jefe de la semana).
- Antes, la 0.9.1–0.9.4 (`7a24795`): huellas `96784f5b2440d8eb`, 69 archivos. Detalle en «Publicado el 9-12», abajo.
- Migraciones ejecutadas (falta la de la 0.9.6, arriba): `2026-12-06-cuentas`, `2026-12-08-perfil-gacha`, `2026-12-09-fotos`, `2026-12-10-amigos`
  (comprobada desde fuera el 9-12: tablas, vista, columnas y funciones dan 42501), `2026-12-10-comentarios-cerrados`
  y `2026-12-11-admin-y-cambios` (las dos, abajo). **Pendiente: `2026-12-12-invitaciones-y-semana.sql` (0.9.6).**
- `2026-12-10-comentarios-cerrados.sql`: **ejecutada por Eric el 9-12** (desde fuera no se puede comprobar: sin sesión
  todo da 42501 igual). Falta confirmar que dio `listo = true` y que guardar un comentario en la web publicada funciona.
- **Google sin activar** (el 9-12 solo Discord y Email): la pestaña Cuenta dice «Aún no disponible» y la nota del
  parche y la ayuda lo dicen así. Para activarlo: Google en Supabase (`docs/puesta-en-marcha.md`, paso 3) y «Allow
  manual linking» en Authentication (sitio exacto sin comprobar). Luego cambiar esos dos textos.
- Sin versionar a propósito: `docs/ideas/`, `video/`, `kiroku-icono.png` y la línea de `.gitignore` de `video/.chrome-perfil/`.
- Decisiones de la 0.9.4 tomadas por Claude (para que Eric las vea): en `docs/ideas/parche-0.9.4.md`.
- **Si algo falla en la web publicada**: lo más probable es la segunda migración (guardar pasa por `kiroku_guarda`;
  sin ella, por el upsert). El error saldría en la cola de guardado («No se pudo guardar»).
- **0.9.5 «Intercambios a la vista» publicada el 9-12** (commit «La 0.9.5: avisos de intercambio…», `VERSION` 0.9.5,
  parche `2026-12-11`, huellas `999a33c2016a0c48`, 70 archivos). Migración `2026-12-11-admin-y-cambios.sql` ejecutada
  por Eric y comprobada desde fuera antes de publicar (`avisos_cambio`, `uso`, `kiroku_cupo_cambios`,
  `kiroku_admin_datos`, `kiroku_uso` → 42501; va en una transacción, así que los cuerpos nuevos de `kiroku_propone`,
  `kiroku_intercambia` y `kiroku_retira` también). Detalle en «0.9.5», abajo. Sin probar con cuentas reales.
- Antes, el mismo 9-12 (`b23e73e`): el arreglo de **Explorar** solo (roto desde que AniList dejó de ignorar los
  filtros a null), con su línea en el parche `2026-12-10`. Huellas `9c935834fc2ce10c`, 69 de 69.
- Después (`d2101d9`): una saga con temporadas terminadas y otras pendientes cuenta como **Pendiente**, no Viendo
  (decisión de Eric; ver «0.9.5»). Sin probar con datos reales de Eric, solo en `cuentas.mjs`.
- Última batería (9-12, con la 0.9.5): las **33** de `todo.sh` en verde y `pg.sh` 497 ✓; tras el cambio de sagas se
  repitieron `cuentas`, `hoy`, `sagas`, `perfil`, `operadores`, `comparar`, `varios`, `parche`, `ayuda` y `offline`.
- Pendientes de Eric: confirmar `listo = true` de las dos últimas migraciones
  (`comentarios-cerrados` y `admin-y-cambios`), desactivar el proveedor Email, activar Google, rotar los secrets y
  borrar `supabase/migraciones/.~lock.2026-12-10-comentarios-cerrados.sql#` (lo dejó LibreOffice). Ideas, abajo y en
  `docs/ideas/ideas-9-12.md`.
- Para enseñarle cosas a Eric: **modo demo** de la página de pruebas (botón DEMO, ver abajo).

**Migraciones anteriores**: todas ejecutadas. `2026-12-04-recuerdos.sql`, comprobada con la clave publishable (columnas y tabla
nuevas, sin `gacha.semanal`, todo cerrado sin sesión). `2026-12-05-pulir.sql` la confirmó Eric (`listo = true`): solo
cambia el cuerpo de `kiroku_pule` y desde fuera no se puede comprobar.

**Sin probar**: deslizar, sin conexión y compartir en un **iPhone**; un XML de MAL de verdad; Recuerdo, despertar,
regalos e intercambio con cuentas reales.
**Pendiente de Eric**: desactivar el proveedor **Email** en Supabase → Authentication → Providers (el
29-11 seguía activo: deja crear cuentas por correo llamando a la API).
**Sin hacer, a propósito**: personajes y openings (`docs/ideas/musica-y-personajes.md`; Eric los dejó fuera
del plan del 29-11), notificaciones push, Ojo clínico falseable y
tickets según lo que cada uno registra (abierto en la auditoría).
**Idea por decidir: contenido adulto** (se lo piden a Eric; comentada el 29-11, sin empezar). Lo que se le
recomendó: no desbloquearlo con brillantes sino con un ajuste apagado y confirmación de edad; tabla aparte
de `entradas` (para que no se cuele en directorio, enlace público, estadísticas ni Gacha); visible solo
para quien elijas y que además lo haya activado; portadas difuminadas; fuera las etiquetas de menores;
mirar antes las condiciones de AniList, Supabase y Cloudflare. No empezarla sin que lo pida.

**Antes de publicar**: `python3 herramientas/fuentes.py`, `python3 herramientas/version.py` (siempre lo
último: huellas para la copia sin conexión) y `bash herramientas/pruebas/todo.sh` (32 pruebas; `arranque` y `medir` van aparte, unos 20 minutos: no cabe en una llamada de 10; lanzarla
por tandas, `todo.sh nombre…`, o de fondo).

**Recordar en cada pieza**: módulo que haga falta al arrancar → `modulepreload` en `index.html`; HTML →
copiarlo a `_prueba`; kanji nuevo → `fuentes.py`; servicio nuevo → CSP; campo nuevo en `media` →
`CAMPOS` de `sanea.js`; datos de otro → limpiarlos; tabla o función nueva → su `grant`; columna nueva →
que la web vaya con y sin ella (`COLS_PERFIL` en `nube.js`); `deshaz(op)`; clase CSS nueva → que no
exista ya (chocaron `wg-logros`, `rz`).

## 0.9.6 «Sin huecos» (hecha el 9-12, publicada el 10-12)

Lo pidió Eric el 9-12 con capturas de WhatsApp (13 puntos). Hecho, sin migración (parche `2026-12-12`, `VERSION` 0.9.6):
- **Admin solo al admin**: `.menu button { display: flex }` le ganaba a `[hidden]` (solo `.menu a[hidden]` tenía regla):
  «Admin» salía a todos. Y `leeAdmin` (`social.js`) no repintaba el menú si no había reportes: ahora sí.
- **Foto de personaje cortada** (el «miniperfil»): las de AniList son verticales; `:where(img[src*="anilistcdn/character/"])`
  con `object-position: 50% 12%` en `kiroku.css` (sin especificidad: mandan las reglas que ya lo ajustaban).
- **Admin → Uso**: el «Invalid Date» era que `generate_series` da timestamptz y en JSON el día llega como
  `2026-12-09T00:00:00+00:00` (`diaDe` se queda con los 10 primeros; la imitación ya lo devuelve igual). Más desglose
  con los mismos datos: resumen del periodo, escala, hoy y findes, última vez que entraron, versiones, quién pide más
  (con fallos y caché) y la tabla día a día. **Trampa**: las clases `.hoy` y `.vacio` ya existían (rejilla de Hoy y
  vacío de 80 px): en el admin son `adm-hoy`, `adm-finde`, `adm-sin`.
- **Viendo ahora** (`escaparate.js`): los 6 últimos y «Ver N más» (`.wg-oculta`/`.wg-todo`); `escaparate.vf` = anime
  (con pelis) / manga, en Editar (lo de serie, «todo», no se guarda).
- **Escaparate sin huecos** (`sinHuecos` en `escaparate.js`, CSS `.wgs-rejilla`): rejilla de columnas de ≥ 360 px y
  filas de 2 px; mide el alto natural de cada widget (`.midiendo`), los coloca en el orden del dueño en la columna más
  alta libre (favoritos coge 2: `ANCHO_WG` / (colW·1,25)), y alarga cada uno hacia arriba y hacia abajo hasta lo que
  tenga al lado o el borde, con el contenido centrado. Recoloca con `ResizeObserver` (hijos de cada widget) y
  `MutationObserver` (widgets que se quitan). En una columna (< ~734 px), como antes.
- **Intercambio del buzón**: cada lado con la carta del Gacha (`carta()` de `vistas/gacha.js`, `numero` null = «????»)
  y debajo «Tienes ×N · te quedan N-1» / «Tu única copia» / «★ Nueva para tu álbum (· la buscabas)» / «Ya la tienes
  ×N». Fuera `.cm-lado` y `.cm-cartas`.
- **Apoyar** (`vistas/apoyar.js`, `#/apoyar`): mascota en SVG, mensaje, objetivo con barra y botón a `DONAR`.
  `META_DONAR` en `config.js` (y en `_prueba/config.js`): **`llevamos` se cambia a mano**. El ⋮ y el pie llevan ahí.
- Prueba `v096.mjs` (en `todo.sh`; escaparate a 390, 1000, 1300 y 1900, y mira huecos encima y debajo). Modo demo:
  grupo «Lo del 9-12 por la tarde (0.9.6)».
- **Invitaciones** (Eric dijo «sí» a la propuesta el 9-12 por la noche): el código es el @alias; enlace `?inv=alias`
  (`invitar.js`: `capturaEnlace` lo guarda en `localStorage["kiroku:inv"]` 30 días y lo quita de la dirección; la
  pantalla de entrada lo dice y el registro lo trae rellenado en un campo opcional). Se apunta al arrancar
  (`invitar.arranca`, ya con perfil) con `kiroku_invitado_por` (una vez, en los 7 primeros días, quien invita tiene que
  ser más antiguo). Cuando el invitado llega a **10 títulos no pendientes**, **5 tickets a cada uno**
  (`gacha.invitaciones`, en `G.tickets` y en `kiroku_techo_tickets`); quien invita cobra **como mucho 10**. Lo cobra
  `kiroku_invitaciones()` (al arrancar, al abrir Gente y cuando tu archivo llega a 10), sea quien sea el que entre.
  Panel «Invita a un amigo» en Gente (enlace, Copiar/Compartir, invitados con su barra, «¿Te invitó alguien?» los 7
  primeros días). Sin cosmético: solo tickets.
- **Ranking de la semana** (Gente, «Esta semana» 週): episodios, capítulos y terminados de lunes a domingo (Madrid,
  `kiroku_lunes()`). Lo cuenta **`kiroku_guarda`** antes de guardar (`kiroku_cuenta_semana`): solo si son ≤ 10 filas
  (importar no cuenta), cuentas de más de 7 días, como mucho 200 por fila y vez y hasta el total del título;
  `semana_marcas` guarda lo más alto contado de cada título (bajar y subir, o borrar y añadir, no suma). Tablas
  `semana` (8 semanas) y `semana_marcas`, cerradas; `kiroku_semana()` da esta y la pasada de la gente que ves
  (`kiroku_visibles`). El filtro Todos/Amigos de Gente vale también para el ranking. En el móvil, una categoría cada
  vez (chips). Sin la migración (`hay096()`, imitación `fake-sin096`), Gente como en la 0.9.5.
- Probado en Docker con `pg_096.sql` (34 ✓ en cada base; con las demás, `pg.sh` da 565 ✓) y en la web con
  `invitar.mjs` (en `todo.sh`). Modo demo: «週 Ranking de la semana», «招 Tus invitados» y «招 Registro con tu enlace»
  (esta deja la sesión en una cuenta nueva: volver con «Cargar datos de demo»).
- **Sin hacer, por decidir con Eric**: música (AnimeThemes sigue dando 503 con reto de Cloudflare el 9-12; se le
  recomendó enlaces de búsqueda a YouTube/Spotify en la ficha). Ko-fi ya está (10-12).

## 0.9.5 «Intercambios a la vista» (publicada el 9-12)

Pedido por Eric el 9-12 (mensajes de usuarios); respuestas de Eric: las cuatro opciones recomendadas.
- **Explorar** (`explorar()` en `anilist.js`): desde el 9-12 AniList **ya no ignora una variable a null** (`format_in`
  da 500, `startDate_*` 400 «Illegal operator and value combination», `status`/`countryOfOrigin` lista vacía). La
  consulta se monta solo con los filtros que tienen valor. **Regla**: no mandar nunca un filtro a null a AniList.
  `gql` ahora lanza el error de AniList si `data` llega con todo a null (antes: «Cannot read properties of null»).
- **Migración** `2026-12-11-admin-y-cambios.sql` (también en `esquema.sql`): `avisos_cambio` (al que propone le llega
  hecho / rechazado; se ve al entrar y se borra; tope 30), `kiroku_retira` avisa al rechazar, el límite de 3 en 7 días
  se mira **también para el otro al proponer** y el error es `… (yo|otro <fecha UTC>)` (`kiroku_cambio_tope_semana`,
  `kiroku_cambios_libre`), `kiroku_cupo_cambios()`, tabla `uso` + `kiroku_uso` (peticiones, fallos y caché por
  persona y día; nadie la lee directamente; 90 días) y `kiroku_admin_datos(dias)` (solo admin). Probada en Docker
  (`pg_095.sql`; 497 ✓ entre las dos bases con `pg_094`, `pg_recuerdos`, `pg_092` y `pg_fotos`).
- **Web**: `cambios.js` (cupo, `bloqueo()`, avisos de respuesta con portada, `hechosSemana`, «quién tiene» lo que
  buscas con `quienTiene` en `nube.js`); buzón (cupo, propuestas bloqueadas, «Hechos»); `uso.js` (cuenta en
  `anilist.js`/`cache.js`, envía cada 5 min, al ocultar la pestaña y un «ping» diario); `vistas/admin.js` con pestañas
  Reportes / Usuarios / Uso de AniList (`#/admin/usuarios`, `#/admin/uso`; el menú dice «Admin»); Gente con filtro
  Amigos y buscador por @ (`kiroku:gente`); chip «★ Lo buscas» en el álbum de otro; buscador de personajes por
  título o nombre (`buscaPersonajes` en `anilist.js`; `desplegable.js` se salta las `<option hidden>`).
  Sin la migración todo va como en la 0.9.4 (`hay095()`; imitación con `fake-sin095`).
- Batería del 9-12 con la 0.9.5: las **33** de `todo.sh` en verde (`cola-anilist` lleva un `uso.js` de imitación) y
  `pg.sh` 497 ✓. Huellas `999a33c2016a0c48` (70 archivos, tras traer `b23e73e`).
- **Saga mixta → Pendiente** (Eric, 9-12, tras publicar la 0.9.5; añadido a su nota y a la ayuda): `estadoSaga` en
  `stats.js` daba Viendo a una saga con temporadas terminadas y otras pendientes, y llenaba el filtro Viendo de cosas
  que no veía. Ahora Viendo solo si alguna temporada está en Viendo. Prueba en `cuentas.mjs`. Huellas `315c019fe2761d94`.
- Pruebas: `v095.mjs` (95 ✓) y `explorar.mjs` (comprueba que no va ningún filtro a null). Modo demo: grupo
  «Intercambios, admin y Gente (0.9.5)». La ayuda explica qué datos de uso se guardan.

## Publicado el 9-12-2026 (0.9.1 a 0.9.4, commit `7a24795`)

### 0.9.4 «Amigos»

Hecha el 9-12 (`VERSION` 0.9.4, parche `2026-12-10`). Diseño, decisiones y números en `docs/ideas/parche-0.9.4.md`.
Respuestas de Eric: el admin puede ocultar, avisar y banear; las normas salen la primera vez (una por cuenta); la imagen
del resumen, a criterio de Claude.
- **Privacidad por amistad** (B10): `perfiles.ve_archivo` y `ve_comentarios` (todos / amigos / nadie); `recibe_recos` y
  `fotos_ve` admiten `amigos` (`lista` y `archivo` siguen valiendo para la web vieja). `privado` va a la par de
  `ve_archivo` (trigger `kiroku_sincroniza_privado`). Los permisos de antes (`permisos`, `permisos_reco`) se
  convirtieron en solicitudes de su dueño y valen hasta que se responden (`kiroku_amistad_limpia`). Web:
  `vistas/privacidad.js` (`panel094`), con la migración el panel de recomendaciones va dentro.
- **Amigos**: tabla `amistades` (una fila por pareja), `kiroku_pide_amistad` (si el otro ya la pidió, acepta),
  `kiroku_acepta_amistad`; se borra para rechazar o quitar. Web: `amigos.js` (estado, `boton()`, `conecta()`), pestaña
  Amigos del buzón (`#/buzon/amigos`), botón en el perfil de otro y en el archivo cerrado (`pintaBloqueado` en `app.js`).
- **Comentarios cerrados**: la vista `entradas_ver` (de su dueño: repite la regla de lectura) da vacíos los comentarios
  que no puedes ver; `kiroku_guarda(filas)` sustituye al upsert (el upsert necesita leer la columna). `nube.js`:
  `entradasDe`/`directorio` con `deEntradas` y `guardaFilas` (sin migración, como antes).
- **Me gusta** (B20): tabla `megusta` (`dueno` lo pone un trigger; se van si el comentario se borra). `social.js`
  (`deDueno`, `botonMegusta`, `quienes`) en la ficha y en la actividad de Gente.
- **Normas, reportes, admin** (D2, D3): `perfiles.normas` (y `kiroku:normas:<id>` en el navegador), `admins` (la migración
  mete a `@ratixx_batalla`), `reportes` + `kiroku_reporta`, `kiroku_reportes`, `kiroku_modera` (descarta / oculta / avisa
  / banea N días o para siempre), `kiroku_desbanea`, `avisos` (se ven al entrar y se borran con «Entendido»),
  `entradas.oculto` (lo quita reescribir el comentario) y `perfiles.baneado_hasta` (sin parte social: ni comentar, ni
  recomendar, ni me gusta, ni reportar, ni pedir amistad). Vista `#/admin` (`vistas/admin.js`) y punto en el ⋮.
- **Cuentas** (B2): Editar perfil → Cuenta (`vistas/panel-cuenta.js`), `linkIdentity`/`unlinkIdentity`; tras enlazar,
  `sessionStorage["kiroku:enlazando"]` lleva de vuelta a la pestaña.
- **Afinidad** (D1): correlación de las notas en común, encogida hacia 50 % con pocas (`afinidad.js`; medido en el doc).
- **Imagen del resumen**: muro de portadas, personalidad (`personalidad()` en `resumen.js`), top numerado y días.
- Pruebas: `amigos.mjs` (con `fake-sin094` para la base sin migrar) y `pg_094.sql` con `pg.sh`
  (`bash herramientas/pruebas/pg.sh "migraciones…" prueba.sql…`). En `lib.mjs`, las normas van vistas salvo que la prueba
  las quite en `ls`. Modo demo: grupo «Amigos y comentarios (0.9.4)».

### 0.9.3 «Explorar, fotos y ayuda»

Hecha el 8-12 (`VERSION` 0.9.3, parche `2026-12-08b`). Todo lo del plan de la 0.9.3 (17, 26, 29, B8, B14, B17):
- JustWatch en la ficha (`.fd-jw`, enlace a `justwatch.com/es/buscar?q=`; prueba `donde.mjs`). El 17 (donar) ya estaba.
- Buscador B8: `ordena`/`coincide` en `paleta.js` (igual > empieza > palabra > todas las palabras; luego nota), 2 letras
  y 500 ms para AniList, `buscar()` con caché `bus:` 1 día. Prueba `buscador.mjs`.
- Explorar B14: pestaña en Temporada (`kiroku:temporada-modo`, filtros en `kiroku:explora`), `explorar()` y `ORDENES`
  en `anilist.js` (24 por página, caché `exp:` 7 días). Prueba `explorar.mjs`.
- Preguntas frecuentes 26: `vistas/ayuda.js` (`#/ayuda`, ⋮ → Preguntas frecuentes); las cifras salen de las constantes
  de `gacha.js`/`stats.js`: si cambian, la ayuda cambia sola, pero **el texto de cada respuesta hay que repasarlo** si
  cambia una regla. Prueba `ayuda.mjs`.
- **Fotos 29**: migración `2026-12-09-fotos.sql` (también en `esquema.sql`): tabla `fotos` (tope 3 con trigger, pie
  ≤ 140, ruta `<uid>/<uuid>.webp|jpg`), `perfiles.fotos_ve` (todos / archivo / nadie), `kiroku_ve_fotos`, cajón privado
  `fotos` (600 KB, WebP o JPEG) y tres reglas en `storage.objects`. Probada en Docker (`pg_fotos.sql`, 23; nueva ×2 y
  actualización desde `main` dan la misma estructura; `pg_prep.sql` imita `storage`). Web: `fotos.js` (reduce a 1600 px
  y ≤ 580 KB; volver a dibujar quita el EXIF), Storage con `fetch` en `nube.js` (`subeFoto`, `borraFoto`, `pieFoto`,
  `fotosDe` con direcciones firmadas de 1 h, `limpiaFotos` para ficheros sin fila, `borraTodasFotos` al borrar la
  cuenta); `vistas/panel-fotos.js` (pestaña Fotos de Editar perfil); widget `fotos` del escaparate (polaroids y en
  grande); `img-src` con la URL de Supabase. En la página de pruebas, `sb.cajon` imita Storage en
  `localStorage["fake-sb-cajon"]` y `fake-sinfotos` la base de datos sin migrar. Prueba `fotos.mjs` (43). Probadas por Eric
  contra el Storage de verdad el 9-12: funcionan.
- Arreglos del 8-12 tras la captura de Eric: portadas del resumen (el CDN de AniList solo manda CORS si hay `Origin`:
  `conCors` añade `?cors=1`), perfiles viejos de la página de pruebas sin `recibe_recos` (`completaPerfiles` en
  `fake-sb.js`) y efecto de la carta Eclipse (corona que gira, destello y halo; CSS `.kc.eclipse`).
- **Migraciones**: Eric ejecutó el 9-12 `2026-12-06-cuentas.sql`, `2026-12-08-perfil-gacha.sql` y `2026-12-09-fotos.sql`;
  comprobado desde fuera (todo lo nuevo da 42501, no 42703/PGRST205). Eric probó a subir fotos en local
  con su cuenta: funciona.
- Botón Borrar de la ficha en rojo desde el principio y latiendo al pedir confirmación (Eric, 9-12; `.fi-borra`).


### Tanda del 8-12 dentro de la 0.9.2 (lo que pidió Eric tras ver la 0.9.2)

Hecho el 8-12, en la misma nota de parche (`2026-12-08`). Eric lo vio con el modo demo; sus correcciones (portadas del
resumen, Eclipse, Borrar) ya están arriba:
1. **Resumen del año como historias** (`resumen.js`: `pantallas()` y el visor de `abre()`; CSS `.wr-*`/`.wp-*` en
   `aparte.css`): portada, horas, títulos (muro de portadas), género, mes, estudio (si 2+), top 5, nota media (con la
   de AniList: «Corazón blando / Juez justo / Crítico implacable»), carta más rara y la imagen. Toque (30 % izquierdo
   vuelve), deslizar de lado, hacia abajo cierra, mantener pausa, ← →, espacio; teclas en `document` (el foco puede
   no estar en el diálogo). Marco 9:16 en PC (cqw) y pantalla completa ≤ 600 px. La imagen (`dibuja`) se rehízo en la
   0.9.4 (a criterio de Claude: ver arriba). Prueba `resumen.mjs` (36 comprobaciones).
2. **Buscador**: una línea, «Buscar en AniList» y `/` (fuera `.bb-mas` y el `<small>`).
3-5. **Escaparate** (`vistas/escaparate.js`, `carrusel.js`): `MODELOS_VT` con 8 (+ podio, mesa, escalera, cascada);
   `ESTILOS_FAV` (`escaparate.fs`: podio, carrusel, estanteria, ranking); `ESTILOS_PJ` (`escaparate.ps`: ficha,
   carrusel, galeria, medallas). Lo de serie no se guarda. `pj` = `[archivo, nombre, id, mediaId, papel M/S/B]` (los de
   la 0.9.2 solo traen los dos primeros: salen sin datos); la ficha pide edad, cumpleaños y ♥ con `personajes()` de
   `anilist.js` (caché `pj:` 7 días); `detalle()` trae ahora el `id` de cada personaje. El escaparate más lleno mide
   821 bytes en JSON. **Carrusel 3D** (`carrusel3d`, `activa`): cada cara a su ángulo `--a` con
   `rotateY(a) translateZ(r) rotateY(-.75a)` (interpolado función a función = se mueve en círculo); gira cada 3,4 s
   con una transición; quieto con el ratón encima, foco dentro, fuera de pantalla, pestaña oculta o `reducido()`;
   tocar una de atrás la trae (no abre la ficha). **Medido** (móvil, CPU ×4, Chrome sin cabeza): reposo del perfil con
   la vitrina en carrusel 7-10 % frente a 3-4 % de las otras (el 3D por software y el brillo de las brillantes; el de
   las de atrás va parado). En un móvil de verdad sin medir. Prueba `escaparate.mjs` (con `IMG=1`, portadas reales).
6. **Modo demo** (`web/_prueba/demo.js`, local como todo `_prueba`): botón DEMO abajo a la izquierda; carga
   `demo.json` + lo nuevo (escaparate, personajes de Euphonium y Bebop, calendario en el 6, 48 fragmentos) y fuerza
   Eclipse, brillante (Math.random bajo hasta la fiesta), día 7, Recuerdo, 49 fragmentos, despertar (Spice and Wolf),
   intercambio y regalo de Kai, resumen, enlace público, aviso de novedades y cada estilo del escaparate. En las pruebas
   automáticas no sale salvo `localStorage["demo:pruebas"]`. Prueba `demo.mjs`.
   `lib.mjs` admite `imagenes: true` (deja pasar las imágenes de `s*.anilist.co`, para capturas).
7. Apuntados el 8-12 para la 0.9.4 (detalle en `docs/ideas/parche-0.9.1.md`, D1-D3): revisar las afinidades; aviso de
   spoilers al entrar; reportar comentarios como spoiler, con **cuenta de admin** para Eric y punto en el ⋮ si hay
   reportes. Por preguntar: qué puede hacer el admin (ocultar, avisar, banear) y si el aviso sale una vez por cuenta.


### 0.9.1 y 0.9.2

Hechas el 3-12 y el 8-12; migraciones ejecutadas el 9-12. 0.9.2: Eclipse (`cartas.eclipse`, `ceremoniaEclipse` en `vistas/gacha.js`, `insignia` en `cosmeticos.js`), calendario (`kiroku_calendario`, `G.calendario`), tickets nuevos (`G.tickets` y `kiroku_techo_tickets`), intercambio sin repetidas (`kiroku_cambia_saca/pon`, `da_brilla`/`pide_brilla`), vitrinas (`MODELOS_VT`), personajes (`escaparate.pj`), foto = minifoto (`kiroku_avatar` lo deja si es igual al emblema), sin fondos, Privacidad en una pestaña (`editar.js`, `ANTES`), resumen solo 1-12 a 7-1 (`anioResumen` en `ui.js`). Pruebas: `gacha092.mjs`, `pg_092.sql`. B4 (openings) bloqueado: AnimeThemes da 503. Plan de cuatro parches (0.9.1 a 0.9.4), lo
decidido y lo hecho, en `docs/ideas/parche-0.9.1.md` (local). Auditorías 4 y 16 aplicadas (`docs/ideas/auditoria-0.9.1.md`; C7 y C8 en la 0.9.2). Piezas nuevas: `estadoSaga`,
`titulos()` y `CONTEMPLATIVOS` en `stats.js`; `reglaEstado` y `alDia` en `progreso.js` (Visto = todos los episodios,
desde cualquier sitio); `gestoDial` en `ficha.js` (nota con el dedo); `desplegable.js` (todos los `<select>` llevan un
botón propio delante y siguen en el DOM, ocultos: el código y las pruebas los leen igual); en `archivo.js`, las alturas
de `.grupo` se guardan al repintar (si no, `content-visibility` movía la página >1000 px); `conReintento` y
`alDesfase` en `nube.js` (reloj desfasado). Prueba: `cuentas.mjs`.


## Publicado el 30-11-2026 (parche «Tu perfil, a tu manera», `2026-11-30`)

- **Perfil**: los ajustes no van en el perfil sino en **Editar perfil** (`vistas/editar.js`, `#/perfil/editar-<pestaña>`:
  aspecto, escaparate, privacidad, recos, publico; cada una se pinta al abrirla). **Escaparate** (`vistas/escaparate.js`):
  widgets en `perfiles.escaparate.w` (orden), más `favoritos`, `cartas`, `resena` (media_id) y `lista` (id); cabe en los
  1000 bytes de la base. Se guarda solo (500 ms). Al añadir un widget: `WIDGETS` y `cuerpo()`. Las clases `wg-<id>` son
  de la sección: no reutilizarlas dentro. `favoritos()` y `vitrina()` las usa también el enlace público. Prueba: `perfil.mjs`.
- **Aspecto** (`cosmeticos.js`, `vistas/panel-cosmeticos.js`): qué pide cada cosa, en «Recuerdos»; lo impone
  `kiroku_cosmeticos` (4 parámetros). El banner tiene su fila (no depende de brillantes): `perfiles.fondo = 'banner'`
  + `perfiles.banner`, solo direcciones de banner de AniList (`bannerFiable`). Sin animación a propósito (CPU).
- **Reposo en Perfil** (móvil, CPU ×4): 3,5 → 3,9 %; casi todo es la barra de XP (`rayas`), que ya estaba.

## Publicado el 29-11-2026 por la noche (parche «Recuerdos», `2026-11-29b`)

Migración `2026-12-04-recuerdos.sql`; idea y números en `docs/ideas/brillantes-y-cartas.md` (local). Decisiones de
Eric: sin tienda ni moneda nueva, sin temas por título (los vio en maqueta y los descartó: solo la minifoto); la
tirada de la semana se quitó el mismo día que salió.

- **Recuerdo del día** (`recuerdos()` y `tira({ recuerdo })` en `gacha.js`): la tirada gratis sale de lo
  terminado de ese pozo (lo que falta ×4; brillante 1/50; sin pedir nada a AniList). Con todas, o sin nada
  terminado, del pozo con 15 % de SSR. Sin usar → exclamación en la pestaña (`exclama()` en `app.js`).
- **Cosméticos**: marcos, fondos y **minifoto** (`perfiles.emblema`, personaje de un título del que tienes la
  brillante; `kiroku_emblema`, `emblemaFiable`) con 1 brillante; título con 5. **Banner = carta despertada**
  (carta + entrada vista con ese `bannerImage`; lo comprueba `kiroku_cosmeticos`). El que ya llevaban, se queda.
- **Despertar** (`despertar.js`, `cartas.despierta`): al terminar un título cuya carta ya tenías; espera 6 s y a
  que no haya diálogos; 1/5 brillante, una vez por carta (`kiroku_despierta`). Lo que sale ya visto nace
  despierto, sin sorteo. Más de 4 de golpe, un aviso.
- **Pulir** (`PULIR` en `gacha.js` y también en `kiroku_pule`): 50 fragmentos desde el 30-11 (salió con 60; 5-6 al año
  según la simulación de entonces). En el Gacha sale siempre «✦ Brillante n/50» (pulsarlo dice cuántos faltan), y
  canjear pide confirmación y dice lo que queda para la brillante (`canjear()` en `vistas/gacha.js`).
- **Regalo** (`recomendaciones.regalo`): la copia sale al mandarla (trigger) y vuelve al borrarla sin recibir;
  `kiroku_recibe_regalo` la entrega. Al despertarla, ticket para quien regaló (`gacha.regalos`).
- **Intercambio** (`cambios.js`, tabla `intercambios`): repetida por repetida, misma rareza, 3 por semana; se
  propone en el álbum del otro y se contesta en el buzón. La copia nunca es brillante. «La busco» en
  `gacha.busca` (12, limpiar con `limpiaBusca`).
- Pruebas: `recuerdos.mjs`, `cambios.mjs` y `pg_recuerdos.sql`. `fake-sinrecuerdos` imita la base sin migrar.
- **Animaciones** (`ui.js`, menú ⋮): sistema / siempre / nunca, en `localStorage` (`kiroku:animaciones`) y
  `<html data-anima>`. Salió de un usuario de Brave con las de Windows quitadas. Todo lo que anime por JS debe
  mirar `reducido()`. **Filtro de Hoy** (`hoy.js`, `que`): el manga no tiene horario en AniList. **Tutorial**:
  siete capítulos, 27 pasos (al añadir uno, cambiar la cuenta en `varios.mjs`); cambia de sección solo y vuelve a
  donde estabas. Pruebas: `ajustes.mjs` y `tutorial.mjs`.

## Publicado el 29-11-2026, arreglos sueltos (dentro de `2026-11-29`)

- **Ficha, fila de botones** (`.fi-fila`): Recomendar, Listas y, en anime, **dónde verlo** (`plataformas()` en
  `ficha.js`). Los enlaces (`externalLinks`) vienen en la petición de `detalle()` y el hueco está desde que se
  abre, para que no salte nada. AniList no separa por país: delante, las de `EN_ESPANA`; el resto, tras ＋N.
  «Otros operadores» enseña estado y nota, **sin comentarios** (decisión de Eric). Prueba: `donde.mjs`.
- **Operadores**: dos franjas alargadas por fila (una a ≤ 820 px; la actividad, debajo a ≤ 1320), todas iguales; detrás, el banner que cada uno lleve puesto en su perfil (sin
  banner, nada). Los tres primeros, solo su metal (`.metal-1/2/3`, al final de `aparte.css`). Eric quitó un
  podio de peldaños (demasiado) y unas tarjetas altas con portada de relleno. Prueba: `operadores.mjs`.

## Publicado el 29-11-2026 (parche «Hoy, misiones y listas», `2026-11-29`)

Decisiones de Eric: pestaña **Hoy** nueva (la primera y la que se abre al entrar); avisos de episodio
**solo dentro de la web**; el enlace público enseña **resumen y escaparate** (ni comentarios ni archivo);
de la auditoría entra **solo supabase-js propio**.

- **Hoy** (`vistas/hoy.js`): Viendo con +1 (`progreso.js` tiene las reglas, también para la ficha),
  ¿Qué veo hoy? (`elegir.js`; dos desplegables y un botón en una fila: con botones, a Eric le ocupaba
  demasiado), misiones y la semana (`episodios.js`: `airingSchedules`, 6 h de caché; avisos en
  `kiroku:episodios:<id>`). **Semana**: portada a todo el ancho del día con el texto encima; a ≤ 900 px
  es una tira que se desliza y `aHoy()` la deja en hoy; a ≤ 1320 px la vista pasa a una columna.
- **Deslizar** (`deslizar.js`): solo con el dedo y a la derecha, en `.desliza` (`touch-action: pan-y`).
- **Comparar** (`vistas/comparar.js`, `#/@alias/comparar`); `afinidad.js` sale de Operadores.
- **Resumen del año** (`resumen.js`): canvas 1080×1920; las portadas de AniList admiten CORS
  (comprobado). Botón en Perfil y, en diciembre y enero, en Hoy.
- **Importar cuentas** (`importar-cuentas.js`): AniList por usuario (`MediaListCollection` con todos los
  campos: ~400 títulos en una petición y 1 s) y XML/.gz de MAL (`idMal_in`). En pausa → Viendo.
- **Sin conexión**: `sw.js` + `version.json` + `copia.js` (IndexedDB). Con red no interviene. La copia
  de la web es de **una sola versión**: se baja entera, se comprueban las huellas y solo entonces
  sustituye a la anterior; si no cuadra, se queda la vieja. Los cambios sin enviar se guardan y se
  concilian al volver (`concilia` en `almacen.js`): cada entrada lleva `base` (su `editado` en el
  servidor); si otro dispositivo la cambió, manda el otro y se avisa.
- **supabase-js propio**: `web/js/vendor/supabase.js`, lo hace `herramientas/supabase.sh` (sin tiempo
  real, ficheros ni funciones: 34 KB gz frente a 69). Fuera jsDelivr de la CSP.
- **Logros permanentes** (tabla `logros`): se guardan tras 25 s cumplidos. `l.ahora` = se cumple ahora;
  `l.hecho` = ahora o guardado. **Misiones** (`misiones.js`): tres por semana, 2 tickets; miden lo que
  suben las cifras desde `misiones.base`; **al añadir una, también en `kiroku_mision_cobra`**. Los
  tickets van en `gacha.misiones`, que suman `G.tickets` y `kiroku_techo_tickets`.
- **Listas** (`listas.js`, `vistas/listas.js`, `#/listas/<id>`): `ve` = yo / operadores / enlace; los
  ítems van dentro de la fila y se limpian con `saneaItems`.
- **Enlace público** (`#/p/alias`, `vistas/publico.js`): `kiroku_publico` es lo **único** que puede
  llamar anon; las tablas siguen cerradas. Todo lo que devuelve se limpia antes de pintar.
- **Saga al momento** (`anilist.js`, ver Arquitectura): de 3-6 s a menos de 1 s. A las de 9 o más les
  faltaba la última: solo cuentan las rondas que piden algo.
- **Gacha**: sets Manhwa (50) y Manhua (40), con el tamaño en la clave de caché (`gst:id:n`). `alAltar()`
  lleva la página al portal al invocar y al abrir una carta: en el móvil los botones quedan debajo y la
  animación salía fuera de la pantalla.
- **Carga**: al arrancar solo Hoy y Archivo (con `modulepreload`; también `despertar.js` y `cambios.js`); lo demás, `import()` 1,2 s después
  (`cargaAparte` en `app.js`). Estilos de lo secundario en `css/aparte.css` (va después de `kiroku.css`):
  el módulo que los use, `await estilos()` al principio.
- **Rendimiento medido** (móvil, CPU ×4, antes → después): entrar 767 → 699 ms; Archivo directo 764 →
  756; Perfil 120 → 109; 2000 registros 576 → 589; reposo igual (2 %).
- **Trampas**: `.reg-segs span` le ganaba a `.reg-lleno` y dejaba gris la barra de más de 60 episodios
  (por eso va como `.reg-segs.continua .reg-lleno`). En `aparte.css`, las reglas de móvil de un bloque van
  **detrás** de él. Una rejilla con `max-height` encoge filas con `aspect-ratio`: `grid-auto-rows:
  max-content`. Anidar relaciones en AniList da vecinos con `edges: []` más allá de un nivel.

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
- Login: solo **Discord** activo. Google sin configurar: la pantalla de acceso solo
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
  (para forzar una petición, borrar las claves `kiroku:c:*` y `kiroku:nodos-saga:v2`). En la página de pruebas los filtros (p. ej. `agrupa`) se guardan en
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
  nodos de saga en `kiroku:nodos-saga:v2` 3 días (12 h los que emiten). Todo deja de valer si ya
  salió un episodio que anunciaba (`sinEmitidos`). `refrescar()` no se cachea; `buscar()` sí desde la 0.9.3 (`bus:`, 1 día).
- `stats.js` estadísticas del archivo (`calcula`), experiencia, niveles (`RANGOS_OP`) y
  logros (`LOGROS`, cada uno con `mide(s) → [actual, objetivo]`). Se recalcula siempre desde
  el archivo; lo único guardado son los logros ya conseguidos (tabla `logros`).
- `arrastre.js` mantener pulsada una carta del Archivo para cambiarle el estado (ver 28-11).
- `importar.js` importar una lista de texto buscando cada título en AniList (ver 28-11).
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
- `despertar.js` (ceremonia al terminar un título con carta) y `cambios.js` (intercambios y «La busco»): ver «Recuerdos».
- Lo del 29-11 (`progreso`, `deslizar`, `episodios`, `elegir`, `misiones`, `copia`, `cosmeticos`, `listas`,
  `resumen`, `importar-cuentas`, `estilos`, `afinidad`): ver «Publicado el 29-11».
- `terminados.js` pendientes en emisión recién terminados; `tutorial.js` recorrido guiado;
  `parches.js` notas de cada parche (datos).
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

- Commits: rama temporal → `git merge --ff-only` a `main` → push → borrar rama.
  Solo cuando Eric lo pida. Buscar secretos antes (`grep -rIl sb_secret`; en `vendor/supabase.js` sale porque la librería comprueba el prefijo).
- Tras el push, esperar a que `version.json` publicado tenga el `id` nuevo (suele tardar ~50 s) y comprobar
  las huellas de todos los archivos; justo al cambiar, alguno puede salir aún viejo: repetir a los 15 s. Ojo: en producción `/index.html` redirige (307) a `/`; para
  comprobar el HTML, pedir `/` con `curl -sL`.
- Lo que no es un arreglo trivial se prueba antes en una rama `pruebas` en local y se le enseña
  a Eric (con capturas de PC y de móvil: sigue la sesión desde el teléfono); se publica cuando lo pide. Lo
  que sale el mismo día se añade al parche de ese día.
- **Novedades** (`web/js/parches.js`, vista `#/novedades`; el último es `2026-12-15`, «Retoques», v0.9.9): al publicar algo que se note, añadir
  arriba de `PARCHES` un parche con `id` nuevo (la fecha) o ampliar el del día. Un `id` nuevo
  saca el aviso "KIROKU se ha actualizado" y la marca NUEVO del menú ⋮ a quien ya había entrado.
- Sueltos sin versionar a propósito: `kiroku-icono.png` (copia del usuario; el bueno
  está en `docs/marca/`), `datos/archivo-estrella.json` (gitignored, copia de seguridad).

## Publicado el 28-11-2026

Ese día salieron cinco parches (Novedades); el Gacha de pendientes («El Gacha se pone serio») duró unas
horas y lo sustituyó el de cartas (ver su sección). Lo útil de aquel está en `elegir.js`.

- **Tu registro** (`registro()` en `ficha.js`, CSS `.reg*`) es una consola:
  - **Barra** de nota (`[data-dial]`, nombre heredado de un dial redondo que se probó y se
    quitó el mismo día): la posición del puntero a lo ancho da la nota y se guarda al soltar;
    `@property --nota` para que se mueva suave; sin números y centrada en su fila. El
    `#fn-rango` sigue existiendo pero oculto (`.solo-lector`) para teclado y lectores.
  - **Raíl** de estados (`.reg-estados`, `--i` = índice): `pintaEstado()` mueve la luz y
    tiñe la consola (`--ce`, kanji de fondo en `data-jp`).
  - **Segmentos** de episodios (`[data-segs]`, hasta `MAX_SEGMENTOS` = 60; más, barra continua):
    pulsar marca hasta ahí, pulsar el último encendido lo apaga.
  - Se descartaron antes una "carta de rango" (letra de fondo + escala F…EX), un "relieve"
    de botones y el dial redondo: a Eric no le gustaron.
- **Archivo en móvil**: 3 cartas por fila (reglas bajo `#coleccion`), los 6 estados en
  rejilla 3×2, y tipo/año/género/orden tras el botón ⚙ (`filtrosAbiertos`, solo en móvil).
- **Caché de AniList** (`cache.js`, ver Arquitectura).
- **Niveles y logros**: 21 `RANGOS_OP` (hasta NV 100) y **64 `LOGROS`** en `stats.js`. `calcula`
  añade lo que miden (`caps` = capítulos de manga, `largos`, `sagasCompletas`, `maxMes`,
  `maxEstudio`, `rangosNota`, `altas`/`bajas`, `decadas`, `delAnio`, `manhwa`, `ghibli`,
  `paciencia`, `ensayo`). Cada logro da 100 de XP, así que añadir logros sube niveles. En
  `app.js`, más de 2 logros nuevos de golpe = un solo aviso. Los de nivel (Kami, Trascendencia)
  usan el nivel **sin** la XP de los logros.
  - **Requisito de Eric: todos los logros se tienen que poder tener a la vez.** Mano blanda y
    Mano dura eran por nota media (≥ 8,5 / ≤ 6,5) y se excluían; ahora cuentan notas (10 de 9+
    / 10 por debajo de 6). Al añadir logros, comprobar que no choquen con ninguno.
- La barra de nota (`.reg-dial`) se usa también en el formulario de saga (`#sgf-num`,
  `[data-sgf-dial]`); su CSS es común. **Trampa**: `grid-area: dial` va solo en
  `.reg-cuerpo > .reg-dial`: en otra rejilla un área desconocida crea columnas fantasma.
- **Arrastrar cartas** (`arrastre.js`, parche "Arrastrar, importar y sagas a la vista"):
  pulsación larga (380 ms, tolerancia 9 px) en `.carta` del `#coleccion` → copia `.carta-flotante`
  (sin `en-saga`, que traía transform y animación que la clavaban) y panel `.soltar` con 6 cajas;
  vale la caja más cercana desde cerca del panel (`cajaCerca`). Mismas reglas que la ficha;
  saga apilada = sus miembros visibles; una operación (`actualizaVarios`). `body.arrastrando`
  sube `.avisos` (`--alto-soltar`). Con el panel del navegador oculto, terminar las
  transiciones con `getAnimations()` antes de medir.
- **Importar .txt** (`importar.js`): `leeLinea` (separadores ` - `, `|`, `;`, tab; nota, estado
  y tipo en español o inglés; «Steins;Gate» y «Kaiju No. 8» se respetan), busca cada título en
  AniList (≈30/min) y deja revisar; importa a Atemporal con `anadeLote`. El menú ⋮ manda a
  `importa()` lo que parece JSON y aquí lo demás.
- **Aviso de saga** arriba de la ficha (`#fi-saga-aviso`, `avisoSaga`) si falta alguna temporada.
- **Trampa**: `#fn-num` es un `<input>`: `background-clip: text` no funciona dentro y recorta el
  `text-shadow` a su caja. El brillo va en `.dial-centro` con `filter: drop-shadow`.
- **Arreglos**: historial del Gacha y listas de Sincronía no se salen del panel
  (`min-width: 0` / `minmax(0, 1fr)`); en la gráfica de Sincronía, «Tú» va en vertical y
  «AniList» bajo los números, con márgenes propios. **Trampa**: la clase `.mas` (cifra verde de
  Sincronía) chocaba con el contenedor de "Cargar más" de Temporada, que ahora es `.cargar-mas`.

## Publicado el 23-11-2026

Notas para usuarios en `web/js/parches.js` (parche "Sagas, avisos y móvil").

- **Tipos**: solo anime, manga (incluye manhwa/manhua) y peli (pelis de anime, filtrables).
  `serie` ya no se elige; las entradas viejas se pintan con `infoTipo()` y Eric gestiona las
  suyas a mano. No hubo migración.
- **Registro**: progreso por capítulos en manga; selector de año ◀ ▶ + 12 meses + "∞ Atemporal"
  (= sin año: grupo al final del archivo y opción en el filtro Año). El progreso "12 / 222" se
  centra como bloque: el `input` mide `--d` cifras (lo pone `ficha.js`) y el `em` lleva 1ch delante.
- **Ficha**: banner con `aspect-ratio: 1900/400` (el de AniList, se ve entero); la X va con
  `margin-top` en % del ancho. `abrePrevia(nodo)` abre al momento con la ficha corta de una saga
  y repinta con la completa sin mover el scroll.
- **Recomendar**: desactiva a quien ya lo vio/ve/abandonó (solo archivos legibles, vía
  `otrosDe`, que trae `usuario`); con pendiente se deja.
- **Sagas** (idea en `docs/ideas/temporadas.md`): `sagas()` recorre PREQUEL/SEQUEL (en bloque, en lotes de
  50; tope 8 rondas/60 nodos, caché en `localStorage` `kiroku:nodos-saga:v2`, ver `cache.js`) y ordena por
  estreno; `marcaSaga` → `entradas.media.saga = {id raíz, n, de, t}` (`null` = suelto). Sin cambios
  en la base de datos. `actualizaSagas` al arrancar (lo que no la tiene), tras añadir y en el
  refresco de 12 h; `aplicaFichas` la conserva.
  - Archivo: "⧉ Sagas" (activo por defecto) → carta apilada por saga con 2+ temporadas.
    Desplegar **no repinta**: inserta/quita `.en-saga.saga-<id>` tras la carta.
  - "Títulos" cuenta cada saga como uno (`cuentaTitulos`), en Archivo y en Operadores
    (el directorio trae `sagaId:media->saga->id`).
  - Ficha: sección "Temporadas" con la cadena, lo tuyo marcado y ＋ para pendientes.
  - Tier list: chip "⧉ Sagas" (apagado por defecto): una portada por saga, nota media.
  - Temporada → "Continúa": por saga, la primera en emisión o anunciada que no tienes tras la
    última que sigues; 6 visibles + "Ver las N", plegable y recordado.
- **Pendientes que terminan** (idea en `docs/ideas/aviso-terminados.md`): recién terminado =
  pendiente + FINISHED + `endDate` hace < 30 días + apuntado antes de que acabara. Aviso al
  entrar (una vez por título y navegador), "Ya terminados" en Temporada con "▶ Empezar" y
  "✓ Completo" en la carta. `refrescaEmision` cada 3 h con `aplicaFichas(..., { marca: false })`
  para no retrasar el refresco de 12 h.
- **Móvil (≤ 720 px)**: pestañas fijas abajo con kanji de icono, cabecera fija, sin teletipo
  ni pie, todo más compacto; "En emisión" y "Continúa" plegables; Invocar a la vista.
  `manifest.webmanifest` + `web/img/` para instalarla como app.
- **Tutorial** (`tutorial.js`): a cuentas nuevas y desde ⋮ → Ver el tutorial.
- **Novedades** (`#/novedades`): aviso "KIROKU se ha actualizado" y marca en ⋮ con un parche
  nuevo; a las cuentas nuevas no.
- **Donaciones**: `DONAR` en `config.js` (vacío = oculto). Falta el enlace de Eric (se
  recomendó Ko-fi).
- **Trampa de animación**: `.vista.anima` relanza la entrada de todas las cartas en cualquier
  repintado. Los repintados internos del archivo (`repinta()`) quitan `anima` antes.

## Recomendaciones entre operadores (publicado el 22-11-2026)

Implementado el 22-11-2026 con las 4 decisiones recomendadas: por defecto
"cualquiera" con máximo 3; lista "pueden recomendarme" aparte de la de privacidad;
las pendientes no caducan; contador por sondeo (al arrancar, al volver a la pestaña
tras 30 s y cada 3 min a la vista), sin tiempo real.

- **Estado**: publicado el 22-11-2026; migración ejecutada en Supabase y comprobada.
- **Base de datos**: `perfiles.recibe_recos` ('nadie'|'lista'|'todos') y `recos_max`
  (1–10); tablas `permisos_reco (dueno, autorizado)` y `recomendaciones` (unique
  de+para+media_id, mensaje ≤ 280, media ≤ 4 KB, nota opcional); `entradas.recomendado_por`.
  `kiroku_acepta_recos(receptor)` en la regla de inserción; trigger `kiroku_tope_recos`
  (no acepta / máximo por remitente / 200 en total, con cerrojo); trigger
  `kiroku_limpia_recomendado` pone null si el perfil ya no existe (si no, la cola de
  guardado reintentaría sin fin con un id viejo en memoria). Probado en Docker.
- **Web**: `recos.js` (buzón en memoria, sondeo, aceptar/descartar con deshacer de 5 s,
  formulario "Recomendar a…" de la ficha), `vistas/buzon.js` (`#/buzon`, fuera de la
  barra de pestañas; Recibidas y Enviadas), `vistas/ajustes-recos.js` (en Perfil, junto
  a Privacidad). La portada que llega en una recomendación solo se pinta si es de
  `s*.anilist.co`; al añadirla al archivo se vuelve a pedir la ficha a AniList.
- **Logro "Ojo clínico"** (眼, 3 recomendaciones tuyas que el receptor puntúa con 9+):
  `nube.aciertosDe` cuenta entradas ajenas con `recomendado_por` = tú y nota ≥ 9. Pasa
  por las reglas de lectura: los archivos privados que no puedes ver **no cuentan**
  (a propósito, para no revelar nada de ellos). Se carga junto al archivo en
  `almacen.carga` para que el aviso de logro no se repita en cada arranque.

## Ficha y Temporada (publicado el 22-11-2026)

- **Nota en la ficha**: además de la barra, − y ＋ de 0,1 (mantener pulsado repite y
  guarda al soltar) y el número se puede escribir (coma o punto, Intro guarda, Esc deshace).
- **Temporada**: la etiqueta de cada carta dice «EP 9/12 · 5d 1h» si AniList tiene el
  total (`media.episodes`); sin próximo episodio, «12 EP» en gris; sin total, como antes.
- **Trampa de CSS**: `--rc` (color de rango) lo ponen `.r-ex`, `.r-s`… (línea ~402). Un
  valor por defecto de `--rc` en una clase posterior los pisa (pasó en `.fi-nota`,
  `.fa-nota`, `.fo-nota`…: la letra EX salía gris). Los valores por defecto van en
  `:where(.clase) { --rc: … }`.

## Gacha de cartas (publicado el 28-11-2026)

Rediseño pedido por Eric: el Gacha deja de sacar pendientes y saca **cartas coleccionables** de
AniList para descubrir títulos. Decisiones de Eric: tickets por nivel + terminados + diaria; **dos
pozos** (anime y manga, cada uno con su álbum); lo ya visto puede salir y sale **despertado**; el
Gacha de pendientes **se quita**. La tirada del día es desde el 29-11 el **Recuerdo** y las cartas se regalan y se
cambian: lo que aquí no cuadre con «Recuerdos», manda «Recuerdos».

- **Base de datos** (`supabase/migraciones/2026-11-28-gacha-cartas.sql`, también en `esquema.sql`):
  tablas `cartas` (PK usuario+media_id, `numero` por pozo, `veces`, `brillante`) y `gacha`
  (gastados, fragmentos, canjeados, premios, piedad por pozo, diaria, racha). Se leen como el
  archivo (`kiroku_puede_ver`); **no se escriben a mano**: solo con `kiroku_invoca`,
  `kiroku_canjea` y `kiroku_premio` (security definer, cerrojo por usuario, la piedad la cuenta la
  base de datos). Probado en Docker (instalación nueva ×2 y actualización = misma estructura).
  Los tickets **ganados** los calcula la web (no se pueden comprobar en el servidor).
- **Lógica** en `web/js/gacha.js`: tasas fijas (SSR 3 / SR 12 / R 35 / N 50; Recuerdo cuando sale del pozo, 15/25/35/25),
  rareza por nota de AniList, `PIEDAD` 30, ×10 con SR o más, brillante 1/200 (Recuerdo 1/50, despertar 1/5), `PESO_FALTA` 4 en
  sets, `RACHA_PREMIO` 7. Pozo anime = popularidad > 20 000 (~3200 títulos), manga > 5000 (~2800);
  tamaño por rareza medido el 28-11 y corregido solo (`kiroku:gacha:tam`). Una tirada pide como
  mucho una página de 50 por rareza, todas en **una** petición con alias; páginas en caché 7 días
  (`gch:*`, máx. 40), miembros de sets 7 días (`gst:*`, la temporada 1 día).
- **Sets** (`SETS`): 12 de anime y 10 de manga, de 16 a 50 cartas; dos de cada pozo son banner cada semana
  (rotan el lunes); completar uno da 3 tickets (una vez, `premios`).
- **Vista** `vistas/gacha.js`: Invocar / Álbum, pozo, tickets (desglose en `<details>`), fragmentos
  y canje, revelado (carta grande con sinopsis, ＋ A pendientes, Ficha) y rejilla del ×10. Visible
  en el archivo de otros (`VISTAS_AJENAS`), solo el álbum. Carta = `.kc` (CSS con `cqi`); el
  tipo es el género por prioridad (`PRIORIDAD`), porque AniList los da por orden alfabético.
- **Logros** nuevos (64): Mazo, Set completo, Despertar; `calcula(lista, { coleccion })` y el
  directorio trae `cartas`/`gacha` para el nivel de los demás.
- **Estado**: migración ejecutada por Eric y comprobada (tablas y funciones dan 42501 sin sesión);
  publicado con el parche "Cartas coleccionables" (`2026-11-28e`). Barra: Invocar/Álbum como
  pestañas subrayadas con los tickets al lado; el pozo, un interruptor aparte debajo.
- **Animaciones** (publicadas el 28-11): presagio en el portal del color de la
  mejor carta (arcoíris si hay brillante, tiembla con SSR), destello, cada carta sale de golpe
  (`.aparece`, 90 ms entre una y otra en la ×10) con estallido de ondas y chispas (`tiempos()` da
  `--giro`), y la «fiesta» de la brillante (`.evento-brillo`, 輝). Las cartas boca abajo que se
  volteaban se probaron y **Eric las quitó**: alargaban mucho e iban mal. Solo en el
  `estreno` (la primera pintada tras invocar; `revelado.estreno`); con movimiento reducido, nada.
  Probadas congelando fotogramas (`getAnimations()` + `currentTime`) y forzando una brillante
  con `Math.random = () => 0.001` durante la tirada en la página de pruebas.
- **Fragmentos**: 1 por cada carta repetida (sin importar la rareza); 5 = 1 ticket con
  `kiroku_canjea` (canjea todos los posibles de golpe, con confirmación: decisión de Eric).
- **Piedad a 30** (decisión de Eric): con 10 y SSR al 3 % salía una SSR de cada ~8,6 tiradas
  (11,5 % medido en 100 000), demasiadas. Con 30 queda en torno al 5 %.

## Repaso general (publicado el 29-11-2026)

- **`sanea.js`**: toda ficha (`media`) que viene de la base de datos, del buzón o de un JSON pasa por
  `saneaMedia` (enlaces solo de anilist.co, imágenes solo de `s*.anilist.co`). Antes, otro operador
  podía meter un enlace `javascript:` en su archivo o romper tu buzón con una ficha vacía.
  **Si se guarda un campo nuevo en `media`, añadirlo a `CAMPOS`** o se pierde al leer.
- **Comparar fichas** con `mismaFicha`/`igual`, nunca con `JSON.stringify`: jsonb devuelve las
  claves en otro orden, y cada refresco reescribía el archivo entero. Popularidad < 5 % no cuenta.
- **`editado`** (va dentro de `2026-11-29-seguridad.sql`): el trigger ya no
  lo cambia si solo cambia `media`; la «Actividad» de Operadores salía falseada.
- **Guardado** (`almacen.js`): `aFila` recorta a los límites del esquema; un error de datos (22/23/P0)
  guarda fila a fila y avisa (`rechazada`); `recarga` no pisa cambios hechos mientras lee
  (`cambiosLocales`); los refrescos hacen `recarga` antes de aplicar fichas.
- **Deshacer** por operación: `const op = operacion()` justo tras el cambio y `deshaz(op)` en el aviso.
- **Navegación**: `turno` en `desdeHash` (carrera al visitar), `guardaFoco` al repintar, título por
  vista, atajos bloqueados con cualquier `dialog[open]` o `.tuto`. En el Gacha, lo que llega tarde
  mira `aLaVista()` antes de pintar: todas las vistas comparten `#vista`.
- **CSP** en un `<meta>` de `index.html` y cabeceras en `web/_headers`: sin `onclick=` ni scripts en
  línea. **Un servicio nuevo (música, donaciones…) hay que añadirlo a la CSP.** La página de pruebas
  lleva la misma con el hash de su import map (si cambia el import map, rehacer el hash).
- **Accesibilidad**: `--texto-3` a 5:1; en táctil, campos de 16 px (sin zoom en iOS) y botones ≥ 34 px.
- **Trampa de pruebas**: con el panel oculto, Chrome tampoco lanza el evento `close` de `<dialog>`.

## Seguridad y rendimiento (publicado el 29-11-2026; migración ejecutada)

- **Migración** `2026-11-29-seguridad.sql` (incluye la de `editado`; la web funciona antes y después):
  permisos mínimos (del perfil solo se cambian las columnas que usa la web; lo nuevo empieza cerrado:
  **toda tabla o función nueva necesita su `grant`**), `kiroku_visibles()` en las reglas de lectura
  (una vez por consulta: 5000 filas de 23,7 a 1,2 ms), `kiroku_techo_tickets` (tope generoso al
  invocar), el brillo lo sortea la base de datos, `kiroku_premio` solo admite los sets que existen
  (**al añadir un set en `SETS`, añadirlo también allí**), avatares solo de Discord/Google y arreglo
  de no poder editar con 5000 entradas (el trigger corría también en el upsert).
  Réplica fiel: Docker con `alter default privileges ... grant all` como Supabase.
- **`c.brilla`** (ha salido brillante en esta tirada) frente a `c.brillante` (la carta lo es): con el
  segundo, una repetida normal de una brillante volvía a montar la fiesta.
- **CSP**: imágenes solo de AniList, Discord y Google. `web/_headers` añade HSTS y COOP.
- **Fuentes**: `js/fuentes.js` (lo hace `herramientas/fuentes.py`) pide las japonesas aparte; Dela
  solo con los kanji usados: **tras añadir un kanji a la interfaz, volver a lanzarlo**.
- **Archivo por tandas** (`TANDA` 120, vigía `.mas-cartas`) y `content-visibility` en `.grupo`.
- Con la **ficha abierta** los cambios no repintan la vista hasta parar 350 ms o cerrarla (`app.js`).
- **Brillo `foil` a saltos** (`steps`): a 60 por segundo, una EX a la vista era el 44 % de CPU.
- **Trampa**: `.mini` es de Sincronía (Perfil); la carta pequeña del Gacha es `.kc-mini`.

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
- Google: configurar cuando quiera (guía en `docs/puesta-en-marcha.md`, paso 3) + «Allow manual linking»; luego
  cambiar el texto de `parches.js` (`2026-12-10`) y la pregunta «¿Puedo entrar con Discord y con Google?» de `ayuda.js`.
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
