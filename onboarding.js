// Accueil : carrousel d'explication puis création de compte (e-mail + code, pseudo)
window.BANC_ONB = (() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

const BENCH = (fill = "#FFC629") => `<g fill="${fill}"><rect x="40" y="70" width="160" height="16" rx="5"/><rect x="40" y="95" width="160" height="16" rx="5"/><rect x="30" y="120" width="180" height="18" rx="5"/><rect x="48" y="138" width="14" height="44" rx="4"/><rect x="178" y="138" width="14" height="44" rx="4"/></g>`;
const SLIDES = [
  { t: "Chaque banc a une histoire", lines: ["Un premier rendez-vous", "Une pause entre deux cours", "Des heures à refaire le monde"], end: "BANC est le répertoire des bancs de ta ville !",
    a: `<svg viewBox="0 0 240 200"><circle cx="190" cy="40" r="22" fill="#FFC629" opacity=".9"/>${BENCH()}<path d="M0 182h240" stroke="#9fd39a" stroke-width="6"/></svg>` },
  { t: "Donne-lui un nom", p: "Le premier qui trouve un banc sans nom le baptise, comme on donne un nom à une rue. Ton nom, celui de ta grand-mère, d'un ami. Pour toujours.",
    a: `<svg viewBox="0 0 240 200"><g fill="#2f7a4b"><rect x="28" y="44" width="184" height="46" rx="8"/><rect x="30" y="120" width="180" height="18" rx="5"/><rect x="48" y="138" width="14" height="44" rx="4"/><rect x="178" y="138" width="14" height="44" rx="4"/><rect x="58" y="90" width="10" height="30"/><rect x="172" y="90" width="10" height="30"/></g><text id="typeName" x="120" y="78" text-anchor="middle" font-family="Caveat, 'Bradley Hand', cursive" font-weight="700" font-size="34" fill="#FFC629"></text><path d="M0 182h240" stroke="#9fd39a" stroke-width="6"/></svg>`, type: "Banc Amandine", typeId: "typeName", speed: 110, fit: true },
  { t: "Laisse un souvenir", p: "Écris ce que tu as vécu sur ce banc, ou marque simplement que tu es passé par là.",
    a: `<div class="bubble"><span id="typeMem"></span><i class="caret"></i></div><svg viewBox="0 0 240 200">${BENCH("#2f7a4b")}<path d="M0 182h240" stroke="#9fd39a" stroke-width="6"/></svg>`,
    type: "Amandine et Sébastien se sont embrassés pour la première fois ici.", typeId: "typeMem", speed: 55 },
  { t: "Assieds-toi et lis", p: "Les souvenirs ne se lisent qu'à côté du banc. Découvre ce que d'autres ont vécu à l'endroit exact où tu es assis.", hint: "Peut-être quelqu'un que tu connais.",
    a: `<svg viewBox="0 0 240 200">${BENCH()}<circle cx="120" cy="46" r="30" fill="#0a84ff" opacity=".25"/><circle cx="120" cy="46" r="12" fill="#0a84ff" stroke="#fff" stroke-width="4"/></svg>` }
];

let sb = null, done = null, email = "";
function show(html) { const o = $("onb"); o.innerHTML = html; o.hidden = false; document.body.classList.add("onb-open"); }
function close() { const o = $("onb"); o.hidden = true; o.innerHTML = ""; document.body.classList.remove("onb-open"); done && done(); }

function carousel() {
  show(`<div class="onb-skip"><button type="button" class="ghost light" id="onbSkip">Passer</button></div>
    <div class="slides" id="slides">${SLIDES.map((s, i) => `<section class="slide" aria-label="${i + 1} sur ${SLIDES.length}"><div class="art">${s.a}</div><h2>${esc(s.t)}</h2>${s.lines ? `<ul class="story">${s.lines.map((l, k) => `<li style="--d:${0.6 + k * 0.9}s">${esc(l)}</li>`).join("")}</ul><p class="story-end" style="--d:${0.6 + s.lines.length * 0.9 + 0.3}s">${esc(s.end)}</p>` : `<p>${esc(s.p)}</p>`}${s.hint ? `<p class="hint">${esc(s.hint)}</p>` : ""}</section>`).join("")}</div>
    <div class="onb-foot"><div class="dots">${SLIDES.map((_, i) => `<i data-i="${i}"></i>`).join("")}</div><button type="button" id="onbNext">Suivant</button></div>`);
  const sl = $("slides"), dots = [...document.querySelectorAll(".dots i")];
  const idx = () => Math.round(sl.scrollLeft / sl.clientWidth);
  const typed = new Set();
  const type = i => {
    const s = SLIDES[i]; if (!s.type || typed.has(i)) return; typed.add(i);
    const el = document.getElementById(s.typeId); if (!el) return;
    const fit = () => { if (!s.fit) return; el.removeAttribute("textLength"); if (el.getComputedTextLength() > 172) { el.setAttribute("textLength", "172"); el.setAttribute("lengthAdjust", "spacingAndGlyphs"); } };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = s.type; fit(); el.parentNode.classList.add("done"); return; }
    let k = 0; const step = () => { el.textContent = s.type.slice(0, ++k); fit(); if (k < s.type.length) setTimeout(step, s.speed + Math.random() * s.speed * .8); else el.parentNode.classList.add("done"); }; setTimeout(step, 350);
  };
  const upd = () => { const i = idx(); type(i); dots.forEach((d, k) => d.classList.toggle("on", k === i)); $("onbNext").textContent = i === SLIDES.length - 1 ? "Créer mon compte" : "Suivant"; };
  sl.addEventListener("scroll", () => requestAnimationFrame(upd), { passive: true });
  const go = i => sl.scrollTo({ left: i * sl.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $("onbNext").onclick = () => { const i = idx(); i < SLIDES.length - 1 ? go(i + 1) : finishSlides(); };
  $("onbSkip").onclick = finishSlides;
  dots.forEach(d => d.onclick = () => go(+d.dataset.i));
  document.addEventListener("keydown", function k(e) { if ($("onb").hidden || !$("slides")) return document.removeEventListener("keydown", k); if (e.key === "ArrowRight") go(Math.min(idx() + 1, SLIDES.length - 1)); if (e.key === "ArrowLeft") go(Math.max(idx() - 1, 0)); });
  upd();
}
let startUser = null;
async function finishSlides() {
  store.set("banc-onb", "1");
  if (!startUser && sb) { try { startUser = (await sb.auth.getSession()).data.session?.user || null; } catch (e) {} }
  if (startUser && sb) return afterLogin(startUser); // déjà connecté : pseudo si besoin, sinon la carte
  account();
}

function account() {
  if (!sb) {
    show(`<div class="acc"><img src="logo.svg" alt="BANC" class="acc-logo"><h2>Crée ton compte</h2>
      <p>La création de compte arrive très bientôt. En attendant, tu peux explorer la carte.</p>
      <button type="button" id="accLater">Explorer la carte</button>
      <p class="legalnote">À lire : la <button type="button" data-legal="charte">charte</button> et la <button type="button" data-legal="privacy">politique de vie privée</button>.</p></div>`);
    $("onb").querySelectorAll("[data-legal]").forEach(x => x.onclick = () => window.BANC_SOCIAL.legal(x.dataset.legal));
    $("accLater").onclick = close; return;
  }
  show(`<div class="acc"><img src="logo.svg" alt="BANC" class="acc-logo"><h2>Crée ton compte</h2>
    <p>Ton compte signe tes bancs et tes souvenirs. Pas de mot de passe : on t'envoie un lien de connexion par e-mail.</p>
    <form id="accForm"><label class="f" for="accMail">Ton e-mail</label><input type="email" id="accMail" autocomplete="email" inputmode="email" required>
    <button type="submit" id="accSend">Recevoir mon lien</button><p class="err" id="accErr"></p></form>
    <button type="button" class="ghost light" id="accLater">Plus tard, juste regarder</button>
    <p class="legalnote">En continuant, tu acceptes la <button type="button" data-legal="charte">charte</button> et la <button type="button" data-legal="privacy">politique de vie privée</button>.</p></div>`);
  $("onb").querySelectorAll("[data-legal]").forEach(x => x.onclick = () => window.BANC_SOCIAL.legal(x.dataset.legal));
  $("accLater").onclick = () => { store.set("banc-later", "1"); close(); };
  $("accForm").onsubmit = async e => {
    e.preventDefault(); email = $("accMail").value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return $("accErr").textContent = "Cet e-mail ne semble pas valide.";
    $("accSend").disabled = true; $("accSend").textContent = "Envoi…";
    const r = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    if (r.error) { $("accErr").textContent = r.error.status === 429 ? "Trop d'e-mails envoyés pour l'instant. Réessaie un peu plus tard." : "Envoi impossible pour l'instant. Réessaie dans une minute."; $("accSend").disabled = false; $("accSend").textContent = "Recevoir mon lien"; return; }
    codeStep();
  };
}
function codeStep() {
  show(`<div class="acc"><img src="logo.svg" alt="BANC" class="acc-logo"><h2>Vérifie tes e-mails</h2>
    <p>On a envoyé un e-mail à <b>${esc(email)}</b>. Ouvre-le et touche le lien de connexion : BANC s'ouvrira et tu seras connecté.</p>
    <p class="legalnote">Pas reçu ? Regarde dans les spams, puis attends quelques minutes avant de redemander.</p>
    <details class="codebox"><summary>L'e-mail contient un code à 6 chiffres ?</summary>
    <form id="codeForm"><label class="f" for="code">Code reçu</label><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required>
    <button type="submit" id="codeOk">Valider</button><p class="err" id="codeErr"></p></form></details>
    <button type="button" class="ghost light" id="codeBack">Changer d'e-mail</button></div>`);
  // connexion faite par le lien dans un autre onglet : on enchaîne ici aussi
  const sub = sb.auth.onAuthStateChange((_e, s) => { if (s?.user && $("codeBack")) { sub?.data?.subscription?.unsubscribe(); afterLogin(s.user); } });
  $("codeBack").onclick = account;
  $("codeForm").onsubmit = async e => {
    e.preventDefault(); $("codeOk").disabled = true;
    const r = await sb.auth.verifyOtp({ email, token: $("code").value.trim(), type: "email" });
    if (r.error) { $("codeErr").textContent = "Code incorrect ou expiré."; $("codeOk").disabled = false; return; }
    await afterLogin(r.data.user);
  };
}
async function afterLogin(user) {
  const p = await sb.from("profiles").select("pseudo").eq("id", user.id).maybeSingle();
  if (p.data?.pseudo) return close();
  show(`<div class="acc"><img src="logo.svg" alt="BANC" class="acc-logo"><h2>Choisis ton pseudo</h2>
    <p>C'est ce nom qui apparaîtra sous tes souvenirs et sur les bancs que tu baptises.</p>
    <form id="psForm"><label class="f" for="ps">Pseudo</label><input type="text" id="ps" maxlength="24" autocomplete="nickname" required>
    <button type="submit" id="psOk">C'est parti</button><p class="err" id="psErr"></p></form></div>`);
  $("psForm").onsubmit = async e => {
    e.preventDefault(); const pseudo = $("ps").value.replace(/\s+/g, " ").trim();
    if (pseudo.length < 2) return $("psErr").textContent = "Au moins 2 caractères.";
    if (window.BANC?.bad(pseudo)) return $("psErr").textContent = "Ce pseudo ne passe pas la modération (pas d'insulte, de lien, d'e-mail ni de numéro).";
    $("psOk").disabled = true;
    const r = await sb.from("profiles").upsert({ id: user.id, pseudo });
    if (r.error) { $("psErr").textContent = r.error.code === "23505" ? "Ce pseudo est déjà pris." : `Enregistrement impossible (${r.error.code || r.error.message || "erreur"}).`; $("psOk").disabled = false; return; }
    close();
  };
}

// start({ sb, user, onDone }) : décide quoi montrer à l'ouverture
async function start(o) {
  sb = o.sb; done = o.onDone; startUser = o.user || null;
  return carousel(); // l'introduction s'affiche toujours en premier, à chaque ouverture
}
return { start, account, carousel };
})();
