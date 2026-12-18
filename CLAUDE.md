# Diario de visionado / KIROKU 記録

Lee esto antes de nada, y lo primero, «Empezar aquí». **Estado al 13-12-2026: publicada la 0.9.9 «Retoques»**, y
encima, el mismo día, la foto de perfil aparte, Apoyar automático, la recarga sola y el edit de la Eclipse (todo dentro
de la nota de la 0.9.9). Último commit publicado: `f9ec081` (huellas `24601665a657bfa9`, 77 archivos).

**El historial de cada versión** (de la 0.9.9 hacia atrás hasta el 22-11: qué lleva, cómo se hizo, qué se midió, qué
decidió Eric) está en [`docs/historia.md`](docs/historia.md). Antes de tocar algo de una versión anterior, búscalo ahí
(`grep -n palabra docs/historia.md`). Aquí queda lo que sirve para trabajar: el estado, las reglas, las trampas, cómo
se prueba y se publica, y la arquitectura.

## Empezar aquí (18-12-2026 por la noche: Eric apaga el PC con el evento de Navidad hecho y sin publicar)

- **Lo primero al volver**: preguntar a Eric si publica la 0.9.10 (le salió la pregunta y no contestó). Para
  publicar: Eric ejecuta `2026-12-19-navidad.sql`, se comprueba desde fuera, `fuentes.py` (ya lanzado),
  `version.py`, commit (lleva también el edit de la Eclipse solo para el admin) y push. Capturas en
  `docs/ideas/capturas-0910/`.

- **Publicado**: `f9ec081` (la 0.9.9 y todo lo del 13-12: foto aparte, Apoyar automático, recarga sola y edit de la
  Eclipse). Huellas `24601665a657bfa9`.
- **En `pruebas`, sin commitear y sin publicar, a propósito**:
  - El edit de la Eclipse, solo para el admin: `conEdit()` en `vistas/escaparate.js`; la nota de la 0.9.9 y la ayuda,
    sin el edit; `edit.mjs` 90 ✓. Eric dijo «no lo publiques» (14-12). Saldrá con lo siguiente que se publique.
    Mientras, en producción la vitrina aparte la ve todo el que tiene Eclipse (sin edit, no hay botón).
  - También `CLAUDE.md`, `docs/historia.md` (nuevo) y la línea de `.gitignore`.
- **Local, sin versionar**: `docs/ideas/` (todos los planes) y, en `web/_prueba/demo.js`, el botón «✦ Cuenta nueva
  (sin datos)».
- **Hecho el 17-12: adelgazar este CLAUDE.md** (AL de `plan-1.0.md`): de 113 KB a lo que hay; el historial, a
  `docs/historia.md`, movido tal cual.
- **Evento de Navidad, 0.9.10: hecho el 18-12 en `pruebas`, sin commitear ni publicar.** Eric (18-12): «sacamos
  primero el evento», del **20-12 al 6-1**; la 1.0 después (entera no cabía en dos días).
  - **Antes de publicar, Eric ejecuta `supabase/migraciones/2026-12-19-navidad.sql`** (tiene que dar `listo = true`)
    y se comprueba desde fuera (`kiroku_adviento` y `gacha.adviento` → 42501). La web publicada antes de la
    migración no enseña nada del evento (`hayNavidad()`); la migración antes que la web tampoco rompe nada.
  - Si se publica el 21 o más tarde, la casilla del 20 (y las de los días sin publicar) salen como perdidas: decidir
    con Eric si adelantar `INICIO` (en `adviento.js`, la migración y `fake-sb.js`) o dejarlo.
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
    el proveedor **Email** en Supabase (Authentication → Providers); activar Google; rotar los secrets; borrar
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

`python3 herramientas/fuentes.py`, `python3 herramientas/version.py` (siempre lo último: huellas para la copia sin
conexión) y `bash herramientas/pruebas/todo.sh` (46 pruebas el 13-12; `arranque` y `medir` van aparte; la batería
entera tarda más de los 10 minutos de una llamada: lanzarla por tandas, `todo.sh nombre…`, o de fondo). Si hay
migración, también `pg.sh` (ver «Probar en local»).

**Recordar en cada pieza**: módulo que haga falta al arrancar → `modulepreload` en `index.html`; HTML → copiarlo a
`_prueba`; kanji nuevo → `fuentes.py`; servicio nuevo → CSP (los dos `index.html`); campo nuevo en `media` → `CAMPOS`
de `sanea.js`; datos de otro → limpiarlos; tabla o función nueva → su `grant`; columna nueva → que la web vaya con y sin
ella (`COLS_PERFIL` en `nube.js`); `deshaz(op)`; clase CSS nueva → que no exista ya (chocaron `wg-logros`, `rz`,
`.hoy`, `.vacio`, `.mas`, `.mini`); set nuevo en `SETS` → también en `kiroku_premio`; misión nueva → también en
`kiroku_mision_cobra`; regla nueva de la base de datos → también en `fake-sb.js`; logro nuevo → que no choque con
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
- `terminados.js` pendientes en emisión recién terminados; `tutorial.js` recorrido guiado;
  `parches.js` notas de cada parche (datos).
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
