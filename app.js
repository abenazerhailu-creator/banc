(() => {
const C = window.BANC_CONFIG;
const $ = id => document.getElementById(id);
const DEMO = location.hash === "#demo"; // test depuis chez soi : la distance est ignorée
window.addEventListener("hashchange", () => location.reload());
const S = { osm: [], rows: {}, mems: [], visits: [], sel: null, pos: null, acc: null, me: null, sb: null, adding: false };

// ---------- utilitaires ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = t => t ? new Date(t).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" }) : "";
const clean = x => x.replace(/\s+/g, " ").trim();
const { t, tn, LANG, LOCALE } = window.BANC_I18N;
const PHOTON_LANG = LANG === "nl" ? "default" : LANG; // Photon ne propose pas le néerlandais : noms locaux (bilingues à Bruxelles)
const dfmt = d => d >= 1000 ? (d / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 }) + " km" : Math.round(d) + " m";
// modération côté appareil : insultes FR / NL / EN (avec les variantes l33t et lettres répétées) + coordonnées
const norm = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[0@4]/g, c => ({ "0": "o", "@": "a", "4": "a" })[c]).replace(/[1!|]/g, "i").replace(/3/g, "e").replace(/[5$]/g, "s").replace(/7/g, "t")
  .replace(/(\w)\1{2,}/g, "$1$1");
const once = t => t.replace(/(\w)\1+/g, "$1"); // « fuuuck » → « fuck »
const INSULT_STEMS = "connard|connass|salop|salaud|encul|enculer|nique|niquer|batard|enfoir|bougnoul|youpin|negre|negro|bicot|gouine|tapette|abruti|pouffiass|trouduc|klootzak|godverdom|flikker|nikker|neuk|kutwijf|hoerenjong|fuck|shit|bitch|cunt|whore|slut|nigg|fagg|asshole|motherf|wanker|twat";
const INSULT_WORDS = "con|cons|conne|connes|pute|putes|putain|merde|merdes|pd|pede|pedes|fdp|ntm|tg|bite|bites|suce|suceur|suceuse|debile|mongol|mongole|attarde|kut|hoer|hoeren|lul|tering|mongool|sukkel|dick|dicks|retard|bastard|bastards|crap";
const INSULT = new RegExp(`\\b(?:(?:${INSULT_STEMS})\\w*|(?:${INSULT_WORDS}))\\b|ta gueule|nique ta|fils de p`, "i");
const CONTACT = /(https?:|www\.|\.(com|be|fr|net|org|nl)\b|@|(\d[\s.\-/]?){8,}|\d{6,})/i;
const insult = t => { const n = norm(t || ""); return INSULT.test(n) || INSULT.test(once(n)); };
const bad = t => insult(t) || CONTACT.test(t || "");
function dist(a, b) { // mètres
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function toast(msg) { const t = $("toast"); t.textContent = msg; t.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = "none", 3500); }

// ---------- carte (OpenFreeMap, style « Liberty ») ----------
// la carte s'ouvre là où l'on était la dernière fois (gardé sur le téléphone seulement), sinon au parc
const LAST = (() => { try { const v = JSON.parse(localStorage.getItem("banc-last") || "null"); return Array.isArray(v) && v.length === 2 ? v : null; } catch (e) { return null; } })();
const map = new maplibregl.Map({ container: "map", style: "https://tiles.openfreemap.org/styles/liberty",
  center: LAST ? [LAST[1], LAST[0]] : [C.PARK.center[1], C.PARK.center[0]], zoom: LAST ? 17 : C.PARK.zoom - 0.5, attributionControl: false });
