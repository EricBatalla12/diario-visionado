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
// Lo recaudado lo apunta solo el webhook de Ko-fi (worker/index.js →
// kiroku_kofi, 13-12); `llevamos` (en euros) solo se usa si la base de datos
// no contesta. Sin META_DONAR (o con meta 0), el apartado sale sin barra.
export const META_DONAR = { que: "Dominio propio", detalle: "Una dirección propia para KIROKU (tipo kiroku.fan) en vez de la larga de workers.dev. Unos 10 € al año.", meta: 10, llevamos: 1 };
// El segundo objetivo, más pequeño (0.9.9, Eric 12-12): darse de alta como
// desarrollador en Google Play cuesta 25 $ una vez. Sin él (o meta 0), no sale.
export const META_DONAR_2 = { que: "KIROKU en la Play Store", detalle: "Lo que cuesta darse de alta en Google Play (una sola vez) para poder instalar KIROKU desde la tienda en Android.", meta: 25, llevamos: 0 };

// Contacto del responsable de los datos (1.0, P: página #/privacidad). Eric eligió
// su Discord el 18-12. Vacío = la página dice que falta (y legal.mjs falla).
// `nombre` y `correo` son opcionales: mientras digan «[RELLENAR…», la web publicada no los enseña
// (solo en local). Déjalos en "" si no quieres ponerlos.
export const CONTACTO = { discord: "ratixx_batalla", nombre: "[RELLENAR: nombre y apellidos]", correo: "[RELLENAR: correo de contacto]" };
