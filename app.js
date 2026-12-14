(() => {
const C = window.BANC_CONFIG;
const $ = id => document.getElementById(id);
const DEMO = location.hash === "#demo"; // test depuis chez soi : la distance est ignorée
window.addEventListener("hashchange", () => location.reload());
const S = { osm: [], rows: {}, mems: [], visits: [], sel: null, pos: null, acc: null, me: null, sb: null, adding: false };

// ---------- utilitaires ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = t => t ? new Date(t).toLocaleDateString("fr-BE", { day: "numeric", month: "long", year: "numeric" }) : "";
const clean = t => t.replace(/\s+/g, " ").trim();
const BAD = /(https?:|www\.|\d{6,}|@|\b(con|connard|salope|pute|merde|encul|nique)\w*)/i;
function dist(a, b) { // mètres
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function toast(msg) { const t = $("toast"); t.textContent = msg; t.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = "none", 3500); }

// ---------- carte ----------
const map = L.map("map", { zoomControl: false }).setView(C.PARK.center, C.PARK.zoom);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const layer = L.layerGroup().addTo(map);
let meMarker = null, meCircle = null;
$("park").textContent = C.PARK.name;

const BENCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v3H4zM3 12h18v2.5H3zM5 14.5h2V19H5zM17 14.5h2V19h-2z" fill="currentColor"/></svg>';
function benches() {
  const list = S.osm.map(b => ({ ...b, ...(S.rows[b.id] || {}) }));
  for (const r of Object.values(S.rows)) if (r.custom) list.push({ ...r, where: "ajouté par un visiteur" });
  return list;
}
function draw() {
  layer.clearLayers();
  for (const b of benches()) {
    const named = !!b.name;
    const html = `<div class="pin${named ? " named" : ""}${S.sel === b.id ? " sel" : ""}">${BENCH_SVG}</div>` + (named ? `<span class="pinlbl">${esc(b.name)}</span>` : "");
    const m = L.marker([b.lat, b.lng], { icon: L.divIcon({ html, className: "", iconSize: [36, 36], iconAnchor: [18, 18] }),
      title: named ? "Banc " + b.name : "Banc sans nom", keyboard: true });
    m.on("click", () => open(b.id));
    m.addTo(layer);
  }
  const all = benches(), n = all.filter(b => b.name).length, mm = S.mems.length;
  $("stats").textContent = `${all.length} bancs · ${n} baptisé${n > 1 ? "s" : ""} · ${mm} souvenir${mm > 1 ? "s" : ""}`;
}

// ---------- bancs OpenStreetMap (chargés depuis le téléphone, gardés 1 jour) ----------
async function loadOsm() {
  const key = "banc-osm-" + C.PARK.bbox.join(",");
  try { const c = JSON.parse(localStorage.getItem(key) || "null"); if (c && Date.now() - c.t < 864e5) { S.osm = c.list; draw(); return; } } catch (e) {}
  const q = `[out:json][timeout:25];node["amenity"="bench"](${C.PARK.bbox.join(",")});out;`;
  for (const host of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
    try {
      const r = await fetch(host, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (!r.ok) continue;
      const j = await r.json();
      S.osm = j.elements.map(e => ({ id: "osm-" + e.id, lat: e.lat, lng: e.lon,
        where: [e.tags?.backrest === "no" ? "sans dossier" : "", e.tags?.material ? ({ wood: "en bois", metal: "en métal", concrete: "en béton", stone: "en pierre" })[e.tags.material] || "" : ""].filter(Boolean).join(", ") || "banc du parc",
        inscription: e.tags?.inscription || "" }));
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), list: S.osm })); } catch (e) {}
      draw(); return;
    } catch (e) {}
  }
  toast("Impossible de charger les bancs OpenStreetMap pour l'instant.");
}

