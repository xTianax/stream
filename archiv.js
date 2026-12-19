// Archiv im Server-Design: Server (Kategorien) mit Modulen (Themenseiten)
function archivUebersicht() {
  const wrap = h("div", "racks");
  const el = shell({ logo: "archiv", title: "Archiv" }, wrap);
  el.classList.add("wide");
  Promise.all([
    db.from("archive_servers").select("id, title, description, logo").eq("published", true).order("position"),
    db.from("archive_modules").select("id, server_id, title, summary, logo").eq("published", true).order("position")
  ]).then(([s, m]) => {
    if (s.error || !s.data.length) return wrap.replaceChildren(h("p", "muted", "Noch keine Server vorhanden."));
    wrap.replaceChildren(...s.data.map((srv, i) => {
      const mods = (m.data || []).filter(x => x.server_id === srv.id);
      const rack = h("section", "rack", h("div", "rack-head", h("span", "led"), h("b", "", "SRV-" + String(i + 1).padStart(2, "0")),
        h("span", "rname", srv.title), h("small", "", mods.length + " Module")), h("p", "rdesc", srv.description));
      mods.forEach(mm => {
        const a = link("#/archiv/" + mm.id, "", "blade");
        a.append(h("span", "led"), svgEl(LOGOS.includes(mm.logo) ? mm.logo : "skripte", "blogo"), h("div", "btxt", h("b", "", mm.title), h("small", "", mm.summary)));
        rack.append(a);
      });
      if (!mods.length) rack.append(h("div", "slot"));
      return rack;
    }));
  });
  return el;
}

function archivModul(id) {
  const el = shell({ logo: "archiv", title: "…" });
  db.from("archive_modules").select("title, logo, blocks, archive_servers(title)").eq("id", id).maybeSingle().then(({ data }) => {
    if (!data) return el.replaceChildren(pageTitle({ logo: "archiv", title: "Nicht gefunden" }, "h1"), link("#/archiv", "Zum Archiv", "inl"));
    el.replaceChildren(pageTitle({ logo: LOGOS.includes(data.logo) ? data.logo : "skripte", title: data.title }, "h1"),
      h("p", "muted", link("#/archiv", "Archiv", "inl"), data.archive_servers ? " · " + data.archive_servers.title : ""),
      ...renderBlocks(data.blocks, id, "#/archiv/"));
  });
  return el;
}

// Bausteine-Editor für Module
function blocksUI(obj, quizOpts) {
  if (!Array.isArray(obj.blocks)) obj.blocks = [];
  const list = h("div"), paint = () => list.replaceChildren(...obj.blocks.map(card));
  const card = (b, i) => {
    const c = h("div", "bcard", head(BLOCK_DEF[b.type].name, obj.blocks, i, paint));
    BLOCK_DEF[b.type].f.forEach(([k, lab, kind]) => c.append(field(lab, kind === "area" ? area(b[k], v => b[k] = v) : kind === "quiz" ? select(quizOpts, b[k], v => b[k] = v) : input(b[k], v => b[k] = v, kind))));
    if (BLOCK_DEF[b.type].ui) c.append(BLOCK_DEF[b.type].ui(b));
    return c;
  };
  const typeSel = select(Object.entries(BLOCK_DEF).map(([k, d]) => [k, d.name]), "text", () => {});
  paint();
  return h("div", "", list, h("div", "addrow", typeSel, btn("Baustein hinzufügen", () => {
    const b = { type: typeSel.value }; if (b.type === "spacer") b.size = 24; if (b.type === "quiz" || b.type === "results") b.slug = quizOpts[0] ? quizOpts[0][0] : "";
    if (BLOCK_DEF[b.type].init) Object.assign(b, BLOCK_DEF[b.type].init());
    obj.blocks.push(b); paint();
  }, "ghost")));
}

