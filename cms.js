// Seiten aus Bausteinen: Anzeige
const safeUrl = u => /^(#|https:\/\/)/.test(u || "") ? u : "#";
const paras = t => String(t || "").split("\n").filter(Boolean).map(x => h("p", "", ...richNodes(x)));
function renderBlocks(blocks, slug, base = "#/c/") {
  return (Array.isArray(blocks) ? blocks : []).flatMap(b => {
    switch (b.type) {
      case "heading": return [h("h2", "cms-h", b.text || "")];
      case "text": return paras(b.text);
      case "box": return [h("div", "panel cms-box", h("h3", "", b.title || ""), ...paras(b.text))];
      case "divider": return [h("hr", "div-line")];
      case "spacer": { const s = h("div"); s.style.height = Math.min(Math.max(+b.size || 24, 4), 240) + "px"; return [s]; }
      case "button": return [link(safeUrl(b.url), b.text || "Link", "btn")];
      case "quiz": return [quizPlay(b.slug)];
      case "results": return [quizResults(b.slug)];
      case "qr": return qrBlock(base + slug);
      default: return typeof renderExtra === "function" ? renderExtra(b) : [];
    }
  });
}

function customPage(slug) {
  const el = shell({ logo: "ideen", title: "…" });
  db.from("site_pages").select("title, logo, blocks").eq("slug", slug).maybeSingle().then(({ data }) => {
    if (!data) return el.replaceChildren(pageTitle({ logo: "ideen", title: "Nicht gefunden" }, "h1"), h("p", "muted", "Diese Seite gibt es nicht oder sie ist noch ein Entwurf."));
    el.replaceChildren(pageTitle({ logo: LOGOS.includes(data.logo) ? data.logo : "ideen", title: data.title }, "h1"), ...renderBlocks(data.blocks, slug));
  });
  return el;
}

async function addCustomTiles(map) {
  const { data } = await db.from("site_pages").select("slug, title, logo, grp").eq("custom", true).eq("published", true).order("position");
  (data || []).forEach(p => {
    const t = map[p.grp];
    if (!t) return;
    const a = link("#/c/" + p.slug, "", "tile");
    a.append(pageTitle({ logo: LOGOS.includes(p.logo) ? p.logo : "ideen", title: p.title }, "div"), h("p", "", "Seite"));
    t.append(a);
  });
}
