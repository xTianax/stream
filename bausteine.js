// Zusätzliche Bausteine: Bilder, Tabelle, Spalten, Präsentation, Hinweis, Aufklapp-Liste, Ablauf, Kennzahlen
const httpsOnly = u => /^https:\/\//.test(u || "");
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ppt: "application/vnd.ms-powerpoint" };

async function uploadMedia(file, folder) {
  const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!MIME[ext]) throw new Error("Dateityp nicht erlaubt");
  const path = folder + "/" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  const { error } = await db.storage.from("media").upload(path, file, { contentType: MIME[ext], cacheControl: "31536000" });
  if (error) throw error;
  return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file), s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  if (s === 1 && file.size < 1.5e6) return file;
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, file.type, 0.85));
  return blob && blob.size < file.size ? new File([blob], file.name, { type: file.type }) : file;
}

// ---------- Anzeige ----------
function lightbox(items, start) {
  let i = start;
  const d = h("dialog", "lightbox"), img = h("img"), cap = h("p", "muted");
  const show = k => { i = (k + items.length) % items.length; img.src = items[i].url; img.alt = items[i].cap || ""; cap.textContent = items[i].cap || ""; };
  d.append(img, cap, btn("‹", () => show(i - 1), "ghost lb prev"), btn("›", () => show(i + 1), "ghost lb next"), btn("✕", () => d.close(), "ghost lb close"));
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onkeydown = e => { if (e.key === "ArrowLeft") show(i - 1); if (e.key === "ArrowRight") show(i + 1); };
  d.onclose = () => d.remove();
  document.body.append(d); show(i); d.showModal();
}
function renderExtra(b) {
  switch (b.type) {
    case "images": {
      const items = (b.items || []).filter(x => httpsOnly(x.url)), g = h("div", "gal gal-" + (b.layout || "grid2"));
      items.forEach((x, i) => {
        const img = h("img"); img.src = x.url; img.alt = x.cap || ""; img.loading = "lazy";
        const f = h("figure", "gimg", img, ...(x.cap ? [h("figcaption", "", x.cap)] : [])); f.onclick = () => lightbox(items, i); g.append(f);
      });
      return items.length ? [g] : [];
    }
    case "table": {
      const rows = Array.isArray(b.rows) ? b.rows : [], t = h("table", "cms-table");
      rows.forEach((r, ri) => t.append(h("tr", "", ...r.map(c => h(b.header && ri === 0 ? "th" : "td", "", ...richNodes(String(c)))))));
      return [h("div", "tscroll", t)];
    }
    case "columns": {
      const n = Math.min(Math.max(+b.count || 2, 2), 4);
      return [h("div", "cols cols-" + n, ...(b.cols || []).slice(0, n).map(c => h("div", "colx", ...(c.title ? [h("h3", "", c.title)] : []), ...paras(c.text))))];
    }
    case "ppt": {
      const u = b.url || "";
      if (!httpsOnly(u)) return [h("p", "muted", "Keine Präsentation hinterlegt.")];
      const pdf = /\.pdf(\?|$)/i.test(u), src = /\.pptx?(\?|$)/i.test(u) ? "https://view.officeapps.live.com/op/embed.aspx?src=" + encodeURIComponent(u) : u;
      const fr = h("iframe"); fr.src = src; fr.title = b.title || "Präsentation"; fr.allowFullscreen = true; fr.loading = "lazy"; fr.referrerPolicy = "no-referrer";
      if (!pdf) fr.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-forms");
      const box = h("div", "pptbox", fr);
      box.append(btn("Vollbild", () => box.requestFullscreen && box.requestFullscreen(), "ghost sm fs"));
      return [...(b.title ? [h("h3", "", b.title)] : []), box, link(u, "Datei öffnen", "inl")];
    }
    case "callout": {
      const L = { info: "Hinweis", merke: "Merke", achtung: "Achtung", tipp: "Tipp" }, k = L[b.kind] ? b.kind : "info";
      return [h("div", "callout k-" + k, h("b", "clabel", L[k] + (b.title ? " · " + b.title : "")), ...paras(b.text))];
    }
    case "accordion": return [h("div", "acc", ...(b.items || []).map(x => h("details", "", h("summary", "", x.title || ""), h("div", "accbody", ...paras(x.text)))))];
    case "steps": return [h("ol", "steps", ...(b.items || []).map(x => h("li", "", h("b", "", x.title || ""), ...paras(x.text))))];
    case "facts": return [h("div", "facts2", ...(b.items || []).map(x => h("div", "", h("b", "", x.value || ""), h("small", "", x.label || ""))))];
    default: return typeof renderExtra2 === "function" ? renderExtra2(b) : [];
  }
}

