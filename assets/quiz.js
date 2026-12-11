"use strict";
/* Quiz du site : 3 questions « Qui défend cette mesure ? ». Les questions et la vérification viennent du serveur
   (Cloud Function siteQuiz de l’app, functions/site-quiz.js) : la bonne réponse n’est jamais dans la page avant le choix. */
(() => {
  const root = document.getElementById("quiz");
  if (!root) return;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = local ? "/api/quiz" : "https://europe-west1-elicards-60fd8.cloudfunctions.net/siteQuiz";
  const PEOPLE = JSON.parse(root.dataset.people || "{}");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ICO_OK = '<svg class="ico flag-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm5.68 5.27a1 1 0 0 0-1.41.05l-5.85 6.3-2.77-2.38a1 1 0 0 0-1.3 1.52l3.5 3a1 1 0 0 0 1.38-.08l6.5-7a1 1 0 0 0-.05-1.41Z"/></svg>';
  const ICO_KO = '<svg class="ico flag-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2c5.52 0 10 4.48 10 10s-4.48 10-10 10S2 17.52 2 12 6.48 2 12 2Zm4.16 5.846a.94.94 0 0 0-1.334 0L12 10.672 9.173 7.846a.95.95 0 0 0-1.333 0 .94.94 0 0 0 0 1.333l2.827 2.827-2.82 2.82a.94.94 0 0 0 0 1.333c.18.18.413.28.667.28a.94.94 0 0 0 .666-.28L12 13.339l2.82 2.82c.18.18.413.28.667.28a.94.94 0 0 0 .666-.28.94.94 0 0 0 0-1.334l-2.82-2.82 2.827-2.826a.94.94 0 0 0 0-1.333Z"/></svg>';
  const playHref = () => document.querySelector("a[data-play]")?.href || "https://app.elicards.fr/#onboarding";

  let qs = [], i = 0, results = [];
  const call = async body => {
    const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  const bars = () => `<div class="qz-bars" aria-hidden="true">${[0, 1, 2].map(k =>
    `<i class="${k < results.length ? (results[k].correct ? "ok" : "ko") : k === i ? "now" : ""}"></i>`).join("")}</div>`;
  const fail = () => {
    root.innerHTML = `<div class="qz-loading"><p>Le quiz ne répond pas pour l’instant.</p><button class="btn btn-white" type="button" id="qzRetry">Réessayer</button></div>`;
    document.getElementById("qzRetry").addEventListener("click", start);
  };

  async function start() {
    root.className = "quiz-card";
    root.innerHTML = '<p class="qz-loading">On prépare tes questions…</p>';
    i = 0; results = [];
    try { qs = (await call({ action: "new" })).questions || []; } catch (e) { qs = []; }
    if (qs.length < 1) return fail();
    show();
  }
  function show() {
    const q = qs[i];
    root.innerHTML = `<div class="qz-q"><p class="qz-step">Question ${i + 1} sur ${qs.length}</p>${bars()}
      <div class="qz-measure"><h2>${esc(q.measure)}</h2><p>${esc(q.text)}</p></div>
      <div class="qz-opts" role="group" aria-label="Qui défend cette mesure ?">${q.opts.map(o => `<button class="qz-opt" type="button" data-id="${esc(o.id)}">
        ${PEOPLE[o.id] ? `<img src="${esc(PEOPLE[o.id].p)}" alt="" width="44" height="44">` : ""}<span><small>${esc(o.fn)}</small><b>${esc(o.last)}</b></span></button>`).join("")}</div>
      <p class="qz-hint" id="qzHint">Choisis le candidat qui défend cette mesure.</p></div>`;
    root.querySelectorAll(".qz-opt").forEach(b => b.addEventListener("click", () => answer(b.dataset.id)));
    if (i > 0) root.querySelector(".qz-opt")?.focus({ preventScroll: true });
  }
  async function answer(pick) {
    const btns = [...root.querySelectorAll(".qz-opt")];
    btns.forEach(b => { b.disabled = true; });
    let res;
    try { res = await call({ action: "answer", token: qs[i].token, pick }); } catch (e) { return fail(); }
    const good = res.answer?.id;
    results.push({ correct: res.correct, measure: qs[i].measure, who: res.answer });
    btns.forEach(b => {
      const id = b.dataset.id;
      if (id === good) { b.classList.add("good"); b.insertAdjacentHTML("beforeend", `<span class="flag">${ICO_OK}</span>`); }
      else if (id === pick) { b.classList.add("bad"); b.insertAdjacentHTML("beforeend", `<span class="flag">${ICO_KO}</span>`); }
      else b.classList.add("dim");
    });
    root.querySelector(".qz-bars").outerHTML = bars();
    const last = i === qs.length - 1, who = res.answer;
    const name = who ? `${esc(who.n)}${who.p ? ` (${esc(who.p)})` : ""}` : "";
    document.getElementById("qzHint").outerHTML = `<div class="qz-feedback">
      <p>${res.correct ? "Bien vu" : "Pas cette fois"} : c’est ${name}.</p>
      ${who ? `<a href="/programme/${esc(who.id)}/">Lire le programme de ${esc(who.n)}</a>` : ""}
      <button class="btn btn-white btn-block" type="button" id="qzNext">${last ? "Voir mon résultat" : "Question suivante"}</button></div>`;
    const next = document.getElementById("qzNext");
    next.addEventListener("click", () => { if (last) result(); else { i++; show(); } });
    next.focus({ preventScroll: true });
  }
  const MESSAGES = [
    "Aucune bonne réponse : les programmes réservent des surprises. Rejoue pour en découvrir d’autres.",
    "Deux mesures t’ont surpris : c’est souvent là qu’on apprend le plus.",
    "Une mesure sur trois t’a échappé : c’est le principe, on découvre qui défend quoi.",
    "Sans faute ! Tu connais les programmes mieux que la plupart."
  ];
  function result() {
    const score = results.filter(r => r.correct).length, n = results.length;
    root.className = "quiz-card result";
    root.innerHTML = `<h2>${score} bonne${score > 1 ? "s" : ""} réponse${score > 1 ? "s" : ""} sur ${n}</h2>
      <p>${MESSAGES[Math.round(score / n * 3)]}</p>
      <ul class="res-list">${results.map(r => `<li>${r.correct ? ICO_OK.replace("flag-ico", "ok") : ICO_KO.replace("flag-ico", "ko")}
        <span><b>${esc(r.measure)}</b>${r.who ? `<small>${esc(r.who.n)} · <a href="/programme/${esc(r.who.id)}/">Lire son programme</a></small>` : ""}</span></li>`).join("")}</ul>
      <p class="res-next">Continue dans l’app : un quiz chaque jour, et chaque bonne réponse avance ton prochain booster.</p>
      <a class="btn btn-red btn-block" href="${esc(playHref())}">Jouer maintenant</a>
      <div class="res-actions"><button class="btn btn-blue" type="button" id="qzAgain">Rejouer</button>
        <button class="btn btn-outline" type="button" id="qzShare">Partager mon score</button></div>`;
    document.getElementById("qzAgain").addEventListener("click", start);
    document.getElementById("qzShare").addEventListener("click", async e => {
      const text = `J’ai eu ${score}/${n} au quiz Elicards « Qui défend cette mesure ? ». Et toi ?`;
      const url = "https://elicards.fr/quiz/";
      try {
        if (navigator.share) await navigator.share({ title: "Quiz Elicards", text, url });
        else { await navigator.clipboard.writeText(`${text} ${url}`); e.target.textContent = "Lien copié !"; }
      } catch (err) { /* partage annulé */ }
    });
    root.querySelector("h2").setAttribute("tabindex", "-1");
    root.querySelector("h2").focus({ preventScroll: true });
  }
  start();
})();
