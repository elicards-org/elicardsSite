#!/usr/bin/env node
/* Serveur local du site, sans dépendance : node scripts/serve.mjs [port]  →  http://localhost:4173
   Sert les fichiers comme GitHub Pages (dossier/ → dossier/index.html, 404.html sinon) et répond au quiz sur /api/quiz
   avec le même code que la Cloud Function siteQuiz, quand le site est rangé dans le dépôt de l’app (../functions). */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.resolve(ROOT, "..");
const PORT = +(process.argv[2] || 4173);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".zip": "application/zip", ".json": "application/json" };

let quiz = null;
try {
  const require = createRequire(import.meta.url);
  const { createSiteQuiz } = require(path.join(APP, "functions/site-quiz.js"));
  const key = crypto.randomBytes(32);
  quiz = createSiteQuiz({
    Quiz: require(path.join(APP, "www/js/logic/quiz.js")), rules: require(path.join(APP, "www/js/config.js")),
    candidates: JSON.parse(fs.readFileSync(path.join(APP, "functions/game/candidates.json"), "utf8")),
    conflicts: JSON.parse(fs.readFileSync(path.join(APP, "functions/game/quiz-conflicts.json"), "utf8")),
    getKey: async () => key
  });
} catch (e) { console.warn("Quiz local indisponible (dépôt de l’app introuvable) :", e.message); }

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/quiz") {
    if (!quiz || req.method !== "POST") { res.writeHead(quiz ? 405 : 503).end(); return; }
    let body = ""; for await (const ch of req) body += ch;
    try {
      const b = JSON.parse(body || "{}");
      const out = b.action === "new" ? await quiz.newQuiz() : await quiz.answer(String(b.token || ""), String(b.pick || ""));
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
    } catch (e) { res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: e.code || "bad" })); }
    return;
  }
  let f = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  let status = 200;
  if (!fs.existsSync(f)) { f = path.join(ROOT, "404.html"); status = 404; }
  res.writeHead(status, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`Site sur http://localhost:${PORT}`));
