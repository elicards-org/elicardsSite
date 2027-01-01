"use strict";
/* Pixel Meta (Facebook, Instagram) du site elicards.fr, seulement après « Accepter » (règles de la CNIL).
   - Rien ne part chez Meta tant que le visiteur n’a pas accepté ; « Refuser » est aussi simple qu’« Accepter ».
   - Le choix est gardé 6 mois sur l’appareil (localStorage, clé elicards-site:pixel), puis la question revient.
   - Jamais sur les pages programme d’un candidat (/programme/…) : l’adresse envoyée à Meta laisserait deviner
     un intérêt politique (donnée sensible, article 9 du RGPD). Ni bandeau ni pixel sur ces pages.
   - Seulement l’événement PageView, sans les événements automatiques de Meta (clics, textes des boutons).
   - Le lien « Cookies » du pied de page rouvre le bandeau pour changer d’avis. */
(() => {
  const PIXEL_ID = "1230804862747950";
  const KEY = "elicards-site:pixel";
  const DUREE = 182 * 24 * 3600 * 1000; // 6 mois
  const exclu = /^\/programme\//.test(location.pathname);

  /** @returns {"oui"|"non"|null} choix encore valable */
  const lire = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "null");
      return v && (v.c === "oui" || v.c === "non") && Date.now() - v.t < DUREE ? v.c : null;
    } catch (e) { return null; }
  };
  /** @param {"oui"|"non"} c */
  const ecrire = c => { try { localStorage.setItem(KEY, JSON.stringify({ c, t: Date.now() })); } catch (e) { /* navigation privée */ } };

  let charge = false;
  const chargerPixel = () => {
    if (charge || exclu) return;
    charge = true;
    /* Code de base du pixel Meta, dans un fichier du site (la politique de sécurité interdit le script en ligne) */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("set", "autoConfig", false, PIXEL_ID);
    window.fbq("init", PIXEL_ID);
    window.fbq("track", "PageView");
  };

  let bandeau = null;
  const fermer = () => { bandeau?.remove(); bandeau = null; document.body.classList.remove("cookies-ouvert"); };
  const ouvrir = () => {
    if (bandeau) return;
    bandeau = document.createElement("section");
    bandeau.className = "cookies";
    bandeau.setAttribute("role", "dialog");
    bandeau.setAttribute("aria-labelledby", "cookiesTitre");
    bandeau.innerHTML = `<div class="cookies-in">
      <p class="cookies-titre" id="cookiesTitre">Un cookie pour nos pubs&#8239;?</p>
      <p class="cookies-txt">Avec ton accord, Meta (Facebook, Instagram) dépose un cookie pour nous dire si nos publicités amènent des visiteurs. Rien d’autre, et jamais sur les pages des candidats. <a href="/mentions-legales.html#donnees">En savoir plus</a></p>
      <div class="cookies-btns">
        <button type="button" class="btn btn-outline btn-s" data-choix="non">Refuser</button>
        <button type="button" class="btn btn-blue btn-s" data-choix="oui">Accepter</button>
      </div>
    </div>`;
    bandeau.addEventListener("click", e => {
      const b = e.target instanceof Element ? e.target.closest("[data-choix]") : null;
      if (!b) return;
      const c = /** @type {"oui"|"non"} */ (b.getAttribute("data-choix"));
      const avant = lire();
      ecrire(c);
      fermer();
      if (c === "oui") chargerPixel();
      else if (avant === "oui") {
        // retrait : le cookie _fbp de Meta est effacé et la page repart sans le pixel
        for (const d of ["", "; domain=." + location.hostname.replace(/^www\./, "")]) document.cookie = "_fbp=; Max-Age=0; path=/" + d;
        if (charge) location.reload();
      }
    });
    document.body.appendChild(bandeau);
    document.body.classList.add("cookies-ouvert");
  };

  /* Évènement « JouerMaintenant » : un lien vers l’app (App Store, Google Play ou app.elicards.fr) a été touché.
     Envoyé seulement si le pixel est chargé, donc après « Accepter » et hors des pages programme.
     destination = app_store · google_play · app_web ; emplacement = bandeau (Google Play, en haut sur Android) · menu · barre (collée en bas) · bas (bloc de fin) · pied · page.
     Un lien qui s’ouvre dans le même onglet attend l’envoi (350 ms au plus), sinon la navigation le couperait. */
  document.addEventListener("click", e => {
    if (!charge || !window.fbq || e.defaultPrevented) return;
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!(a instanceof HTMLAnchorElement)) return;
    const destination = a.hostname === "apps.apple.com" ? "app_store" : a.hostname === "play.google.com" ? "google_play" : a.hostname === "app.elicards.fr" ? "app_web" : null;
    if (!destination) return;
    const emplacement = a.closest(".play-banner") ? "bandeau" : a.closest(".top") ? "menu" : a.closest(".sticky-play") ? "barre" : a.closest(".cta-dl") ? "bas" : a.closest(".foot") ? "pied" : "page";
    window.fbq("trackCustom", "JouerMaintenant", { destination, emplacement });
    const memeOnglet = a.target !== "_blank" && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (memeOnglet) {
      e.preventDefault();
      setTimeout(() => { location.href = a.href; }, 350);
    }
  });

  document.addEventListener("click", e => {
    const a = e.target instanceof Element ? e.target.closest("[data-cookies]") : null;
    if (!a) return;
    e.preventDefault();
    ouvrir();
  });

  if (exclu) return;
  const choix = lire();
  if (choix === "oui") chargerPixel();
  else if (choix === null) ouvrir();
})();
