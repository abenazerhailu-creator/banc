// Messagerie privée et profil (panneaux plein écran)
window.BANC_SOCIAL = (() => {
const $ = id => document.getElementById(id);
const B = () => window.BANC;
const esc = s => B().esc(s);
const ME = () => B().S.me, SB = () => B().S.sb;
let msgs = [], current = null, timer = null;

// ---------- utilitaires ----------
function pseudoOf(id) { return B().S.profiles?.[id]?.pseudo || "Quelqu'un"; }
function avatarHtml(id, size = 44) {
  const p = B().S.profiles?.[id], url = p?.avatar_url;
  return url && /^https:\/\//.test(url)
    ? `<img class="av" style="width:${size}px;height:${size}px" src="${esc(url)}" alt="">`
    : `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .45)}px">${esc((p?.pseudo || "?").slice(0, 1).toUpperCase())}</span>`;
}
const hm = t => new Date(t).toLocaleString("fr-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function panel(html) { const p = $("panel"); p.innerHTML = html; p.hidden = false; document.body.classList.add("panel-open"); B().closeSheet(); }
function closePanel() { const p = $("panel"); p.hidden = true; p.innerHTML = ""; document.body.classList.remove("panel-open"); current = null; }
function head(title, back) {
  return `<div class="ph"><button type="button" class="phb" id="pBack" aria-label="${back ? "Retour" : "Fermer"}">${back ? "‹" : "×"}</button><h2>${esc(title)}</h2></div>`;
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
  $("meDot").classList.toggle("on", !!SB() && !ME());
  const av = $("avatar"), id = ME(), p = B().S.profiles?.[id];
  if (id && p) { av.innerHTML = avatarHtml(id, 40); av.classList.add("on"); }
}
async function inbox() {
  if (B().needAccount()) return;
  await loadMsgs();
  const list = convos();
  panel(head("Messages") + `<div class="pb">
    <form id="newForm" class="newmsg"><input type="search" id="who" placeholder="Écrire à un pseudo…" autocomplete="off" aria-label="Chercher un pseudo"><ul id="whoRes" hidden></ul></form>
    ${list.length ? `<ul class="convos">${list.map(c => `<li><button type="button" data-o="${esc(c.other)}">${avatarHtml(c.other)}<span class="ct"><b>${esc(pseudoOf(c.other))}</b><span>${c.last.sender === ME() ? "Toi : " : ""}${esc(c.last.body)}</span></span><span class="cm">${esc(hm(c.last.created_at))}${c.unread ? `<i class="badge">${c.unread}</i>` : ""}</span></button></li>`).join("")}</ul>`
      : `<p class="empty">Pas encore de message. Touche « Écrire » sous un souvenir signé, ou « Lui écrire » sur un banc baptisé, pour contacter quelqu'un.</p>`}
  </div>`);
  $("pBack").onclick = closePanel;
  $("panel").querySelectorAll("[data-o]").forEach(x => x.onclick = () => openThread(x.dataset.o));
  $("who").oninput = e => {
    const t = e.target.value.trim().toLowerCase(), ul = $("whoRes");
    if (t.length < 2) { ul.hidden = true; return; }
    const hits = Object.values(B().S.profiles || {}).filter(p => p.id !== ME() && p.pseudo.toLowerCase().includes(t)).slice(0, 6);
    ul.innerHTML = hits.length ? hits.map(p => `<li><button type="button" data-o="${esc(p.id)}">${avatarHtml(p.id, 32)} ${esc(p.pseudo)}</button></li>`).join("") : `<li class="none">Aucun pseudo trouvé</li>`;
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
    ${list.length ? list.map(m => `<div class="msg ${m.sender === ME() ? "mine" : ""}"><p>${esc(m.body)}</p><span>${esc(hm(m.created_at))}</span></div>`).join("") : `<p class="empty">Écris le premier message${bench?.name ? ` à propos du banc ${esc(bench.name)}` : ""}.</p>`}
  </div><form class="compose" id="cmp"><textarea id="mtx" rows="1" maxlength="1000" placeholder="Message" aria-label="Message"></textarea><button type="submit" id="snd" aria-label="Envoyer"><svg viewBox="0 0 24 24"><path d="M20 4 4 10.6l6.6 2.8L13.4 20z" fill="currentColor"/></svg></button></form>`);
  $("pBack").onclick = inbox;
  const thr = $("thr"); thr.scrollTop = thr.scrollHeight;
  $("cmp").onsubmit = async e => {
    e.preventDefault(); const body = $("mtx").value.trim(); if (!body) return;
    $("snd").disabled = true;
    const r = await SB().from("messages").insert({ sender: ME(), recipient: other, body, bench_id: benchId || null });
    $("snd").disabled = false;
    if (r.error) return B().toast("Message non envoyé.");
    $("mtx").value = ""; await loadMsgs(); renderThread();
  };
}

// ---------- profil ----------
async function profile() {
  const { S } = B();
  if (!S.sb) return B().toast("Les comptes arrivent très bientôt.");
  if (!S.me) return window.BANC_ONB.account();
  const [priv, user] = await Promise.all([S.sb.from("profile_private").select("*").eq("id", S.me).maybeSingle(), S.sb.auth.getUser()]);
  const me = S.profiles?.[S.me] || {}, pv = priv.data || {};
  const named = Object.values(S.rows).filter(b => b.named_by === S.me);
  const added = Object.values(S.rows).filter(b => b.added_by === S.me && !b.name);
  const visits = S.visits.filter(v => v.visitor === S.me).length;
  const myMems = (await S.sb.rpc("my_memories")).data || [];
  const benchLink = b => `<li><button type="button" data-b="${esc(b.id)}"><b>${b.name ? "Banc " + esc(b.name) : "Banc sans nom"}</b><span>${b.matricule ? "matricule " + esc(b.matricule) : esc(b.where || "")}</span></button></li>`;
  panel(head("Mon profil") + `<div class="pb">
    <div class="prof">
      <label class="avedit" for="avIn">${avatarHtml(S.me, 96)}<span>Changer la photo</span></label><input type="file" id="avIn" accept="image/*" class="vh">
      <div><h3 class="pname">${esc(me.pseudo || "")}</h3><p class="meta">${esc(user.data?.user?.email || "")}</p></div>
    </div>
    <div class="kpis"><div><b>${named.length}</b><span>baptisé${named.length > 1 ? "s" : ""}</span></div><div><b>${myMems.length}</b><span>souvenir${myMems.length > 1 ? "s" : ""}</span></div><div><b>${visits}</b><span>passage${visits > 1 ? "s" : ""}</span></div></div>
    <h3>Mes informations</h3>
    <form id="pf">
      <label class="f" for="pPs">Pseudo (public)</label><input type="text" id="pPs" maxlength="24" value="${esc(me.pseudo || "")}">
      <label class="f" for="pFn">Prénom (privé)</label><input type="text" id="pFn" maxlength="40" autocomplete="given-name" value="${esc(pv.first_name || "")}">
      <label class="f" for="pLn">Nom (privé)</label><input type="text" id="pLn" maxlength="40" autocomplete="family-name" value="${esc(pv.last_name || "")}">
      <div class="row"><button type="submit" id="pSave">Enregistrer</button></div><p class="err" id="pErr"></p>
    </form>
    <h3>Mes bancs</h3>${named.length || added.length ? `<ul class="blist">${[...named, ...added].map(benchLink).join("")}</ul>` : `<p class="meta">Tu n'as pas encore baptisé ni ajouté de banc.</p>`}
    <h3>Mes souvenirs</h3>${myMems.length ? `<ul class="blist">${myMems.map(m => `<li><button type="button" data-b="${esc(m.bench_id)}"><b>${esc(S.rows[m.bench_id]?.name ? "Banc " + S.rows[m.bench_id].name : "Un banc")}</b><span>${esc(m.body)}</span></button></li>`).join("")}</ul>` : `<p class="meta">Aucun souvenir pour l'instant.</p>`}
    <h3>Plus</h3>
    <ul class="blist"><li><button type="button" id="pIntro"><b>Revoir l'introduction</b></button></li><li><button type="button" id="pOut"><b>Me déconnecter</b></button></li></ul>
    <p class="note">Ton prénom et ton nom ne sont visibles que par toi. Les autres voient seulement ton pseudo et ta photo.</p>
  </div>`);
  $("pBack").onclick = closePanel;
  $("panel").querySelectorAll("[data-b]").forEach(x => x.onclick = () => { const b = S.rows[x.dataset.b] || S.osm.find(o => o.id === x.dataset.b); if (!b) return; closePanel(); B().map.flyTo({ center: [b.lng, b.lat], zoom: 18 }); B().open(b.id); });
  $("pIntro").onclick = () => { closePanel(); window.BANC_ONB.carousel(); };
  $("pOut").onclick = async () => { await S.sb.auth.signOut(); location.reload(); };
  $("avIn").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const blob = await square(f), path = `${S.me}/avatar.jpg`;
      const up = await S.sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (up.error) throw up.error;
      const url = S.sb.storage.from("avatars").getPublicUrl(path).data.publicUrl + "?t=" + Date.now();
      const r = await S.sb.from("profiles").update({ avatar_url: url }).eq("id", S.me);
      if (r.error) throw r.error;
      await B().refresh(); dots(); profile(); B().toast("Photo mise à jour.");
    } catch (err) { B().toast("La photo n'a pas pu être enregistrée."); }
  };
  $("pf").onsubmit = async e => {
    e.preventDefault();
    const pseudo = $("pPs").value.replace(/\s+/g, " ").trim(), fn = $("pFn").value.trim(), ln = $("pLn").value.trim();
    if (pseudo.length < 2) return $("pErr").textContent = "Le pseudo doit faire au moins 2 caractères.";
    $("pSave").disabled = true;
    const a = await S.sb.from("profiles").update({ pseudo }).eq("id", S.me);
    const b = await S.sb.from("profile_private").upsert({ id: S.me, first_name: fn || null, last_name: ln || null });
    $("pSave").disabled = false;
    if (a.error) return $("pErr").textContent = a.error.code === "23505" ? "Ce pseudo est déjà pris." : "Enregistrement impossible.";
    if (b.error) return $("pErr").textContent = "Prénom et nom non enregistrés.";
    await B().loadMe(); await B().refresh(); dots(); B().toast("Profil enregistré.");
  };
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

$("msgBtn").onclick = inbox;
$("meBtn").onclick = profile;
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("panel").hidden) closePanel(); });
setInterval(async () => { if (ME()) { await loadMsgs(); if (current && !$("panel").hidden && document.activeElement?.id !== "mtx") renderThread(); } else dots(); }, 15000);
setTimeout(() => { loadMsgs(); dots(); }, 2500);
return { openThread, inbox, profile, dots };
})();
