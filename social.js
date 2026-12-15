// Messagerie privée et profil (panneaux plein écran)
window.BANC_SOCIAL = (() => {
const $ = id => document.getElementById(id);
const B = () => window.BANC;
const { t, tn, LANG, LOCALE } = window.BANC_I18N;
const esc = s => B().esc(s);
const ME = () => B().S.me, SB = () => B().S.sb;
let msgs = [], current = null, timer = null;

// ---------- utilitaires ----------
function pseudoOf(id) { return B().S.profiles?.[id]?.pseudo || t("Quelqu'un"); }
function avatarHtml(id, size = 44) {
  const p = B().S.profiles?.[id], url = p?.avatar_url;
  return url && /^https:\/\//.test(url)
    ? `<img class="av" style="width:${size}px;height:${size}px" src="${esc(url)}" alt="">`
    : `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .45)}px">${esc((p?.pseudo || "?").slice(0, 1).toUpperCase())}</span>`;
}
const hm = t => new Date(t).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function panel(html) { const p = $("panel"); p.innerHTML = html; p.hidden = false; document.body.classList.add("panel-open"); B().closeSheet(); }
function closePanel() { const p = $("panel"); p.classList.remove("top"); p.hidden = true; p.innerHTML = ""; document.body.classList.remove("panel-open"); current = null; }
function head(title, back) {
  return `<div class="ph"><button type="button" class="phb" id="pBack" aria-label="${back ? t("Retour") : t("Fermer")}">${back ? "‹" : "×"}</button><h2>${esc(title)}</h2></div>`;
}

// ---------- messages ----------
async function loadMsgs() {
  if (!SB() || !ME()) { msgs = []; return; }
  const r = await SB().from("messages").select("*").order("created_at");
  if (!r.error) msgs = r.data;
  dots();
}
function convos() {
  const by = {};
  for (const m of msgs) { const other = m.sender === ME() ? m.recipient : m.sender; (by[other] ||= []).push(m); }
  return Object.entries(by).map(([other, list]) => ({ other, last: list[list.length - 1], unread: list.filter(m => m.recipient === ME() && !m.read_at).length }))
    .sort((a, b) => b.last.created_at.localeCompare(a.last.created_at));
}
function dots() {
  const unread = msgs.some(m => m.recipient === ME() && !m.read_at);
  $("msgDot").classList.toggle("on", unread);
  $("meDot").classList.toggle("on", (!!SB() && !ME()) || freshNews().length > 0);
  const av = $("avatar"), id = ME(), p = B().S.profiles?.[id];
  if (id && p) { av.innerHTML = avatarHtml(id, 32); av.classList.add("on"); }
}
async function inbox() {
  if (B().needAccount()) return;
  await loadMsgs();
  const list = convos();
  panel(head(t("Messages")) + `<div class="pb">
    <form id="newForm" class="newmsg"><input type="search" id="who" placeholder="${t("Écrire à un pseudo…")}" autocomplete="off" aria-label="${t("Chercher un pseudo")}"><ul id="whoRes" hidden></ul></form>
    ${list.length ? `<ul class="convos">${list.map(c => `<li><button type="button" data-o="${esc(c.other)}">${avatarHtml(c.other)}<span class="ct"><b>${esc(pseudoOf(c.other))}</b><span>${c.last.sender === ME() ? t("Toi : ") : ""}${esc(c.last.body)}</span></span><span class="cm">${esc(hm(c.last.created_at))}${c.unread ? `<i class="badge">${c.unread}</i>` : ""}</span></button></li>`).join("")}</ul>`
      : `<p class="empty">${t("Pas encore de message. Touche « Écrire » sous un souvenir signé, ou « Lui écrire » sur un banc baptisé, pour contacter quelqu'un.")}</p>`}
  </div>`);
  $("pBack").onclick = closePanel;
  $("panel").querySelectorAll("[data-o]").forEach(x => x.onclick = () => openThread(x.dataset.o));
  $("who").oninput = e => {
    const t = e.target.value.trim().toLowerCase(), ul = $("whoRes");
    if (t.length < 2) { ul.hidden = true; return; }
    const hits = Object.values(B().S.profiles || {}).filter(p => p.id !== ME() && p.pseudo.toLowerCase().includes(t)).slice(0, 6);
    ul.innerHTML = hits.length ? hits.map(p => `<li><button type="button" data-o="${esc(p.id)}">${avatarHtml(p.id, 32)} ${esc(p.pseudo)}</button></li>`).join("") : `<li class="none">${t("Aucun pseudo trouvé")}</li>`;
    ul.hidden = false;
    ul.querySelectorAll("[data-o]").forEach(x => x.onclick = () => openThread(x.dataset.o));
  };
  $("newForm").onsubmit = e => e.preventDefault();
}
async function openThread(other, benchId) {
  if (B().needAccount()) return;
  if (!other || other === ME()) return;
  current = { other, benchId };
  await loadMsgs();
  renderThread();
  const unread = msgs.filter(m => m.sender === other && m.recipient === ME() && !m.read_at).map(m => m.id);
  if (unread.length) { await SB().from("messages").update({ read_at: new Date().toISOString() }).in("id", unread); await loadMsgs(); }
}
function renderThread() {
  const { other, benchId } = current;
  const list = msgs.filter(m => (m.sender === other && m.recipient === ME()) || (m.sender === ME() && m.recipient === other));
  const bench = benchId && B().S.rows?.[benchId];
  panel(head(pseudoOf(other), true) + `<div class="pb thread" id="thr">
    ${list.length ? list.map(m => `<div class="msg ${m.sender === ME() ? "mine" : ""}"><p>${esc(m.body)}</p><span>${esc(hm(m.created_at))}</span></div>`).join("") : `<p class="empty">${bench?.name ? t("Écris le premier message à propos du banc {name}.", { name: esc(bench.name) }) : t("Écris le premier message.")}</p>`}
  </div><form class="compose" id="cmp"><textarea id="mtx" rows="1" maxlength="1000" placeholder="${t("Message")}" aria-label="${t("Message")}"></textarea><button type="submit" id="snd" aria-label="${t("Envoyer")}"><svg viewBox="0 0 24 24"><path d="M20 4 4 10.6l6.6 2.8L13.4 20z" fill="currentColor"/></svg></button></form>`);
  $("pBack").onclick = inbox;
  const thr = $("thr"); thr.scrollTop = thr.scrollHeight;
  $("cmp").onsubmit = async e => {
    e.preventDefault(); const body = $("mtx").value.trim(); if (!body) return;
    if (B().insult(body)) return B().toast(t("Ce message contient des mots blessants. Reformule-le."));
    $("snd").disabled = true;
    const r = await SB().from("messages").insert({ sender: ME(), recipient: other, body, bench_id: benchId || null });
    $("snd").disabled = false;
    if (r.error) return B().toast(t("Message non envoyé."));
    $("mtx").value = ""; await loadMsgs(); renderThread();
  };
}

// ---------- profil ----------
async function profile() {
  const { S } = B();
  if (!S.sb) return B().toast(t("Les comptes arrivent très bientôt."));
  if (!S.me) return window.BANC_ONB.account();
  const [priv, user] = await Promise.all([S.sb.from("profile_private").select("*").eq("id", S.me).maybeSingle(), S.sb.auth.getUser()]);
  const me = S.profiles?.[S.me] || {}, pv = priv.data || {};
  const named = Object.values(S.rows).filter(b => b.named_by === S.me);
  const added = Object.values(S.rows).filter(b => b.added_by === S.me && !b.name);
  const visits = S.visits.filter(v => v.visitor === S.me).length;
  const myMems = (await S.sb.rpc("my_memories")).data || [];
  const news = freshNews(); markSeen();
  const badges = [
    ["🪑", t("Premier baptême"), named.length >= 1], ["🏅", t("5 bancs baptisés"), named.length >= 5],
    ["✍️", t("Premier souvenir"), myMems.length >= 1], ["🧭", t("Explorateur · 10 passages"), visits >= 10],
    ["📍", t("Pionnier · banc ajouté"), Object.values(S.rows).some(b => b.added_by === S.me)]];
  const benchLink = b => `<li><button type="button" data-b="${esc(b.id)}"><b>${esc(b.name ? t("Banc {name}", { name: b.name }) : t("Banc sans nom"))}</b><span>${esc(b.matricule ? t("matricule {m}", { m: b.matricule }) : b.where || "")}</span></button></li>`;
  panel(head(t("Mon profil")) + `<div class="pb">
    <div class="prof">
      <label class="avedit" for="avIn">${avatarHtml(S.me, 96)}<span>${t("Changer la photo")}</span></label><input type="file" id="avIn" accept="image/*" class="vh">
      <div><h3 class="pname">${esc(me.pseudo || "")}</h3><p class="meta">${esc(user.data?.user?.email || "")}</p></div>
    </div>
    <div class="kpis"><div><b>${named.length}</b><span>${tn(named.length, "baptisé", "baptisés")}</span></div><div><b>${myMems.length}</b><span>${tn(myMems.length, "souvenir", "souvenirs")}</span></div><div><b>${visits}</b><span>${tn(visits, "passage", "passages")}</span></div></div>
    ${news.length ? `<h3>${t("Nouveautés")}</h3><ul class="blist prof-news">${news.map(m => `<li><button type="button" data-b="${esc(m.bench_id)}"><b>${t("Nouveau souvenir sur le banc {name}", { name: esc(S.rows[m.bench_id]?.name || "") })}</b><span>${esc(m.sign || t("Anonyme"))} · ${esc(B().fmt(m.created_at))}</span></button></li>`).join("")}</ul>` : ""}
    <h3>${t("Mes badges")}</h3><div class="badges">${badges.map(([i, t, on]) => `<div class="badge-c ${on ? "" : "off"}"><i aria-hidden="true">${i}</i>${esc(t)}</div>`).join("")}</div>
    <h3>${t("Mes informations")}</h3>
    <form id="pf">
      <label class="f" for="pPs">${t("Pseudo (public)")}</label><input type="text" id="pPs" maxlength="24" value="${esc(me.pseudo || "")}">
      <label class="f" for="pFn">${t("Prénom (privé)")}</label><input type="text" id="pFn" maxlength="40" autocomplete="given-name" value="${esc(pv.first_name || "")}">
      <label class="f" for="pLn">${t("Nom (privé)")}</label><input type="text" id="pLn" maxlength="40" autocomplete="family-name" value="${esc(pv.last_name || "")}">
      <div class="row"><button type="submit" id="pSave">${t("Enregistrer")}</button></div><p class="err" id="pErr"></p>
    </form>
    <h3>${t("Mes bancs")}</h3>${named.length || added.length ? `<ul class="blist">${[...named, ...added].map(benchLink).join("")}</ul>` : `<p class="meta">${t("Tu n'as pas encore baptisé ni ajouté de banc.")}</p>`}
    <h3>${t("Mes souvenirs")}</h3>${myMems.length ? `<ul class="blist">${myMems.map(m => `<li><button type="button" data-b="${esc(m.bench_id)}"><b>${esc(S.rows[m.bench_id]?.name ? t("Banc {name}", { name: S.rows[m.bench_id].name }) : t("Un banc"))}</b><span>${esc(m.body)}</span></button></li>`).join("")}</ul>` : `<p class="meta">${t("Aucun souvenir pour l'instant.")}</p>`}
    <h3>${t("Plus")}</h3>
    <ul class="blist"><li><button type="button" id="pIntro"><b>${t("Revoir l'introduction")}</b></button></li><li><button type="button" id="pLang"><b>${t("Langue")}</b><span>${{ fr: "Français", nl: "Nederlands", en: "English" }[LANG]}</span></button></li><li><button type="button" id="pCh"><b>${t("Charte de BANC")}</b></button></li><li><button type="button" id="pPriv"><b>${t("Vie privée et données")}</b></button></li><li><button type="button" id="pOut"><b>${t("Me déconnecter")}</b></button></li></ul>
    <p class="note">${t("Ton prénom et ton nom ne sont visibles que par toi. Les autres voient seulement ton pseudo et ta photo.")}</p>
  </div>`);
  $("pBack").onclick = closePanel;
  $("panel").querySelectorAll("[data-b]").forEach(x => x.onclick = () => { const b = S.rows[x.dataset.b] || S.osm.find(o => o.id === x.dataset.b); if (!b) return; closePanel(); B().map.flyTo({ center: [b.lng, b.lat], zoom: 18 }); B().open(b.id); });
  $("pLang").onclick = () => { closePanel(); window.BANC_ONB.language(); };
  $("pIntro").onclick = () => { closePanel(); window.BANC_ONB.carousel(); };
  $("pCh").onclick = () => legal("charte", true); $("pPriv").onclick = () => legal("privacy", true);
  $("pOut").onclick = async () => { await S.sb.auth.signOut(); location.reload(); };
  $("avIn").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      e.target.value = "";
      const blob = await cropAvatar(f); if (!blob) return;
      const path = `${S.me}/avatar.jpg`;
      const up = await S.sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (up.error) throw up.error;
      const url = S.sb.storage.from("avatars").getPublicUrl(path).data.publicUrl + "?t=" + Date.now();
      const r = await S.sb.from("profiles").update({ avatar_url: url }).eq("id", S.me);
      if (r.error) throw r.error;
      await B().refresh(); dots(); profile(); B().toast(t("Photo mise à jour."));
    } catch (err) { B().toast(t("La photo n'a pas pu être enregistrée.")); }
  };
  $("pf").onsubmit = async e => {
    e.preventDefault();
    const pseudo = $("pPs").value.replace(/\s+/g, " ").trim(), fn = $("pFn").value.trim(), ln = $("pLn").value.trim();
    if (pseudo.length < 2) return $("pErr").textContent = t("Le pseudo doit faire au moins 2 caractères.");
    if (B().bad(pseudo)) return $("pErr").textContent = t("Ce pseudo ne passe pas la modération.");
    $("pSave").disabled = true;
    const a = await S.sb.from("profiles").update({ pseudo }).eq("id", S.me);
    const b = await S.sb.from("profile_private").upsert({ id: S.me, first_name: fn || null, last_name: ln || null });
    $("pSave").disabled = false;
    if (a.error) return $("pErr").textContent = a.error.code === "23505" ? t("Ce pseudo est déjà pris.") : t("Enregistrement impossible.");
    if (b.error) return $("pErr").textContent = t("Prénom et nom non enregistrés.");
    await B().loadMe(); await B().refresh(); dots(); B().toast(t("Profil enregistré."));
  };
}
// ---------- cadrage de la photo de profil dans un rond (glisser, pincer, curseur) ----------
function cropAvatar(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onerror = rej;
    img.onload = () => {
      const W = Math.min(innerWidth - 40, 340), iw = img.naturalWidth, ih = img.naturalHeight;
      const min = W / Math.min(iw, ih), max = min * 4;
      let k = min, x = (W - iw * k) / 2, y = (W - ih * k) / 2;
      const o = document.createElement("div"); o.className = "crop";
      o.innerHTML = `<p class="crop-t">${t("Place ta photo dans le rond")}</p>
        <div class="crop-box" style="width:${W}px;height:${W}px"><img alt="" draggable="false"><div class="crop-ring"></div></div>
        <input type="range" class="crop-z" min="0" max="1000" value="0" aria-label="${t("Zoom")}">
        <p class="crop-h">${t("Glisse pour déplacer, pince ou utilise le curseur pour zoomer.")}</p>
        <div class="row"><button type="button" class="ghost light" data-a="no">${t("Annuler")}</button><button type="button" data-a="ok">${t("Valider")}</button></div>`;
      document.body.appendChild(o);
      const im = o.querySelector("img"), box = o.querySelector(".crop-box"), z = o.querySelector(".crop-z");
      im.src = img.src;
      const clamp = () => { x = Math.min(0, Math.max(W - iw * k, x)); y = Math.min(0, Math.max(W - ih * k, y)); };
      const draw = () => { clamp(); im.style.transform = `translate(${x}px,${y}px) scale(${k})`; z.value = Math.round((k - min) / (max - min) * 1000); };
      const zoomTo = (nk, cx = W / 2, cy = W / 2) => { nk = Math.min(max, Math.max(min, nk)); x = cx - (cx - x) * nk / k; y = cy - (cy - y) * nk / k; k = nk; draw(); };
      const pts = new Map(); let last = null;
      box.onpointerdown = e => { box.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = null; };
      box.onpointermove = e => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 1) { x += e.clientX - prev[0]; y += e.clientY - prev[1]; draw(); return; }
        const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]), r = box.getBoundingClientRect();
        if (last) zoomTo(k * dd / last, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        last = dd;
      };
      box.onpointerup = box.onpointercancel = e => { pts.delete(e.pointerId); last = null; };
      box.onwheel = e => { e.preventDefault(); const r = box.getBoundingClientRect(); zoomTo(k * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top); };
      z.oninput = () => zoomTo(min + (max - min) * z.value / 1000);
      draw();
      o.querySelector('[data-a="no"]').onclick = () => { o.remove(); res(null); };
      o.querySelector('[data-a="ok"]').onclick = () => {
        const cv = document.createElement("canvas"); cv.width = cv.height = 400;
        cv.getContext("2d").drawImage(img, -x / k, -y / k, W / k, W / k, 0, 0, 400, 400);
        o.remove(); cv.toBlob(b => b ? res(b) : rej(), "image/jpeg", .88);
      };
    };
    img.src = URL.createObjectURL(file);
  });
}
function square(file) { // photo carrée 400 px
  return new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const s = Math.min(img.width, img.height), cv = document.createElement("canvas"); cv.width = cv.height = 400;
      cv.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 400, 400);
      cv.toBlob(b => b ? res(b) : rej(), "image/jpeg", .85);
    }; img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}


