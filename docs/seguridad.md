# Seguridad: lo que se hace a mano

- **https siempre.** En `*.workers.dev` no existe el interruptor «Always Use HTTPS»: lo hacen
  `web/js/segura.js` (manda a https nada más entrar) y la cabecera HSTS. Con dominio propio:
  Cloudflare → tu dominio → **SSL/TLS → Edge Certificates → Always Use HTTPS**, y modo **Full (strict)**.
- **Doble factor**: Supabase (Account → Security), Cloudflare (My Profile → Authentication), GitHub
  (Settings → Password and authentication), y también Discord y Google. El panel de admin de KIROKU
  no tiene contraseña: entra quien entre con tu Discord, así que el doble factor de Discord es el del
  panel. Guarda los códigos de recuperación en el gestor de contraseñas.
- **Entrar solo con Discord y Google**: Supabase → Authentication → Sign In / Providers → **Email**,
  desactivado. Si está activo, se pueden crear cuentas por la API sin pasar por la web.
- **Límite de intentos**: KIROKU no tiene contraseñas. Los intentos los frenan Discord y Google, y
  Supabase en Authentication → **Rate Limits**.
- **Claves**: `bash herramientas/secretos.sh` mira el código, el historial y la dependencia.
- **Permisos**: `pg_permisos.sql` (dos usuarios contra todas las tablas) y `pg_carrera.sh` (tiradas a la
  vez), en `herramientas/pruebas/`.
- **Copias**: `docs/copias.md`.
