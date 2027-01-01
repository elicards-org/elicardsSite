"use strict";
/* Banner « Gratuit sur Google Play » at the top of every page, on Android only (Figma: site/component/play-install-banner,
   01/01/2027). On iPhone, Safari shows its own (meta apple-itunes-app). Loaded in <head> without defer: the class is on
   <html> before the first paint, so the page never jumps. The cross hides the banner for 7 days on this device. */
(() => {
  const KEY = "elicards-site:play-banner";
  const HIDDEN_MS = 7 * 24 * 3600 * 1000;
  const root = document.documentElement;

  /** @returns {boolean} whether the visitor closed the banner less than 7 days ago */
  const isClosed = () => {
    try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < HIDDEN_MS; } catch (e) { return false; }
  };
  if (!/Android/i.test(navigator.userAgent) || isClosed()) return;
  root.classList.add("has-play-banner");

  document.addEventListener("click", e => {
    if (!(e.target instanceof Element) || !e.target.closest(".play-banner-close")) return;
    root.classList.remove("has-play-banner");
    try { localStorage.setItem(KEY, String(Date.now())); } catch (err) { /* private browsing: closed for this page */ }
  });
})();
