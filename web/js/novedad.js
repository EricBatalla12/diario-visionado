// Lo mínimo de las novedades para arrancar: qué versión es y si hay un parche
// sin ver. Las notas enteras (parches.js, 55 KB) se cargan al abrir Novedades.
//
// La línea de ULTIMO la rehace herramientas/version.py con el primer parche de
// parches.js: no se toca a mano.
export const ULTIMO = { id: "1.2.1", version: "1.2.1", titulo: "Vuelve el color a KIROKU" };

// Versión de KIROKU: la beta fue la 0.9.x; desde la 1.0 ya no lleva «β».
// Sale en el arranque, en el pie y en Novedades.
export const VERSION = ULTIMO.version;
export const esBeta = (v = VERSION) => /^0\./.test(String(v));

const CLAVE = "kiroku:parche-visto";
export const ultimo = () => ULTIMO;
export function visto() { try { return localStorage.getItem(CLAVE); } catch { return ULTIMO.id; } }
export function marcaVisto() { try { localStorage.setItem(CLAVE, ULTIMO.id); } catch {} }
// Hay novedades si nunca se abrió este apartado o el último parche es posterior
export const hayNuevo = () => visto() !== ULTIMO.id;
