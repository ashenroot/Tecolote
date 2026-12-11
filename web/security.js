"use strict";
// Safety page content. Sources behind each topic are noted in comments; re-check before editing.
// Rule for this page: awareness, verification and legal rights only. No advice to run, hide from
// agents, block them, or break any law.
const SAFETY = [
  {
    id: "recognize",
    h: { es: "Cómo reconocer una operación de ICE", en: "How to recognize an ICE operation" },
    blocks: [
      { k: "p", es: "Estas son señas que han descrito organizaciones y periodistas. Ninguna seña prueba nada por sí sola.", en: "These are signs described by community groups and reporters. No single sign proves anything." },
      { k: "list", title: { es: "Vehículos", en: "Vehicles" }, pts: [
        { es: "Muchas veces no tienen letreros ni logotipo.", en: "They often have no markings or logo." }, // americancommunitymedia.org, utsnyc.edu
        { es: "Suelen ser camionetas o autos modernos, como Chevrolet Tahoe, Ford Explorer o Dodge Charger, con vidrios muy oscuros.", en: "They are often newer SUVs or cars, like a Chevrolet Tahoe, Ford Explorer or Dodge Charger, with very dark windows." }, // utsnyc.edu
        { es: "Algunos no llevan placa, o llevan placas de otro estado.", en: "Some have no license plate, or plates from another state." }, // npr.org 2025/10/29, suntimes
        { es: "Con frecuencia llegan dos o tres vehículos juntos.", en: "Often two or three vehicles arrive together." }, // ICE List wiki (community source)
      ] },
      { k: "list", title: { es: "Agentes", en: "Agents" }, pts: [
        { es: "Pueden traer chalecos o chaquetas que dicen solo «POLICE» o «POLICÍA», o ninguna identificación.", en: "They may wear vests or jackets that say only “POLICE,” or no identification." }, // utsnyc.edu
        { es: "Muchos se cubren la cara con máscaras.", en: "Many cover their faces with masks." }, // npr.org
      ] },
      { k: "list", title: { es: "Antes de dar la alarma", en: "Before you sound the alarm" }, pts: [
        { es: "Muchos autos parecen así: policía, seguridad privada, compañías y otras agencias. No suponga.", en: "Many cars look like this: police, private security, companies and other agencies. Don't assume." },
        { es: "No corra la voz sin confirmar. Un rumor falso causa pánico y puede poner en riesgo a un vecino.", en: "Don't spread the word without confirming. A false rumor causes panic and can put a neighbor at risk." }, // americancommunitymedia.org
        { es: "Llame a la línea de GLAHR (770-457-5232) y diga qué vio, dónde y a qué hora. Ellos verifican.", en: "Call the GLAHR line (770-457-5232) and say what you saw, where and when. They verify." }, // glahr.org, theintercept.com
      ] },
    ],
  },
  {
    id: "followed",
    h: { es: "Creo que me siguen en el carro", en: "I think I'm being followed in my car" },
    blocks: [
      { k: "p", es: "Que un carro vaya detrás de usted no siempre significa algo. Si el mismo carro repite sus vueltas, haga esto:", en: "A car behind you does not always mean something. If the same car keeps repeating your turns, do this:" },
      { k: "list", pts: [
        { es: "Mantenga la calma y maneje normal. Respete el límite de velocidad y las señales. No acelere ni intente escapar.", en: "Stay calm and drive normally. Obey the speed limit and signals. Do not speed up or try to get away." },
        { es: "Si puede, vaya a un lugar con mucha gente y luz, como una gasolinera o una tienda abierta. No vaya a su casa.", en: "If you can, go somewhere busy and well lit, like a gas station or an open store. Do not go home." },
        { es: "Avise por mensaje a una persona de confianza dónde está. Si va con alguien, que esa persona lo haga.", en: "Message a trusted person where you are. If someone is with you, have them do it." },
        { es: "Llame a la línea de GLAHR o a un abogado desde un lugar seguro.", en: "Call the GLAHR line or a lawyer from a safe place." },
      ] },
      { k: "list", title: { es: "Para que nadie tenga un pretexto para pararlo", en: "So nobody has a reason to pull you over" }, pts: [
        { es: "Revise que funcionen las luces, que su registro y seguro estén al día y que la placa se vea.", en: "Check that your lights work, your registration and insurance are current and your plate is visible." },
        { es: "En algunos estados, la policía local puede avisar a ICE después de una parada de tráfico. En Georgia hay condados con acuerdos 287(g).", en: "In some states, local police can tell ICE after a traffic stop. In Georgia some counties have 287(g) agreements." }, // illinoislegalaid.org
      ] },
    ],
  },
  {
    id: "stopped",
    h: { es: "Me paran en el carro", en: "I'm pulled over in my car" },
    blocks: [
      { k: "list", pts: [
        { es: "Deténgase. Si la policía o ICE le hace señal, debe parar.", en: "Pull over. If police or ICE signal you, you must stop." }, // aclupa.org
        { es: "Quédese en el carro, con las manos a la vista, y baje la ventana solo un poco.", en: "Stay in the car with your hands in view, and lower the window only a little." }, // aclupa.org (hands/stay); window is common KYR advice
        { es: "Un agente puede pedirle que baje del carro durante una parada legal.", en: "An officer can order you out of the car during a lawful stop." }, // aol/miami herald
      ] },
      { k: "say", title: { es: "Qué decir", en: "What to say" }, items: [
        { es: "«Me quedo callado. Quiero un abogado.»", en: "“I am staying silent. I want a lawyer.”", hint: { es: "No tiene que decir dónde nació ni su situación migratoria.", en: "You do not have to say where you were born or your immigration status." } },
        { es: "«No doy permiso para revisar mi carro ni mi teléfono.»", en: "“I do not consent to a search of my car or phone.”", hint: { es: "Diga la frase una vez, con calma, y no se resista si lo revisan igual.", en: "Say it once, calmly, and do not resist if they search anyway." } }, // publiccounsel.org
        { es: "«¿Soy libre de irme?»", en: "“Am I free to leave?”", hint: { es: "Si dicen que sí, avance con calma.", en: "If they say yes, drive on calmly." } },
      ] },
      { k: "list", title: { es: "Lo que debe saber", en: "Good to know" }, pts: [
        { es: "Los agentes de inmigración, a diferencia de la policía local, no pueden parar un carro solo por una infracción de tráfico. Necesitan sospecha razonable de que alguien en el carro no tiene estatus.", en: "Immigration agents, unlike local police, cannot stop a car only for a traffic violation. They need reasonable suspicion that someone in the car lacks status." }, // borderlessmag, illinoislegalaid, mcdowellnews
        { es: "No corra ni huya. Se han dado disparos en persecuciones de carros.", en: "Do not run or flee. Shots have been fired in vehicle chases." }, // mcdowellnews
        { es: "Si lo detienen, no firme nada y pida un abogado.", en: "If you are detained, sign nothing and ask for a lawyer." },
      ] },
    ],
  },
  {
    id: "observe",
    h: { es: "Quiero observar o grabar", en: "I want to watch or record" },
    blocks: [
      { k: "p", es: "Si usted no tiene papeles, ser visto le pone en más riesgo. Deje la observación a vecinos con ciudadanía o residencia.", en: "If you do not have papers, being seen puts you at more risk. Leave observing to neighbors who are citizens or residents." },
      { k: "list", title: { es: "Sus derechos", en: "Your rights" }, pts: [
        { es: "Puede grabar a agentes de inmigración en un lugar público, siempre que no interfiera.", en: "You can record immigration agents in a public place, as long as you do not interfere." }, // aclu.org, eff.org
        { es: "Los agentes a veces dicen que observar es un delito. Los expertos dicen que casi siempre es legal.", en: "Agents sometimes say observing is a crime. Legal experts say it is almost always lawful." }, // npr.org 2026/02/18
      ] },
      { k: "list", title: { es: "Cómo hacerlo con seguridad", en: "How to do it safely" }, pts: [
        { es: "Quédese lejos: que los agentes tengan que moverse para tocarlo, unos 8 pies (2.5 metros) o más.", en: "Stay back: agents should have to move to touch you, about 8 feet (2.5 meters) or more." }, // nea.org
        { es: "No toque, no bloquee y no siga de cerca a los agentes ni a sus vehículos. La ley federal (18 U.S.C. § 111) castiga empujar, estorbar o intimidar a un agente federal.", en: "Do not touch, block or follow agents or their vehicles closely. Federal law (18 U.S.C. § 111) punishes assaulting, impeding or intimidating a federal officer." }, // nea.org, politifact
        { es: "Si le piden que se retire, obedezca y diga en voz alta: «Estoy observando. Me estoy alejando».", en: "If they tell you to move back, comply and say out loud: “I am observing. I am moving back.”" }, // nea.org
        { es: "No discuta. Si lo detienen, no diga nada más y pida un abogado.", en: "Do not argue. If you are detained, say nothing more and ask for a lawyer." },
        { es: "Vaya acompañado y sepa de memoria el teléfono de un abogado antes de salir.", en: "Go with someone and know a lawyer's phone number by heart before you go." }, // ilrc.org
      ] },
      { k: "list", title: { es: "Después", en: "Afterward" }, pts: [
        { es: "No edite el video ni cambie el nombre del archivo. Guarde copias en un lugar seguro.", en: "Do not edit the video or rename the file. Save copies somewhere safe." }, // nyclu.org
        { es: "Envíe el video a la línea de ayuda en vez de publicarlo. Así protege a la persona detenida y a su familia.", en: "Send the video to the help line instead of posting it. That protects the detained person and their family." },
      ] },
    ],
  },
  {
    id: "phone",
    h: { es: "Proteja su teléfono", en: "Protect your phone" },
    blocks: [
      { k: "list", pts: [
        { es: "Actualice el teléfono cuando se lo pida. Es el paso más fácil y más útil.", en: "Update your phone when it asks. It is the easiest and most useful step." }, // eff.org
        { es: "Use un código largo con letras y números, no solo 4 dígitos.", en: "Use a long passcode with letters and numbers, not just 4 digits." }, // eff.org
        { es: "Si la policía o ICE se le acerca, apague el teléfono o quite el desbloqueo con cara o huella. Así no pueden obligarlo a desbloquearlo con la cara o el dedo.", en: "If police or ICE approach you, turn the phone off or turn off face or fingerprint unlock. That way they cannot force you to unlock it with your face or finger." }, // eff.org
        { es: "iPhone: active «Modo de aislamiento» (Lockdown Mode). Android: active «Protección avanzada». Son opcionales.", en: "iPhone: turn on Lockdown Mode. Android: turn on Advanced Protection. These are optional." }, // eff.org
      ] },
      { k: "list", title: { es: "Ubicación y anuncios", en: "Location and ads" }, pts: [
        { es: "Quite el permiso de ubicación a las apps que no lo necesitan.", en: "Remove location permission from apps that do not need it." }, // aajc
        { es: "Apague el identificador de anuncios del teléfono y rechace las cookies.", en: "Turn off the phone's advertising ID and reject cookies." }, // aajc
        { es: "Las empresas venden datos de ubicación de celulares, y ICE ha comprado herramientas que los usan.", en: "Companies sell phone location data, and ICE has bought tools that use it." }, // eff.org
      ] },
      { k: "list", title: { es: "Mensajes", en: "Messages" }, pts: [
        { es: "Use apps con cifrado de extremo a extremo, como Signal o WhatsApp, para hablar de papeles, direcciones o avistamientos.", en: "Use apps with end-to-end encryption, like Signal or WhatsApp, to talk about papers, addresses or sightings." },
        { es: "Un mensaje de texto normal (SMS) no es privado.", en: "A regular text message (SMS) is not private." },
      ] },
    ],
  },
  {
    id: "social",
    h: { es: "Redes sociales y datos personales", en: "Social media and personal data" },
    blocks: [
      { k: "list", pts: [
        { es: "Ponga sus cuentas en privado.", en: "Set your accounts to private." },
        { es: "No publique su dirección, su trabajo, sus documentos ni la situación migratoria de nadie.", en: "Do not post your address, your workplace, your documents or anyone's immigration status." },
        { es: "Algunas organizaciones dicen que DHS puede revisar publicaciones de hasta cinco años atrás.", en: "Some organizations say DHS can review posts from up to five years back." }, // aajc
        { es: "Su carro también deja rastro: las empresas de datos compran información de las placas y del Departamento de Vehículos y la venden a ICE.", en: "Your car leaves a trail too: data companies buy license plate and DMV information and sell it to ICE." }, // npr.org
      ] },
      { k: "p", es: "Antes de borrar fotos, mensajes o cuentas, hable con un abogado si ya tiene un caso, un arresto o una cita en la corte. Borrar puede hacerle daño.", en: "Before deleting photos, messages or accounts, talk to a lawyer if you already have a case, an arrest or a court date. Deleting can hurt you." },
    ],
  },
  {
    id: "learn",
    h: { es: "Aprender más", en: "Learn more" },
    blocks: [
      { k: "links", items: [
        { url: "https://www.eff.org/node/111612?language=es", label: { es: "Cómo ICE espía y cómo protegerse (EFF, en español)", en: "How ICE surveils and how to protect yourself (EFF, Spanish version)" } },
        { url: "https://www.advancingjustice-aajc.org/sites/default/files/2026-02/Personal%20Digital%20Security%20Resource_AAJC_2026.pdf", label: { es: "Guía de seguridad digital (Advancing Justice, en inglés)", en: "Digital defense toolkit (Advancing Justice)" } },
        { url: "https://www.ilrc.org/community-resources/brief-guide-observing-and-recording-ice-arrests-tips-learned-rapid-response", label: { es: "Guía para observar y grabar arrestos (ILRC, en inglés)", en: "Guide to observing and recording arrests (ILRC)" } },
        { url: "https://www.aclu.org/news/immigrants-rights/your-questions-answered-filming-ice-interactions-safely", label: { es: "Cómo grabar a ICE con seguridad (ACLU, en inglés)", en: "Filming ICE interactions safely (ACLU)" } },
      ] },
      { k: "p", small: true, es: "Información general, no consejo legal. Revisada en diciembre de 2026.", en: "General information, not legal advice. Reviewed December 2026." },
    ],
  },
];
