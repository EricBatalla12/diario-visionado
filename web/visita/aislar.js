// «Echar un vistazo» (1.0, AA). No es un módulo: va lo primero de la página y
// corre antes que la web. Todo lo que la web guardaría en localStorage va a
// sessionStorage, que es de esta pestaña y se borra al cerrarla: la visita no
// ve ni pisa tu sesión, tus ajustes ni nada de la web de verdad (comparten
// dirección y, por tanto, localStorage). IndexedDB (la copia sin conexión de tu
// archivo) desaparece: copia.js sigue sin ella, como en modo privado.
(() => {
  try {
    const s = window.sessionStorage;
    Object.defineProperty(window, "localStorage", { configurable: true, get: () => s });
    Object.defineProperty(window, "indexedDB", { configurable: true, get: () => undefined });
  } catch {
    // Si el navegador no deja cambiarlo, mejor no abrir la visita que mezclarla
    // con lo tuyo
    document.documentElement.dataset.visitaRota = "1";
    location.replace("/");
  }
  if (window.localStorage !== window.sessionStorage) location.replace("/");
})();
