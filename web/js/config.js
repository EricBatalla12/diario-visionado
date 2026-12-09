// Datos de conexión con Supabase (Project Settings → API).
// Las dos claves son públicas por diseño: la URL del proyecto y la clave
// anon/publishable. Lo que protege los datos son las reglas de esquema.sql,
// no esconder esto. La clave service_role/secret NUNCA va aquí.
export const SUPABASE_URL = "https://ihxokfwwoxzrynhfoips.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_zjmrSOQIwCaGheW_r_XajQ_gKi91ETF";

// Enlace de donaciones (Ko-fi, Buy Me a Coffee, PayPal.me…). Vacío = no se
// enseña el botón de apoyar. Tiene que empezar por https://
export const DONAR = "https://ko-fi.com/ratixx";
// Apartado «Apoyar» (#/apoyar, 0.9.6): el objetivo que se enseña con su barra.
// Ni PayPal ni Ko-fi dicen lo recaudado sin una clave secreta, así que
// `llevamos` (en euros) se cambia aquí a mano al recibir algo. Sin
// META_DONAR (o con meta 0), el apartado sale sin barra.
export const META_DONAR = { que: "Dominio propio", detalle: "Una dirección propia para KIROKU (tipo kiroku.fan) en vez de la larga de workers.dev. Unos 10 € al año.", meta: 10, llevamos: 0 };