// ---------- nouveautés : souvenirs laissés sur les bancs que j'ai baptisés ----------
const seenKey = () => "banc_seen_" + ME();
function freshNews() {
  const { S } = B(); if (!ME()) return [];
  const since = localStorage.getItem(seenKey()) || "";
  return (S.mems || []).filter(m => S.rows[m.bench_id]?.named_by === ME() && m.shown_author !== ME() && m.created_at > since).reverse();
}
function markSeen() { try { localStorage.setItem(seenKey(), new Date().toISOString()); } catch (e) {} dots(); }
let newsToasted = false;
function news() {
  if (!ME()) return;
  if (localStorage.getItem(seenKey()) === null) { markSeen(); return; } // première fois : on part de maintenant
  const n = freshNews().length;
  dots();
  if (n && !newsToasted) { newsToasted = true; B().toast(tn(n, "{n} nouveau souvenir sur tes bancs. Ouvre ton profil.", "{n} nouveaux souvenirs sur tes bancs. Ouvre ton profil.")); }
}

// ---------- charte et vie privée ----------
const LEGAL_FR = {
  charte: ["Charte de BANC", `
    <p>BANC rassemble les histoires des bancs publics. Pour que chacun s'y sente bien :</p>
    <ul>
      <li><b>Bienveillance.</b> Pas d'insultes, de moqueries, de propos racistes, sexistes ou haineux.</li>
      <li><b>Respect des autres.</b> Pas de nom de famille, d'adresse, de numéro de téléphone ni d'e-mail, ni les tiens ni ceux des autres. Un prénom suffit.</li>
      <li><b>Pas de dénonciation.</b> Un souvenir raconte un moment, il ne vise pas une personne.</li>
      <li><b>Des noms dignes.</b> Le nom d'un banc est définitif : choisis-le pour qu'il fasse sourire, pas pour blesser.</li>
      <li><b>Sur place pour de vrai.</b> On baptise et on écrit seulement à côté du banc. Les bancs ajoutés doivent avoir une vraie photo.</li>
      <li><b>Pas de publicité</b> ni de liens.</li>
    </ul>
    <h3>Signaler</h3>
    <p>Chaque souvenir et chaque nom de banc a un bouton « Signaler ». Au bout de 3 signalements, le souvenir est masqué et le nom est retiré : le banc peut alors être rebaptisé. Les comptes qui ne respectent pas la charte peuvent être supprimés.</p>`],
  privacy: ["Vie privée et données", `
    <p><i>Version de travail, à faire relire avant le lancement public. Ce n'est pas un avis juridique.</i></p>
    <h3>Qui est responsable</h3><p>BANC est un projet personnel et indépendant mené à Bruxelles. Contact : à compléter.</p>
    <h3>Ce que nous enregistrons</h3>
    <ul>
      <li>Ton adresse e-mail, pour te connecter (code à usage unique, pas de mot de passe).</li>
      <li>Ton pseudo et ta photo de profil, visibles par les autres.</li>
      <li>Ton prénom et ton nom, si tu les donnes : visibles par toi seul.</li>
      <li>Les noms de bancs, souvenirs, passages, photos de bancs, signalements et messages privés que tu crées.</li>
    </ul>
    <h3>Ta position</h3><p>Ta position GPS reste sur ton téléphone. Elle sert à vérifier que tu es près d'un banc et à afficher la carte. Nous ne l'enregistrons pas et ne gardons pas d'historique de tes déplacements. Seule la position du banc est enregistrée.</p>
    <h3>Pourquoi</h3><p>Faire fonctionner le service (base légale : exécution du service que tu demandes) et le protéger des abus (intérêt légitime).</p>
    <h3>Avec qui</h3>
    <ul>
      <li>Supabase : base de données et comptes, hébergés dans l'Union européenne.</li>
      <li>GitHub Pages : hébergement de l'application.</li>
      <li>OpenFreeMap et OpenStreetMap (Overpass) : fonds de carte et liste des bancs.</li>
      <li>Photon (komoot) : recherche d'adresse et nom de la commune, à partir de la position de la carte.</li>
    </ul>
    <p>Rien n'est vendu ni utilisé pour de la publicité. Pas de traceur publicitaire.</p>
    <h3>Combien de temps</h3><p>Tant que ton compte existe. Si tu le supprimes, ton profil, tes messages et ton nom privé sont effacés. Les noms de bancs et souvenirs restent, sans lien avec toi.</p>
    <h3>Tes droits</h3><p>Tu peux consulter, corriger, exporter ou supprimer tes données, et t'opposer à un traitement, en écrivant au contact ci-dessus. Tu peux aussi saisir l'Autorité de protection des données (autoriteprotectiondonnees.be).</p>
    <p>BANC est réservé aux personnes de 13 ans et plus.</p>`]
};
function legal(which, fromProfile) {
  const [title, html] = (window.BANC_LEGAL?.[LANG] || LEGAL_FR)[which];
  panel(head(title, fromProfile) + `<div class="pb legal">${html}</div>`);
  $("panel").classList.toggle("top", !$("onb").hidden); // au-dessus de l'écran de création de compte
  $("pBack").onclick = fromProfile ? profile : closePanel;
}

$("msgBtn").onclick = inbox;
$("meBtn").onclick = profile;
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("panel").hidden) closePanel(); });
setInterval(async () => { if (ME()) { await loadMsgs(); if (current && !$("panel").hidden && document.activeElement?.id !== "mtx") renderThread(); } else dots(); }, 15000);
setTimeout(() => { loadMsgs(); dots(); }, 2500);
return { openThread, inbox, profile, dots, news, legal };
})();
