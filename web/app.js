"use strict";
const DATA_URL = window.TECOLOTE_DATA_URL || "data.json";
// Must match NTFY_TOPIC_PREFIX on the server (config.js is generated from it).
const TOPIC_PREFIX = window.TECOLOTE_TOPIC_PREFIX || "ga";
const NTFY_URL = (window.TECOLOTE_NTFY_URL || "https://ntfy.sh").replace(/\/$/, "");
const STORE_KEY = "tecolote.counties";
const STALE_MINUTES = 20;

const EN = {
  tagline: "Icy conditions: know before you go.", updated: "Updated",
  metro: "CURRENT LEVEL · METRO ATLANTA", live: "Live sightings", live_link: "See the map on iceout.org →",
  by_county: "Level by county", county_note: "Last 72 hours · county level, never addresses",
  legend: "Low: normal activity · Moderate: one signal · Elevated: signals agree · High: confirmed by several sources",
  signals: "Recent signals", risk_h: "Highest-risk times", risk1: "Early morning at home, 5–8 am",
  risk2: "ICE check-in appointments", risk3: "Immigration court hearings", risk4: "Traffic stops in counties where local police work with ICE (287(g)*)",
  note287: "* 287(g): this county's police or sheriff has an agreement to help ICE with immigration matters, in the jail and, in some cases, on the street.",
  alerts_h: "Get alerts for your counties", alerts_p: "No account, no name, no phone number. Check the counties you care about and subscribe to each in the free ntfy app.",
  metro_group: "Metro Atlanta", all_metro: "All of metro Atlanta", other_h: "Other Georgia counties",
  res_link: "Help", rights_h: "Know your rights", rights_p: "What to say if ICE comes to your door →",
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

const TXT = {
  es: { none: "Marque uno o más condados.", open: "Abrir en ntfy", copy: "Copiar lista de temas", copied: "Copiado",
        search: "Buscar condado", picked: (n) => `${n} ${n === 1 ? "condado" : "condados"}`,
        how: "Toque «Abrir en ntfy» en cada uno, o copie los temas y péguelos en la app ntfy (Suscribirse a un tema)." },
  en: { none: "Check one or more counties.", open: "Open in ntfy", copy: "Copy topic list", copied: "Copied",
        search: "Search counties", picked: (n) => `${n} ${n === 1 ? "county" : "counties"}`,
        how: "Tap “Open in ntfy” for each one, or copy the topics and paste them into the ntfy app (Subscribe to topic)." },
};

const ES = {};
document.querySelectorAll("[data-i18n]").forEach((el) => { ES[el.dataset.i18n] = el.textContent; });
let lang = "es";
let data = null;
let allCounties = null; // from counties.json: every Georgia county, for the alert picker

// Selected counties stay on this device only (never sent anywhere).
let selected = new Set();
try { selected = new Set(JSON.parse(localStorage.getItem(STORE_KEY) || "[]")); } catch (e) { /* storage unavailable */ }
function saveSelected() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...selected])); } catch (e) { /* ignore */ }
}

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
  renderResources();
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
    .filter((c) => c.metro || c.level_n > 0 || selected.has(c.fips))
    .sort((a, b) => b.level_n - a.level_n || a.name.localeCompare(b.name));
  for (const c of shown) {
    const t = el("div", `tile lvl-${c.level_n}${selected.has(c.fips) ? " mine" : ""}`);
    t.append(el("b", null, c.name), el("span", null, LEVEL[lang][c.level] + (c.is_287g ? " · 287(g)*" : "")));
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

  if (!$("metro-boxes").children.length) buildPicker();
  $("county-filter").placeholder = TXT[lang].search;
  $("county-filter").setAttribute("aria-label", TXT[lang].search);
  renderPicked();
}

let openHelp = "rights";

function renderResources() {
  const L = lang;
  $("res-title").textContent = L === "es" ? "Ayuda y recursos" : "Help and resources";
  $("res-sub").textContent = L === "es" ? "Toque un tema para abrirlo." : "Tap a topic to open it.";
  const root = $("res-groups");
  root.replaceChildren();

  for (const sec of HELP) {
    const d = document.createElement("details");
    d.className = "helpbox";
    d.name = "help";
    d.open = sec.id === openHelp;
    d.addEventListener("toggle", () => { if (d.open) openHelp = sec.id; else if (openHelp === sec.id) openHelp = null; });
    d.append(el("summary", null, sec.h[L]));
    const body = el("div", "helpbody");

    for (const b of sec.blocks) {
      if (b.k === "p") {
        body.append(el("p", b.small ? "muted small" : "helpp", b[L]));
      } else if (b.k === "say") {
        body.append(el("h4", null, b.title[L]));
        for (const it of b.items) {
          const q = el("div", "say");
          q.append(el("b", null, it[L]), el("span", null, it.hint[L]));
          body.append(q);
        }
      } else if (b.k === "list") {
        if (b.title) body.append(el("h4", null, b.title[L]));
        const ul = el("ul", "list helplist");
        b.pts.forEach((p) => ul.append(el("li", null, p[L])));
        body.append(ul);
      } else if (b.k === "calls") {
        const ul = el("ul", "reslist");
        for (const it of b.items) {
          const li = el("li");
          li.append(el("b", null, it.label[L]));
          if (it.note) li.append(el("span", "note", it.note[L]));
          if (it.t === "call") {
            const a = el("a", "btn call", (L === "es" ? "Llamar · " : "Call · ") + it.num);
            a.href = "tel:" + it.num.replace(/[^0-9+]/g, "");
            a.setAttribute("aria-label", `${L === "es" ? "Llamar" : "Call"} ${it.label[L]}: ${it.num}`);
            li.append(a);
          } else {
            const a = el("a", "btn", L === "es" ? "Abrir sitio web" : "Open website");
            a.href = it.url; a.rel = "noopener"; a.target = "_blank";
            a.setAttribute("aria-label", it.label[L]);
            li.append(a);
          }
          ul.append(li);
        }
        body.append(ul);
      } else if (b.k === "links") {
        body.append(el("h4", null, L === "es" ? "Para leer más" : "Read more"));
        const lk = el("ul", "linklist");
        for (const l of b.items) {
          const li = el("li"); const a = el("a", null, l.label[L]);
          a.href = l.url; a.rel = "noopener"; a.target = "_blank";
          li.append(a); lk.append(li);
        }
        body.append(lk);
      }
    }
    d.append(body);
    root.append(d);
  }
}

