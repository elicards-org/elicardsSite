"use strict";
/* Site elicards.fr : boutons « Jouer », menu, barre collée en bas, cartes qui s’inclinent, sommaire de la méthode,
   adresses email reconstituées. Rien n’est enregistré ; le pixel Meta est dans consent.js, après accord. */
(() => {
  /* Le site ne s’affiche pas dans le cadre d’un autre site (détournement de clics) : GitHub Pages ne permet pas
     d’envoyer l’en-tête qui l’interdit, et les navigateurs empêchent un cadre de remplacer la page qui l’affiche.
     La page est donc vidée et ne montre qu’un lien pour ouvrir elicards.fr. Un cadre du site lui-même reste permis. */
  if (window.top !== window.self) {
    let ailleurs = false;
    try { void window.top.location.href; } catch (e) { ailleurs = true; }
    if (ailleurs) {
      const a = document.createElement("a");
      a.href = location.href; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Ouvrir elicards.fr";
      a.style.cssText = "display:block;padding:24px;font:600 16px/24px system-ui,sans-serif;color:#1F3BB3";
      document.body.replaceChildren(a);
      return;
    }
  }

  /* « Jouer maintenant » et « Télécharger l’app » : l’App Store sur iPhone et iPad, Google Play sur Android (29/12/2026) ;
     ailleurs, l’app web et la page de téléchargement */
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const store = ios ? "https://apps.apple.com/app/id6840070844"
    : /Android/i.test(navigator.userAgent) ? "https://play.google.com/store/apps/details?id=fr.elicards.app" : "";
  if (store) document.querySelectorAll("a[data-play], a[data-store]").forEach(a => { a.href = store; });

  /* Menu sur téléphone */
  const top = document.querySelector(".top"), btn = document.querySelector(".menu-btn");
  btn?.addEventListener("click", () => {
    const open = top.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && top?.classList.contains("open")) { btn.click(); btn.focus(); } });

  /* Barre « Jouer maintenant » collée en bas sur téléphone, une fois le premier bouton sorti de l’écran */
  const bar = document.getElementById("stickyPlay"), first = document.querySelector("main a[data-play], main .btn");
  if (bar && first && "IntersectionObserver" in window) {
    bar.hidden = false;
    const cta = document.querySelector(".cta-dl");
    let past = false, atEnd = false;
    const set = () => bar.classList.toggle("on", past && !atEnd);
    new IntersectionObserver(([e]) => { past = !e.isIntersecting && e.boundingClientRect.top < 0; set(); }).observe(first);
    if (cta) new IntersectionObserver(([e]) => { atEnd = e.isIntersecting; set(); }).observe(cta);
  }

  /* Adresses email reconstituées dans la page */
  document.querySelectorAll(".mel").forEach(a => {
    const e = `${a.dataset.u}@${a.dataset.d}`;
    a.href = `mailto:${e}`;
    if (!a.hasAttribute("data-keep")) a.textContent = e;
  });

  /* Sommaire de la méthode : la section lue est soulignée */
  const toc = [...document.querySelectorAll(".toc a")];
  if (toc.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      toc.forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#${e.target.id}`));
    }), { rootMargin: "-30% 0px -60% 0px" });
    toc.forEach(a => { const s = document.querySelector(a.getAttribute("href")); if (s) io.observe(s); });
  }

  /* Cartes : inclinaison et reflets qui suivent la souris ou le doigt (même principe que bindTilt de l’app) */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const setTilt = (el, px, py) => {
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    el.style.setProperty("--pd", Math.min(1, Math.hypot(px - .5, py - .5) * 2).toFixed(3));
    if (!reduce) { el.style.setProperty("--ry", `${(px - .5) * 24}deg`); el.style.setProperty("--rx", `${(.5 - py) * 24}deg`); }
  };
  document.querySelectorAll(".card").forEach(el => {
    let raf = 0, x = 0, y = 0;
    const apply = () => { raf = 0; const r = el.getBoundingClientRect(); setTilt(el, Math.min(1, Math.max(0, (x - r.left) / r.width)), Math.min(1, Math.max(0, (y - r.top) / r.height))); };
    const move = e => { x = e.clientX; y = e.clientY; if (!el.classList.contains("live")) { el.classList.add("live"); el.dataset.hand = "1"; } if (!raf) raf = requestAnimationFrame(apply); };
    const rest = () => { cancelAnimationFrame(raf); raf = 0; el.classList.remove("live"); delete el.dataset.hand; setTilt(el, .5, .5); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    el.addEventListener("pointerleave", rest);
    el.addEventListener("pointercancel", rest);
  });

  /* Cartes hors de l’écran : leurs animations se mettent en pause (batterie) */
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("hors", !e.isIntersecting)), { rootMargin: "120px" });
    document.querySelectorAll(".card").forEach(c => io.observe(c));
  }

  /* Navigateurs sans « container queries » (iOS 15) : la carte se met à l’échelle avec sa largeur mesurée */
  if (window.CSS && !CSS.supports("width", "1cqw")) {
    document.documentElement.classList.add("sans-cq");
    const size = () => document.querySelectorAll(".card").forEach(c => {
      const w = c.offsetWidth; if (!w) return;
      c.style.setProperty("--u-js", `${w / 300}px`);
      c.style.setProperty("--zoom-js", String(w / 300));
    });
    size();
    addEventListener("resize", size);
  }
})();
