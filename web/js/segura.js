// Lo primero de la página (no es un módulo: corre antes que la web). Lleva
// siempre a la dirección buena: https y sin el punto final («…workers.dev.»).
// Cloudflare no redirige http en workers.dev, y Supabase devuelve siempre a la
// https: quien empezaba a entrar en http volvía a «otra» web, que no tenía su
// verificador, y daba error; a la segunda ya estaba en https y entraba (la
// doble entrada, Eric, 24-12). En local y por IP no se toca nada.
(() => {
  const l = location, casa = l.hostname.replace(/\.+$/, "");
  if (!/[a-z]/i.test(casa) || !casa.includes(".") || /\.(localhost|test|local)$/i.test(casa)) return;
  if (l.protocol === "http:" || casa !== l.hostname) l.replace("https://" + casa + l.pathname + l.search + l.hash);
})();
