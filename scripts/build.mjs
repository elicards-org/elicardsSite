#!/usr/bin/env node
/* ─────────────────────────────────────────────────────────────
   Générateur du site elicards.fr (maquettes Figma : page « 🌐 Site elicards.fr »).
   Lit le contenu et les cartes de l’app sur cdn.elicards.fr (mêmes données et même rendu que l’app) et écrit des pages
   statiques, servies telles quelles par GitHub Pages : accueil, /cartes/, /programme/<id>/ (une par candidat), /quiz/,
   /methode/, /presse/, mentions légales, 404, sitemap.xml et robots.txt.
   Sans dépendance : node scripts/build.mjs   (option --cdn <url> pour une autre copie de l’app)
   Aucun texte de programme n’est écrit ici : tout vient des CSV de l’app (npm run contenu), via le CDN.
   ───────────────────────────────────────────────────────────── */
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const CDN = arg("--cdn", "https://cdn.elicards.fr/").replace(/\/?$/, "/");
const SITE = "https://elicards.fr";
const WEB_APP = "https://app.elicards.fr/#onboarding";
const APP_STORE = "https://apps.apple.com/app/id6840070844";
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=fr.elicards.app";
// Opens the store of the phone; on a computer, a QR code and the two store badges
const DOWNLOAD = "https://app.elicards.fr/telecharger";
const SOCIAL = {
  instagram: ["Instagram", "@elicards.app", "https://www.instagram.com/elicards.app/"],
  tiktok: ["TikTok", "@elicards44", "https://www.tiktok.com/@elicards44"],
  facebook: ["Facebook", "Elicards", "https://www.facebook.com/people/Elicards/61596943477046/"]
};
const RELEASE = "App Store, 5\u00a0décembre 2026 · Google Play, 29\u00a0décembre 2026";

/* ───── Lecture du CDN ───── */
/**
 * Télécharge un fichier du CDN, avec 3 essais : le CDN refuse parfois une requête quand beaucoup partent ensemble.
 * @param {string} p chemin sous le CDN
 * @returns {Promise<string>}
 */
const get = async p => {
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(CDN + p, { headers: { "cache-control": "no-cache" } });
      if (!r.ok) throw new Error(`${CDN}${p} : ${r.status}`);
      return await r.text();
    } catch (e) {
      if (essai >= 3) throw e;
      await new Promise(ok => setTimeout(ok, 500 * essai));
    }
  }
};
const [measuresTxt, biosTxt, catalogTxt, boostersJs, photosJs, reglagesJs, carteJs, iconesJs, quizJs, tokensCss, appCss, effetsCss, pollsTxt, legalJs] = await Promise.all([
  "data/measures.json", "data/biographies.json", "data/catalog.json", "data/boosters.js", "data/photos.js", "data/reglages-cartes.js",
  "js/carte.js", "js/ui/icones-figma.js", "js/logic/quiz.js", "styles/tokens.css", "styles/app.css", "styles/effets.css", "data/polls.json", "js/legal.js"
].map(get));
const MEASURES = JSON.parse(measuresTxt), BIOS = JSON.parse(biosTxt), CATALOG = JSON.parse(catalogTxt), POLLS = JSON.parse(pollsTxt);
const THEMES = Object.fromEntries(MEASURES.themes.map(t => [t.id, t.l]));

/* La carte de l’app (js/carte.js) tourne ici, hors navigateur : quelques objets du navigateur sont imités.
   Les variables posées sur <html> par carte.js (--shape-center, --pop-center) sont reprises dans tokens.css. */