// ---------- Editor ----------
function listUI(arr, fields, blank, addLabel) {
  const box = h("div"), paint = () => box.replaceChildren(...arr.map((it, i) => h("div", "litem",
    ...fields.map(([k, lab, kind]) => field(lab, kind === "area" ? area(it[k], v => it[k] = v) : input(it[k], v => it[k] = v))),
    h("div", "lctl", btn("↑", () => { move(arr, i, -1); paint(); }, "ghost sm"), btn("↓", () => { move(arr, i, 1); paint(); }, "ghost sm"), btn("✕", () => { arr.splice(i, 1); paint(); }, "ghost sm")))),
    btn(addLabel, () => { arr.push({ ...blank }); paint(); }, "ghost sm"));
  paint();
  return box;
}
const fileInput = (accept, multiple) => { const f = h("input"); f.type = "file"; f.accept = accept; f.multiple = !!multiple; return f; };

Object.assign(BLOCK_DEF, {
  images: { name: "Bilder", f: [], init: () => ({ items: [], layout: "grid2" }), ui: b => {
    const list = h("div", "gthumbs"), status = h("small", "muted");
    const paint = () => list.replaceChildren(...b.items.map((x, i) => { const img = h("img"); img.src = x.url; const c = input(x.cap, v => x.cap = v); c.placeholder = "Bildunterschrift (optional)";
      return h("div", "gt", img, h("div", "", c, h("div", "lctl", btn("↑", () => { move(b.items, i, -1); paint(); }, "ghost sm"), btn("↓", () => { move(b.items, i, 1); paint(); }, "ghost sm"), btn("✕", () => { b.items.splice(i, 1); paint(); }, "ghost sm")))); }));
    const file = fileInput("image/jpeg,image/png,image/gif,image/webp", true);
    file.onchange = async () => {
      for (const f of [...file.files]) {
        status.textContent = "Lade " + f.name + " …";
        try {
          if (!/^image\/(jpeg|png|gif|webp)$/.test(f.type)) throw new Error("nur JPEG, PNG, GIF und WebP");
          b.items.push({ url: await uploadMedia(await shrink(f), "bilder"), cap: "" }); paint();
        } catch (e) { status.textContent = f.name + ": " + (e.message || e); return; }
      }
      status.textContent = "Fertig."; file.value = "";
    };
    paint();
    return h("div", "", field("Anordnung", select([["row", "Nebeneinander"], ["column", "Untereinander"], ["grid2", "Raster mit 2 Spalten (2x2, 2x3 …)"], ["grid3", "Raster mit 3 Spalten (3x2 …)"], ["grid4", "Raster mit 4 Spalten"], ["slider", "Karussell zum Wischen"]], b.layout, v => b.layout = v)),
      field("Bilder hochladen (mehrere möglich)", file), status, list);
  } },
  table: { name: "Tabelle", f: [], init: () => ({ rows: [["", ""], ["", ""]], header: true }), ui: b => {
    const grid = h("div", "tgrid"), paint = () => { grid.style.gridTemplateColumns = "repeat(" + b.rows[0].length + ",minmax(6rem,1fr))"; grid.replaceChildren(...b.rows.flatMap((r, ri) => r.map((c, ci) => input(c, v => b.rows[ri][ci] = v)))); };
    paint();
    return h("div", "", check("Erste Zeile ist Kopfzeile", b.header, v => b.header = v), grid, h("div", "",
      btn("+ Zeile", () => { b.rows.push(b.rows[0].map(() => "")); paint(); }, "ghost sm"), btn("+ Spalte", () => { b.rows.forEach(r => r.push("")); paint(); }, "ghost sm"),
      btn("− Zeile", () => { if (b.rows.length > 1) { b.rows.pop(); paint(); } }, "ghost sm"), btn("− Spalte", () => { if (b.rows[0].length > 1) { b.rows.forEach(r => r.pop()); paint(); } }, "ghost sm")));
  } },
  columns: { name: "Text in Spalten", f: [], init: () => ({ count: 2, cols: [{ title: "", text: "" }, { title: "", text: "" }] }), ui: b => {
    const list = h("div"), paint = () => { while (b.cols.length < b.count) b.cols.push({ title: "", text: "" });
      list.replaceChildren(...b.cols.slice(0, b.count).map((c, i) => h("div", "litem", field("Spalte " + (i + 1) + " · Überschrift", input(c.title, v => c.title = v)), field("Text", area(c.text, v => c.text = v))))); };
    paint();
    return h("div", "", field("Anzahl der Spalten", select([["2", "2 Spalten"], ["3", "3 Spalten"], ["4", "4 Spalten"]], String(b.count), v => { b.count = +v; paint(); })), list);
  } },
  ppt: { name: "Präsentation (PowerPoint)", f: [], init: () => ({ url: "", title: "" }), ui: b => {
    const status = h("small", "muted", b.url ? "Datei hinterlegt." : ""), urlIn = input(b.url, v => b.url = v), file = fileInput(".pptx,.ppt,.pdf");
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      const ext = f.name.split(".").pop().toLowerCase();
      if (!["pptx", "ppt", "pdf"].includes(ext)) return status.textContent = "Nur PPTX, PPT oder PDF.";
      if (f.size > 10 * 1024 * 1024) return status.textContent = "Die Datei ist größer als 10 MB.";
      status.textContent = "Lade hoch …";
      try { b.url = await uploadMedia(f, "praesentationen"); urlIn.value = b.url; status.textContent = "Hochgeladen."; } catch (e) { status.textContent = e.message || String(e); }
    };
    return h("div", "", field("Titel (optional)", input(b.title, v => b.title = v)), field("Datei hochladen (PPTX, PPT oder PDF, bis 10 MB)", file), status, field("oder Adresse (https://…) einer Datei oder eines Einbettungs-Links", urlIn));
  } },
  callout: { name: "Hinweis-Kasten", f: [], init: () => ({ kind: "info", title: "", text: "" }), ui: b => h("div", "",
    field("Art", select([["info", "Hinweis"], ["merke", "Merke"], ["achtung", "Achtung"], ["tipp", "Tipp"]], b.kind, v => b.kind = v)),
    field("Titel (optional)", input(b.title, v => b.title = v)), field("Text", area(b.text, v => b.text = v))) },
  accordion: { name: "Aufklapp-Liste", f: [], init: () => ({ items: [{ title: "", text: "" }] }), ui: b => listUI(b.items, [["title", "Titel"], ["text", "Text", "area"]], { title: "", text: "" }, "+ Eintrag") },
  steps: { name: "Ablauf in Schritten", f: [], init: () => ({ items: [{ title: "", text: "" }] }), ui: b => listUI(b.items, [["title", "Schritt"], ["text", "Beschreibung", "area"]], { title: "", text: "" }, "+ Schritt") },
  facts: { name: "Kennzahlen", f: [], init: () => ({ items: [{ value: "", label: "" }] }), ui: b => listUI(b.items, [["value", "Wert (z. B. 60–100)"], ["label", "Beschriftung"]], { value: "", label: "" }, "+ Kennzahl") }
});
