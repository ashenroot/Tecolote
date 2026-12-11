"use strict";
// Help directory. Every phone number was checked against the organization's own page or a
// government page (source in the comments). Re-check before editing.
// Block kinds: say (phrases to say) · list (bullets) · calls (phone/web rows) · p (paragraph) · links.
// Keep sentences short and words simple: readers may have little schooling and are often on a phone.
const HELP = [
  {
    id: "rights",
    h: { es: "ICE llega a mi puerta o me detienen", en: "ICE is at my door or I'm stopped" },
    blocks: [
      { k: "p", es: "Estos derechos son para todas las personas, tengan o no papeles.", en: "These rights are for everyone, with or without papers." },
      { k: "say", title: { es: "Frases que lo protegen", en: "Phrases that protect you" }, items: [
        { es: "«No abro la puerta.»", en: "“I will not open the door.”",
          hint: { es: "Pida que pasen la orden por debajo de la puerta.", en: "Ask them to slide the warrant under the door." } },
        { es: "«Me quedo callado. Quiero un abogado.»", en: "“I am staying silent. I want a lawyer.”",
          hint: { es: "No tiene que decir dónde nació ni si tiene papeles.", en: "You do not have to say where you were born or if you have papers." } },
        { es: "«No voy a firmar nada.»", en: "“I will not sign anything.”",
          hint: { es: "Firme solo después de hablar con un abogado.", en: "Sign only after talking to a lawyer." } },
        { es: "«¿Soy libre de irme?»", en: "“Am I free to leave?”",
          hint: { es: "Si le dicen que sí, váyase con calma.", en: "If they say yes, walk away calmly." } },
      ] },
      { k: "list", title: { es: "En su casa", en: "At home" }, pts: [
        { es: "Una orden de un juez permite entrar. La orden de ICE no la firma un juez y no permite entrar.", en: "A warrant from a judge lets them in. An ICE warrant is not signed by a judge and does not let them in." },
        { es: "Sin orden de un juez, diga: «No doy permiso para entrar».", en: "With no judge's warrant, say: “I do not give permission to enter.”" },
      ] },
      { k: "list", title: { es: "En la calle, en el trabajo o donde espera trabajo", en: "On the street, at work or where you wait for work" }, pts: [
        { es: "Mantenga la calma. No corra y no se resista.", en: "Stay calm. Do not run and do not resist." },
        { es: "No mienta. No muestre papeles falsos ni dé un nombre falso.", en: "Do not lie. Do not show false papers or give a false name." },
        { es: "En un carro o en la calle, tiene derecho a guardar silencio.", en: "In a car or on the street, you have the right to stay silent." },
      ] },
      { k: "list", title: { es: "Si lo detienen", en: "If you are detained" }, pts: [
        { es: "Pida hablar con un abogado y llamar a su familia.", en: "Ask to talk to a lawyer and to call your family." },
        { es: "Memorice el teléfono de alguien de confianza y el de un abogado.", en: "Memorize the number of someone you trust and of a lawyer." },
      ] },
      { k: "links", items: [
        { url: "https://www.ilrc.org/community-resources/know-your-rights-faq", label: { es: "Más sobre sus derechos (ILRC, en inglés)", en: "More about your rights (ILRC)" } }, // ilrc.org
        { url: "https://www.aclunc.org/our-work/know-your-rights/know-your-rights-if-ice-confronts-you", label: { es: "Si ICE se le acerca (ACLU, también en español)", en: "If ICE confronts you (ACLU, also in Spanish)" } }, // aclunc.org
        { url: "https://glahr.org/", label: { es: "Materiales de GLAHR y plan para su familia", en: "GLAHR materials and family plan" } }, // glahr.org
      ] },
      { k: "p", small: true, es: "Esta es información general, no consejo legal.", en: "This is general information, not legal advice." },
    ],
  },
  {
    id: "detained",
    h: { es: "Detuvieron a alguien de mi familia", en: "Someone in my family was detained" },
    blocks: [
      { k: "p", es: "Tenga a la mano: nombre completo, fecha de nacimiento, país de nacimiento y el número A. El número A está en sus papeles de inmigración y empieza con la letra A.", en: "Have ready: full name, date of birth, country of birth and the A-number. The A-number is on their immigration papers and starts with the letter A." },
      { k: "calls", items: [
        { t: "link", url: "https://locator.ice.gov/odls/#/index",
          label: { es: "Buscar a la persona en el sitio de ICE", en: "Look for the person on the ICE website" },
          note: { es: "Pide nombre, apellido y país de nacimiento. Puede tardar en aparecer.", en: "Asks for first name, last name and country of birth. It can take time to show up." } }, // ice.gov/contact
        { t: "call", num: "1-888-351-4024",
          label: { es: "Línea de ICE para familiares", en: "ICE line for families" },
          note: { es: "Lunes a viernes, 8 am a 8 pm. Hablan español.", en: "Monday to Friday, 8 am to 8 pm. Spanish spoken." } }, // ice.gov/contact
        { t: "call", num: "1-800-898-7180",
          label: { es: "Fecha de la próxima audiencia", en: "Date of the next court hearing" },
          note: { es: "Todos los días, a cualquier hora. Pide el número A.", en: "Every day, any hour. Asks for the A-number." } }, // justice.gov/eoir
      ] },
      { k: "p", es: "Los centros de detención en Georgia están en Lumpkin (Stewart), Ocilla (Irwin) y Folkston. Si usted no tiene papeles, no vaya en persona. Use el teléfono o la videollamada.", en: "The detention centers in Georgia are in Lumpkin (Stewart), Ocilla (Irwin) and Folkston. If you do not have papers, do not go in person. Use the phone or video calls." }, // rescue.org
    ],
  },
  {
    id: "legal",
    h: { es: "Necesito un abogado", en: "I need a lawyer" },
    blocks: [
      { k: "p", es: "Solo un abogado le puede dar consejo legal de inmigración. No pague a un «notario» ni a nadie que prometa arreglar sus papeles rápido.", en: "Only a lawyer can give you legal advice about immigration. Do not pay a “notario” or anyone who promises to fix your papers fast." },
      { k: "calls", items: [
        { t: "call", num: "404-471-1889",
          label: { es: "Latin American Association", en: "Latin American Association" },
          note: { es: "Ayuda de inmigración a bajo costo. Hablan español.", en: "Low-cost immigration help. Spanish spoken." } }, // immigrationadvocates.org, justice.gov/eoir
        { t: "call", num: "678-335-6040",
          label: { es: "GAIN (Georgia Asylum and Immigration Network)", en: "GAIN (Georgia Asylum and Immigration Network)" },
          note: { es: "Gratis para víctimas de un delito o de persecución.", en: "Free for victims of a crime or persecution." } }, // georgiacourts.gov
        { t: "call", num: "404-334-9170",
          label: { es: "KIND: niños sin padres o tutor", en: "KIND: children without a parent or guardian" },
          note: { es: "Con cita.", en: "By appointment." } }, // justice.gov/eoir
        { t: "link", url: "https://advancingjustice-atlanta.org/legal-services",
          label: { es: "Asian Americans Advancing Justice–Atlanta", en: "Asian Americans Advancing Justice–Atlanta" } },
        { t: "link", url: "https://www.immigrationlawhelp.org/search?state=GA",
          label: { es: "Lista de ayuda legal en Georgia", en: "List of legal help in Georgia" },
          note: { es: "Busque por ciudad e idioma.", en: "Search by city and language." } },
      ] },
    ],
  },
  {
    id: "community",
    h: { es: "Ayuda de la comunidad y del consulado", en: "Community and consulate help" },
    blocks: [
      { k: "calls", items: [
        { t: "call", num: "770-457-5232",
          label: { es: "GLAHR: línea de ayuda", en: "GLAHR help line" },
          note: { es: "Orientación si usted o su familia sufren abuso o detención. Lunes a viernes, 9 am a 5 pm.", en: "Guidance if you or your family face abuse or detention. Monday to Friday, 9 am to 5 pm." } }, // glahr.org
        { t: "call", num: "404-736-4141",
          label: { es: "Consulado de México en Atlanta", en: "Mexican Consulate in Atlanta" },
          note: { es: "Línea de protección: detenciones, personas desaparecidas, custodia de niños. Otras preguntas: 404-266-2233.", en: "Protection line: detentions, missing people, child custody. Other questions: 404-266-2233." } }, // consulmex.sre.gob.mx/atlanta
      ] },
      { k: "p", es: "Si es de otro país, llame al consulado de su país y pida «protección consular».", en: "If you are from another country, call your country's consulate and ask for “consular protection.”" },
    ],
  },
  {
    id: "plan",
    h: { es: "Preparar a mi familia", en: "Get my family ready" },
    blocks: [
      { k: "list", pts: [
        { es: "Guarde en el teléfono de cada adulto el número de un abogado, de una persona de confianza y del consulado.", en: "Save in every adult's phone the number of a lawyer, a trusted person and the consulate." },
        { es: "Ponga en un lugar seguro los pasaportes, las actas de nacimiento de sus hijos, el número A y los papeles de la corte. Avise a su persona de confianza dónde están.", en: "Put passports, your children's birth certificates, the A-number and court papers in a safe place. Tell your trusted person where they are." },
        { es: "Decida quién cuidaría a sus hijos si usted no puede. Avise a la escuela. Pregunte a un abogado cómo darle permiso legal a esa persona.", en: "Decide who would take care of your children if you cannot. Tell the school. Ask a lawyer how to give that person legal permission." },
        { es: "Anote las cuentas, la renta y los contactos del trabajo que alguien tendría que atender.", en: "Write down the bills, rent and work contacts someone would have to handle." },
        { es: "Si tiene audiencia o cita con ICE, no falte sin hablar antes con un abogado. Avise a la corte si cambia de domicilio.", en: "If you have a court hearing or an ICE appointment, do not miss it without talking to a lawyer first. Tell the court if you move." },
      ] },
    ],
  },
  {
    id: "other",
    h: { es: "Otras emergencias", en: "Other emergencies" },
    blocks: [
      { k: "calls", items: [
        { t: "call", num: "911",
          label: { es: "Peligro, incendio o emergencia médica", en: "Danger, fire or medical emergency" },
          note: { es: "Puede llamar aunque no tenga papeles.", en: "You can call even without papers." } },
        { t: "call", num: "866-363-4842",
          label: { es: "Trata de personas (Georgia)", en: "Human trafficking (Georgia)" },
          note: { es: "Todos los días, a cualquier hora. Es privada.", en: "Every day, any hour. It is private." } }, // sos.ga.gov
        { t: "call", num: "1-800-323-8603",
          label: { es: "Denunciar abuso de agentes o en un centro de detención", en: "Report abuse by agents or in a detention center" },
          note: { es: "Inspector General de Seguridad Nacional.", en: "Homeland Security Inspector General." } }, // ice.gov/contact
      ] },
    ],
  },
];
