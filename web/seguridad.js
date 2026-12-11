"use strict";
const $ = (id) => document.getElementById(id);
const T = {
  es: { tag: "Seguridad en la calle y en el teléfono", title: "Seguridad", sub: "Toque un tema para abrirlo.", back: "Inicio", priv: "Privacidad", foot: "Esta página no recopila datos personales. Es información general, no consejo legal." },
  en: { tag: "Safety on the street and on your phone", title: "Safety", sub: "Tap a topic to open it.", back: "Home", priv: "Privacy", foot: "This page collects no personal data. It is general information, not legal advice." },
};
let lang = "es";
try { if (localStorage.getItem("tecolote.lang") === "en") lang = "en"; } catch (e) { /* storage unavailable */ }
const state = { open: "recognize" };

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
  $("priv-link").textContent = T[l].priv;
  document.title = "Tecolote · " + T[l].title;
  renderHelp($("res-groups"), SAFETY, l, state);
}
$("lang-es").addEventListener("click", () => setLang("es"));
$("lang-en").addEventListener("click", () => setLang("en"));
setLang(lang);
