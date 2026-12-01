"use strict";
const DATA_URL = window.TECOLOTE_DATA_URL || "data.json";
// Must match NTFY_TOPIC_PREFIX on the server.
const TOPIC_PREFIX = "ga";
const STALE_MINUTES = 20;

const EN = {
  subtitle: "Immigration enforcement activity in Georgia", updated: "Updated",
  metro: "CURRENT LEVEL · METRO ATLANTA", live: "Live sightings", live_link: "See the map on iceout.org →",
  by_county: "Level by county", county_note: "Last 72 hours · county level, never addresses",
  legend: "Low: normal activity · Moderate: one signal · Elevated: signals agree · High: confirmed by several sources",
  signals: "Recent signals", risk_h: "Highest-risk times", risk1: "Early morning at home, 5–8 am",
  risk2: "ICE check-in appointments", risk3: "Immigration court hearings", risk4: "Traffic stops in 287(g) counties",
  alerts_h: "Get alerts for your county", alerts_p: "No account, no name, no phone number. Use the free ntfy app and subscribe to your county's topic.",
  county: "County", topic: "Topic", rights_h: "Know your rights",
  r1: "Do not open the door without a warrant signed by a judge", r2: "You have the right to remain silent",
  r3: "Do not sign anything without talking to a lawyer", hotline: "Rapid response line",
  f1: "Sources: public news and official statements. More sources coming.",
  f2: "We collect no personal data. We show no photos or identities of agents. Detailed data is deleted after 72 hours.",
};
const LEVEL = {
  es: { bajo: "Bajo", moderado: "Moderado", elevado: "Elevado", alto: "Alto" },
  en: { bajo: "Low", moderado: "Moderate", elevado: "Elevated", alto: "High" },
};
const TYPE = {
  es: { raid: "Redada u operativo", checkpoint: "Retén", arrest: "Arrestos", sighting: "Avistamiento", operation_announced: "Operación anunciada" },
  en: { raid: "Raid or operation", checkpoint: "Checkpoint", arrest: "Arrests", sighting: "Sighting", operation_announced: "Announced operation" },
};
const CLASS = {
  es: { official: "comunicado oficial", news: "noticias", aircraft: "datos de vuelo", social: "redes sociales", consulate: "consulado", civic: "aviso local", calls: "llamadas públicas", roads: "tráfico" },
  en: { official: "official statement", news: "news", aircraft: "flight data", social: "social media", consulate: "consulate", civic: "local notice", calls: "public call log", roads: "traffic" },
};
const TIER = { es: { alta: "Alta", media: "Media", baja: "Sin confirmar" }, en: { alta: "High", media: "Medium", baja: "Unconfirmed" } };
const NOTE = {
  es: (names) => names.length ? `Señales en: ${names.join(", ")}.` : "Sin señales recientes en el área metro.",
  en: (names) => names.length ? `Signals in: ${names.join(", ")}.` : "No recent signals in the metro area.",
  stale: { es: "Los datos no se han actualizado recientemente.", en: "Data has not updated recently." },
};

const ES = {};
document.querySelectorAll("[data-i18n]").forEach((el) => { ES[el.dataset.i18n] = el.textContent; });
let lang = "es";
let data = null;

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function fmtTime(iso) {
  return new Date(iso).toLocaleString(lang === "es" ? "es-US" : "en-US",
    { weekday: "short", hour: "numeric", minute: "2-digit" });
}

function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
  $("lang-es").setAttribute("aria-pressed", String(l === "es"));
  $("lang-en").setAttribute("aria-pressed", String(l === "en"));
  document.querySelectorAll("[data-i18n]").forEach((n) => {
    n.textContent = (l === "en" ? EN : ES)[n.dataset.i18n] ?? n.textContent;
  });
  render();
}

function render() {
  if (!data) return;
  const ageMin = (Date.now() - Date.parse(data.generated_at)) / 60000;
  $("updated").textContent = fmtTime(data.generated_at);

  $("banner").className = `banner lvl-${data.metro.level_n}`;
  $("metro-level").textContent = LEVEL[lang][data.metro.level];
  $("metro-note").textContent = NOTE[lang](data.metro.counties) + (ageMin > STALE_MINUTES ? " " + NOTE.stale[lang] : "");

  const grid = $("counties");
  grid.replaceChildren();
  const shown = data.counties
    .filter((c) => c.metro || c.level_n > 0)
    .sort((a, b) => b.level_n - a.level_n || a.name.localeCompare(b.name));
  for (const c of shown) {
    const t = el("div", `tile lvl-${c.level_n}`);
    t.append(el("b", null, c.name), el("span", null, LEVEL[lang][c.level] + (c.is_287g ? " · 287(g)" : "")));
    grid.append(t);
  }

  const list = $("signals");
  list.replaceChildren();
  if (!data.signals.length) list.append(el("li", "muted", lang === "es" ? "Sin señales en las últimas 72 horas." : "No signals in the last 72 hours."));
  for (const s of data.signals) {
    const li = el("li");
    const head = el("div");
    head.append(el("span", `pill t-${s.tier}`, TIER[lang][s.tier]), el("b", null, TYPE[lang][s.type] ?? s.type));
    li.append(head, el("div", "meta", `${s.county} · ${fmtTime(s.observed_at)} · ${CLASS[lang][s.class] ?? s.class}`));
    list.append(li);
  }

  const pick = $("county-pick");
  if (!pick.options.length) {
    for (const c of [...data.counties].sort((a, b) => a.name.localeCompare(b.name))) {
      pick.append(new Option(c.name, c.fips));
    }
    pick.addEventListener("change", () => { $("topic").textContent = `${TOPIC_PREFIX}-${pick.value}`; });
    pick.dispatchEvent(new Event("change"));
  }
}

async function load() {
  try {
    const r = await fetch(DATA_URL, { cache: "no-store" });
    if (r.ok) { data = await r.json(); render(); }
  } catch (e) { /* keep last good data on screen */ }
}

$("lang-es").addEventListener("click", () => setLang("es"));
$("lang-en").addEventListener("click", () => setLang("en"));
load();
setInterval(load, 60000);
