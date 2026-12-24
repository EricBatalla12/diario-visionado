# Copias de seguridad

El plan gratuito de Supabase no hace copias que puedas descargar. `herramientas/copia/`
saca una cada domingo, cifrada, y la deja en tu PC (`~/Copias/kiroku`, las 8 últimas). Si
el PC estaba apagado, se hace al encenderlo. Necesita Docker en marcha.

Lleva todo KIROKU y las cuentas. **No** lleva los ficheros de las fotos subidas.

## Ponerlo en marcha (una vez, 5 minutos)

1. En Supabase, **Connect → Session pooler**: ahí están el host, el usuario y el puerto. La
   contraseña es la de la base de datos (si no la tienes, **Database → Settings → Reset
   database password**; la web no la usa, así que cambiarla no rompe nada).
2. Crea los dos ficheros, que solo puedes leer tú:

   ```fish
   mkdir -p ~/.config/kiroku; install -m 600 /dev/null ~/.config/kiroku/copia.env; install -m 600 /dev/null ~/.config/kiroku/clave
   ```
   ```fish
   openssl rand -base64 32 > ~/.config/kiroku/clave
   ```

   Rellena `~/.config/kiroku/copia.env` con tu editor, sin comillas:

   ```
   PGHOST=aws-0-….pooler.supabase.com
   PGPORT=5432
   PGUSER=postgres.ihxokfwwoxzrynhfoips
   PGPASSWORD=…
   PGDATABASE=postgres
   ```
3. **Guarda lo que hay en `~/.config/kiroku/clave` en tu gestor de contraseñas.** Sin ella las
   copias no se abren, y si se rompe el PC se va con él.
4. Haz la primera y compruébala:

   ```fish
   bash herramientas/copia/copia.sh; and bash herramientas/copia/mira.sh
   ```
5. Actívala cada semana:

   ```fish
   mkdir -p ~/.config/systemd/user; and ln -sf $PWD/herramientas/copia/kiroku-copia.{service,timer} ~/.config/systemd/user/; and systemctl --user daemon-reload; and systemctl --user enable --now kiroku-copia.timer
   ```

Una copia que solo está en un sitio no es del todo una copia: de vez en cuando, lleva la
última a un USB o a tu nube. Va cifrada.

## Comprobar una copia

`bash herramientas/copia/mira.sh` abre la última en un Postgres de usar y tirar, en tu PC, y
cuenta lo que hay dentro. Hazlo cada par de meses.

## Restaurar

Nunca encima del proyecto que está en marcha: en un **proyecto nuevo** de Supabase.

1. Crea el proyecto, pega `supabase/esquema.sql` en su SQL Editor y ejecútalo.
2. Apunta su conexión en otro fichero igual que el primero (`~/.config/kiroku/nuevo.env`, con `chmod 600`).
3. Mete la última copia (se niega si allí ya hay perfiles):

   ```fish
   bash herramientas/copia/restaura.sh ~/.config/kiroku/nuevo.env
   ```
4. Pon la URL y la clave publishable nuevas en `web/js/config.js` y vuelve a configurar
   Discord y Google (`docs/puesta-en-marcha.md`).

Probado entero en local (`herramientas/pruebas/copia_bd.sh`), de un Postgres a otro. Contra un
proyecto nuevo de Supabase, **sin probar**.