// ---------- base partagée (Supabase) ----------
async function initDb() {
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY || !window.supabase) { toast("Mode lecture : la base n'est pas encore branchée."); return; }
  S.sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  try {
    let { data: { session } } = await S.sb.auth.getSession();
    if (!session) { const r = await S.sb.auth.signInAnonymously(); session = r.data?.session; }
    S.me = session?.user?.id || null;
  } catch (e) { S.me = null; }
  await refresh();
  setInterval(refresh, 60000);
}
async function refresh() {
  if (!S.sb) return;
  const [b, m, v] = await Promise.all([
    S.sb.from("benches").select("*"),
    S.sb.from("memories").select("id,bench_id,body,sign,created_at").order("created_at"),
    S.sb.from("visits").select("bench_id,visitor")
  ]);
  if (!b.error) { S.rows = {}; for (const r of b.data) S.rows[r.id] = r; }
  if (!m.error) S.mems = m.data;
  if (!v.error) S.visits = v.data;
  draw();
  const a = document.activeElement;
  if (S.sel && !(a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT"))) render();
}

// ---------- GPS ----------
function startGps() {
  if (DEMO) $("gps").textContent = "Mode test : tu peux agir sur tous les bancs";
  if (!navigator.geolocation) { $("gps").textContent = "Ton téléphone ne donne pas sa position."; return; }
  navigator.geolocation.watchPosition(p => {
    S.pos = [p.coords.latitude, p.coords.longitude]; S.acc = p.coords.accuracy;
    if (!meMarker) {
      meMarker = L.marker(S.pos, { icon: L.divIcon({ html: '<div class="me"></div>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false }).addTo(map);
      meCircle = L.circle(S.pos, { radius: S.acc, color: "#2f80ed", weight: 1, fillOpacity: .08, interactive: false }).addTo(map);
    } else { meMarker.setLatLng(S.pos); meCircle.setLatLng(S.pos).setRadius(S.acc); }
    const d = dist(S.pos, C.PARK.center);
    $("gps").textContent = DEMO ? "Mode test : tu peux agir sur tous les bancs" : d < 250 ? `Tu es au ${C.PARK.name} (précision ${Math.round(S.acc)} m)` : `Tu es à ${d > 1500 ? (d / 1000).toFixed(1) + " km" : Math.round(d) + " m"} du parc`;
    if (S.sel) updateDist();
  }, e => {
    $("gps").textContent = e.code === 1 ? "Position refusée : autorise la localisation pour baptiser et écrire." : "Position introuvable pour l'instant.";
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
$("locBtn").onclick = () => S.pos ? map.setView(S.pos, 18) : toast("Position pas encore trouvée.");
function distTo(b) { if (DEMO) return 0; return S.pos ? dist(S.pos, [b.lat, b.lng]) : Infinity; }

// ---------- fiche d'un banc ----------
function open(id) { S.sel = id; draw(); render(); $("sheet").classList.add("open"); }
function closeSheet() { S.sel = null; $("sheet").classList.remove("open"); draw(); }
function updateDist() {
  const b = benches().find(x => x.id === S.sel); const el = $("dist"); if (!b || !el) return;
  const d = distTo(b), near = d <= C.NEAR_WRITE_M;
  el.className = "dist" + (near ? " ok" : "");
  el.textContent = DEMO ? "Mode test : la distance est ignorée." : d === Infinity ? "Position inconnue : active la localisation." :
    near ? `Tu es à côté de ce banc (${Math.round(d)} m).` : `Tu es à ${Math.round(d)} m. Approche-toi à moins de ${C.NEAR_WRITE_M} m pour baptiser et écrire.`;
  const wasNear = el.dataset.near === "1", wasRead = el.dataset.read === "1", read = d <= C.NEAR_READ_M;
  if (el.dataset.near && (wasNear !== near || wasRead !== read)) render();
  el.dataset.near = near ? "1" : "0"; el.dataset.read = read ? "1" : "0";
}
function render() {
  const b = benches().find(x => x.id === S.sel); if (!b) return;
  const mems = S.mems.filter(m => m.bench_id === b.id);
  const vis = S.visits.filter(v => v.bench_id === b.id);
  const iWas = vis.some(v => v.visitor === S.me);
  const d = distTo(b), near = d <= C.NEAR_WRITE_M, read = d <= C.NEAR_READ_M, can = !!(S.sb && S.me);
  let h = `<div class="grip"></div><button class="close" type="button" id="xBtn" aria-label="Fermer">×</button>`;
  h += b.name ? `<h2>Banc ${esc(b.name)}</h2><p class="meta">Baptisé le ${esc(fmt(b.named_at))}${b.matricule ? " · matricule " + esc(b.matricule) : ""} · ${esc(b.where || "")}</p>`
              : `<h2>Banc sans nom</h2><p class="meta">${esc(b.where || "")}${b.matricule ? " · matricule " + esc(b.matricule) : ""}</p>`;
  if (b.inscription) h += `<p class="meta">Plaque : « ${esc(b.inscription)} »</p>`;
  h += `<p class="meta">${vis.length} passage${vis.length > 1 ? "s" : ""} · ${mems.length} souvenir${mems.length > 1 ? "s" : ""}</p>`;
  h += `<div id="dist" class="dist"></div>`;
  if (!b.name) {
    h += `<h3>Baptiser ce banc</h3><p class="meta" style="margin:0">Le premier sur place lui donne un nom. Il est définitif.</p>
      <label class="f" for="nm">Nom du banc</label><input type="text" id="nm" maxlength="40" placeholder="Par exemple : Amandine, Mamie Jeanne…">
      <label class="f" for="mt">Numéro ou matricule (s'il y en a un)</label><input type="text" id="mt" maxlength="20">
      <div class="row"><button type="button" id="nameBtn" ${near && can ? "" : "disabled"}>Baptiser</button></div><p class="err" id="nmErr"></p>`;
  } else h += `<span class="plaque">Banc ${esc(b.name)}</span>`;
  h += `<div class="row"><button type="button" class="ghost" id="visitBtn" ${near && can && !iWas ? "" : "disabled"}>${iWas ? "Tu es déjà passé ici" : "J'étais là"}</button></div>`;
  h += `<h3>Souvenirs</h3>`;
  if (!mems.length) h += `<p class="meta">Aucun souvenir pour l'instant. Sois le premier.</p>`;
  else if (!read) h += `<div class="locked">${mems.length} souvenir${mems.length > 1 ? "s" : ""} t'attend${mems.length > 1 ? "ent" : ""} ici. Approche-toi du banc pour les lire.</div>`;
  else h += mems.map(m => `<div class="mem"><p>${esc(m.body)}</p><span>${esc(m.sign || "Anonyme")} · ${esc(fmt(m.created_at))}</span> <button class="rep" type="button" data-rep="${esc(m.id)}">Signaler</button></div>`).join("");
  h += `<h3>Laisser un souvenir</h3><textarea id="mx" maxlength="300" placeholder="Ici, Sebastien et Amandine se sont embrassés pour la première fois…"></textarea><div class="count" id="mc">0 / 300</div>
    <label class="f" for="sg">Signature</label><input type="text" id="sg" maxlength="30" placeholder="Pseudo, prénom, ou vide pour anonyme">
    <div class="row"><button type="button" id="memBtn" ${near && can ? "" : "disabled"}>Déposer le souvenir</button></div><p class="err" id="mErr"></p>`;
  if (!can) h += `<p class="note">L'enregistrement n'est pas encore disponible : tu peux explorer, mais pas écrire.</p>`;
  h += `<p class="note">Pas d'insultes, pas de numéros ni d'adresses, prénoms seulement.</p>`;
  $("sheet").innerHTML = h;
  $("xBtn").onclick = closeSheet;
  $("mx").oninput = e => $("mc").textContent = e.target.value.length + " / 300";
  if ($("nameBtn")) $("nameBtn").onclick = () => baptise(b);
  $("visitBtn").onclick = () => visit(b);
  $("memBtn").onclick = () => addMem(b);
  $("sheet").querySelectorAll("[data-rep]").forEach(x => x.onclick = () => report(x.dataset.rep, x));
  updateDist();
}

// ---------- actions ----------
async function baptise(b) {
  const name = clean($("nm").value), mt = clean($("mt").value);
  if (name.length < 2) return $("nmErr").textContent = "Donne-lui un nom d'au moins 2 lettres.";
  if (BAD.test(name) || BAD.test(mt)) return $("nmErr").textContent = "Ce nom ne passe pas la modération.";
  $("nameBtn").disabled = true;
  const row = { name, matricule: mt || null, named_at: new Date().toISOString(), named_by: S.me };
  const r = b.custom
    ? await S.sb.from("benches").update(row).eq("id", b.id).is("name", null).select()
    : await S.sb.from("benches").insert({ id: b.id, lat: b.lat, lng: b.lng, ...row }).select();
  if (r.error || !r.data?.length) { $("nmErr").textContent = "Quelqu'un vient sans doute de le baptiser."; await refresh(); return; }
  toast("Le banc s'appelle désormais " + name + ".");
  await refresh();
}
async function visit(b) {
  const r = await S.sb.from("visits").insert({ bench_id: b.id, visitor: S.me });
  toast(r.error ? "Passage déjà noté ou refusé." : "Passage noté sur ce banc.");
  await refresh();
}
async function addMem(b) {
  const body = clean($("mx").value), sign = clean($("sg").value);
  if (body.length < 3) return $("mErr").textContent = "Écris quelques mots.";
  if (BAD.test(body) || BAD.test(sign)) return $("mErr").textContent = "Pas de liens, numéros, adresses e-mail ou insultes.";
  $("memBtn").disabled = true;
  const r = await S.sb.from("memories").insert({ bench_id: b.id, body, sign: sign || null, author: S.me });
  if (r.error) { $("mErr").textContent = "Enregistrement refusé."; $("memBtn").disabled = false; return; }
  toast("Souvenir déposé.");
  $("mx").value = ""; document.activeElement?.blur();
  await refresh();
}
async function report(id, btn) {
  btn.disabled = true;
  const r = await S.sb.from("reports").insert({ kind: "memory", target: id, reporter: S.me });
  toast(r.error ? "Déjà signalé." : "Merci, ce souvenir sera relu.");
}
$("addBtn").onclick = async () => {
  if (!S.sb || !S.me) return toast("L'ajout n'est pas encore disponible.");
  if (!DEMO && !S.pos) return toast("Active la localisation : le banc est ajouté là où tu te trouves.");
  if (!DEMO && S.acc > 40) return toast(`Position trop imprécise (${Math.round(S.acc)} m). Attends quelques secondes.`);
  const pos = DEMO ? [map.getCenter().lat, map.getCenter().lng] : S.pos;
  const near = benches().find(b => dist(pos, [b.lat, b.lng]) < 4);
  if (near) { open(near.id); return toast("Un banc est déjà noté ici."); }
  const id = "u-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const r = await S.sb.from("benches").insert({ id, lat: pos[0], lng: pos[1], custom: true, added_by: S.me });
  if (r.error) return toast("Ajout refusé.");
  await refresh(); open(id); toast("Banc ajouté là où tu es. Tu peux le baptiser.");
};
map.on("click", () => { if (S.sel) closeSheet(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

loadOsm(); initDb(); startGps();
})();
