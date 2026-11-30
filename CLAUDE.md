# Diario de visionado / KIROKU 記録

Lee esto antes de nada. Estado al 30-11-2026: **todo lo hecho está publicado** (último commit con cambios de
web, `87a71e6`) y no hay nada a medias ni ramas abiertas (`diseno-limpio`, aparcada).

**Migraciones**: todas ejecutadas. `2026-12-04-recuerdos.sql`, comprobada con la clave publishable (columnas y tabla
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
último: huellas para la copia sin conexión) y `bash herramientas/pruebas/todo.sh` (23 pruebas, unos 15 minutos: no cabe en una llamada de 10; lanzarla
por tandas, `todo.sh nombre…`, o de fondo).

**Recordar en cada pieza**: módulo que haga falta al arrancar → `modulepreload` en `index.html`; HTML →
copiarlo a `_prueba`; kanji nuevo → `fuentes.py`; servicio nuevo → CSP; campo nuevo en `media` →
`CAMPOS` de `sanea.js`; datos de otro → limpiarlos; tabla o función nueva → su `grant`; columna nueva →
que la web vaya con y sin ella (`COLS_PERFIL` en `nube.js`); `deshaz(op)`; clase CSS nueva → que no
exista ya (chocaron `wg-logros`, `rz`).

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
- En la página de pruebas, `localStorage["fake-sinfase2"]="1"` o `["fake-sinbanner"]="1"` o
  `["fake-sinrecuerdos"]="1"` imitan la base de datos sin esas migraciones. Para enseñarle algo a Eric ahí, poner los
  datos con `window.__fakeReset(db)` y recargar (escribir `fake-sb-db` a mano no vale: la página lo pisa con lo suyo).
- Base de datos: `pg_prep.sql` (réplica de Supabase), `pg_test.sql`, `pg_recuerdos.sql` (permisos y abusos; `pg_banner.sql` es de las reglas de antes).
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

## Arquitectura (web/js)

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
  salió un episodio que anunciaba (`sinEmitidos`). `refrescar()` y `buscar()` no se cachean.
- `stats.js` estadísticas del archivo (`calcula`), experiencia, niveles (`RANGOS_OP`) y
  logros (`LOGROS`, cada uno con `mide(s) → [actual, objetivo]`). Se recalcula siempre desde
  el archivo; lo único guardado son los logros ya conseguidos (tabla `logros`).
- `arrastre.js` mantener pulsada una carta del Archivo para cambiarle el estado (ver 28-11).
- `importar.js` importar una lista de texto buscando cada título en AniList (ver 28-11).
- `ui.js` catálogos y utilidades: `TIPOS` (anime, manga, peli), `infoTipo` (también la
  vieja `serie`), `tipoDe(m)`, `formato(m)` (Manhwa/Manhua por `countryOfOrigin`),
  `totalDe`/`unidad`/`seLee` (capítulos en manga, episodios en lo demás).
- `nube.js` cliente Supabase (supabase-js 2.118.0 en `vendor/`, flujo PKCE), perfiles,
  lecturas paginadas, directorio, privacidad (`misPermisos`, `concede`, `retira`, `puedoVer`).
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
- **Novedades** (`web/js/parches.js`, vista `#/novedades`; el último es `2026-11-30`, «Tu perfil, a tu manera»): al publicar algo que se note, añadir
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
- Google: configurar cuando quiera (guía en `docs/puesta-en-marcha.md`, paso 3).
- Dominio propio: `kiroku.com` está cogido; libres `kirokuanime.com`, `getkiroku.com`,
  `kiroku.club`, `kiroku.fan`, `kiroku.watch` (RDAP, 21-11-2026). Recomendado comprar en
  Cloudflare y añadirlo como Custom domain del Worker + actualizar URL Configuration.
- Icono de la app de Discord: `docs/marca/kiroku-icono.png` (1024×1024), subirlo en
  General Information → App Icon si no lo ha hecho.
