const missing = ["PAGES", "applyRoute", "setAvatar", "AV", "quizPlay", "renderBlocks", "archivUebersicht", "profilPage", "loadCommunity", "loadCenter", "BADGES", "karteikasten", "tabKarten", "skripteUebersicht", "tabSkripte", "COLORS", "applyTheme", "adminOpen", "renderExtra", "uploadMedia", "renderExtra2"].filter(n => { try { return typeof eval(n) === "undefined"; } catch { return true; } });
if (missing.length) {
  document.getElementById("msg").textContent = "Es fehlen Dateien auf GitHub (icons.js, inhalt.js, labor.js, seiten.js, quiz.js, cms.js, archiv.js, gamify.js, karten.js, skripte.js, bausteine.js, bausteine2.js, community.js oder admin.js). Bitte hochladen und neu laden.";
  throw new Error("Fehlend: " + missing.join(", "));
}
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
const say = text => $("msg").textContent = text;
const RANK = { neuling: "Neuling", mitglied: "Mitschüler", stammgast: "Stammgast", moderator: "Moderator", admin: "Admin" };
const svgEl = (logo, cls) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", cls);
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#l-" + logo);
  s.append(u);
  return s;
};
const pageTitle = (p, tag = "h2") => {
  const h = document.createElement(tag);
  h.className = "pt";
  h.append(svgEl(p.logo, "plogo"), p.title);
  return h;
};
let timer, isStaff = false;

function renderTiles() {
  $("tiles").replaceChildren(directory());
}

async function renderRecent() {
  const { data } = await db.from("site_pages").select("slug, title, logo, route, updated_at").order("updated_at", { ascending: false }).limit(5);
  const rows = (data && data.length ? data : PAGES.slice(0, 5)).map(r => ({
    page: { title: r.title || (PAGES.find(p => p.slug === r.slug) || {}).title, logo: LOGOS.includes(r.logo) ? r.logo : "ideen", route: r.route || "#/c/" + r.slug }, date: r.updated_at
  }));
  $("slides").replaceChildren(...rows.map(({ page, date }) => {
    const d = document.createElement("a");
    d.className = "slide";
    d.href = page.route;
    const b = document.createElement("b");
    b.textContent = page.title;
    const s = document.createElement("small");
    s.textContent = date ? "geändert am " + new Date(date).toLocaleDateString("de-DE") : "in Planung";
    d.append(svgEl(page.logo, "bg"), b, s);
    return d;
  }));
  let i = 0;
  const show = n => {
    i = n;
    [...$("slides").children].forEach((e, k) => e.classList.toggle("on", k === n));
    [...$("dots").children].forEach((e, k) => e.classList.toggle("on", k === n));
  };
  const start = () => { clearInterval(timer); timer = setInterval(() => show((i + 1) % rows.length), 4500); };
  $("dots").replaceChildren(...rows.map((_, k) => {
    const dot = document.createElement("i");
    dot.onclick = () => { show(k); start(); };
    return dot;
  }));
  show(0);
  start();
}

async function render() {
  const { data: { session } } = await db.auth.getSession();
  $("logintop").hidden = true;
  if (session) {
    const { data: who } = await db.from("profiles").select("username, role, avatar, motto, xp, banned_until, avatar_color, avatar_fx, site_theme").eq("id", session.user.id).single();
    window.ME = who ? { id: session.user.id, ...who, role: who.banned_until && new Date(who.banned_until) > Date.now() ? "neuling" : who.role } : null;
  } else window.ME = null;
  applyTheme(window.ME);
  if (applyRoute()) { document.body.classList.add("sub"); $("logout").hidden = !session; $("switch").hidden = true; $("logintop").hidden = !!session; return; }
  document.body.classList.remove("sub");
  $("auth").hidden = !!session;
  $("logout").hidden = !session;
  $("userview").hidden = !session;
  $("adminview").hidden = true;
  $("switch").hidden = true;
  $("switch").classList.remove("admin");
  if (!session) return;
  const { data: me, error } = await db.from("profiles").select("username, role, avatar, motto, xp, banned_until, avatar_color, avatar_fx, site_theme").eq("id", session.user.id).single();
  if (error) return say("Profil konnte nicht geladen werden: " + error.message);
  $("name").textContent = me.username;
  setAvatar($("avatar"), me.avatar, me.username, me.avatar_color, me.avatar_fx);
  $("motto").textContent = me.motto || "";
  const banned = me.banned_until && new Date(me.banned_until) > Date.now();
  window.ME = { id: session.user.id, ...me, role: banned ? "neuling" : me.role };
  $("xp").textContent = me.xp ?? 0;
  applyTheme(window.ME);
  if (banned) say("Dein Konto ist gesperrt bis " + new Date(me.banned_until).toLocaleDateString("de-DE") + ".");
  $("rank").textContent = banned ? "Gesperrt" : RANK[me.role];
  $("since").textContent = new Date(session.user.created_at).toLocaleDateString("de-DE");
  $("unlock").hidden = me.role !== "neuling" || banned;
  isStaff = !banned && (me.role === "admin" || me.role === "moderator");
  $("switch").hidden = !isStaff;
  renderTiles();
  renderRecent();
  renderMyBadges();
}


$("switch").onclick = () => {
  const toAdmin = $("userview").hidden === false;
  $("userview").hidden = toAdmin;
  $("adminview").hidden = !toAdmin;
  $("switch").classList.toggle("admin", toAdmin);
  document.body.classList.toggle("sub", toAdmin);
  if (toAdmin) {
    $("admintitle").replaceChildren(svgEl("admin", "plogo"), "Kontrollraum");
    adminOpen();
  }
};
$("login").onclick = async () => {
  const { error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  say(error ? "Anmeldung fehlgeschlagen: " + error.message : "");
  render();
};
$("register").onclick = async () => {
  const username = $("username").value.trim();
  if (username.length < 3) return say("Der Benutzername braucht mindestens 3 Zeichen.");
  const { error } = await db.auth.signUp({ email: $("email").value, password: $("password").value, options: { data: { username } } });
  say(error ? "Konto nicht erstellt (Name vielleicht vergeben): " + error.message : "Konto erstellt.");
  render();
};
$("redeem").onclick = async () => {
  const { data, error } = await db.rpc("redeem_code", { input: $("code").value.trim() });
  say(error ? error.message : data ? "Freigeschaltet." : "Dieser Code ist ungültig oder schon benutzt.");
  render();
};
$("logintop").onclick = () => { location.hash = ""; render(); };
$("logout").onclick = async () => { await db.auth.signOut(); say(""); render(); };
render();
