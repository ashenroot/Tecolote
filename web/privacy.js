"use strict";
// Privacy policy text for privacidad.html. Rendered with renderHelp (help.js).
// "{ntfy}" is replaced at render time with the host in TECOLOTE_NTFY_URL.
// Keep this in step with deploy/selfhost/Caddyfile (access logs discarded) and the README privacy line.
const PRIVACY = [
  { id: "basics", h: { es: "Lo esencial", en: "The short version" }, blocks: [
    { k: "list", pts: [
      { es: "No hay cuentas. No pedimos su nombre, su correo ni su número de teléfono.", en: "No accounts. We never ask for your name, email or phone number." },
      { es: "Este sitio no guarda registros de quién lo visita. No guardamos su dirección IP.", en: "This site keeps no record of who visits. We do not store your IP address." },
      { es: "Los registros técnicos del servidor viven solo en la memoria y se borran cada hora.", en: "The server's technical logs live in memory only and are erased every hour." },
      { es: "No usamos cookies, ni análisis, ni anuncios, ni nada de otras empresas dentro de la página.", en: "No cookies, no analytics, no ads, and nothing from other companies inside the page." },
      { es: "No mostramos fotos ni identidades de agentes ni de ninguna persona.", en: "We show no photos or identities of agents or of any person." },
    ] },
  ] },
  { id: "stored", h: { es: "Qué guarda el sitio", en: "What the site stores" }, blocks: [
    { k: "p", es: "Tecolote lee noticias y comunicados públicos y los ubica por condado. Solo guarda de qué condado trata cada aviso y qué tipo de aviso es. No guarda nombres, direcciones de casas ni datos de personas.", en: "Tecolote reads public news and official statements and places them by county. It only keeps which county each item is about and what kind of item it is. It does not keep names, home addresses or personal data." },
    { k: "list", pts: [
      { es: "Los detalles de cada aviso (incluido el enlace a la noticia) se borran a las 72 horas.", en: "The details of each item (including the link to the story) are deleted after 72 hours." },
      { es: "Después solo quedan conteos diarios por condado, por ejemplo «3 avisos en Gwinnett el martes».", en: "After that only daily counts per county remain, for example “3 items in Gwinnett on Tuesday”." },
      { es: "Nada de esto viene de los visitantes. Viene de fuentes públicas.", en: "None of this comes from visitors. It comes from public sources." },
    ] },
  ] },
  { id: "device", h: { es: "En su teléfono", en: "On your phone" }, blocks: [
    { k: "p", es: "La página recuerda dos cosas en su propio teléfono o computadora: el idioma que eligió y los condados que marcó para las alertas. Eso se queda en su aparato. No se envía a nosotros.", en: "The page remembers two things on your own phone or computer: the language you chose and the counties you ticked for alerts. That stays on your device. It is not sent to us." },
    { k: "p", es: "Para borrarlo, borre los datos del sitio en la configuración de su navegador.", en: "To erase it, clear this site's data in your browser settings." },
  ] },
  { id: "alerts", h: { es: "Alertas (ntfy)", en: "Alerts (ntfy)" }, blocks: [
    { k: "p", es: "Las alertas se envían con ntfy, un servicio aparte que no es nuestro: {ntfy}. Usted se suscribe a un tema por condado, sin cuenta.", en: "Alerts are sent with ntfy, a separate service we do not run: {ntfy}. You subscribe to one topic per county, with no account." },
    { k: "list", pts: [
      { es: "ntfy puede ver su dirección IP y a qué temas se suscribió. Nosotros no vemos quién se suscribe.", en: "ntfy can see your IP address and which topics you subscribed to. We cannot see who subscribes." },
      { es: "Los temas de cada condado son públicos. Cualquiera que conozca el nombre del tema puede leer los avisos.", en: "Each county topic is public. Anyone who knows the topic name can read the alerts." },
      { es: "Si esto le preocupa, no use las alertas. La página funciona igual sin ellas.", en: "If this worries you, skip the alerts. The page works the same without them." },
    ] },
  ] },
  { id: "limits", h: { es: "Lo que no podemos controlar", en: "What we cannot control" }, blocks: [
    { k: "list", pts: [
      { es: "Su proveedor de internet o la red donde se conecta (trabajo, WiFi público) puede ver que visitó este sitio, aunque no vea lo que leyó dentro.", en: "Your internet provider or the network you connect through (work, public WiFi) can see that you visited this site, even if it cannot see what you read inside." },
      { es: "El modo privado del navegador no oculta su visita a la red. Solo evita que quede en su historial.", en: "Private browsing does not hide your visit from the network. It only keeps it out of your browser history." },
      { es: "Al tocar «Ver fuente» o un enlace a otro sitio, ese sitio tiene sus propias reglas. Esta página no le dice de dónde viene usted.", en: "When you tap “View source” or a link to another site, that site has its own rules. This page does not tell it where you came from." },
      { es: "No tenemos registros de visitantes que entregar a nadie, porque no los guardamos.", en: "We have no visitor records to hand to anyone, because we do not keep them." },
    ] },
  ] },
  { id: "who", h: { es: "Quién hace esto", en: "Who runs this" }, blocks: [
    { k: "p", es: "Tecolote es un proyecto personal e independiente. No es del gobierno y no está afiliado a ninguna agencia. Se ofrece tal como está, sin garantía. Si algo de esta política cambia, se cambia aquí.", en: "Tecolote is an independent personal project. It is not a government site and is not affiliated with any agency. It is offered as is, without warranty. If anything in this policy changes, it changes here." },
    { k: "p", small: true, es: "Actualizada en diciembre de 2026.", en: "Updated December 2026." },
  ] },
];
