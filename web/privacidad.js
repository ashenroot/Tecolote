"use strict";
const $ = (id) => document.getElementById(id);
const T = {
  es: { tag: "Su privacidad", title: "Privacidad", sub: "Toque un tema para abrirlo.", back: "Inicio", foot: "Información general, no consejo legal." },
  en: { tag: "Your privacy", title: "Privacy", sub: "Tap a topic to open it.", back: "Home", foot: "General information, not legal advice." },
};
let lang = "es";
try { if (localStorage.getItem("tecolote.lang") === "en") lang = "en"; } catch (e) { /* storage unavailable */ }
const state = { open: "basics" };

let ntfyHost = "ntfy.sh";
try { ntfyHost = new URL(window.TECOLOTE_NTFY_URL || "https://ntfy.sh").host; } catch (e) { /* keep default */ }
const fill = (o) => (typeof o === "string" ? o.replaceAll("{ntfy}", ntfyHost) : o);
const view = PRIVACY.map((s) => ({
  ...s,
  blocks: s.blocks.map((b) => ({
    ...b,
    es: fill(b.es), en: fill(b.en),
    pts: b.pts && b.pts.map((p) => ({ es: fill(p.es), en: fill(p.en) })),
  })),
}));

function setLang(l) {
  lang = l;
  try { localStorage.setItem("tecolote.lang", l); } catch (e) { /* ignore */ }
  document.documentElement.lang = l;
  $("lang-es").setAttribute("aria-pressed", String(l === "es"));
  $("lang-en").setAttribute("aria-pressed", String(l === "en"));
  $("sec-tag").textContent = T[l].tag;
  $("res-title").textContent = T[l].title;
  $("res-sub").textContent = T[l].sub;
  $("back-link").textContent = T[l].back;
  $("foot1").textContent = T[l].foot;
  document.title = "Tecolote · " + T[l].title;
  renderHelp($("res-groups"), view, l, state);
}
$("lang-es").addEventListener("click", () => setLang("es"));
$("lang-en").addEventListener("click", () => setLang("en"));
setLang(lang);
