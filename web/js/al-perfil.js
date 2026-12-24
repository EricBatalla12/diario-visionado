// /p/alias (la página que sirve el Worker, con la imagen para Discord y WhatsApp):
// a una persona la lleva al perfil de verdad. Los que hacen la vista previa no
// ejecutan esto y se quedan con las etiquetas.
const m = /^\/p\/([a-z0-9_]{3,20})\/?$/i.exec(location.pathname);
if (m) location.replace("/#/p/" + m[1].toLowerCase());