let userMoved = false, following = true;
map.on("dragstart", () => { userMoved = true; following = false; document.getElementById("locBtn")?.classList.remove("on"); });
map.addControl(new maplibregl.AttributionControl({ compact: true }), "top-right");
map.on("load", () => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
let markers = [], meMarker = null;
// ---------- habillage façon « Plans » d'Apple (clair et sombre selon le téléphone) ----------
const PAL = {
  light: { bg: "#f3f1ec", park: "#c9e7b8", pitch: "#b5dca1", water: "#9fd0f5", bldg: "#e4e0d8", bldgLine: "#d6d1c7",
           road: "#ffffff", casing: "#dcd7cd", major: "#ffffff", majorCasing: "#cfc9bd", motor: "#ffd97a", motorCasing: "#e3b955",
           path: "#ffffff", rail: "#c9c4bb", text: "#3a3a3c", halo: "#ffffff", poi: "#6e6e73" },
  dark:  { bg: "#2c3a52", park: "#11594a", pitch: "#16695a", water: "#1d4f7a", bldg: "#41577f", bldgLine: "#4b6290",
           road: "#3b4a63", casing: "#253246", major: "#4a5a76", majorCasing: "#253246", motor: "#6b6a55", motorCasing: "#253246",
           path: "#2a7a66", rail: "#55627a", text: "#f2f2f7", halo: "#1c2638", poi: "#c7c7cc" }
};
const darkQ = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const P = PAL[darkQ.matches ? "dark" : "light"];
  const set = (id, k, v) => { try { map.setPaintProperty(id, k, v); } catch (e) {} };
  const hide = id => { try { map.setLayoutProperty(id, "visibility", "none"); } catch (e) {} };
  for (const l of map.getStyle().layers) {
    const id = l.id;
    if (id === "background") set(id, "background-color", P.bg);
    else if (/natural_earth|park_outline|road_area_pattern|hatching|shield|boundary/.test(id)) hide(id);
    else if (/^(park|landcover_grass|landcover_wood|landcover_wetland)$/.test(id)) { set(id, "fill-color", P.park); set(id, "fill-opacity", 1); set(id, "fill-outline-color", P.park); }
    else if (id === "landuse_pitch" || id === "landuse_track") set(id, "fill-color", P.pitch);
    else if (/^landuse_/.test(id)) set(id, "fill-color", P.bg);
    else if (id === "landcover_sand") set(id, "fill-color", P.pitch);
    else if (id === "water") set(id, "fill-color", P.water);
    else if (/^waterway/.test(id) && l.type === "line") set(id, "line-color", P.water);
    else if (id === "building") { set(id, "fill-color", P.bldg); set(id, "fill-outline-color", P.bldgLine); }
    else if (id === "building-3d") { set(id, "fill-extrusion-color", P.bldg); set(id, "fill-extrusion-opacity", .85); }
    else if (l.type === "line" && /path_pedestrian/.test(id)) { set(id, "line-color", /casing/.test(id) ? P.casing : P.path); set(id, "line-dasharray", [1, 0]); }
    else if (l.type === "line" && /rail/.test(id)) set(id, "line-color", P.rail);
    else if (l.type === "line" && /motorway/.test(id)) set(id, "line-color", /casing/.test(id) ? P.motorCasing : P.motor);
    else if (l.type === "line" && /trunk_primary|secondary_tertiary/.test(id)) set(id, "line-color", /casing/.test(id) ? P.majorCasing : P.major);
    else if (l.type === "line" && /^(road|tunnel|bridge)_/.test(id)) set(id, "line-color", /casing/.test(id) ? P.casing : P.road);
    else if (l.type === "symbol") { set(id, "text-color", /^poi/.test(id) ? P.poi : P.text); set(id, "text-halo-color", P.halo); set(id, "text-halo-width", 1.4); set(id, "text-halo-blur", 0); }
  }
}
map.on("style.load", applyTheme);
darkQ.addEventListener?.("change", applyTheme);

const BENCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v3H4zM3 12h18v2.5H3zM5 14.5h2V19H5zM17 14.5h2V19h-2z" fill="currentColor"/></svg>';
function benches() {
  const list = S.osm.map(b => ({ ...b, ...(S.rows[b.id] || {}) }));
  for (const r of Object.values(S.rows)) if (r.custom) list.push({ ...r, where: t("ajouté par un visiteur") });
  return list;
}
function geo() {
  return { type: "FeatureCollection", features: benches().map(b => ({ type: "Feature", properties: { id: b.id, named: b.name ? 1 : 0, name: b.name || "" }, geometry: { type: "Point", coordinates: [b.lng, b.lat] } })) };
}
function addBenchLayer() {
  if (map.getSource("benches")) return;
  map.addSource("benches", { type: "geojson", data: geo() });
  map.addLayer({ id: "bench-dots", type: "circle", source: "benches", maxzoom: 16, paint: {
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3, 15.9, 7],
    "circle-color": ["case", ["==", ["get", "named"], 1], "#FFC629", "#ffffff"],
    "circle-stroke-color": "#1F5132", "circle-stroke-width": 2 } });
  map.on("click", "bench-dots", e => { const f = e.features[0]; map.flyTo({ center: f.geometry.coordinates, zoom: 17.5 }); });
  map.on("mouseenter", "bench-dots", () => map.getCanvas().style.cursor = "pointer");
  map.on("mouseleave", "bench-dots", () => map.getCanvas().style.cursor = "");
}
map.on("style.load", addBenchLayer);
map.on("moveend", () => drawMarkers());
function drawMarkers() {
  markers.forEach(m => m.remove()); markers = [];
  if (map.getZoom() < 16) return;
  const bb = map.getBounds();
  for (const b of benches()) {
    if (!bb.contains([b.lng, b.lat])) continue;
    if (markers.length >= 250) break;
    const named = !!b.name;
    const el = document.createElement("button");
    el.type = "button"; el.className = "pinwrap";
    el.setAttribute("aria-label", named ? t("Banc {name}", { name: b.name }) : t("Banc sans nom"));
    el.innerHTML = `<div class="pin${named ? " named" : ""}${S.sel === b.id ? " sel" : ""}">${BENCH_SVG}</div>` + (named ? `<span class="pinlbl">${esc(b.name)}</span>` : "");
    el.addEventListener("click", e => { e.stopPropagation(); open(b.id); });
    markers.push(new maplibregl.Marker({ element: el }).setLngLat([b.lng, b.lat]).addTo(map));
  }
}
function draw() {
  try { map.getSource("benches")?.setData(geo()); } catch (e) {}
  drawMarkers();
  const all = benches(), n = all.filter(b => b.name).length, mm = S.mems.length;
  $("stats").textContent = (osmPending ? t("Recherche des bancs…") + " · " : "") + [tn(all.length, "{n} banc", "{n} bancs"), tn(n, "{n} baptisé", "{n} baptisés"), tn(mm, "{n} souvenir", "{n} souvenirs")].join(" · ");
}

