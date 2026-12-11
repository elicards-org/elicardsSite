/* Page Sondages : onglets des instituts et choix de l’hypothèse (le contenu est déjà dans la page, pour le référencement). */
(() => {
  const tabs = [...document.querySelectorAll('.pl-tabs [role="tab"]')];
  /** @param {HTMLElement} tab @param {boolean} [focus] */
  const select = (tab, focus) => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute("aria-controls") || "");
      if (panel) panel.hidden = !on;
    });
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", e => {
      const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
    });
  });
  document.querySelectorAll(".pl-panel").forEach(panel => {
    const buttons = [...panel.querySelectorAll(".pl-hyps [data-hyp]")];
    buttons.forEach(b => b.addEventListener("click", () => {
      buttons.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      panel.querySelectorAll(".pl-list").forEach(l => { l.hidden = l.getAttribute("data-hyp") !== b.getAttribute("data-hyp"); });
    }));
  });
})();
