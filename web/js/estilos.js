// La segunda hoja de estilos (css/aparte.css), con lo que no hace falta al
// arrancar. Cada módulo que la usa espera a que esté (`await estilos()` al
// principio): así su pantalla nunca sale sin estilos.
let hoja = null;
export const estilos = () => hoja ||= new Promise((ok) => {
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = "/css/aparte.css";
  l.onload = l.onerror = () => ok();
  document.head.append(l);
});