const rootVars = {};
const tokenVal = n => (tokensCss.match(new RegExp(`${n}\\s*:\\s*([^;]+);`)) || [])[1]?.trim() || "";
const ctx = {
  console, URL, CANDIDATS: MEASURES.candidates.map(c => ({ ...c })),
  location: { search: "", href: CDN, origin: new URL(CDN).origin },
  matchMedia: () => ({ matches: false }), getComputedStyle: () => ({ getPropertyValue: tokenVal }),
  document: { documentElement: { style: { setProperty: (k, v) => { rootVars[k] = v; } }, classList: { add() {} } }, querySelectorAll: () => [], baseURI: CDN },
  CSS: { supports: () => true }, MutationObserver: class { observe() {} }, addEventListener() {}, requestAnimationFrame() {}
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext([boostersJs, photosJs, reglagesJs, carteJs, iconesJs, quizJs,
  ";globalThis.__api = { cardHTML, byId, C, photosOf, statutCandidat, finIco, ICONES_FIGMA, Quiz };"].join("\n"), ctx, { filename: "app.js" });
const { cardHTML: appCardHTML, byId, C, photosOf, statutCandidat, finIco, ICONES_FIGMA, Quiz } = ctx.__api;
const cdnURL = p => /^(https?:|data:)/.test(p) ? p : CDN + p.replace(/^\.?\//, "");

/* ───── Outils ───── */
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const safeURL = u => /^https?:\/\//.test(u || "") ? esc(u) : "#";
const longDate = iso => {
  const d = new Date(iso + "T12:00:00Z"), j = d.getUTCDate();
  const f = o => d.toLocaleDateString("fr-FR", { timeZone: "UTC", ...o });
  return `${f({ weekday: "long" })} ${j === 1 ? "1er" : j} ${f({ month: "long", year: "numeric" })}`;
};
const shortDate = iso => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const dataISO = (CATALOG.measures?.ts || new Date().toISOString()).slice(0, 10);
const todayISO = new Date().toISOString().slice(0, 10);
const plain = s => String(s).replace(/[\u00a0\u202f]/g, " ");
const cut = (s, n) => { s = plain(s); if (s.length <= n) return s; const t = s.slice(0, n - 1); return t.slice(0, t.lastIndexOf(" ")).replace(/[ ,;:]+$/, "") + "…"; };
const sortKey = c => c.last.replace(/^(de |d’|d')/i, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const AZ = [...C].sort((a, b) => sortKey(a).localeCompare(sortKey(b), "fr"));
const N = AZ.length;
const nbMeasures = AZ.reduce((n, c) => n + c.ax.length, 0);
const nbSources = new Set(AZ.flatMap(c => c.src.map(s => s[1]))).size;
const isWithdrawn = c => c.s === "retrait";
// photo ronde (sondages, quiz) : la miniature de assets/mini/avatars, sinon le portrait du CDN
const portrait = id => MINI.get("avatar:" + cdnURL(photosOf(id).src)) || cdnURL(photosOf(id).src);

// Icônes de l’app (Figma icon/component/*), et celles du site exportées de Figma (réseaux, croix)
const SITE_ICONS = {
  instagram: ["0 0 22 22", '<path d="M7.333 2.75h7.334a4.583 4.583 0 0 1 4.583 4.583v7.334a4.583 4.583 0 0 1-4.583 4.583H7.333a4.583 4.583 0 0 1-4.583-4.583V7.333A4.583 4.583 0 0 1 7.333 2.75Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14.667 11a3.667 3.667 0 1 1-7.334 0 3.667 3.667 0 0 1 7.334 0Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16.042" cy="5.958" r="1.146"/>'],
  tiktok: ["0 0 22 22", '<path d="M15.217 2.75c.366 2.108 1.741 3.392 3.758 3.575v2.75c-1.375.092-2.658-.367-3.758-1.1v5.683c0 3.025-2.384 5.409-5.409 5.409S4.4 16.683 4.4 13.658c0-3.116 2.658-5.5 5.867-5.133v2.842c-.367-.092-.642-.184-1.009-.092-1.191.092-2.108 1.1-2.016 2.383.091 1.192 1.1 2.109 2.291 2.017 1.192 0 2.109-1.008 2.109-2.2V2.75h3.575Z"/>'],
  facebook: ["0 0 22 22", '<path d="M12.375 19.25v-6.875h2.383l.367-2.75h-2.75V7.883c0-.825.275-1.375 1.375-1.375h1.467V4.033c-.275 0-1.1-.091-2.109-.091-2.108 0-3.575 1.283-3.575 3.575v2.108H7.15v2.75h2.383v6.875h2.842Z"/>'],
  croix: ["0 0 24 24", '<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2c5.52 0 10 4.48 10 10s-4.48 10-10 10S2 17.52 2 12 6.48 2 12 2Zm4.16 5.846a.94.94 0 0 0-1.334 0L12 10.672 9.173 7.846a.95.95 0 0 0-1.333 0 .94.94 0 0 0 0 1.333l2.827 2.827-2.82 2.82a.94.94 0 0 0 0 1.333c.18.18.413.28.667.28a.94.94 0 0 0 .666-.28L12 13.339l2.82 2.82c.18.18.413.28.667.28a.94.94 0 0 0 .666-.28.94.94 0 0 0 0-1.334l-2.82-2.82 2.827-2.826a.94.94 0 0 0 0-1.333Z"/>']
};
const ico = (name, cls = "ico") => {
  const i = SITE_ICONS[name] || ICONES_FIGMA[name];
  if (!i) throw new Error(`Icône inconnue : ${name}`);
  return `<svg class="${cls}" viewBox="${i[0]}" fill="currentColor" aria-hidden="true" focusable="false">${i[1]}</svg>`;
};
const statusIco = v => `<span class="icon-align" aria-hidden="true"><i class="st-ico" data-v="${v}"></i></span>`;

/* ───── Cartes : le HTML de l’app, images servies par le CDN, logo déjà à sa taille ───── */
const logoRatio = new Map();
await Promise.all([...new Set(C.flatMap(c => Object.values(photosOf(c.id).logo || {})))].map(async p => {
  // un logo illisible arrête la génération plutôt que de publier une carte avec un logo à la mauvaise taille
  const svg = await get(p.replace(/^\.?\//, ""));
  const vb = svg.match(/viewBox="[\d.\-]+[ ,]+[\d.\-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/);
  if (!vb) throw new Error(`Logo sans viewBox : ${p}`);
  logoRatio.set(p, +vb[1] / +vb[2]);
}));
/* ───── Portraits réduits (assets/mini) ─────
   Les portraits du CDN font 900 × 600 (fenêtre) et 800 × 1280 (full art, or) pour des cartes affichées à 200 px :
   une copie réduite par cwebp, refaite seulement quand l’original change (empreinte dans manifest.json).
   Sans cwebp, ou si le CDN ne répond pas, la carte garde l’image du CDN. */
const MINI = new Map();
{
  const srcs = new Set();
  for (const c of C) for (const f of ["n", "h", "r", "f", "o"])
    for (const m of appCardHTML(c, f).matchAll(/(?:\.\/)?assets\/((?:portraits|pleine-carte|or)\/[\w.-]+\.webp)/g)) srcs.add(m[1]);
  const dir = path.join(ROOT, "assets/mini");
  const manPath = path.join(dir, "manifest.json");
  const man = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, "utf8")) : {};
  let cwebp = true;
  try { execFileSync("cwebp", ["-version"], { stdio: "ignore" }); } catch { cwebp = false; }
  const next = {};
  // 6 téléchargements à la fois, 3 essais chacun (tout lancer d’un coup faisait échouer le CDN)
  for (const rel of [...srcs]) if (rel.startsWith("portraits/")) srcs.add("avatars/" + rel.slice(10));
  const list = [...srcs];
  const fetchBuf = async url => {
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(url); if (r.ok) return Buffer.from(await r.arrayBuffer()); } catch { /* essai suivant */ }
      await new Promise(r => setTimeout(r, 500 * (i + 1)));
    }
    return null;
  };
  const one = async rel => {
    const out = path.join(dir, rel);
    const keep = () => { if (man[rel] && fs.existsSync(out)) { next[rel] = man[rel]; MINI.set((rel.startsWith("avatars/") ? "avatar:" + CDN + "assets/portraits/" + rel.slice(8) : CDN + "assets/" + rel), "/assets/mini/" + rel); } };
    const avatar = rel.startsWith("avatars/");
    const from = avatar ? "portraits/" + rel.slice(8) : rel;
    const key = (avatar ? "avatar:" : "") + CDN + "assets/" + from;
    const buf = await fetchBuf(CDN + "assets/" + from);
    if (!buf) return keep();
    const h = createHash("sha1").update(buf).digest("hex");
    if (man[rel] !== h || !fs.existsSync(out)) {
      if (!cwebp) return;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = out + ".src.webp";
      fs.writeFileSync(tmp, buf);
      try { execFileSync("cwebp", ["-quiet", "-q", "80", "-resize", avatar ? "180" : rel.startsWith("portraits/") ? "600" : "480", "0", tmp, "-o", out]); }
      finally { fs.rmSync(tmp, { force: true }); }
    }
    next[rel] = h;
    MINI.set(key, "/assets/mini/" + rel);
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) await one(list.shift()); }));
  if (MINI.size < srcs.size) console.warn(`Portraits réduits : ${MINI.size} sur ${srcs.size} (les autres restent sur le CDN)`);
  // copies d’images que plus aucune carte n’utilise : supprimées
  for (const rel of Object.keys(man)) if (!next[rel]) fs.rmSync(path.join(dir, rel), { force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(manPath, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1) + "\n");
}
// même calcul que logoFit (carte.js) : surface constante selon la forme du logo, 76 × 30 au plus
const logoWidth = ar => Math.min(76, Math.sqrt(1664 * ar), 30 * ar).toFixed(1);
function cardHTML(c, fin, eager = false) {
  return appCardHTML(c, fin)
    .replace(/<img src="([^"]+)" alt="([^"]*)" onload="logoFit\(this\)">/g, (m, src, alt) =>
      `<img src="${src}" alt="${alt}" style="width:calc(${logoWidth(logoRatio.get(src) || 2)} * var(--u))">`)
    // la classe « plein » est déjà posée par l’app : pas de script dans la page (politique de sécurité sans script en ligne)
    .replace(/ onload="this\.classList\.toggle\('plein'[^"]*"/g, "")
    .replace(/(["'(])((?:\.\/)?assets\/)/g, (m, q, a) => q + CDN + a.replace("./", ""))
    // portraits réduits (assets/mini) : les originaux font 900 à 1280 px pour une carte affichée à 200 px
    .replace(/<img ([^>]*?)src="([^"]+)"/g, (m, before, src) => `<img ${before}src="${MINI.get(src) || src}"`)
    // hors de l’écran au chargement : images chargées quand on s’en approche
    .replace(/<img (?![^>]*loading=)/g, eager ? "<img " : '<img loading="lazy" decoding="async" ')
    // surtitre « Son programme défend : » : paragraphe, pas un titre (ordre des titres de la page)
    .replace(/<h4>([\s\S]*?)<\/h4>/g, '<p class="c-sur">$1</p>')
    .replace(/\n\s+/g, "\n");
}

/* ───── Styles des cartes : tokens, carte et effets de l’app ───── */
const cdnCss = css => css.replace(/url\((['"]?)\.\.\/(assets|fonts)\//g, (m, q, d) => `url(${q}${CDN}${d}/`);
const slice = (css, from, to, name) => {
  const a = css.indexOf(from), b = to ? css.indexOf(to, a + 1) : css.length;
  if (a < 0 || b < 0) throw new Error(`Section introuvable dans ${name} : ${from}`);
  return css.slice(a, b);
};
const lightTokens = slice(tokensCss, ":root{", "/* Mode sombre", "tokens.css");
const cardCss = [
  slice(appCss, "/* Icône de rareté (Figma", "/* ───── Carte mesure", "app.css"),
  // full art et or (fenêtre masquée, verre sombre), reflets .foil : rangés après la carte mesure, sans elle (.m-theme du site)
  slice(appCss, "/* Full art et or : fond et portrait pleine carte", "/* ───── Collection", "app.css"),
  (appCss.match(/\/\* Rareté \(Figma card\/component\/rarity-tag[\s\S]*?@keyframes rar-glisse\{[^\n]*\n[^\n]*\n/) || [""])[0],
  appCss.split("\n").filter(l => /^\.(st-ico|icon-align)\b/.test(l)).join("\n")
].join("\n");
const write = (rel, content) => {
  const f = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
};
const HEADER_CSS = "/* Généré par scripts/build.mjs depuis cdn.elicards.fr : ne pas modifier à la main */\n";
write("assets/generated/tokens.css", HEADER_CSS + lightTokens.replace(/color-scheme:light;\s*\}\s*$/,
  `color-scheme:light;\n  ${Object.entries(rootVars).map(([k, v]) => `${k}:${v};`).join("\n  ")}\n}\n`));
write("assets/generated/cartes.css", (HEADER_CSS + cdnCss(cardCss) + "\n" + cdnCss(effetsCss)).replace(/\.c-body h4\b/g, ".c-body .c-sur"));

/* ───── Gabarit commun ───── */
const playBtn = (label = "Jouer maintenant", cls = "btn btn-red") =>
  `<a class="${cls}" href="${WEB_APP}" data-play>${label}</a>`;
const socialBtns = cls => `<ul class="${cls}" aria-label="Elicards sur les réseaux">${Object.entries(SOCIAL).map(([k, [n, h, u]]) =>
  `<li><a href="${u}" target="_blank" rel="noopener" aria-label="${n} ${esc(h)}">${ico(k)}</a></li>`).join("")}</ul>`;
// Adresse reconstituée dans la page par site.js (les robots qui collectent les emails ne la lisent pas)
const mail = (user, label) => `<a class="mel" data-u="${user}" data-d="elicards.fr"${label ? " data-keep" : ""} href="/mentions-legales.html#contact">${label || `${user} (arobase) elicards.fr`}</a>`;
const logo = (big = false) => `<span class="logo${big ? " logo-big" : ""}"><img class="logo-ico" src="/assets/marque/app-icon.webp" alt="" width="${big ? 72 : 32}" height="${big ? 72 : 32}"><img class="logo-txt" src="/assets/marque/elicards.svg" alt="Elicards" width="480" height="69"></span>`;
const NAV = [["cartes", "/cartes/", "Les cartes"], ["quiz", "/quiz/", "Quiz"], ["sondages", "/sondages/", "Sondages"], ["methode", "/methode/", "Méthode"]];  // Presse : seulement dans le pied de page (Adrien, 11/12/2026)
// Android only (assets/play-banner.js): above the menu, leaves with the page
const playBanner = () => `<aside class="play-banner" aria-label="Elicards sur Google Play">
  <button class="play-banner-close" type="button" aria-label="Fermer"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
  <img src="/assets/marque/app-icon.webp" alt="" width="40" height="40">
  <p><b>Elicards</b><span>Gratuit sur Google Play</span></p>
  <a class="btn btn-blue btn-s" href="${GOOGLE_PLAY}">Installer</a>
</aside>`;
const header = cur => `<header class="top">
  <div class="wrap top-in">
    <a class="top-logo" href="/" aria-label="Elicards, accueil">${logo()}</a>
    <nav class="top-nav" id="menu" aria-label="Menu principal">
      <ul>${NAV.map(([k, h, l]) => `<li><a href="${h}"${k === cur ? ' aria-current="page"' : ""}>${l}</a></li>`).join("")}</ul>
      ${socialBtns("socials")}
    </nav>
    <div class="top-cta">${playBtn("<span>Jouer<span class=\"hide-s\"> maintenant</span></span>", "btn btn-red btn-s")}
      <button class="menu-btn" type="button" aria-controls="menu" aria-expanded="false" aria-label="Ouvrir le menu">${ico("menu")}</button></div>
  </div>
</header>`;
const crumbs = list => `<nav class="crumbs" aria-label="Fil d’Ariane"><ol>${list.map(([l, h], i) =>
  i < list.length - 1 ? `<li><a href="${h}">${esc(l)}</a></li>` : `<li aria-current="page">${esc(l)}</li>`).join("")}</ol></nav>`;
const crumbsLd = list => ({ "@type": "BreadcrumbList", itemListElement: list.map(([l, h], i) => ({ "@type": "ListItem", position: i + 1, name: l, item: SITE + h })) });
const downloadCTA = () => `<section class="cta-dl" aria-labelledby="cta-titre">
  <div class="wrap cta-dl-in">
    <div class="cta-brand">
      <img class="cta-icon" src="/assets/marque/app-icon.webp" alt="" width="88" height="88" loading="lazy">
      <img class="cta-word" src="/assets/marque/elicards.svg" alt="Elicards" loading="lazy">
      <p class="overline">Édition · Élysée 2027</p>
      <h2 id="cta-titre">Ouvre ton premier booster</h2>
      ${socialBtns("socials socials-c")}
    </div>
    <div class="cta-qr">
      <div class="qr-card"><p>Scanne pour jouer&#8239;!</p><img src="/assets/qr-telecharger.svg" alt="QR code qui ouvre l’App Store ou Google Play" width="160" height="160" loading="lazy"></div>
      ${playBtn("Jouer maintenant", "btn btn-red btn-block")}
    </div>
  </div>
</section>`;
const footer = () => `<footer class="foot">
  <div class="wrap foot-in">
    <div class="foot-brand"><a href="/" aria-label="Elicards, accueil">${logo()}</a><p>La présidentielle 2027 en cartes à collectionner&#8239;!</p>${socialBtns("socials")}</div>
    <nav class="foot-cols" aria-label="Pied de page">
      <div><p class="overline">Découvrir</p><ul>
        <li><a href="/cartes/">Les candidats</a></li><li><a href="/#candidats">Les programmes</a></li><li><a href="/quiz/">Le quiz</a></li>
        <li><a href="/methode/">Notre méthode</a></li><li><a href="/sondages/">Les sondages</a></li></ul></div>
      <div><p class="overline">Elicards</p><ul>
        <li><a href="${DOWNLOAD}" target="_blank" rel="noopener" data-store>Télécharger l’app</a></li><li><a href="${WEB_APP}" target="_blank" rel="noopener">Jouer sur le web</a></li>
        <li><a href="https://fr.tipeee.com/elicards" target="_blank" rel="noopener">Soutenir le projet</a></li><li><a href="/presse/">Espace presse</a></li><li>${mail("contact", "Contact")}</li></ul></div>
      <div><p class="overline">Informations</p><ul>
        <li><a href="/mentions-legales.html">Mentions légales</a></li><li><a href="/confidentialite/">Confidentialité</a></li>
        <li><a href="/conditions-utilisation/">Conditions d’utilisation</a></li><li><a href="/signaler-un-bug/">Signaler un bug</a></li><li><a href="/mentions-legales.html#donnees" data-cookies>Cookies</a></li></ul></div>
    </nav>
  </div>
  <div class="wrap foot-bottom"><p>© ${todayISO.slice(0, 4)} Elicards · Rattaché à aucun parti. Programmes reconstitués à partir de sources publiques.</p>
    <p>Mis à jour le <time datetime="${dataISO}">${longDate(dataISO)}</time></p></div>
</footer>`;
const stickyBar = () => `<div class="sticky-play" id="stickyPlay" hidden>${playBtn("Jouer maintenant", "btn btn-red btn-block")}</div>`;

function page({ file, title, description, canonical, current, body, ld = [], cards = false, scripts = [], cta = true, ogType = "website", noindex = false }) {
  const graph = ld.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": ld }).replace(/</g, "\\u003c")}</script>` : "";
  const html = `<!doctype html>
<html lang="fr" class="fx" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://connect.facebook.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.elicards.fr https://www.facebook.com; font-src 'self' https://cdn.elicards.fr; media-src 'self'; connect-src 'self' https://europe-west1-elicards-60fd8.cloudfunctions.net https://www.facebook.com https://connect.facebook.net; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${canonical}">`}
<meta name="theme-color" content="#0B1650">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="${ogType}">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Elicards">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${canonical}">
<meta property="og:image" content="${SITE}/assets/elicards-partage.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="apple-itunes-app" content="app-id=6840070844">
<link rel="preload" href="/assets/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/public-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
${cards ? `<link rel="preconnect" href="${new URL(CDN).origin}">\n` : ""}${scripts.includes("/assets/quiz.js") ? '<link rel="preconnect" href="https://europe-west1-elicards-60fd8.cloudfunctions.net" crossorigin>\n' : ""}<link rel="stylesheet" href="/assets/generated/tokens.css">
${cards ? '<link rel="stylesheet" href="/assets/generated/cartes.css">\n' : ""}<link rel="stylesheet" href="/assets/site.css">
<script src="/assets/play-banner.js"></script>
${graph}
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu</a>
${playBanner()}
${header(current)}
<main id="contenu">
${body}
</main>
${cta ? downloadCTA() : ""}
${footer()}
${stickyBar()}
<script src="/assets/site.js" defer></script>
<script src="/assets/consent.js" defer></script>
${scripts.map(s => `<script src="${s}" defer></script>`).join("\n")}
</body>
</html>
`;
  write(file, html);
  return { url: canonical, file };
}
const pages = [];

/* ───── Accueil ───── */
const FAQ = [
  ["Elicards, c’est quoi\u202f?", "Un jeu de cartes à collectionner sur la présidentielle 2027. Chaque carte présente un candidat et ses mesures phares, pour découvrir les programmes en s’amusant."],
  ["C’est gratuit\u202f?", "Oui, et sans publicité. Sur le web, tu peux acheter des boosters en plus pour soutenir le projet, mais ce n’est jamais nécessaire pour jouer."],
  ["Sur quel téléphone jouer\u202f?", "Sur iPhone et sur Android, avec l’app gratuite de l’App Store et de Google Play. Tu peux aussi jouer sans rien installer, dans le navigateur de ton téléphone, à l’adresse app.elicards.fr."],
  ["Elicards est-il neutre\u202f?", "Elicards n’est rattaché à aucun parti et ne dit pas pour qui voter. Chaque candidat a le même format : 10 mesures, une par thème, avec leurs sources. Et aucun candidat n’est plus rare qu’un autre dans les boosters."],
  ["Faut-il créer un compte\u202f?", "Non, tu peux jouer en invité. Un compte (email, Apple ou Google) met ta collection à l’abri et te permet de la retrouver sur un autre téléphone. Une partie en invité est effacée après 90 jours sans jouer."]
];
const RARITIES = [["lisnard", "n", "Commune"], ["melenchon", "h", "Semi-rare"], ["riner", "r", "Rare"], ["glucksmann", "f", "Ultra rare"], ["lepen", "o", "Hyper rare"]]
  .filter(([id]) => byId[id]);

// Visuel du quiz sur l’accueil : l’écran du quiz dans l’app (Figma 🌐 › site/home › quiz-visual). Une image et non une
// fausse question : elle ressemblait à un quiz jouable, qui renvoyait vers un autre quiz (retour d’Adrien, 11/12/2026).
const quizVisual = () => `<div class="quiz-visual"><img src="/assets/visuels/quiz.webp" alt="Le quiz dans l’app Elicards : une mesure, quatre candidats au choix, la bonne réponse en vert" width="405" height="550" loading="lazy" decoding="async"></div>`;
const STEPS = [
  ["Ouvre un booster", "Glisse ton doigt sur le sachet : une carte, un candidat, tiré au hasard. Tous ont la même chance de sortir.", `Voir les ${N} cartes`, "/cartes/"],
  ["Lis son programme", "10 mesures par candidat, une par thème, avec la source officielle de chacune et la date de mise à jour.", "Lire les programmes", "#candidats"],
  ["Teste-toi au quiz", "« Qui défend cette mesure\u202f? » Trouve le bon candidat et gagne du temps sur ton prochain booster.", "Jouer au quiz", "/quiz/"]
];
const TRUST = [
  ["vote", "Neutre", "Même format, même ordre et même longueur pour tous. Aucun libellé de parti ou de zone : la jauge va simplement de Gauche à Droite."],
  ["lien-externe", "Sourcé", "Chaque mesure renvoie à sa source officielle et porte sa date de mise à jour. Un programme pas encore publié est signalé comme tel."],
  ["coeur-plein", "Indépendant", "Rattaché à aucun parti, sans publicité ni revente de données : le projet vit grâce à celles et ceux qui le soutiennent."]
];
const nameTile = c => `<li><a href="/programme/${c.id}/"><small>${esc(c.fn)}</small><b>${esc(c.last)}</b></a></li>`;

pages.push(page({
  file: "index.html", canonical: "/", current: "",
  title: "Elicards : la présidentielle 2027 en cartes à collectionner",
  description: `Ouvre un booster, tire un candidat et découvre son programme en 10 mesures sourcées. Les ${N} candidats de la présidentielle 2027, gratuit et sans pub.`,
  cards: true,
  ld: [
    { "@type": "WebSite", name: "Elicards", url: SITE + "/", inLanguage: "fr" },
    { "@type": "VideoObject", name: "Elicards en 30 secondes", description: "Ouvre un booster, lis le programme du candidat, complète ta collection : la présidentielle 2027 en cartes à collectionner.",
      thumbnailUrl: SITE + "/assets/video/poster.webp", contentUrl: SITE + "/assets/video/elicards-presentation.mp4", uploadDate: "2026-12-07", duration: "PT26S", inLanguage: "fr" },
    { "@type": "MobileApplication", name: "Elicards", url: SITE + "/", description: "Le jeu de cartes de la présidentielle 2027 : ouvre un booster, tire un candidat et découvre son programme. Gratuit, neutre et sourcé.", applicationCategory: "GameApplication", operatingSystem: "iOS, Android, Web", inLanguage: "fr", installUrl: [APP_STORE, GOOGLE_PLAY], offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } },
    { "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: plain(q), acceptedAnswer: { "@type": "Answer", text: plain(a) } })) }
  ],
  body: `<section class="hero hero-home">
  <div class="wrap hero-home-in">
    <div class="hero-copy">
      <h1>La présidentielle 2027 en cartes à collectionner&#8239;!</h1>
      <p class="lead">Ouvre un booster, tire un candidat et découvre son programme en 10 mesures sourcées. Gratuit, ludique et sans pub&#8239;!</p>
      ${playBtn("Jouer maintenant", "btn btn-red btn-l")}
      <ul class="checks">${["Gratuit", "Sans publicité", "Pas rattaché à un parti"].map(t => `<li>${ico("valide")}${t}</li>`).join("")}</ul>
    </div>
    <div class="hero-visual"><img src="/assets/visuels/hero.webp" srcset="/assets/visuels/hero-500.webp 500w, /assets/visuels/hero-750.webp 750w, /assets/visuels/hero.webp 1000w" sizes="(max-width: 640px) calc(100vw - 32px), 500px" alt="L’app Elicards sur iPhone : le booster Élysée 2027 à ouvrir, entre un sachet et un dos de carte" width="500" height="613" fetchpriority="high"></div>
  </div>
</section>
<section class="follow" aria-labelledby="follow-titre">
  <div class="wrap follow-in">
    <div><h2 id="follow-titre">Suis Elicards pour voir passer chaque nouvelle carte</h2>
      <p>Nouveaux candidats, cartes or, programmes mis à jour : on les montre d’abord sur les réseaux.</p></div>
    <ul class="follow-chips">${Object.entries(SOCIAL).map(([k, [n, h, u]]) => `<li><a class="chip chip-${k}" href="${u}" target="_blank" rel="noopener"><span class="chip-ico">${ico(k)}</span><span><small>${n}</small><b>${esc(h)}</b></span></a></li>`).join("")}</ul>
  </div>
</section>
<section class="band band-soft" aria-labelledby="how-titre">
  <div class="wrap">
    <header class="sec-head"><h2 id="how-titre">Un booster par jour, un candidat à découvrir</h2>
      <p>Chaque carte résume un candidat : son parcours, sa place sur l’échiquier et ses mesures phares. Le reste du programme est dans l’app.</p></header>
    <ol class="steps">${STEPS.map(([t, p, l, h], i) => `<li class="step">
      <img src="/assets/visuels/etape-${i + 1}.webp" alt="" width="352" height="300" loading="lazy">
      <div class="step-body"><h3><span class="num">${i + 1}</span>${t}</h3><p>${p}</p><a class="link" href="${h}">${l}${ico("chevron")}</a></div></li>`).join("")}</ol>
  </div>
</section>
<section class="band band-night rarities" aria-labelledby="rar-titre">
  <div class="wrap">
    <header class="sec-head sec-head-night"><h2 id="rar-titre">5 finitions par candidat, de la commune à l’or</h2>
      <p>Commune, holo, reverse holo, full art et or : améliore tes doubles pour monter de finition. Le tirage est le même pour tous les candidats : aucun n’est plus rare qu’un autre.</p></header>
    <ul class="fan">${RARITIES.map(([id, f, l], i) => `<li class="fan-${i}"><a href="/programme/${id}/" class="fan-card" aria-label="${esc(byId[id].n)}, carte ${l.toLowerCase()} : lire son programme"><span aria-hidden="true">${cardHTML(byId[id], f)}</span></a>
      <span class="op-rar" data-fin="${f}">${finIco(f)}${l}</span></li>`).join("")}</ul>
    <p class="center"><a class="btn btn-white" href="/cartes/">Voir toutes les cartes</a></p>
  </div>
</section>
<section class="band band-soft band-quiz" aria-labelledby="quiz-titre">
  <div class="wrap two-col quiz-teaser">
    <div><h2 id="quiz-titre">Qui défend cette mesure&#8239;?</h2>
      <p>Le quiz de l’app en trois questions, ici, sans rien installer. Ni nom ni parti : seulement la mesure. On se trompe souvent de candidat.</p>
      <a class="btn btn-red" href="/quiz/">Jouer les 3 questions</a></div>
    ${quizVisual()}
  </div>
</section>
<section class="band band-night band-video" aria-labelledby="video-titre">
  <div class="wrap two-col video-in">
    <div>${ico("logo", "video-logo")}<h2 id="video-titre">Elicards en 30 secondes</h2><p>Ouvre un booster, lis son programme, complète ta collection.</p></div>
    <div class="video-box">
      <video class="video-wide" controls playsinline preload="none" poster="/assets/video/poster.webp" width="1280" height="720" aria-label="Présentation d’Elicards en vidéo">
        <source src="/assets/video/elicards-presentation.mp4" type="video/mp4"></video>
      <video class="video-tall" controls playsinline preload="none" poster="/assets/video/poster-mobile.webp" width="590" height="1280" aria-label="Présentation d’Elicards en vidéo">
        <source src="/assets/video/elicards-presentation-mobile.mp4" type="video/mp4"></video>
    </div>
  </div>
</section>
<section class="band" aria-labelledby="trust-titre">
  <div class="wrap">
    <header class="sec-head"><h2 id="trust-titre">Neutre, sourcé, indépendant</h2>
      <p>Elicards ne dit pas pour qui voter. Il aide à comparer les programmes, avec les mêmes règles pour tous.</p></header>
    <ul class="trust">${TRUST.map(([i, t, p]) => `<li><span class="trust-ico">${ico(i)}</span><h3>${t}</h3><p>${p}</p></li>`).join("")}</ul>
    <p class="center"><a class="link" href="/methode/">Lire la méthode complète${ico("chevron")}</a></p>
  </div>
</section>
<section class="band band-page" aria-labelledby="faq-titre">
  <div class="wrap two-col faq">
    <div><h2 id="faq-titre">Tout savoir sur Elicards</h2><p>Une autre question&#8239;? Écris-nous à ${mail("contact")}</p></div>
    <div class="faq-list">${FAQ.map(([q, a], i) => `<details${i ? "" : " open"}><summary>${q}${ico("chevron")}</summary><p>${a}</p></details>`).join("")}</div>
  </div>
</section>
<section class="band band-page" id="candidats" aria-labelledby="az-titre">
  <div class="wrap">
    <header class="az-head"><h2 id="az-titre">Les ${N} candidats, de A à Z</h2>
</header>
    <ul class="az">${AZ.map(nameTile).join("")}</ul>
    <p><a class="btn btn-blue" href="/cartes/">Voir les ${N} cartes</a></p>
  </div>
</section>`
}));

/* ───── Toutes les cartes ───── */
const cartesCrumbs = [["Accueil", "/"], ["Les cartes", "/cartes/"]];
pages.push(page({
  file: "cartes/index.html", canonical: "/cartes/", current: "cartes",
  title: `Candidats à la présidentielle 2027 : les ${N} cartes`,
  description: `Les ${N} candidats à la présidentielle 2027 en cartes, de A à Z. Chaque carte ouvre le programme du candidat en 10 mesures sourcées.`,
  cards: true,
  ld: [crumbsLd(cartesCrumbs), { "@type": "ItemList", name: "Candidats à la présidentielle 2027", numberOfItems: N,
    itemListElement: AZ.map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/programme/${c.id}/`, name: c.n })) }],
  body: `<section class="hero hero-page">
  <div class="wrap">${crumbs(cartesCrumbs)}
    <h1>Les cartes Élysée 2027</h1>
    <p class="lead">Les ${N} cartes de l’édition, de A à Z. Survole une carte pour l’incliner, clique pour lire son programme. Les holo, reverse, full art et or se découvrent en ouvrant des boosters.</p>
  </div>
</section>
<section class="band band-page">
  <div class="wrap"><ul class="deck">${AZ.map((c, i) => `<li><a class="deck-card" href="/programme/${c.id}/">${cardHTML(c, "n", i < 4)}
    <span class="deck-name">${esc(c.n)}</span></a>${isWithdrawn(c) ? `<small class="deck-note">${esc(statutCandidat(c).l)}</small>` : ""}</li>`).join("")}</ul></div>
</section>`
}));

