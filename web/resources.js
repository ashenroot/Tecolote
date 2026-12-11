"use strict";
// Resource directory. Every number below was checked against the organization's own
// page or a government page (source noted in the comment). Re-check before editing.
// call: tel link · link: web link · text: plain line.
const RESOURCES = [
  {
    id: "detained",
    h: { es: "Si alguien fue detenido", en: "If someone was detained" },
    intro: {
      es: "Tenga a la mano el nombre completo, la fecha de nacimiento, el país de nacimiento y el número A (si lo conoce).",
      en: "Have the full name, date of birth, country of birth and A-number (if known) ready.",
    },
    items: [
      { t: "link", url: "https://locator.ice.gov/odls/#/index",
        label: { es: "Buscar a la persona en el localizador de ICE", en: "Find the person in the ICE detainee locator" },
        note: { es: "Necesita nombre, apellido y país de nacimiento. Puede tardar en aparecer.", en: "Needs first name, last name and country of birth. It can take time to show up." } }, // ice.gov/contact
      { t: "call", num: "1-888-351-4024",
        label: { es: "Línea de información de detención de ICE", en: "ICE Detention Reporting and Information Line" },
        note: { es: "Lunes a viernes, 8 am a 8 pm (hora del este). Atienden en español.", en: "Monday to Friday, 8 am to 8 pm Eastern. Spanish available." } }, // ice.gov/contact
      { t: "call", num: "1-800-898-7180",
        label: { es: "Fecha de la próxima audiencia en la corte de inmigración", en: "Next immigration court hearing date" },
        note: { es: "Las 24 horas, en español e inglés. Necesita el número A.", en: "24 hours, English and Spanish. Needs the A-number." } }, // justice.gov/eoir
      { t: "text",
        label: { es: "Centros de detención en Georgia", en: "Detention centers in Georgia" },
        note: { es: "Stewart (Lumpkin), Irwin (Ocilla) y Folkston. Si usted no tiene estatus migratorio, no visite un centro en persona; use el teléfono o la videollamada.", en: "Stewart (Lumpkin), Irwin (Ocilla) and Folkston. If you do not have immigration status, do not visit a center in person; use phone or video calls." } }, // rescue.org
    ],
  },
  {
    id: "legal",
    h: { es: "Ayuda legal gratuita o de bajo costo", en: "Free or low-cost legal help" },
    intro: {
      es: "Solo un abogado o un representante acreditado por el Departamento de Justicia puede darle asesoría migratoria. Desconfíe de los «notarios».",
      en: "Only a lawyer or a Department of Justice accredited representative can give immigration legal advice. Be wary of “notarios.”",
    },
    items: [
      { t: "call", num: "404-471-1889",
        label: { es: "Latin American Association (Atlanta)", en: "Latin American Association (Atlanta)" },
        note: { es: "Servicios migratorios de bajo costo. Español e inglés.", en: "Low-cost immigration services. Spanish and English." } }, // immigrationadvocates.org, justice.gov/eoir
      { t: "call", num: "678-335-6040",
        label: { es: "Georgia Asylum and Immigration Network (GAIN)", en: "Georgia Asylum and Immigration Network (GAIN)" },
        note: { es: "Gratis para víctimas de delitos y persecución.", en: "Free for victims of crime and persecution." } }, // georgiacourts.gov
      { t: "call", num: "404-334-9170",
        label: { es: "Kids in Need of Defense (KIND), Atlanta", en: "Kids in Need of Defense (KIND), Atlanta" },
        note: { es: "Para menores sin compañía de un adulto. Con cita.", en: "For children without a parent or guardian. By appointment." } }, // justice.gov/eoir
      { t: "link", url: "https://advancingjustice-atlanta.org/legal-services",
        label: { es: "Asian Americans Advancing Justice–Atlanta", en: "Asian Americans Advancing Justice–Atlanta" },
        note: { es: "Representación ante la corte de inmigración y USCIS.", en: "Representation before immigration court and USCIS." } },
      { t: "link", url: "https://www.immigrationlawhelp.org/search?state=GA",
        label: { es: "Directorio nacional de ayuda legal (Georgia)", en: "National legal help directory (Georgia)" },
        note: { es: "Busque organizaciones por ciudad e idioma.", en: "Search organizations by city and language." } },
    ],
  },
  {
    id: "rapid",
    h: { es: "Línea comunitaria y consulado", en: "Community line and consulate" },
    items: [
      { t: "call", num: "770-457-5232",
        label: { es: "GLAHR: línea de ayuda (Georgia Latino Alliance for Human Rights)", en: "GLAHR hotline (Georgia Latino Alliance for Human Rights)" },
        note: { es: "Orientación y referidos si usted o su familia son maltratados o detenidos. Lunes a viernes, 9 am a 5 pm.", en: "Guidance and referrals if you or your family are mistreated or detained. Monday to Friday, 9 am to 5 pm." } }, // glahr.org
      { t: "call", num: "404-736-4141",
        label: { es: "Consulado de México en Atlanta: protección consular", en: "Mexican Consulate in Atlanta: consular protection" },
        note: { es: "Emergencias migratorias o penales, localización de personas y custodia. Información general: 404-266-2233.", en: "Immigration or criminal emergencies, locating people and custody. General information: 404-266-2233." } }, // consulmex.sre.gob.mx/atlanta
      { t: "text",
        label: { es: "Otros países", en: "Other countries" },
        note: { es: "Los consulados de otros países también ayudan a sus ciudadanos detenidos. Llame al consulado de su país y pida «protección consular».", en: "Other countries' consulates also help their detained citizens. Call your country's consulate and ask for “consular protection.”" } },
    ],
  },
  {
    id: "other",
    h: { es: "Otras emergencias", en: "Other emergencies" },
    items: [
      { t: "call", num: "911",
        label: { es: "Emergencia médica, incendio o peligro inmediato", en: "Medical emergency, fire or immediate danger" },
        note: { es: "Puede llamar sin importar su estatus migratorio.", en: "You can call regardless of immigration status." } },
      { t: "call", num: "866-363-4842",
        label: { es: "Georgia: línea contra la trata de personas", en: "Georgia human trafficking hotline" },
        note: { es: "Las 24 horas, anónima y confidencial.", en: "24 hours, anonymous and confidential." } }, // sos.ga.gov
      { t: "call", num: "1-800-323-8603",
        label: { es: "Denunciar abuso por parte de agentes o en detención (Inspector General de DHS)", en: "Report abuse by agents or in detention (DHS Inspector General)" },
        note: { es: "Para abuso en un centro de detención también sirve la línea de ICE: 1-888-351-4024.", en: "For abuse in a detention center the ICE line also works: 1-888-351-4024." } }, // ice.gov/contact
    ],
  },
];

