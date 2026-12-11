"use strict";
// Shared renderer for the accordion pages (Ayuda on index.html, Seguridad on seguridad.html).
// sections: [{id, h:{es,en}, blocks:[{k:"p"|"say"|"list"|"calls"|"links", ...}]}]
function renderHelp(root, sections, L, state) {
  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  root.replaceChildren();
  for (const sec of sections) {
    const d = document.createElement("details");
    d.className = "helpbox";
    d.name = "help";
    d.open = sec.id === state.open;
    d.addEventListener("toggle", () => { if (d.open) state.open = sec.id; else if (state.open === sec.id) state.open = null; });
    d.append(mk("summary", null, sec.h[L]));
    const body = mk("div", "helpbody");

    for (const b of sec.blocks) {
      if (b.k === "p") {
        body.append(mk("p", b.small ? "muted small" : "helpp", b[L]));
      } else if (b.k === "say") {
        body.append(mk("h4", null, b.title[L]));
        for (const it of b.items) {
          const q = mk("div", "say");
          q.append(mk("b", null, it[L]), mk("span", null, it.hint[L]));
          body.append(q);
        }
      } else if (b.k === "list") {
        if (b.title) body.append(mk("h4", null, b.title[L]));
        const ul = mk("ul", "list helplist");
        b.pts.forEach((p) => ul.append(mk("li", null, p[L])));
        body.append(ul);
      } else if (b.k === "calls") {
        const ul = mk("ul", "reslist");
        for (const it of b.items) {
          const li = mk("li");
          li.append(mk("b", null, it.label[L]));
          if (it.note) li.append(mk("span", "note", it.note[L]));
          if (it.t === "call") {
            const a = mk("a", "btn call", (L === "es" ? "Llamar · " : "Call · ") + it.num);
            a.href = "tel:" + it.num.replace(/[^0-9+]/g, "");
            a.setAttribute("aria-label", `${L === "es" ? "Llamar" : "Call"} ${it.label[L]}: ${it.num}`);
            li.append(a);
          } else {
            const a = mk("a", "btn", L === "es" ? "Abrir sitio web" : "Open website");
            a.href = it.url; a.rel = "noopener"; a.target = "_blank";
            a.setAttribute("aria-label", it.label[L]);
            li.append(a);
          }
          ul.append(li);
        }
        body.append(ul);
      } else if (b.k === "links") {
        body.append(mk("h4", null, L === "es" ? "Para leer más" : "Read more"));
        const lk = mk("ul", "linklist");
        for (const l of b.items) {
          const li = mk("li"); const a = mk("a", null, l.label[L]);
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