/* ───── Pages programme ───── */
const bornWord = c => c.g === "f" ? "Née" : "Né";
const ORDINALS = ["première", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième"];
const candidacyWord = k => `${ORDINALS[k - 1] || `${k}e`} candidature`;
function reliabilityHTML(c) {
  const qui = c.g === "f" ? "Cette candidate" : "Ce candidat";
  const maj = c.mj ? `<p class="pill-date"><i aria-hidden="true"></i><span>Mis à jour le <time datetime="${c.mj}">${longDate(c.mj)}</time></span></p>` : "";
  if (isWithdrawn(c)) {
    const f = c.g === "f", date = c.rd ? c.rd.split("-").reverse().join("/") : "";
    const txt = c.ss ? `${qui} a retiré sa candidature, en soutenant ${esc(c.ss)} pour l’avenir.` : `${qui} a retiré sa candidature, sans soutenir d’autre candidat.`;
    return `<section class="box relnote"><h2 class="box-t">${f ? "S’est retirée" : "S’est retiré"}${date ? ` le <time datetime="${c.rd}">${date}</time>` : ""} ${statusIco("abandoned")}</h2>
      <p>${txt} Voici son programme tel qu’${f ? "elle" : "il"} l’avait présenté.</p>${maj}</section>`;
  }
  return c.pf
    ? `<section class="box relnote"><h2 class="box-t">Programme fiable ${statusIco("validated")}</h2><p>Le programme complet est disponible <a href="${safeURL(c.pc)}" target="_blank" rel="noopener">à ce lien</a>.</p>${maj}</section>`
    : `<section class="box relnote"><h2 class="box-t">Programme fiable à <span class="accent">${c.f}&nbsp;%</span></h2><p>${qui} n’a toujours pas partagé son programme terminé pour 2027.</p>${maj}</section>`;
}
const axisHTML = c => {
  const st = statutCandidat(c);
  return `<div class="axis">${st ? `<p class="axis-t">${esc(st.l)} ${statusIco(st.v)}</p>` : ""}
    <div class="axis-bar" role="img" aria-label="Position de ${esc(c.n)} de gauche à droite : ${String(c.x).replace(".", ",")} sur 10"><span style="left:${c.x * 10}%"></span></div>
    <div class="axis-lab" aria-hidden="true"><span>Gauche</span><span>Centre</span><span>Droite</span></div></div>`;
};
const themeLine = t => `<p class="m-theme">${ICONES_FIGMA["theme-" + t] ? ico("theme-" + t) : ""}${esc(THEMES[t] || t)}</p>`;
function measuresHTML(c) {
  return `<ol class="measures">${c.ax.map((a, i) => i < 3
    ? `<li class="m m-key"><article>${themeLine(a[2])}<h3><span class="m-num" aria-hidden="true">${i + 1}</span>${esc(a[0])}</h3><p>${esc(a[1])}</p></article></li>`
    : `<li class="m"><article>${themeLine(a[2])}<h3>${esc(a[0])}</h3><p>${esc(a[1])}</p></article></li>`).join("")}</ol>`;
}
function bioHTML(c) {
  const b = BIOS.biographies?.[c.id], bth = Object.fromEntries((BIOS.themes || []).map(t => [t.id, t]));
  const bref = b ? `<section class="box"><h3 class="box-t">En bref</h3><dl class="bref">${b.bref.map(([t, v]) =>
    `<div><dt>${esc(bth[t]?.b || bth[t]?.l || t)}&nbsp;:</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${b.v ? `<p class="pill-date"><i aria-hidden="true"></i><span>Vérifié le <time datetime="${b.v}">${longDate(b.v)}</time></span></p>` : ""}</section>` : "";
  let justice = "";
  if (c.ju) {
    const f = c.g === "f", l = c.ju.l, nc = l.filter(x => x[0] === "condamnation").length, np = l.length - nc;
    const qui = f ? "Cette candidate" : "Ce candidat", proces = np > 1 ? "des procès" : "un procès";
    const txt = !l.length
      ? "<b>Aucune condamnation ni procès en cours.</b><br>Les enquêtes, les plaintes et les mises en examen ne sont pas affichées, par respect pour la présomption d’innocence."
      : nc ? `${qui} a déjà été condamné${f ? "e" : ""} par la justice${np ? ` et a ${proces} en cours` : ""}.` : `${qui} a ${proces} en cours.`;
    justice = `<section class="box"><h3 class="box-t">Justice</h3><p>${txt}</p>
      ${c.ju.v ? `<p class="pill-date"><i aria-hidden="true"></i><span>Vérifié le <time datetime="${c.ju.v}">${longDate(c.ju.v)}</time></span></p>` : ""}</section>
      ${l.map(([type, date, titre, texte, url, lib]) => `<article class="box ju">
        <p class="m-theme">${ico(type === "proces" ? "balance" : "marteau")}${type === "proces" ? "Procès en cours" : "Condamnation définitive"} · ${esc(date.slice(0, 4))}</p>
        <h3>${esc(titre)}</h3><p>${esc(texte)}</p>
        ${type === "proces" ? `<p class="muted">${f ? "La candidate est présumée innocente" : "Le candidat est présumé innocent"} tant qu’aucune décision définitive n’a été rendue.</p>` : ""}
        <p class="src">${ico("lien-externe")}<a href="${safeURL(url)}" target="_blank" rel="noopener">Source : ${esc(lib)}</a></p></article>`).join("")}`;
  }
  return bref || justice ? `<h2 class="h-sec" id="qui">Qui est ${esc(c.n)}&#8239;?</h2>${bref}${justice}` : "";
}
function neighbours(c) {
  const i = AZ.indexOf(c), prev = AZ[(i - 1 + N) % N], next = AZ[(i + 1) % N];
  const row = n => `<li><a href="/programme/${n.id}/" style="--c:${n.c}"><img src="${portrait(n.id)}" alt="" width="40" height="40" loading="lazy"><span><b>${esc(n.n)}</b><small>${esc(n.p)}</small></span>${ico("chevron")}</a></li>`;
  return `<nav class="box box-soft neighbours" aria-label="Candidats voisins, de A à Z"><h2 class="box-t">Juste avant et après, de A à Z</h2><ul>${row(prev)}${row(next)}</ul>
    <a class="link" href="/cartes/">Les ${N} candidats</a></nav>`;
}
for (const c of AZ) {
  const list = [["Accueil", "/"], ["Les cartes", "/cartes/"], [c.n, `/programme/${c.id}/`]];
  const nb = c.ax.length;
  let title = `Programme de ${c.n} pour 2027 : ${nb} mesures | Elicards`;
  if (title.length > 60) title = title.replace(" | Elicards", "");
  const description = cut(`Les ${nb} mesures de ${c.n} pour la présidentielle 2027, une par thème, avec leurs sources : ${c.ax.slice(0, 3).map(a => a[0].charAt(0).toLowerCase() + a[0].slice(1)).join(", ")}.`, 155);
  const intro = `${esc(c.r)}. ${bornWord(c)} en ${c.an}, ${candidacyWord(c.k)} à la présidentielle. Ses ${nb} mesures, une par grand thème, avec leurs sources.`;
  pages.push(page({
    file: `programme/${c.id}/index.html`, canonical: `/programme/${c.id}/`, current: "cartes", cards: true, ogType: "article",
    title, description,
    ld: [crumbsLd(list),
      { "@type": "Person", name: c.n, givenName: c.fn, familyName: c.last, jobTitle: plain(c.r), birthDate: String(c.an), affiliation: { "@type": "Organization", name: plain(c.p) } },
      { "@type": "ItemList", name: `Programme de ${c.n} pour 2027`, numberOfItems: nb, itemListElement: c.ax.map((a, i) => ({ "@type": "ListItem", position: i + 1, name: plain(a[0]), description: plain(a[1]) })) }],
    body: `<section class="hero hero-prog" style="--c:${c.c}">
  <div class="wrap">${crumbs(list)}
    <div class="prog-head">
      <div class="prog-card">${cardHTML(c, "n", true)}</div>
      <div class="prog-intro"><h1>${esc(c.n)} : son programme pour 2027</h1>
        <p class="lead">${intro.charAt(0).toUpperCase() + intro.slice(1)}</p>${axisHTML(c)}${playBtn("Jouer maintenant", "btn btn-red btn-l")}</div>
    </div>
  </div>
</section>
<div class="band band-page" style="--c:${c.c}">
  <div class="wrap prog-body">
    <div class="prog-main">
      ${reliabilityHTML(c)}
      <h2 class="h-sec" id="mesures">Ses ${nb} mesures</h2>
      ${measuresHTML(c)}
      <section class="box sources"><h3 class="box-t">Sources du programme</h3><ul>${c.src.map(s => `<li>${ico("lien-externe")}<a href="${safeURL(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a></li>`).join("")}</ul></section>
      ${bioHTML(c)}
      <p class="disclaimer">Programme reconstitué à partir de sources publiques. Les chiffres et les effets annoncés sont ceux ${c.g === "f" ? "de la candidate" : "du candidat"} : garde ton esprit critique.</p>
    </div>
    <aside class="prog-aside">
      <div class="promo"><img src="/assets/marque/app-icon.webp" alt="" width="64" height="64" loading="lazy"><h2>Trouve sa carte dans un booster</h2>
        <p>Collectionne les ${N} candidats, compare leurs mesures et teste-toi au quiz. Gratuit et sans pub.</p>${playBtn("Jouer maintenant", "btn btn-red btn-block")}</div>
      ${neighbours(c)}
    </aside>
  </div>
</div>`
  }));
}

/* ───── Quiz (questions et réponses : functions/site-quiz.js, côté serveur) ───── */
const quizCrumbs = [["Accueil", "/"], ["Quiz", "/quiz/"]];
const QUIZ_PEOPLE = Object.fromEntries(C.map(c => [c.id, { n: c.n, p: portrait(c.id) }]));
pages.push(page({
  file: "quiz/index.html", canonical: "/quiz/", current: "quiz",
  title: "Quiz présidentielle 2027 : qui défend cette mesure ?",
  description: "Trois mesures tirées des vrais programmes de la présidentielle 2027, sans nom ni parti. À toi de retrouver le candidat qui la défend.",
  ld: [crumbsLd(quizCrumbs)], scripts: ["/assets/quiz.js"],
  body: `<section class="hero hero-quiz">
  <div class="wrap">${crumbs(quizCrumbs)}
    <div class="quiz-layout">
      <div class="quiz-intro"><h1>Qui défend cette mesure&#8239;?</h1>
        <p class="lead">Trois mesures tirées des vrais programmes, sans nom ni parti. À toi de retrouver le candidat qui la porte.</p></div>
      <div class="quiz-card" id="quiz" aria-live="polite" data-people="${esc(JSON.stringify(QUIZ_PEOPLE))}">
        <p class="qz-loading">On prépare tes questions…</p>
        <noscript><p class="qz-loading">Le quiz a besoin de JavaScript. Tu peux aussi jouer dans l’app : <a href="${WEB_APP}">app.elicards.fr</a>.</p></noscript>
      </div>
    </div>
  </div>
</section>`
}));

/* ───── Méthode ───── */
const methodCrumbs = [["Accueil", "/"], ["Méthode", "/methode/"]];
const METHOD = [
  ["mesures", "10 mesures, une par thème", `<p>Le programme de chaque candidat est présenté avec 10 mesures classées en 10 thématiques. Elles sont classées par ordre d’importance donné par le candidat. Les 3 premières sont ses mesures phares, celles qui sont présentes sur sa carte. Voici les 10 thématiques :</p>
    <ul class="chips">${MEASURES.themes.map(t => `<li>${ico("theme-" + t.id)}${esc(t.l)}</li>`).join("")}</ul>`],
  ["sources", "D’où viennent les mesures", "<p>Pour sourcer chaque mesure, nous appliquons toujours le même ordre de priorité :</p><ol class=\"method-list\"><li>le programme officiel du candidat pour 2027 ;</li><li>les documents officiels de ses campagnes précédentes ;</li><li>les déclarations rapportées par les médias.</li></ol><p>Par souci de transparence, toute mesure issue d’un ancien programme indique son année dans son titre sur la page du candidat (mais pas dans le quiz).</p>"],
  ["fiabilite", "L’indice de fiabilité", `<p>La mention « Programme fiable » indique que le candidat a publié son programme complet pour 2027 et que les 10 mesures présentées en sont directement issues. Dans le cas contraire, un pourcentage précise la part du programme que nous avons pu reconstituer à partir de nos sources officielles.</p>
    <div class="examples"><div class="box"><p class="box-t">Programme fiable ${statusIco("validated")}</p><p>Le programme complet est disponible à ce lien.</p></div>
    <div class="box"><p class="box-t">Programme fiable à <span class="accent">65&nbsp;%</span></p><p>Ce candidat n’a toujours pas partagé son programme terminé pour 2027.</p></div></div>`],
  ["chiffres", "Les chiffres sont ceux des candidats", "<p>Tout montant d’économies ou effet attendu est systématiquement attribué au candidat (« selon lui », « selon son chiffrage »). Seuls les paramètres concrets de la mesure — comme un SMIC à 1 700 € ou 60 000 recrutements — sont présentés tels quels.</p>"],
  ["jauge", "La jauge gauche-droite", `<p>Chaque carte situe le candidat sur une jauge qui va de la gauche (0) à la droite (10). C’est un repère éditorial du jeu, inspiré de la méthode du <a href=\"https://www.chesdata.eu/\" target=\"_blank\" rel=\"noopener\">Chapel Hill Expert Survey</a>, l’enquête européenne qui demande à des politologues de placer chaque parti sur une échelle gauche-droite de 0 à 10. Pour les candidats que ces enquêtes ne classent pas, leur place s’appuie sur la presse, leur propre définition et leurs alliances.</p><p>La jauge sert à ranger les cartes, pas à juger les candidats : elle va simplement de Gauche à Droite, sans étiquette du type « extrême ».</p>
    <div class="box axis-demo"><div class="axis axis-light"><div class="axis-bar" aria-hidden="true"><span style="left:50%"></span></div><div class="axis-lab" aria-hidden="true"><span>Gauche</span><span>Centre</span><span>Droite</span></div></div></div>`],
  ["bio", "Biographie et justice", "<p>La biographie s’en tient au parcours public, sans vie privée. La partie Justice ne montre que les condamnations définitives et les procès en cours, datés et sourcés. Ni enquêtes, ni plaintes, ni mises en examen.</p>"],
  ["tirage", "Le même tirage pour tous", "<p>Aucun candidat n’est plus rare qu’un autre : seule la finition de la carte change, de la commune à l’or.</p>"]
];
pages.push(page({
  file: "methode/index.html", canonical: "/methode/", current: "methode",
  title: "Notre méthode : mesures, sources et neutralité | Elicards",
  description: `Comment Elicards choisit, vérifie et présente les mesures des ${N} candidats à la présidentielle 2027 : 10 mesures par thème, sources, fiabilité, neutralité.`,
  ld: [crumbsLd(methodCrumbs)],
  body: `<section class="hero hero-page">
  <div class="wrap">${crumbs(methodCrumbs)}<h1>Notre méthode</h1>
    <p class="lead">Elicards ne dit pas pour qui voter. Voici comment on choisit, vérifie et présente les mesures des ${N} candidats, avec les mêmes règles pour tous.</p></div>
</section>
<div class="band band-white">
  <div class="wrap method">
    <nav class="toc" aria-label="Sur cette page"><p>Sur cette page</p><ol>${METHOD.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join("")}</ol></nav>
    <div class="method-body">${METHOD.map(([id, t, h]) => `<section id="${id}"><h2>${t}</h2>${h}</section>`).join("")}
      <aside class="box box-soft"><p class="box-t">Une erreur, une source manquante&#8239;?</p><p>Écris-nous à ${mail("contact")} avec le lien de ta source : on corrige et on date la correction.</p></aside>
    </div>
  </div>
</div>`
}));

/* ───── Sondages (Figma 🌐 › Site · Sondages /sondages/, 11/12/2026) ─────
   Les mêmes données et les mêmes règles que la page Sondages de l’app (www/js/ecrans/plus.js) : le dernier sondage de
   premier tour de Cluster17 (ouvert d’abord : le premier de polls.json), d’Ipsos BVA, d’Ifop et d’Elabe, toutes ses hypothèses, sans commentaire, avec les mentions de la loi du
   19 juillet 1977 (institut, commanditaire, dates, échantillon, marge d’erreur, notice de la Commission des sondages). */
/** « d’Ipsos BVA, d’Ifop et d’Elabe » @param {string} x @returns {string} */
const deName = x => (/^[aeiouyéh]/i.test(x) ? "d’" : "de ") + x;
const pollInstitutes = () => andList(POLLS.polls.map(p => deName(p.institut)));
const pollCrumbs = [["Accueil", "/"], ["Sondages", "/sondages/"]];
/** @param {number} v @returns {string} */
const pct = v => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " %";
/**
 * Marge d’erreur à 95 % pour un score de 5 % et de 50 %, en points : un ordre de grandeur, la notice fait foi.
 * @param {number} n taille de l’échantillon
 * @returns {string[]}
 */
const pollMargin = n => [0.05, 0.5].map(p => (1.96 * Math.sqrt(p * (1 - p) / n) * 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
/** @param {string} id @returns {string} */
const pollName = id => byId[id]?.n || id;
/** @param {string} id @returns {string} */
const shortName = id => { const n = pollName(id).split(" "); return n.length > 1 ? n.slice(1).join(" ") : n[0]; };
/** @param {string[]} l @returns {string} */
const andList = l => l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l[l.length - 1] : l[0];
/**
 * Nom de chaque hypothèse, comme dans l’app (nomsHypotheses) : les candidats qui ne sont pas testés partout,
 * les plus rares d’abord (« Avec Attal et Philippe »), sinon « Sans … », sinon le numéro.
 * @param {Array<Array<[string, number, string|null]>>} hyps
 * @returns {string[]}
 */
function hypothesisNames(hyps) {
  const sets = hyps.map(h => new Set(h.map(x => x[0])));
  /** @type {Record<string, number>} */
  const freq = {};
  sets.forEach(set => set.forEach(id => { freq[id] = (freq[id] || 0) + 1; }));
  const variables = Object.keys(freq).filter(id => freq[id] < sets.length);
  const names = sets.map(set => {
    const avec = variables.filter(id => set.has(id)).sort((a, b) => freq[a] - freq[b]).slice(0, 2).map(shortName);
    const sans = variables.filter(id => !set.has(id)).sort((a, b) => freq[b] - freq[a]).slice(0, 2).map(shortName);
    return avec.length ? `Avec ${andList(avec)}` : sans.length ? `Sans ${andList(sans)}` : null;
  });
  return names.map((n, k) => n && names.indexOf(n) === names.lastIndexOf(n) ? n : `Hypothèse ${k + 1}`);
}
/**
 * Une ligne de résultat : portrait, nom (lien vers le programme), barre et score.
 * @param {[string, number, string|null]} row
 * @param {number} max score le plus haut de l’hypothèse
 * @returns {string}
 */
function pollRow([id, v, label], max) {
  const c = byId[id];
  const pic = c ? `<img src="${portrait(id)}" alt="" width="40" height="40" loading="lazy">`
    : `<span aria-hidden="true">${esc(pollName(id).split(" ").map(w => w[0]).filter(ch => /[A-ZÉ]/.test(ch)).slice(0, 2).join(""))}</span>`;
  const name = c ? `<a href="/programme/${id}/">${esc(pollName(id))}</a>` : esc(pollName(id));
  return `<li class="pl-row"><span class="pl-pic">${pic}</span><span class="pl-mid"><b>${name}</b><span class="pl-bar" aria-hidden="true"><span style="width:${Math.max(2, v / max * 100).toFixed(1)}%"></span></span></span><b class="pl-pct">${label ? esc(label) : pct(v)}</b></li>`;
}
/**
 * Le panneau d’un institut : en-tête, choix de l’hypothèse, résultats et mentions légales.
 * @param {any} p sondage de polls.json
 * @param {number} k rang de l’institut
 * @returns {string}
 */
function pollPanel(p, k) {
  const def = Math.min(p.defaut ?? 0, p.hypotheses.length - 1), names = hypothesisNames(p.hypotheses), [m1, m2] = pollMargin(p.n);
  const hyps = p.hypotheses.length > 1 ? `<div class="pl-hyps" role="group" aria-label="Candidats testés">${names.map((n, h) =>
    `<button type="button" data-hyp="${h}" aria-pressed="${h === def}">${esc(n)}</button>`).join("")}</div>` : "";
  return `<section class="pl-panel" id="pl-${k}" role="tabpanel" aria-labelledby="pl-tab-${k}"${k ? " hidden" : ""}>
    <h2>${esc(p.institut)} pour ${esc(p.commanditaire)}</h2>
    <p class="pl-meta">Enquête : ${esc(p.terrain)} · premier tour</p>
    ${hyps}
    ${p.hypotheses.map((h, i) => `<ol class="pl-list" data-hyp="${i}" aria-label="${esc(names[i])}"${i === def ? "" : " hidden"}>${h.map(r => pollRow(r, h[0][1])).join("")}</ol>`).join("")}
    <p class="pl-legal">${esc(p.institut)} pour ${esc(p.commanditaire)}, ${esc(p.terrain)}, ${p.n.toLocaleString("fr-FR")} personnes inscrites sur les listes électorales. Marge d’erreur : de ${m1} à ${m2} points. <a href="${safeURL(p.notice)}" target="_blank" rel="noopener">Notice sur le site de la Commission des sondages</a>. Résultats repris de Wikipédia (CC BY-SA) et vérifiés avec la notice. Un sondage n’est pas une prédiction.</p>
  </section>`;
}
if (POLLS.polls?.length) pages.push(page({
  file: "sondages/index.html", canonical: "/sondages/", current: "sondages",
  title: `Sondages présidentielle 2027 : ${POLLS.polls.map(p => p.institut).join(", ")} | Elicards`,
  description: `Intentions de vote au premier tour de la présidentielle 2027 : le dernier sondage ${pollInstitutes()}, avec ses mentions légales.`,
  ld: [crumbsLd(pollCrumbs)],
  scripts: ["/assets/sondages.js"],
  body: `<section class="hero hero-page">
  <div class="wrap">${crumbs(pollCrumbs)}<h1>Sondages de la présidentielle 2027</h1>
    <p class="lead">Le dernier sondage de premier tour ${esc(pollInstitutes())}, avec ses mentions légales et sans commentaire.</p></div>
</section>
<div class="band band-page band-polls">
  <div class="wrap polls">
    <div class="pl-main">
      ${POLLS.updatedOn ? `<p class="pl-maj"><i aria-hidden="true"></i>Mis à jour le ${longDate(POLLS.updatedOn)} · chaque lundi</p>` : ""}
      <div class="pl-tabs" role="tablist" aria-label="Instituts" style="--n:${POLLS.polls.length}">${POLLS.polls.map((p, k) =>
        `<button type="button" role="tab" id="pl-tab-${k}" aria-controls="pl-${k}" aria-selected="${!k}"${k ? ' tabindex="-1"' : ""}>${esc(p.institut)}</button>`).join("")}</div>
      ${POLLS.polls.map(pollPanel).join("")}
    </div>
    <aside class="pl-aside">
      <div class="box box-soft"><h2 class="box-t">Comment lire ces chiffres</h2>
        <p>Une intention de vote mesure l’opinion le jour de l’enquête, pas le résultat de l’élection.</p>
        <p>La marge d’erreur dépend du nombre de personnes interrogées : un écart d’un point est souvent dans la marge.</p>
        <p>Chaque hypothèse teste une liste de candidats différente.</p></div>
      <div class="box box-soft"><h2 class="box-t">Et leurs programmes&#8239;?</h2>
        <p>Les 10 mesures de chaque candidat, sourcées, avec les mêmes règles pour tous.</p>
        <p><a class="link" href="/#candidats">Voir les ${N} candidats</a></p>
        ${playBtn("Jouer maintenant", "btn btn-red btn-s")}</div>
    </aside>
  </div>
</div>`
}));

/* ───── Presse ───── */
const pressCrumbs = [["Accueil", "/"], ["Presse", "/presse/"]];
// Visuels 1080 × 1920 (Figma _marketing › Story), dans l’ordre de la story
const SHOTS = [["c-est-quoi-elicards", "C’est quoi Elicards&#8239;?"], ["ouvrir-un-booster", "Ouvrir un booster"], ["la-collection", "La collection"], ["les-programmes", "Les programmes"], ["le-quiz", "Le quiz"], ["les-sondages", "Les sondages"], ["telecharger-elicards", "Télécharger l’app"]];
// Kit presse : les captures, l’icône et le logo dans un ZIP (refait seulement quand une image change)
const kit = "assets/presse/elicards-kit-presse.zip";
const kitFiles = [...SHOTS.map(([s]) => `assets/presse/elicards-${s}.png`), "assets/marque/app-icon.png", "assets/marque/elicards.svg"];
const kitPath = path.join(ROOT, kit);
const newest = Math.max(...kitFiles.map(f => fs.statSync(path.join(ROOT, f)).mtimeMs));
// En intégration continue, les dates des fichiers sont celles du clonage : le ZIP n’y est refait que s’il manque
if (!fs.existsSync(kitPath) || (!process.env.CI && fs.statSync(kitPath).mtimeMs < newest)) {
  fs.rmSync(kitPath, { force: true });
  execFileSync("zip", ["-q", "-j", kitPath, ...kitFiles.map(f => path.join(ROOT, f))]);
}
const kitMo = Math.max(1, Math.round(fs.statSync(kitPath).size / 1e6));
const FACTS = [["Sortie", RELEASE], ["Prix", "Gratuit, sans publicité"], ["Plateformes", "iPhone, Android et navigateur"],
  ["Contenu", `${N} candidats, ${nbMeasures} mesures, ${nbSources} sources`], ["Neutralité", "Rattaché à aucun parti"], ["Créateurs", "Adrien Milcent et Alexis Rougnant"]];
const COLORS = [["Bleu nuit", "#0B1650"], ["Rouge", "#D7263D"], ["Bleu", "#1F3BB3"], ["Blanc", "#FFFFFF"]];
pages.push(page({
  file: "presse/index.html", canonical: "/presse/", current: "presse",
  title: "Espace presse | Elicards",
  description: `Elicards, le jeu de cartes qui fait lire les programmes de la présidentielle 2027 : présentation, chiffres, captures d’écran, logo et contact presse.`,
  ld: [crumbsLd(pressCrumbs)],
  body: `<section class="hero hero-page">
  <div class="wrap press-head">
    <div>${crumbs(pressCrumbs)}<h1>Espace presse</h1>
      <p class="press-strong">Elicards, c’est le jeu de cartes qui te fait lire les programmes de la présidentielle.</p>
      <p class="lead">Notre idée&nbsp;: donner à toutes et tous les cartes en main pour voter en 2027, tout en s’amusant.</p>
      <p class="btns">${mail("presse", "Écrire à presse@elicards.fr").replace('class="mel"', 'class="mel btn btn-red"')}<a class="btn btn-white" href="/${kit}" download>Télécharger le kit presse (ZIP, ${kitMo}&nbsp;Mo)</a></p></div>
    <dl class="facts">${FACTS.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
  </div>
</section>
<div class="band band-page">
  <div class="wrap press">
    <section><header class="row-head"><h2>Elicards en trois lignes</h2><p class="muted">À reprendre tel quel.</p></header>
      <p class="press-pitch">Elicards est une app gratuite de cartes à collectionner sur la présidentielle 2027. Chaque jour, on ouvre un booster, on tire l’un des ${N} candidats et on lit ses 10 mesures sourcées, sa biographie et ses éventuelles condamnations. Un quiz demande ensuite « Qui défend cette mesure&#8239;? », sans nom ni parti : on découvre souvent qu’on se trompe de candidat.</p></section>
    <section><header class="row-head"><h2>Visuels</h2><p class="muted">PNG 1080 × 1920 (format story), libres de droits pour parler d’Elicards.</p></header>
      <ul class="shots">${SHOTS.map(([s, l]) => `<li><img src="/assets/presse/${s}.webp" alt="Visuel : ${l}" width="360" height="640" loading="lazy"><b>${l}</b><a href="/assets/presse/elicards-${s}.png" download>Télécharger</a></li>`).join("")}</ul></section>
    <section><h2>Logo et couleurs</h2>
      <div class="brand-row"><div class="brand-night">${logo(true)}</div><div class="brand-icon"><img src="/assets/marque/app-icon.webp" alt="Icône de l’app Elicards" width="120" height="120" loading="lazy"></div></div>
      <ul class="swatches">${COLORS.map(([n, h]) => `<li><i style="background:${h}"></i><span><b>${n}</b><small>${h}</small></span></li>`).join("")}</ul>
      <p class="muted">Polices : Bricolage Grotesque (titres), Public Sans (textes), Spectral (noms des cartes).</p></section>
    <section class="box who"><h2>Qui fait Elicards&#8239;?</h2>
      <ul class="team"><li><img src="/assets/presse/alexis-rougnant.webp" alt="" width="56" height="56" loading="lazy"><span><b>Alexis Rougnant</b><small>Développeur</small></span></li><li><img src="/assets/presse/adrien-milcent.webp" alt="" width="56" height="56" loading="lazy"><span><b>Adrien Milcent</b><small>Designer UI &amp; UX</small></span></li></ul>
      <p>Elicards a vu le jour début novembre 2026 sur le web, puis en décembre sur l’App Store et Google Play. Derrière l’application, il y a deux passionnés de tech et d’accès à l’information&#8239;: Alexis Rougnant, développeur, et moi-même, Adrien Milcent, designer UI &amp; UX.</p>
      <p>Notre objectif est simple&#8239;: proposer un outil ludique pour aborder la politique de façon plus factuelle et dépassionnée. Grâce aux quiz, on juge une mesure plutôt qu’un parti, et on peut se surprendre à être d’accord avec des idées de candidats dont on se pensait opposé. Comme nous l’a récemment confié un utilisateur qui partait de loin en culture politique, ça aide à prendre du recul sur ses influences familiales et sociales pour se faire un avis plus pragmatique.</p>
      <p>Côté transparence, tout le contenu de l’application est vérifié selon une méthode publique, avec exactement les mêmes règles pour tous les candidats.</p>
      <p class="btns">${mail("presse", "presse@elicards.fr").replace('class="mel"', 'class="mel btn btn-blue btn-s"')}<a class="btn btn-outline btn-s" href="/methode/">Lire notre méthode</a></p></section>
  </div>
</div>`
}));

/* ───── Mentions légales et 404 ───── */
/**
 * Identité légale lue dans js/legal.js (constantes VENDEUR, SIREN, ADRESSE, TEL) : une seule source pour l’app et le site.
 * @param {string} name nom de la constante
 * @returns {string}
 */
const legalConst = name => {
  const m = legalJs.match(new RegExp(`const ${name} = "([^"]+)"`));
  if (!m) throw new Error(`legal.js : ${name} introuvable`);
  return m[1];
};
const LEGAL_ID = { vendeur: legalConst("VENDEUR"), siren: legalConst("SIREN"), adresse: legalConst("ADRESSE"), tel: legalConst("TEL") };
pages.push(page({
  file: "mentions-legales.html", canonical: "/mentions-legales.html", current: "", cta: false,
  title: "Mentions légales et confidentialité du site | Elicards",
  description: "Éditeur, hébergement, données personnelles et propriété intellectuelle du site elicards.fr.",
  body: `<section class="hero hero-page"><div class="wrap">${crumbs([["Accueil", "/"], ["Mentions légales", "/mentions-legales.html"]])}<h1>Mentions légales et confidentialité</h1></div></section>
<div class="band band-white"><article class="wrap doc">
  <h2>Éditeur du site</h2>
  <p>Le site elicards.fr est édité par Elicards, projet porté par Adrien Milcent et Alexis Rougnant.</p>
  <p>Responsable légal et directeur de la publication&#8239;: ${LEGAL_ID.vendeur} (entrepreneur individuel), SIREN ${LEGAL_ID.siren}, ${LEGAL_ID.adresse}, ${LEGAL_ID.tel}.</p>
  <p id="contact">Contact : ${mail("contact")}</p>
  <h2>Hébergement</h2>
  <p>Pages du site : GitHub, Inc. (service GitHub Pages), 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.</p>
  <p>Images des cartes et des candidats : servies par cdn.elicards.fr, hébergé par Netlify, Inc., 512 2nd Street, Suite 200, San Francisco, CA 94107, États-Unis.</p>
  <p>Quiz : questions servies par Google Cloud (Firebase, région europe-west1, Belgique). Nom de domaine enregistré auprès d’OVH SAS, 2 rue Kellermann, 59100 Roubaix, France.</p>
  <h2 id="donnees">Données personnelles</h2>
  <p>Ce site ne contient aucun formulaire. Le quiz n’envoie que ta réponse, sans compte ni identifiant, et rien n’est enregistré.</p>
  <h2 id="cookies">Cookies et publicité</h2>
  <p>Pour savoir si nos publicités sur Facebook et Instagram amènent des visiteurs, le site peut utiliser le pixel de Meta Platforms Ireland Ltd. (Merrion Road, Dublin 4, Irlande). Il ne se charge <b>qu’après ton accord</b>, donné dans le bandeau affiché à ta première visite. Il dépose alors un cookie (_fbp, 3 mois au plus) et envoie à Meta l’adresse de la page vue, ton adresse IP et les informations de ton navigateur. Meta peut les relier à ton compte Facebook ou Instagram si tu en as un, et les traite selon sa <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener">politique de confidentialité</a>.</p>
  <p>Le pixel n’est jamais chargé sur les pages programme des candidats, et nous ne recevons de Meta que des chiffres globaux (nombre de visites venues d’une publicité). Ton choix est gardé 6 mois sur ton appareil. Tu peux le changer à tout moment par le lien <a href="#cookies" data-cookies>Cookies</a>, en bas de chaque page.</p>
  <p>Sur Android, si tu fermes le bandeau Google Play, ton appareil s’en souvient 7 jours pour ne pas te le remontrer.</p>
  <p>Comme tout hébergeur, GitHub, Netlify et Google peuvent conserver l’adresse IP des visiteurs pendant une durée limitée, pour la sécurité de leur service.</p>
  <p>Si tu nous écris, ton adresse email et ton message servent uniquement à te répondre. Tu peux demander à tout moment qu’ils soient supprimés en écrivant à l’adresse de contact ci-dessus. Tu peux aussi saisir la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a>.</p>
  <p>L’application a sa propre <a href="/confidentialite/">politique de confidentialité</a> et ses <a href="/conditions-utilisation/">conditions d’utilisation</a>.</p>
  <h2>Propriété intellectuelle</h2>
  <p>Le nom Elicards, les visuels, les cartes, les textes et le design du site et de l’application sont la propriété de leur auteur. Toute reproduction sans autorisation est interdite, sauf les éléments de l’<a href="/presse/">espace presse</a>, libres pour parler d’Elicards.</p>
  <p>Les noms des candidats et des partis appartiennent à leurs titulaires. Elicards est un projet indépendant : aucun candidat ni aucun parti n’y est associé.</p>
  <h2>Contenus</h2>
  <p>Les programmes sont résumés d’après les documents publiés par les candidats ou rapportés par la presse, avec la source de chaque mesure (voir <a href="/methode/">notre méthode</a>). Une erreur&#8239;? Écris à l’adresse de contact ci-dessus : elle sera corrigée.</p>
  <p class="muted">Dernière mise à jour : 11 décembre 2026.</p>
</article></div>`
}));
/* ───── Confidentialité et conditions d’utilisation : textes de l’app (js/legal.js, lu sur le CDN), sur le modèle des mentions légales ───── */
const legalCtx = { console };
legalCtx.self = legalCtx;
vm.createContext(legalCtx);
vm.runInContext(legalJs, legalCtx, { filename: "legal.js" });
const Legal = legalCtx.Legal;
/**
 * Texte d’un document légal de l’app, mis en forme pour le site : titres h2, liens externes dans un nouvel onglet.
 * @param {string} id privacy | terms
 * @returns {string}
 */
const legalBody = id => Legal.documents[id].html
  .replace(/<(\/?)h3>/g, "<$1h2>")
  .replace(/<a href="(https?:[^"]+)">/g, '<a href="$1" target="_blank" rel="noopener">');
for (const [id, file, slug, description] of [
  ["privacy", "confidentialite/index.html", "/confidentialite/", "Les données que l’app Elicards traite, pourquoi, combien de temps, et comment exercer tes droits."],
  ["terms", "conditions-utilisation/index.html", "/conditions-utilisation/", "Les règles du jeu Elicards : boosters, quiz, compte, boutique de soutien et contenus."]
]) {
  const title = Legal.documents[id].title;
  pages.push(page({
    file, canonical: slug, current: "", cta: false,
    title: `${title} de l’app | Elicards`, description,
    body: `<section class="hero hero-page"><div class="wrap">${crumbs([["Accueil", "/"], [title, slug]])}<h1>${title}</h1></div></section>
<div class="band band-white"><article class="wrap doc">
  ${legalBody(id)}
</article></div>`
  }));
}

/* ───── Signaler un bug : même contenu que la feuille de l’app (Réglages › Informations › Signaler un bug) ───── */
pages.push(page({
  file: "signaler-un-bug/index.html", canonical: "/signaler-un-bug/", current: "", cta: false,
  title: "Signaler un bug | Elicards",
  description: "Un souci dans l’app ou sur le site Elicards ? Écris-nous à bug@elicards.fr avec une capture, ton téléphone et ton navigateur.",
  body: `<section class="hero hero-page"><div class="wrap">${crumbs([["Accueil", "/"], ["Signaler un bug", "/signaler-un-bug/"]])}<h1>Signaler un bug</h1></div></section>
<div class="band band-white"><article class="wrap doc">
  <p>Quelque chose cloche dans l’app ou sur le site&#8239;? Écris-nous à ${mail("bug")} et joins&#8239;:</p>
  <ol class="method-list">
    <li>une <b>capture d’écran</b>, ou mieux, une <b>vidéo de l’écran</b> qui montre le bug&#8239;;</li>
    <li>ton <b>téléphone</b> (ex.&#8239;: iPhone 13, Samsung Galaxy S23)&#8239;;</li>
    <li>où tu joues&#8239;: dans l’<b>app</b>, ou dans quel <b>navigateur</b> (Safari, Chrome…).</li>
  </ol>
  <p class="btns">${mail("bug", "Écrire à bug@elicards.fr").replace('class="mel"', 'class="mel btn btn-red"')}</p>
  <p class="muted">Dans l’app, Réglages › Informations › Signaler un bug prépare l’email avec ton appareil et ta version.</p>
</article></div>`
}));
page({
  file: "404.html", canonical: "/404.html", current: "", noindex: true,
  title: "Page introuvable | Elicards", description: "Cette page n’existe pas ou plus.",
  body: `<section class="hero hero-page hero-404"><div class="wrap"><h1>Cette page n’existe pas</h1>
    <p class="lead">Le lien est peut-être ancien. Les ${N} candidats et leurs programmes sont toujours là.</p>
    <p class="btns"><a class="btn btn-white" href="/cartes/">Voir les ${N} cartes</a><a class="btn btn-red" href="/">Retour à l’accueil</a></p></div></section>`
});

/* ───── Sitemap et robots ───── */
const lastmod = u => { const m = u.match(/^\/programme\/([^/]+)\//); return (m && byId[m[1]]?.mj) || dataISO; };
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `  <url><loc>${SITE}${p.url}</loc><lastmod>${lastmod(p.url)}</lastmod></url>`).join("\n")}
</urlset>
`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`${pages.length} pages écrites (${N} candidats, ${nbMeasures} mesures, ${nbSources} sources) depuis ${CDN}`);
