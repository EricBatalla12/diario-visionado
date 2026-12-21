// «Echar un vistazo» (1.0, AA): la configuración de la visita. Lo demás (Ko-fi,
// objetivos, contacto) es lo de la web de verdad (`?visita` hace que el mapa de
// importación no lo cambie por este mismo archivo).
export * from "/js/config.js?visita";
// Ningún Supabase: la imitación (fake-sb.js) no habla con nadie, y la CSP de
// /visita/ no deja conectar con el de verdad aunque algo lo intentara.
export const SUPABASE_URL = "https://visita.invalid";
export const SUPABASE_ANON_KEY = "visita";
export const VISITA = true;