const OSM_SEEN = new Set();
// bancs enregistrés dans le site (mis à jour chaque semaine par une GitHub Action)
let STATIC_BOX = [0, 0, 0, 0]; // calculé d'après les bancs enregistrés
const inStatic = (lat, lng) => lat >= STATIC_BOX[0] && lat <= STATIC_BOX[2] && lng >= STATIC_BOX[1] && lng <= STATIC_BOX[3];
const MAT = { wood: "en bois", metal: "en métal", concrete: "en béton", stone: "en pierre", plastic: "en plastique" };
const matOf = m => MAT[m] ? t(MAT[m]) : "";
const whereOf = g => [g.backrest === "no" ? t("sans dossier") : "", matOf(g.material)].filter(Boolean).join(", ") || t("banc public");
const addStatic = raw => {
  for (const b of raw) if (!OSM_SEEN.has(b.id)) { OSM_SEEN.add(b.id); S.osm.push({ id: b.id, lat: b.lat, lng: b.lng, where: whereOf(b), inscription: b.inscription || "" }); }
};
// grands bancs dessinés à la main (structures que la carte ne montre pas encore), découpés en tronçons à baptiser
let PLACES = [];
function placesGeo() {
  return { type: "FeatureCollection", features: PLACES.map(p => ({ type: "Feature", properties: { id: p.id }, geometry: { type: "Polygon", coordinates: [p.outer, p.inner].filter(Boolean) } })) };
}
function addPlacesLayer() {
  if (!map.isStyleLoaded() || map.getSource("places")) return;
  map.addSource("places", { type: "geojson", data: placesGeo() });
  const before = map.getLayer("bench-dots") ? "bench-dots" : undefined;
  map.addLayer({ id: "places-wood", type: "fill", source: "places", minzoom: 14, paint: { "fill-color": "#C99A5B", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0.5, 16, 0.95] } }, before);
  map.addLayer({ id: "places-edge", type: "line", source: "places", minzoom: 14, paint: { "line-color": "#8A5A2B", "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.5, 18, 2] } }, before);
}
async function loadPlaces() {
  try {
    PLACES = await (await fetch("data/places.json?v=" + Math.floor(Date.now() / 36e5))).json();
    for (const p of PLACES) for (const b of p.benches) if (!OSM_SEEN.has(b.id)) { OSM_SEEN.add(b.id); S.osm.push({ id: b.id, lat: b.lat, lng: b.lng, where: t(b.where), inscription: "" }); }
    try { map.getSource("places")?.setData(placesGeo()); } catch (e) {}
    addPlacesLayer(); draw();
  } catch (e) {}
}
map.on("style.load", addPlacesLayer);
// tuiles de bancs (Bruxelles et périphérie), chargées seulement là où l'on regarde
let TILES = null; const TILE_DONE = new Set();
async function loadTiles(s, w, n, e) {
  if (!TILES) return;
  const z = TILES.size, jobs = [];
  for (let i = Math.floor(s / z); i <= Math.floor(n / z); i++)
    for (let j = Math.floor(w / z); j <= Math.floor(e / z); j++) {
      const key = `${i}_${j}`;
      if (!TILES.tiles[key] || TILE_DONE.has(key) || jobs.length >= 30) continue;
      TILE_DONE.add(key);
      jobs.push(fetch(`data/tiles/${key}.json?v=${TILES.v}`).then(r => r.ok ? r.json() : Promise.reject()).then(addStatic).catch(() => TILE_DONE.delete(key)));
    }
  if (!jobs.length) return;
  await Promise.all(jobs); draw();
}
function loadTilesInView() {
  if (map.getZoom() < 11.5) return;
  const b = map.getBounds(); loadTiles(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
}
map.on("moveend", loadTilesInView);
async function loadStatic() {
  const v = Math.floor(Date.now() / 36e5);
  try {
    const r = await fetch("data/tiles/index.json?v=" + v);
    if (!r.ok) throw 0;
    TILES = await r.json(); STATIC_BOX = TILES.box;
    loadTilesInView();
    if (S.pos) loadTiles(S.pos[0] - 0.01, S.pos[1] - 0.015, S.pos[0] + 0.01, S.pos[1] + 0.015);
    return;
  } catch (e) {}
  try { // ancien fichier unique, en attendant les tuiles
    const list = await (await fetch("data/benches.json?v=" + v)).json();
    addStatic(list);
    if (list.length) STATIC_BOX = [Math.min(...list.map(b => b.lat)), Math.min(...list.map(b => b.lng)), Math.max(...list.map(b => b.lat)), Math.max(...list.map(b => b.lng))];
    draw();
  } catch (e) { toast(t("Les bancs n'ont pas pu être chargés. Vérifie ta connexion puis recharge la page.")); }
}

// ---------- bancs OpenStreetMap (chargés depuis le téléphone, gardés 1 jour) ----------
let osmQueue = Promise.resolve(), osmPending = 0;
function setStatus() { draw(); }
async function loadOsm(bbox) {
  bbox = (bbox || C.PARK.bbox).map(v => +v.toFixed(4));
  const key = "banc-osm-" + bbox.join(",");
  const merge = list => { for (const b of list) if (!OSM_SEEN.has(b.id)) { OSM_SEEN.add(b.id); S.osm.push(b); } draw(); return list.length; };
  try { const c = JSON.parse(localStorage.getItem(key) || "null"); if (c && Date.now() - c.t < 864e5) return merge(c.list); } catch (e) {}
  const q = `[out:json][timeout:25];node["amenity"="bench"](${bbox.join(",")});out;`;
  const prev = osmQueue; let release; osmQueue = new Promise(r => release = r); await prev; // une recherche à la fois
  osmPending++; setStatus();
  try {
  for (const host of ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
      const r = await fetch(host, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctl.signal });
      clearTimeout(t);
      if (!r.ok) continue;
      const j = await r.json();
      const list = j.elements.map(e => ({ id: "osm-" + e.id, lat: e.lat, lng: e.lon, where: whereOf(e.tags || {}), inscription: e.tags?.inscription || "" }));
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), list })); } catch (e) {}
      return merge(list);
    } catch (e) {}
  }
  toast(t("Les bancs de cette zone n'ont pas pu être chargés (service OpenStreetMap saturé). Réessaie dans un instant avec « Chercher les bancs ici »."));
  document.body.classList.add("panned");
  return -1;
  } finally { osmPending--; setStatus(); release(); }
}
// bancs autour de la position de la personne (une fois), et bouton « Chercher ici »
let aroundMeDone = false, aroundMeDone2 = false;
function loadAround(lat, lng) { return loadOsm([lat - 0.006, lng - 0.009, lat + 0.006, lng + 0.009]); }
// « Chercher les bancs ici » n'apparaît que quand on a déplacé la carte soi-même
map.on("moveend", e => { if (e.originalEvent && !S.adding && map.getZoom() >= 14) document.body.classList.add("panned"); });
$("hereBtn").onclick = async () => {
  if (map.getZoom() < 14) return toast(t("Zoome un peu plus pour chercher les bancs."));
  const b = map.getBounds(); $("hereBtn").disabled = true; $("hereBtn").textContent = t("Recherche…");
  const n = await loadOsm([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
  $("hereBtn").disabled = false; $("hereBtn").textContent = t("Chercher les bancs ici");
  if (n >= 0) document.body.classList.remove("panned");
  if (n >= 0) toast(n ? tn(n, "{n} banc trouvé dans cette zone.", "{n} bancs trouvés dans cette zone.") : t("Aucun banc connu ici. Tu peux en ajouter."));
};

// ---------- base partagée (Supabase) ----------
async function initDb() {
  const ready = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase);
  if (ready) S.sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { flowType: "implicit", detectSessionInUrl: true, persistSession: true } }); // lien de l'e-mail utilisable depuis n'importe quel onglet
  let user = null;
  if (S.sb) {
    try { user = (await S.sb.auth.getSession()).data.session?.user || null; } catch (e) {}
    S.me = user?.id || null;
    S.sb.auth.onAuthStateChange((_e, session) => { const id = session?.user?.id || null; if (id !== S.me) { S.me = id; loadMe().then(refresh); } });
    await loadMe();
  }
  window.BANC_ONB.start({ sb: S.sb, user, onDone: () => { loadMe().then(refresh); } });
  if (!S.sb) return;
  await refresh();
  setInterval(refresh, 60000);
}
async function loadMe() {
  S.pseudo = "";
  if (S.sb && S.me) { const p = await S.sb.from("profiles").select("pseudo").eq("id", S.me).maybeSingle(); S.pseudo = p.data?.pseudo || ""; }
}
function needAccount() {
  if (!S.sb) { toast(t("Les comptes arrivent très bientôt.")); return true; }
  if (!S.me) { window.BANC_ONB.account(); return true; }
  return false;
}
async function refresh() {
  if (!S.sb) return;
  const [b, m, v] = await Promise.all([
    S.sb.from("benches").select("*"),
    S.sb.from("memories").select("id,bench_id,body,sign,shown_author,created_at").order("created_at"),
    S.sb.from("visits").select("bench_id,visitor")
  ]);
  if (!b.error) { S.rows = {}; for (const r of b.data) S.rows[r.id] = r; }
  if (!m.error) S.mems = m.data;
  if (!v.error) S.visits = v.data;
  const pr = await S.sb.from("profiles").select("id,pseudo,avatar_url");
  if (!pr.error) { S.profiles = {}; for (const p of pr.data) S.profiles[p.id] = p; }
  draw();
  window.BANC_SOCIAL?.news();
  const a = document.activeElement;
  if (S.sel && !(a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT"))) render();
}

// ---------- nom de la commune (bandeau du haut) ----------
// Commune de ta position quand la carte te suit, sinon du centre de la carte. Se met à jour à chaque mouvement.
// Contours locaux (data/communes-geo.json, mis à jour par l'Action) : instantané et sans réseau ; Photon en secours hors zone.
let SHAPES = null, communeSeq = 0, photonAt = null, photonHit = null;
const shapeName = c => (LANG !== "fr" && c[LANG]) || c.fr || (c.name.split(" - ")[LANG === "nl" ? 1 : 0] || c.name).trim();
function inRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function setCommune(name, all) {
  S.commune = name || null; S.communeAll = all || name || null;
  $("park").textContent = name || "BANC";
}
async function updateCommune() {
  const c = following && S.pos ? { lat: S.pos[0], lng: S.pos[1] } : map.getCenter();
  const seq = ++communeSeq;
  if (SHAPES) {
    const hit = SHAPES.find(k => k.rings.some(r => inRing(c.lng, c.lat, r)));
    if (hit) return setCommune(shapeName(hit), [hit.name, hit.fr, hit.nl, hit.en].filter(Boolean).join(" - "));
  }
  if (photonAt && dist(photonAt, [c.lat, c.lng]) < 300) return photonHit && setCommune(...photonHit);
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${c.lat.toFixed(5)}&lon=${c.lng.toFixed(5)}&lang=${PHOTON_LANG}&limit=1`);
    const p = (await r.json()).features?.[0]?.properties || {};
    let name = p.city || p.district || p.county || p.locality || "";
    name = (name.split(" - ")[LANG === "nl" ? 1 : 0] || name.split(" - ")[0]).trim();
    photonAt = [c.lat, c.lng]; photonHit = [name, [p.city, p.district, p.county, p.locality].filter(Boolean).join(" - ")];
    if (seq === communeSeq) setCommune(...photonHit); // une réponse en retard n'écrase pas un lieu plus récent
  } catch (e) {}
}
fetch("data/communes-geo.json?v=" + Math.floor(Date.now() / 864e5)).then(r => r.ok ? r.json() : null)
  .then(d => { SHAPES = d?.communes || null; updateCommune(); }).catch(() => {});
map.on("moveend", updateCommune);

// ---------- GPS ----------
function startGps() {
  if (DEMO) $("gps").textContent = t("Mode test : tu peux agir sur tous les bancs");
  if (!navigator.geolocation) { $("gps").textContent = t("Ton téléphone ne donne pas sa position."); return; }
  navigator.geolocation.watchPosition(p => {
    S.pos = [p.coords.latitude, p.coords.longitude]; S.acc = p.coords.accuracy;
    if (following) updateCommune();
    if (!aroundMeDone && TILES) { aroundMeDone = true; loadTiles(S.pos[0] - 0.01, S.pos[1] - 0.015, S.pos[0] + 0.01, S.pos[1] + 0.015); }
    if (!aroundMeDone2 && (TILES || STATIC_BOX[0]) && !inStatic(S.pos[0], S.pos[1])) { aroundMeDone2 = true; loadAround(S.pos[0], S.pos[1]); }
    try { localStorage.setItem("banc-last", JSON.stringify([+S.pos[0].toFixed(3), +S.pos[1].toFixed(3)])); } catch (e) {}
    const first = !meMarker;
    if (first) { const el = document.createElement("div"); el.className = "me"; el.innerHTML = "<i></i>"; meMarker = new maplibregl.Marker({ element: el }).setLngLat([S.pos[1], S.pos[0]]).addTo(map); }
    else meMarker.setLngLat([S.pos[1], S.pos[0]]);
    // à l'ouverture, la carte se centre sur toi (sauf si tu l'as déjà déplacée) ; ensuite elle te suit tant que tu ne la bouges pas
    if (first && !userMoved && !S.adding) { map.jumpTo({ center: [S.pos[1], S.pos[0]], zoom: Math.max(map.getZoom(), 17) }); $("locBtn").classList.add("on"); }
    else if (following && !S.adding && !S.sel) map.easeTo({ center: [S.pos[1], S.pos[0]], duration: 600 });
    $("gps").textContent = DEMO ? t("Mode test : tu peux agir sur tous les bancs") : t("Position trouvée (précision {m} m)", { m: Math.round(S.acc) });
    if (!DEMO) { clearTimeout(startGps.h); startGps.h = setTimeout(() => $("gps").classList.add("gone"), 4000); }
    if (S.sel) updateDist();
  }, e => {
    $("gps").classList.remove("gone"); $("gps").textContent = e.code === 1 ? t("Position refusée : autorise la localisation pour baptiser et écrire.") : t("Position introuvable pour l'instant.");
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
$("locBtn").onclick = () => S.pos ? (following = true, $("locBtn").classList.add("on"), map.flyTo({ center: [S.pos[1], S.pos[0]], zoom: Math.max(map.getZoom(), 17) })) : toast(t("Position pas encore trouvée. Autorise la localisation pour ce site."));
$("park").onclick = () => window.BANC_SOCIAL.ranking();
$("searchBtn").onclick = () => {
  const on = document.body.classList.toggle("searching");
  if (on) { closeSheet(); $("q").focus(); } else { $("results").hidden = true; $("q").blur(); }
};
function distTo(b) { if (DEMO) return 0; return S.pos ? dist(S.pos, [b.lat, b.lng]) : Infinity; }

// ---------- fiche d'un banc ----------
function open(id) { if (S.adding) return; S.sel = id; draw(); render(); $("sheet").classList.add("open"); }
function closeSheet() { S.sel = null; $("sheet").classList.remove("open"); draw(); }
function updateDist() {
  const b = benches().find(x => x.id === S.sel); const el = $("dist"); if (!b || !el) return;
  const d = distTo(b), near = d <= C.NEAR_WRITE_M;
  el.className = "dist" + (near ? " ok" : "");
  el.textContent = DEMO ? t("Mode test : la distance est ignorée.") : d === Infinity ? t("Position inconnue : active la localisation.") :
    near ? t("Tu es à côté de ce banc ({m} m).", { m: Math.round(d) }) : t("Tu es à {d}. Approche-toi à moins de {m} m pour baptiser, marquer ton passage et écrire.", { d: dfmt(d), m: C.NEAR_WRITE_M });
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
  let h = `<div class="grip"></div><button class="close" type="button" id="xBtn" aria-label="${t("Fermer")}">×</button>`;
  // 1. en-tête : nom, infos, photo, distance
  const who = b.name && S.profiles?.[b.named_by]?.pseudo;
  h += `<h2>${esc(b.name ? t("Banc {name}", { name: b.name }) : t("Banc sans nom"))}</h2>`;
  h += `<p class="meta">${[b.where, b.matricule && t("matricule {m}", { m: b.matricule }), tn(vis.length, "{n} passage", "{n} passages"), tn(mems.length, "{n} souvenir", "{n} souvenirs")].filter(Boolean).map(esc).join(" · ")}</p>`;
  if (b.name) h += `<p class="meta">${who ? t("Baptisé par {who} le {date}", { who: `<b>${esc(who)}</b>`, date: esc(fmt(b.named_at)) }) : t("Baptisé le {date}", { date: esc(fmt(b.named_at)) })}${who && S.me && b.named_by !== S.me ? ` · <button class="rep" type="button" id="dmBaptiser">${t("Lui écrire")}</button>` : ""}${S.sb && b.named_by !== S.me ? ` <button class="rep" type="button" data-rep="${esc(b.id)}" data-kind="bench">${t("Signaler le nom")}</button>` : ""}</p>`;
  if (b.photo_url && /^https:\/\//.test(b.photo_url)) h += `<img class="phprev" src="${esc(b.photo_url)}" alt="${t("Photo du banc")}">`;
  if (b.inscription) h += `<p class="meta">${t("Plaque : « {text} »", { text: esc(b.inscription) })}</p>`;
  h += `<div id="dist" class="dist"></div>`;
  if (!S.sb) h += `<p class="note">${t("L'enregistrement n'est pas encore disponible : tu peux explorer, mais pas écrire.")}</p>`;
  else if (!S.me) h += `<div class="row"><button type="button" id="accBtn">${t("Crée ton compte pour baptiser et écrire")}</button></div>`;
  // 2. actions sur place : j'étais là, et baptiser si le banc n'a pas de nom
  h += `<div class="row acts"><button type="button" class="ghost" id="visitBtn" ${near && can && !iWas ? "" : "disabled"}>${iWas ? "✓ " + t("Tu es passé ici") : t("J'étais là")}</button>${!b.name ? `<button type="button" id="nameOpen" ${near && can ? "" : "disabled"}>${t("Baptiser ce banc")}</button>` : ""}</div>`;
  if (!b.name) h += `<div class="namebox" id="nameBox" hidden><h3>${t("Donne-lui un nom")}</h3><p class="meta" style="margin:0">${t("Le premier sur place lui donne un nom. Il est définitif.")}</p>
      <label class="f" for="nm">${t("Nom du banc")}</label><input type="text" id="nm" maxlength="40" placeholder="${t("Par exemple : Amandine, Mamie Jeanne…")}">
      <label class="f" for="mt">${t("Numéro ou matricule (s'il y en a un)")}</label><input type="text" id="mt" maxlength="20">
      <div class="row"><button type="button" id="nameBtn">${t("Baptiser")}</button><button type="button" class="ghost" id="nameNo">${t("Annuler")}</button></div><p class="err" id="nmErr"></p></div>`;
  // 3. souvenirs à lire
  h += `<h3>${t("Souvenirs")}</h3>`;
  if (!mems.length) h += `<p class="meta">${t("Aucun souvenir pour l'instant. Sois le premier.")}</p>`;
  else if (!read) h += `<div class="locked">${tn(mems.length, "{n} souvenir t'attend ici. Approche-toi du banc pour le lire.", "{n} souvenirs t'attendent ici. Approche-toi du banc pour les lire.")}</div>`;
  else h += mems.map(m => `<div class="mem"><p>${esc(m.body)}</p><span>${esc(m.sign || t("Anonyme"))} · ${esc(fmt(m.created_at))}</span>${m.shown_author && S.me && m.shown_author !== S.me ? ` <button class="rep" type="button" data-dm="${esc(m.shown_author)}">${t("Écrire")}</button>` : ""} <button class="rep" type="button" data-rep="${esc(m.id)}" data-kind="memory">${t("Signaler")}</button></div>`).join("");
  // 4. laisser un souvenir
  h += `<h3>${t("Laisser un souvenir")}</h3><textarea id="mx" maxlength="300" placeholder="${t("Ici, Sebastien et Amandine se sont embrassés pour la première fois…")}" ${near && can ? "" : "disabled"}></textarea><div class="count" id="mc">0 / 300</div>
    <label class="f" for="sg">${t("Signature")}</label><input type="text" id="sg" maxlength="30" placeholder="${t("Pseudo, prénom, ou vide pour anonyme")}" ${near && can ? "" : "disabled"}>
    <div class="row"><button type="button" id="memBtn" ${near && can ? "" : "disabled"}>${t("Déposer le souvenir")}</button></div><p class="err" id="mErr"></p>`;
  h += `<p class="note">${t("Pas d'insultes, pas de numéros ni d'adresses, prénoms seulement.")} <button class="rep" type="button" id="charterLink">${t("Lire la charte")}</button></p>`;
  $("sheet").innerHTML = h;
  $("xBtn").onclick = closeSheet;
  $("charterLink").onclick = () => window.BANC_SOCIAL.legal("charte");
  if ($("accBtn")) $("accBtn").onclick = () => window.BANC_ONB.account();
  if (S.pseudo && $("sg")) $("sg").value = S.pseudo;
  $("mx").oninput = e => $("mc").textContent = e.target.value.length + " / 300";
  if ($("nameBtn")) $("nameBtn").onclick = () => baptise(b);
  if ($("nameOpen")) $("nameOpen").onclick = () => { $("nameBox").hidden = false; $("nameOpen").hidden = true; $("nm").focus(); };
  if ($("nameNo")) $("nameNo").onclick = () => { $("nameBox").hidden = true; $("nameOpen").hidden = false; };
  $("visitBtn").onclick = () => visit(b);
  $("memBtn").onclick = () => addMem(b);
  $("sheet").querySelectorAll("[data-rep]").forEach(x => x.onclick = () => report(x.dataset.kind, x.dataset.rep, x));
  $("sheet").querySelectorAll("[data-dm]").forEach(x => x.onclick = () => window.BANC_SOCIAL.openThread(x.dataset.dm, b.id));
  if ($("dmBaptiser")) $("dmBaptiser").onclick = () => window.BANC_SOCIAL.openThread(b.named_by, b.id);
  updateDist();
}

// ---------- actions ----------
async function baptise(b) {
  const name = clean($("nm").value), mt = clean($("mt").value);
  if (name.length < 2) return $("nmErr").textContent = t("Donne-lui un nom d'au moins 2 lettres.");
  if (bad(name) || bad(mt)) return $("nmErr").textContent = t("Ce nom ne passe pas la modération.");
  $("nameBtn").disabled = true;
  const row = { name, matricule: mt || null, named_at: new Date().toISOString(), named_by: S.me };
  const r = S.rows[b.id]
    ? await S.sb.from("benches").update(row).eq("id", b.id).is("name", null).select()
    : await S.sb.from("benches").insert({ id: b.id, lat: b.lat, lng: b.lng, ...row }).select();
  if (r.error || !r.data?.length) { $("nmErr").textContent = t("Quelqu'un vient sans doute de le baptiser."); await refresh(); return; }
  toast(t("Le banc s'appelle désormais {name}.", { name }));
  await refresh();
}
async function visit(b) {
  const r = await S.sb.from("visits").insert({ bench_id: b.id, visitor: S.me });
  toast(r.error ? t("Passage déjà noté ou refusé.") : t("Passage noté sur ce banc."));
  await refresh();
}
async function addMem(b) {
  const body = clean($("mx").value), sign = clean($("sg").value);
  if (body.length < 3) return $("mErr").textContent = t("Écris quelques mots.");
  if (bad(body) || bad(sign)) return $("mErr").textContent = t("Pas de liens, numéros, adresses e-mail ou insultes.");
  $("memBtn").disabled = true;
  const r = await S.sb.from("memories").insert({ bench_id: b.id, body, sign: sign || null, author: S.me });
  if (r.error) { $("mErr").textContent = t("Enregistrement refusé."); $("memBtn").disabled = false; return; }
  toast(t("Souvenir déposé."));
  $("mx").value = ""; document.activeElement?.blur();
  await refresh();
}
async function report(kind, id, btn) {
  if (needAccount()) return;
  if (!confirm(kind === "bench" ? t("Signaler ce nom de banc comme choquant ou inapproprié ?") : t("Signaler ce souvenir comme choquant, faux ou inapproprié ?"))) return;
  btn.disabled = true;
  const r = await S.sb.from("reports").insert({ kind, target: id, reporter: S.me });
  toast(r.error ? t("Tu l'as déjà signalé.") : kind === "bench" ? t("Merci. Au bout de 3 signalements, le nom est retiré.") : t("Merci. Au bout de 3 signalements, le souvenir est masqué."));
}
// ---------- ajouter un banc : repère à placer + photo obligatoire ----------
const ADD = { photo: null };
function pickPos() { const c = map.getCenter(); return [c.lat, c.lng]; }
function pickCheck() {
  const pos = pickPos(), info = $("pickInfo"), ok = $("pickOk"); if (!info) return;
  const d = DEMO ? 0 : S.pos ? dist(S.pos, pos) : Infinity;
  const dup = benches().find(b => dist(pos, [b.lat, b.lng]) < 4);
  let msg, good = false;
  if (dup) msg = t("Un banc est déjà noté à cet endroit.");
  else if (d === Infinity) msg = t("Active la localisation : tu dois être près du banc.");
  else if (d > C.NEAR_WRITE_M) msg = t("Le repère est à {d} m de toi. Place-le à moins de {m} m.", { d: Math.round(d), m: C.NEAR_WRITE_M });
  else { msg = DEMO ? t("Mode test : distance ignorée.") : t("Repère à {d} m de toi.", { d: Math.round(d) }); good = true; }
  info.textContent = msg; info.className = "dist" + (good ? " ok" : "");
  ok.disabled = !(good && ADD.photo);
}
function startAdd() {
  if (needAccount()) return;
  closeSheet(); S.adding = true; ADD.photo = null;
  if (S.pos && !DEMO) map.easeTo({ center: [S.pos[1], S.pos[0]], zoom: Math.max(map.getZoom(), 18.5) });
  document.body.classList.add("picking"); document.body.classList.remove("panned");
  $("sheet").innerHTML = `<div class="grip"></div><h2>${t("Ajouter un banc")}</h2>
    <p class="meta">${t("Déplace la carte pour mettre le repère exactement sur le banc.")}</p>
    <div id="pickInfo" class="dist"></div>
    <p class="f">${t("Photo du banc (obligatoire)")}</p>
    <label class="photobtn" for="ph">${t("Prendre une photo")}</label><input type="file" id="ph" accept="image/*" capture="environment" class="vh">
    <img id="phPrev" class="phprev" alt="" hidden>
    <div class="row"><button type="button" id="pickOk" disabled>${t("Enregistrer le banc")}</button><button type="button" class="ghost" id="pickNo">${t("Annuler")}</button></div>
    <p class="err" id="pickErr"></p>`;
  $("sheet").classList.add("open", "short");
  requestAnimationFrame(() => { const h = $("sheet").offsetHeight; map.setPadding({ top: 0, left: 0, right: 0, bottom: h }); document.querySelector(".picker").style.top = `calc((100% - ${h}px) / 2)`; pickCheck(); });
  $("pickNo").onclick = stopAdd;
  $("ph").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { ADD.photo = await shrink(f); $("phPrev").src = URL.createObjectURL(ADD.photo); $("phPrev").hidden = false; document.querySelector(".photobtn").textContent = t("Reprendre la photo"); }
    catch (err) { ADD.photo = null; $("pickErr").textContent = t("Impossible de lire cette photo."); }
    pickCheck();
  };
  $("pickOk").onclick = saveBench;
  pickCheck();
}
function stopAdd() { map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 }); S.adding = false; document.body.classList.remove("picking"); $("sheet").classList.remove("open", "short"); }
function shrink(file) { // photo réduite à 1280 px, JPEG
  return new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob(b => b ? res(b) : rej(), "image/jpeg", .82);
    }; img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}
async function saveBench() {
  const btn = $("pickOk"); btn.disabled = true; btn.textContent = t("Envoi de la photo…");
  const pos = pickPos(), id = "u-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const path = `${S.me}/${id}.jpg`;
  const up = await S.sb.storage.from("bench-photos").upload(path, ADD.photo, { contentType: "image/jpeg" });
  if (up.error) { $("pickErr").textContent = t("La photo n'a pas pu être envoyée."); btn.textContent = t("Enregistrer le banc"); pickCheck(); return; }
  const photo_url = S.sb.storage.from("bench-photos").getPublicUrl(path).data.publicUrl;
  const r = await S.sb.from("benches").insert({ id, lat: pos[0], lng: pos[1], custom: true, added_by: S.me, photo_url });
  if (r.error) { $("pickErr").textContent = t("Ajout refusé."); btn.textContent = t("Enregistrer le banc"); pickCheck(); return; }
  stopAdd(); await refresh(); open(id); toast(t("Banc ajouté. Tu peux le baptiser."));
}
map.on("move", () => { if (S.adding) pickCheck(); });
$("addBtn").onclick = () => S.adding ? stopAdd() : startAdd();
map.on("click", () => { if (S.sel && !S.adding) closeSheet(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") S.adding ? stopAdd() : closeSheet(); });


// ---------- recherche d'adresse (Photon, données OpenStreetMap) ----------
let placeMarker = null, sTimer = null, sCtl = null, sItems = [];
function label(p) {
  const pr = p.properties, line1 = pr.name || [pr.street, pr.housenumber].filter(Boolean).join(" ");
  const line2 = [pr.name && pr.street ? [pr.street, pr.housenumber].filter(Boolean).join(" ") : "", pr.postcode, pr.city || pr.county, pr.country !== "Belgique" && pr.country !== "België" ? pr.country : ""].filter(Boolean).join(", ");
  return [line1 || line2, line1 ? line2 : ""];
}
async function suggest(text) {
  sCtl?.abort(); sCtl = new AbortController();
  const c = map.getCenter();
  try {
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&lang=${PHOTON_LANG}&limit=6&lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}`, { signal: sCtl.signal });
    sItems = (await r.json()).features || [];
  } catch (e) { if (e.name === "AbortError") return; sItems = []; }
  const ul = $("results");
  ul.innerHTML = sItems.length ? sItems.map((p, i) => { const [a1, a2] = label(p); return `<li role="option" data-i="${i}"><b>${esc(a1)}</b><span>${esc(a2)}</span></li>`; }).join("") : `<li><span>${t("Aucun résultat")}</span></li>`;
  ul.hidden = false;
}
function choose(i) {
  const p = sItems[i]; if (!p) return;
  const [lng, lat] = p.geometry.coordinates;
  $("results").hidden = true; $("q").value = label(p)[0]; $("q").blur();
  if (placeMarker) placeMarker.remove();
  const el = document.createElement("div"); el.className = "place";
  placeMarker = new maplibregl.Marker({ element: el, anchor: "bottom-left" }).setLngLat([lng, lat]).addTo(map);
  userMoved = true; following = false; $("locBtn").classList.remove("on");
  map.flyTo({ center: [lng, lat], zoom: 17 });
  if (inStatic(lat, lng)) loadTiles(lat - 0.01, lng - 0.015, lat + 0.01, lng + 0.015); else loadAround(lat, lng); // bancs autour de l'adresse
}
$("q").addEventListener("input", e => {
  clearTimeout(sTimer); const t = e.target.value.trim();
  if (t.length < 3) { $("results").hidden = true; return; }
  sTimer = setTimeout(() => suggest(t), 300);
});
$("results").addEventListener("click", e => { const li = e.target.closest("li[data-i]"); if (li) choose(+li.dataset.i); });
$("searchForm").addEventListener("submit", async e => { e.preventDefault(); const t = $("q").value.trim(); if (t.length < 2) return; await suggest(t); choose(0); });
$("q").addEventListener("focus", () => { if (S.sel) closeSheet(); if (sItems.length && $("q").value.trim().length >= 3) $("results").hidden = false; });
map.on("click", () => { $("results").hidden = true; if (!$("q").value.trim()) document.body.classList.remove("searching"); });

window.BANC = { S, esc, toast, open, closeSheet, map, fmt, refresh, loadMe, needAccount, bad, insult };
loadStatic(); loadPlaces(); initDb(); startGps();
})();