function pickerCounties() { return allCounties || data.counties; }

function checkbox(c) {
  const lab = el("label", "chk");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.value = c.fips;
  box.checked = selected.has(c.fips);
  box.addEventListener("change", () => {
    box.checked ? selected.add(c.fips) : selected.delete(c.fips);
    saveSelected(); syncMetroAll(); renderPicked(); render();
  });
  lab.append(box, el("span", null, c.name.replace(/ County$/, "")));
  lab.dataset.name = c.name.toLowerCase();
  return lab;
}

function buildPicker() {
  const byName = (a, b) => a.name.localeCompare(b.name);
  const metro = pickerCounties().filter((c) => c.metro).sort(byName);
  const other = pickerCounties().filter((c) => !c.metro).sort(byName);
  $("metro-boxes").replaceChildren(...metro.map(checkbox));
  $("other-boxes").replaceChildren(...other.map(checkbox));
  $("metro-all").addEventListener("change", (e) => {
    for (const c of metro) e.target.checked ? selected.add(c.fips) : selected.delete(c.fips);
    document.querySelectorAll("#metro-boxes input").forEach((b) => { b.checked = e.target.checked; });
    saveSelected(); renderPicked(); render();
  });
  $("county-filter").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll("#other-boxes label").forEach((l) => { l.hidden = q && !l.dataset.name.includes(q); });
  });
  if (other.some((c) => selected.has(c.fips))) document.querySelector("details.others").open = true;
  syncMetroAll();
}

function syncMetroAll() {
  const boxes = [...document.querySelectorAll("#metro-boxes input")];
  const n = boxes.filter((b) => b.checked).length;
  $("metro-all").checked = boxes.length > 0 && n === boxes.length;
  $("metro-all").indeterminate = n > 0 && n < boxes.length;
}

function renderPicked() {
  const box = $("picked");
  box.replaceChildren();
  const chosen = pickerCounties().filter((c) => selected.has(c.fips)).sort((a, b) => a.name.localeCompare(b.name));
  if (!chosen.length) { box.append(el("p", "muted small", TXT[lang].none)); return; }
  const topics = chosen.map((c) => `${TOPIC_PREFIX}-${c.fips}`);
  const list = el("ul");
  chosen.forEach((c, i) => {
    const li = el("li");
    const left = el("span");
    left.append(el("b", null, c.name + " "), el("code", null, topics[i]));
    const a = el("a", "btn", TXT[lang].open);
    a.href = `${NTFY_URL}/${topics[i]}`;
    a.rel = "noopener"; a.target = "_blank";
    li.append(left, a);
    list.append(li);
  });
  const copy = el("button", "btn", TXT[lang].copy);
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(topics.join("\n")); copy.textContent = TXT[lang].copied; }
    catch (e) { copy.textContent = topics.join(", "); }
    setTimeout(() => { copy.textContent = TXT[lang].copy; }, 2500);
  });
  box.append(el("b", null, TXT[lang].picked(chosen.length)), list, copy, el("p", "muted small", TXT[lang].how));
}

async function loadCounties() {
  try {
    const r = await fetch("counties.json");
    if (r.ok) { allCounties = await r.json(); $("metro-boxes").replaceChildren(); $("other-boxes").replaceChildren(); render(); }
  } catch (e) { /* picker falls back to the counties in data.json */ }
}

async function load() {
  try {
    const r = await fetch(DATA_URL, { cache: "no-store" });
    if (r.ok) { data = await r.json(); render(); }
  } catch (e) { /* keep last good data on screen */ }
}

$("lang-es").addEventListener("click", () => setLang("es"));
$("lang-en").addEventListener("click", () => setLang("en"));
renderResources(); // does not depend on data.json, so help stays visible if the feed is down
loadCounties();
load();
setInterval(load, 60000);