const RIGHTS = {
  h: { es: "Conozca sus derechos", en: "Know your rights" },
  note: {
    es: "Estos derechos aplican sin importar su estatus migratorio. Esto es información general, no asesoría legal.",
    en: "These rights apply regardless of immigration status. This is general information, not legal advice.",
  },
  groups: [
    { h: { es: "En su casa", en: "At your home" }, pts: [
      { es: "No abra la puerta. Pregunte quién es y hable a través de la puerta.", en: "Do not open the door. Ask who it is and talk through the door." },
      { es: "Pida que pasen la orden por debajo de la puerta o la muestren en una ventana.", en: "Ask them to slide the warrant under the door or hold it up to a window." },
      { es: "Una orden judicial la firma un juez o magistrado y permite entrar. Una orden administrativa («orden de ICE») la firma un oficial de ICE o DHS y no permite entrar sin su permiso.", en: "A judicial warrant is signed by a judge or magistrate and allows entry. An administrative warrant (“ICE warrant”) is signed by an ICE or DHS officer and does not allow entry without your consent." },
      { es: "Si no hay orden judicial, diga claramente: «No doy permiso para entrar».", en: "If there is no judicial warrant, say clearly: “I do not consent to your entry.”" },
    ] },
    { h: { es: "En la calle o en el auto", en: "On the street or in a car" }, pts: [
      { es: "Tiene derecho a guardar silencio. No tiene que decir dónde nació ni cuál es su estatus.", en: "You have the right to remain silent. You do not have to say where you were born or your status." },
      { es: "Pregunte con calma: «¿Soy libre de irme?». Si le dicen que sí, váyase con calma.", en: "Ask calmly: “Am I free to leave?” If they say yes, leave calmly." },
      { es: "No corra, no se resista y no mienta. No muestre documentos falsos ni dé un nombre falso.", en: "Do not run, resist or lie. Do not show false documents or give a false name." },
    ] },
    { h: { es: "Si lo detienen", en: "If you are detained" }, pts: [
      { es: "No firme nada sin hablar con un abogado.", en: "Do not sign anything before talking to a lawyer." },
      { es: "Diga que quiere hablar con un abogado y que desea llamar a su familia.", en: "Say you want to speak with a lawyer and call your family." },
      { es: "Memorice el teléfono de una persona de confianza y el de un abogado.", en: "Memorize the phone number of a trusted person and of a lawyer." },
    ] },
  ],
  links: [
    { url: "https://www.ilrc.org/community-resources/know-your-rights-faq", label: { es: "Preguntas frecuentes sobre sus derechos (ILRC, en inglés)", en: "Know your rights FAQ (ILRC)" } },
    { url: "https://www.aclunc.org/our-work/know-your-rights/know-your-rights-if-ice-confronts-you", label: { es: "Si ICE se le acerca (ACLU; también en español)", en: "If ICE confronts you (ACLU; also in Spanish)" } },
    { url: "https://glahr.org/", label: { es: "GLAHR: materiales «Conozca sus derechos» y plan de preparación familiar", en: "GLAHR: Know Your Rights materials and family preparedness plan" } },
  ],
};

const PLAN = {
  h: { es: "Prepare a su familia", en: "Prepare your family" },
  pts: [
    { es: "Escriba y guarde en el teléfono de cada adulto: un abogado, una persona de confianza y el consulado de su país.", en: "Write down and save in every adult's phone: a lawyer, a trusted person and your country's consulate." },
    { es: "Guarde en un lugar seguro y conocido por su persona de confianza: pasaportes, actas de nacimiento de los niños, el número A, citas y papeles de la corte.", en: "Keep in a safe place your trusted person knows about: passports, children's birth certificates, A-number, court dates and papers." },
    { es: "Decida quién cuidaría a sus hijos si usted no puede, y avise a la escuela. Pregunte a un abogado por una autorización legal para esa persona.", en: "Decide who would care for your children if you cannot, and tell the school. Ask a lawyer about a legal authorization for that person." },
    { es: "Anote cuentas, pagos de renta y contactos de trabajo que alguien tendría que atender.", en: "List accounts, rent payments and work contacts that someone would have to handle." },
    { es: "Si tiene audiencia o cita con ICE, no falte sin hablar antes con un abogado. Avise a la corte si cambia de domicilio.", en: "If you have a court hearing or ICE check-in, do not miss it without talking to a lawyer first. Tell the court if you move." },
  ],
};