async function tabArchiv(box) {
  const [rs, rm] = await Promise.all([db.from("archive_servers").select("*").order("position"), db.from("archive_modules").select("id, server_id, title, published").order("position")]);
  if (rs.error) return say(rs.error.message);
  const servers = rs.data, mods = rm.data || [], admin = ME.role === "admin";
  const renumber = async (table, rows) => { await Promise.all(rows.map((r, i) => db.from(table).update({ position: i }).eq("id", r.id))); adminOpen(); };
  const rows = servers.map((s, si) => {
    const ms = mods.filter(m => m.server_id === s.id);
    return h("div", "bcard", h("div", "bhead", h("b", "", "SRV-" + String(si + 1).padStart(2, "0") + " · " + s.title + (s.published ? "" : " (Entwurf)")),
      h("span", "", ...(admin ? [btn("↑", () => { move(servers, si, -1); renumber("archive_servers", servers); }, "ghost sm"), btn("↓", () => { move(servers, si, 1); renumber("archive_servers", servers); }, "ghost sm"),
        btn("Bearbeiten", () => editServer(box, s), "sm"),
        btn("Löschen", async () => { if (!confirm("Server samt allen Modulen löschen?")) return; const { error } = await db.from("archive_servers").delete().eq("id", s.id); say(error ? error.message : "Gelöscht."); adminOpen(); }, "ghost sm")] : []))),
      h("ul", "", ...ms.map((m, mi) => h("li", "arow", h("span", "", m.title + (m.published ? "" : " (Entwurf)")),
        btn("↑", () => { move(ms, mi, -1); renumber("archive_modules", ms); }, "ghost sm"), btn("↓", () => { move(ms, mi, 1); renumber("archive_modules", ms); }, "ghost sm"),
        btn("Bearbeiten", () => editModule(box, m.id), "sm"), link("#/archiv/" + m.id, "Öffnen", "inl"),
        btn("Löschen", async () => { if (!confirm("Modul „" + m.title + "“ löschen?")) return; const { error } = await db.from("archive_modules").delete().eq("id", m.id); say(error ? error.message : "Gelöscht."); adminOpen(); }, "ghost sm")))),
      btn("+ Modul", async () => {
        const { data, error } = await db.from("archive_modules").insert({ server_id: s.id, title: "Neues Modul", position: ms.length, published: false }).select("id").single();
        if (error) return say(error.message); editModule(box, data.id);
      }, "ghost sm"));
  });
  const ti = h("input");
  box.replaceChildren(...rows, ...(admin ? [h("h3", "", "Neuer Server"), field("Titel", ti), btn("Anlegen", async () => {
    const t = ti.value.trim(); if (!t) return;
    const { error } = await db.from("archive_servers").insert({ title: t, position: servers.length, published: false });
    say(error ? error.message : "Server angelegt (noch Entwurf)."); adminOpen();
  })] : []));
}

function editServer(box, s) {
  box.replaceChildren(btn("← Zurück", adminOpen, "ghost"), h("h3", "", "Server"),
    field("Titel", input(s.title, v => s.title = v)), field("Beschreibung", input(s.description, v => s.description = v)),
    field("Symbol", select(LOGOS.map(l => [l, l]), s.logo, v => s.logo = v)), check("Veröffentlicht", s.published, v => s.published = v),
    btn("Speichern", async () => {
      const { error } = await db.from("archive_servers").update({ title: s.title, description: s.description, logo: s.logo, published: s.published }).eq("id", s.id);
      say(error ? error.message : "Server gespeichert.");
    }));
}

async function editModule(box, id) {
  const [{ data: m, error }, { data: srv }, { data: qz }] = await Promise.all([db.from("archive_modules").select("*").eq("id", id).single(),
    db.from("archive_servers").select("id, title").order("position"), db.from("quizzes").select("slug, title")]);
  if (error) return say(error.message);
  box.replaceChildren(btn("← Zurück", adminOpen, "ghost"), link("#/archiv/" + id, "Vorschau", "inl"), h("h3", "", "Modul"),
    field("Titel", input(m.title, v => m.title = v)), field("Kurzbeschreibung", input(m.summary, v => m.summary = v)),
    field("Server", select((srv || []).map(x => [x.id, x.title]), m.server_id, v => m.server_id = v)),
    field("Symbol", select(LOGOS.map(l => [l, l]), m.logo, v => m.logo = v)), check("Veröffentlicht", m.published, v => m.published = v),
    h("h3", "", "Inhalte"), blocksUI(m, (qz || []).map(z => [z.slug, z.title])),
    btn("Speichern", async () => {
      const { error } = await db.from("archive_modules").update({ title: m.title, summary: m.summary, server_id: m.server_id, logo: m.logo, published: m.published, blocks: m.blocks, updated_at: new Date().toISOString() }).eq("id", id);
      say(error ? error.message : "Modul gespeichert.");
    }));
}
