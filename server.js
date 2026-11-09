"use strict";
// Point d'entrée de l'hébergement web Node.js de Hostinger (offre Business, base MySQL).
//
// Un seul processus public sert le site Next.js et relaie /api/v1 vers l'API. L'API
// tourne en processus enfant sur 127.0.0.1, sur un port libre choisi par le système :
// elle n'entre jamais en conflit avec un autre client de ce serveur mutualisé, et
// aucun autre client ne peut prendre sa place.
//
// Contraintes de l'hébergeur prises en compte :
// - 120 processus ET threads pour tout le compte (NPROC). Au-delà, les sites répondent
//   503. Le moteur Prisma ouvrirait un thread par cœur visible (des dizaines ici), il
//   est donc limité à 2. Migrations et compte admin ne tournent qu'une fois par
//   déploiement, la purge tourne dans ce processus, et www est redirigé sans rien démarrer.
// - www et le domaine nu tournent dans deux processus distincts.
// - L'application s'arrête après une période d'inactivité. Au réveil, une page attend
//   l'API (25 s au plus) au lieu d'afficher « concours introuvable ».
// - Les requêtes sont coupées à 120 s et le compte a 60 connexions simultanées. Il n'y a
//   donc pas de flux SSE : le suivi des paiements passe par la relecture régulière, que
//   le site prévoit déjà.
//
// État du démarrage, sans aucune valeur secrète : GET /_shadoma/status.
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const { EventEmitter, once } = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const ROOT = __dirname;
const WEB_DIR = path.join(ROOT, "apps/web");
const API_ENTRY = "apps/api/dist/main.js";
const API_ENV_MODULE = path.join(ROOT, "apps/api/dist/config/env.js");
const PRISMA_CLI = "node_modules/prisma/build/index.js";
const TSX_CLI = "node_modules/tsx/dist/cli.mjs";
const SCHEMA = "packages/db/prisma/schema.prisma";
const MIGRATIONS_DIR = path.join(ROOT, "packages/db/prisma/migrations");
const BOOT_STATE_FILE = path.join(ROOT, ".data/hostinger-boot.json");
const STATUS_PATH = "/_shadoma/status";
const SSE_PATH = "/api/v1/payments/public/status/stream";
const PURGE_PATH = "/api/v1/maintenance/cron/purge";
// Port réservé au système (< 1024) : aucun autre client du serveur ne peut l'ouvrir. Tant
// que l'API n'est pas prête, le rendu serveur échoue aussitôt au lieu de joindre un tiers.
const API_NOT_READY_URL = "http://127.0.0.1:1";
const FIRST_VISIT_WAIT_MS = 25_000;
const PROXY_TIMEOUT_MS = 115_000; // Hostinger coupe toute requête à 120 s.
const HOUR_MS = 3_600_000;
const HOP_BY_HOP = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "te", "trailer", "expect"]);
const LEGAL_VARIABLES = [
  "PLATFORM_LEGAL_NAME",
  "PLATFORM_LEGAL_FORM",
  "PLATFORM_LEGAL_ADDRESS",
  "PLATFORM_LEGAL_REGISTRATION",
  "PLATFORM_LEGAL_REPRESENTATIVE",
  "PLATFORM_LEGAL_EMAIL",
  "CONTRACT_JURISDICTION"
];

// Hostinger écrit les variables du panneau dans .env : les charger pour tous les processus.
function loadDotEnv() {
  let content;
  try {
    content = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
  } catch {
    return;
  }
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    const index = trimmed.indexOf("=");
    if (!trimmed || trimmed.startsWith("#") || index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function intFromEnv(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function firstLine(error) {
  return String(error instanceof Error ? error.message : error).split("\n")[0].slice(0, 300);
}

function canonicalSite(value) {
  try {
    const url = new URL(value ?? "");
    if (!/^https?:$/.test(url.protocol) || ["localhost", "127.0.0.1"].includes(url.hostname)) return null;
    return { origin: url.origin, host: url.host.toLowerCase() };
  } catch {
    return null;
  }
}

function glibcVersion() {
  try {
    return process.report.getReport().header.glibcVersionRuntime ?? "inconnue";
  } catch {
    return "inconnue";
  }
}

function threadCount(pid) {
  try {
    return Number(/^Threads:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))?.[1]) || null;
  } catch {
    return null;
  }
}

/** Threads de tous les processus du compte : c'est ce que compte la limite NPROC de Hostinger. */
function accountThreads() {
  if (typeof process.getuid !== "function") return null;
  const uid = String(process.getuid());
  let total = 0;
  try {
    for (const entry of fs.readdirSync("/proc")) {
      if (!/^\d+$/.test(entry)) continue;
      try {
        const status = fs.readFileSync(`/proc/${entry}/status`, "utf8");
        if (/^Uid:\s+(\d+)/m.exec(status)?.[1] === uid) total += Number(/^Threads:\s+(\d+)/m.exec(status)?.[1] ?? 1);
      } catch {
        // processus terminé entre-temps
      }
    }
  } catch {
    return null;
  }
  return total;
}

loadDotEnv();
process.env.NODE_ENV = "production";
// Hostinger compte chaque thread dans la limite NPROC du compte. Le moteur Prisma (Rust)
// en ouvrirait un par cœur visible, et esbuild (tsx) aussi.
process.env.TOKIO_WORKER_THREADS ||= "2";
process.env.GOMAXPROCS ||= "1";
process.env.API_SINGLE_INSTANCE ||= "true";
// L'IP relayée par le rendu serveur est celle que ce fichier établit (voir clientIp) : les
// en-têtes envoyés par le visiteur sont réécrits avant d'atteindre Next.
process.env.EDGE_TRUST_FORWARDED_IP ||= "true";
if (process.env.EDGE_PROXY_SECRET) process.env.API_EDGE_PROXY_SECRET = process.env.EDGE_PROXY_SECRET;
process.env.API_BASE_URL = API_NOT_READY_URL;

const PROXY_HOPS = intFromEnv("EDGE_PROXY_HOPS", 1, 0, 5);
const PAYMENT_SSE = process.env.PAYMENT_SSE === "true";
const STATUS_ENABLED = process.env.SHADOMA_STATUS !== "off";
const CANONICAL = canonicalSite(process.env.APP_PUBLIC_URL);
const CPUS = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
const GLIBC = glibcVersion();
const PLATFORM_VARS = Object.keys(process.env)
  .filter((name) => /^(LSNODE|LSAPI|LSWS|PASSENGER|PM2|HOSTINGER)/i.test(name))
  .sort();

const events = new EventEmitter();
events.setMaxListeners(0);
const state = {
  site: "en attente de la première visite",
  api: "en attente de la première visite",
  migrations: "en attente de la première visite",
  blocking: [],
  warnings: [],
  startedAt: new Date().toISOString()
};
const children = new Set();
let stopping = false;
let booted = false;
// Les visiteurs attendent l'API jusqu'à son premier démarrage, ou jusqu'au premier échec.
let firstStartPending = true;
let webHandler = Promise.resolve(null);
let webFailedAt = 0;
let apiChild = null;
let apiPort = null;
let apiRestartDelayMs = 2_500;
let purgeTimer = null;
let sharpUsable = null;
let loggedVisitors = 0;

/** Ce qui empêcherait l'API de démarrer (bloquant) et ce qui manque encore pour un service complet. */
function checkConfiguration() {
  const blocking = [];
  const warnings = [];
  const database = process.env.DATABASE_URL ?? "";
  if (!database) {
    blocking.push("DATABASE_URL : manquante");
  } else if (!database.startsWith("mysql://")) {
    blocking.push("DATABASE_URL : doit commencer par mysql://");
  } else if (/UTILISATEUR|MOT_DE_PASSE|NOM_DE_LA_BASE/.test(database)) {
    blocking.push("DATABASE_URL : remplacer UTILISATEUR, MOT_DE_PASSE et NOM_DE_LA_BASE par les valeurs de la base créée dans hPanel");
  } else {
    let parsed = null;
    try {
      parsed = new URL(database);
    } catch {
      // traité ci-dessous
    }
    if (!parsed?.hostname || !parsed.username || parsed.pathname.length < 2) {
      blocking.push("DATABASE_URL : illisible (encoder les caractères spéciaux du mot de passe : @ → %40, # → %23, / → %2F, : → %3A, ? → %3F)");
    }
  }
  if (!fs.existsSync(path.join(ROOT, API_ENTRY)) || !fs.existsSync(API_ENV_MODULE)) {
    blocking.push("API non compilée (apps/api/dist absent) : voir le journal de build");
  } else {
    try {
      require(API_ENV_MODULE); // même validation que l'API à son démarrage, sur les mêmes variables
    } catch (error) {
      const issues = Array.isArray(error?.issues) ? error.issues : null;
      if (!issues) blocking.push(`configuration de l'API illisible : ${firstLine(error)}`);
      else for (const issue of issues) blocking.push(`${issue.path.join(".") || "configuration"} : ${String(issue.message).replace(/,?\s*received\s[\s\S]*$/i, "")}`);
    }
  }
  if ((process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? "").length < 12) {
    warnings.push("SEED_PLATFORM_ADMIN_PASSWORD : 12 caractères minimum, sinon le compte admin n'est pas créé");
  }
  const missingLegal = LEGAL_VARIABLES.filter((name) => !process.env[name]?.trim());
  if (missingLegal.length) warnings.push(`${missingLegal.join(", ")} : vides, la signature des contrats est refusée`);
  const provider = process.env.DEFAULT_PSP_PROVIDER || "FEEXPAY";
  const sandbox =
    provider === "FEDAPAY"
      ? /sandbox/i.test(process.env.FEDAPAY_BASE_URL || "sandbox") || (process.env.FEDAPAY_API_KEY ?? "").startsWith("sk_sandbox")
      : (process.env.FEEXPAY_API_KEY ?? "test_").startsWith("test_");
  if (sandbox) warnings.push(`${provider} : mode test (sandbox), aucun paiement réel n'est encaissé`);
  if (!CANONICAL) warnings.push("APP_PUBLIC_URL : absente ou locale, les liens envoyés par e-mail seront faux");
  return { blocking, warnings };
}

function spawnNode(label, script, args, { env = process.env, ipc = false } = {}) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "inherit", "inherit", ...(ipc ? ["ipc"] : [])]
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  child.once("error", (error) => {
    children.delete(child);
    console.error(`[${label}] lancement impossible : ${error.message}`);
  });
  return child;
}

function run(label, script, args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawnNode(label, script, args);
    const timer = setTimeout(() => {
      console.error(`[${label}] toujours en cours après ${timeoutMs / 1000} s : arrêt forcé.`);
      child.kill("SIGKILL");
    }, timeoutMs);
    const finish = (ok) => {
      clearTimeout(timer);
      resolve(ok);
    };
    child.once("error", () => finish(false));
    child.once("exit", (code) => finish(code === 0));
  });
}

function settleFirstStart() {
  if (!firstStartPending) return;
  firstStartPending = false;
  events.emit("first-start-settled");
}

function databaseFingerprint() {
  let migrations = "";
  try {
    migrations = fs.readdirSync(MIGRATIONS_DIR).filter((name) => /^\d/.test(name)).sort().join(",");
  } catch {
    // dossier illisible : l'empreinte change, les migrations seront lancées
  }
  return crypto.createHash("sha256").update(`${process.env.DATABASE_URL}\n${migrations}`).digest("hex");
}

function readBootState() {
  try {
    return JSON.parse(fs.readFileSync(BOOT_STATE_FILE, "utf8"));
  } catch {
    return null;
  }
}

function writeBootState(value) {
  try {
    fs.mkdirSync(path.dirname(BOOT_STATE_FILE), { recursive: true });
    fs.writeFileSync(BOOT_STATE_FILE, JSON.stringify(value));
  } catch (error) {
    console.warn(`[db] état du démarrage non enregistré (${error.message}) : migrations relancées au prochain démarrage.`);
  }
}

/**
 * Migrations puis compte admin, une seule fois par déploiement et par base : chaque
 * réveil après une mise en veille n'ouvre ni moteur de migration ni esbuild.
 * Une migration en échec empêche l'API de démarrer : jamais d'API sur un schéma périmé.
 */
async function prepareDatabase() {
  const fingerprint = databaseFingerprint();
  if (readBootState()?.fingerprint === fingerprint) {
    state.migrations = "à jour (appliquées au premier démarrage de ce déploiement)";
    return true;
  }
  for (let attempt = 1; !stopping; attempt += 1) {
    state.migrations = "en cours";
    console.log("[db] migrations Prisma…");
    if (await run("db", PRISMA_CLI, ["migrate", "deploy", "--schema", SCHEMA], 180_000)) break;
    const delayMs = Math.min(60_000 * 2 ** (attempt - 1), 600_000);
    state.migrations = `échec (essai ${attempt}), nouvel essai dans ${delayMs / 60_000} min : voir les lignes [db] des journaux`;
    console.error(`[db] MIGRATION EN ÉCHEC : l'API ne démarre pas. Vérifier DATABASE_URL. Nouvel essai dans ${delayMs / 1000} s.`);
    settleFirstStart();
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  if (stopping) return false;
  state.migrations = "à jour";
  // Idempotent : un admin existant garde son mot de passe.
  if (await run("admin", TSX_CLI, ["packages/db/prisma/create-admin.ts"], 120_000)) {
    writeBootState({ fingerprint, at: new Date().toISOString() });
  } else {
    console.error("[admin] création du compte admin en échec (voir ci-dessus) : nouvel essai au prochain démarrage.");
  }
  return true;
}

/**
 * API en processus enfant. Le premier lancement demande un port libre au système
 * (PORT=0), les relances reprennent le même port. Un canal IPC transmet ce port et
 * arrête l'API si ce processus disparaît.
 */
function startApi() {
  if (stopping) return;
  const startedAt = Date.now();
  let listening = false;
  state.api = apiPort ? "redémarrage" : "démarrage";
  const child = spawnNode("api", API_ENTRY, [], {
    ipc: true,
    env: { ...process.env, PORT: String(apiPort ?? 0), API_HOST: "127.0.0.1", API_PARENT_IPC: "1" }
  });
  apiChild = child;
  let gone = false;
  child.on("message", (message) => {
    if (message?.type !== "api-listening" || !Number.isInteger(message.port)) return;
    listening = true;
    apiPort = message.port;
    process.env.API_BASE_URL = `http://127.0.0.1:${apiPort}`;
    state.api = "prête";
    console.log(`[api] prête sur 127.0.0.1:${apiPort}`);
    settleFirstStart();
    if (!purgeTimer) schedulePurge(60_000);
  });
  // « error » sans « exit » quand le système refuse de créer le processus (EAGAIN : limite NPROC atteinte).
  const onGone = (reason) => {
    if (gone) return;
    gone = true;
    if (apiChild === child) apiChild = null;
    process.env.API_BASE_URL = API_NOT_READY_URL;
    if (stopping) return;
    // Arrêtée avant d'écouter (port repris par un tiers, base injoignable…) : port libre au prochain essai.
    if (!listening) apiPort = null;
    apiRestartDelayMs = Date.now() - startedAt > 60_000 ? 5_000 : Math.min(apiRestartDelayMs * 2, 300_000);
    state.api = `arrêtée (${reason}), relance dans ${apiRestartDelayMs / 1000} s`;
    console.error(`[api] ${state.api}`);
    settleFirstStart();
    setTimeout(startApi, apiRestartDelayMs);
  };
  child.once("exit", (code, signal) => onGone(`code ${code ?? signal}`));
  child.once("error", (error) => onGone(error.code ?? error.message));
}

async function startBackend() {
  if (state.blocking.length) {
    state.api = "non démarrée : configuration incomplète (voir configuration.bloquant)";
    state.migrations = "non lancées";
    settleFirstStart();
    return;
  }
  if (await prepareDatabase()) startApi();
}

async function prepareWeb() {
  state.site = "démarrage";
  try {
    // Comme `next start` : le site lit ses fichiers (polices des billets…) depuis son dossier.
    // Fait ici, après l'ouverture de l'écoute, au cas où l'hébergeur donnerait un chemin de socket relatif.
    process.chdir(WEB_DIR);
    const next = require(require.resolve("next", { paths: [WEB_DIR] }));
    const app = next({ dev: false, dir: WEB_DIR });
    await app.prepare();
    state.site = "prêt";
    console.log("[web] site prêt");
    return app.getRequestHandler();
  } catch (error) {
    webFailedAt = Date.now();
    state.site = `échec : ${firstLine(error)}`;
    console.error("[web] démarrage impossible :", error);
    return null;
  }
}

/** Démarrage complet à la première visite : le processus de www, qui ne fait que rediriger, reste léger. */
function boot() {
  if (booted) return;
  booted = true;
  webHandler = prepareWeb();
  void startBackend();
}

async function waitForApi(timeoutMs) {
  if (state.api === "prête") return true;
  if (!firstStartPending || stopping) return false;
  try {
    await once(events, "first-start-settled", { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    // délai écoulé : la suite se fait sans l'API
  }
  return state.api === "prête";
}

/**
 * IP du visiteur. Chaque proxy de l'hébergeur ajoute à droite de X-Forwarded-For
 * l'adresse qui l'a contacté : seules les EDGE_PROXY_HOPS dernières entrées sont sûres,
 * celles qui précèdent ont pu être écrites par le visiteur lui-même.
 * 1 (défaut) = entrée ajoutée par le dernier proxy ; 0 = adresse de la connexion.
 */
function clientIp(req) {
  const chain = String(req.headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const raw = PROXY_HOPS === 0 || chain.length === 0 ? req.socket.remoteAddress : chain[Math.max(chain.length - PROXY_HOPS, 0)];
  const ip = String(raw ?? "")
    .replace(/^::ffff:/i, "")
    .replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, "$1");
  return net.isIP(ip) ? ip : null;
}

/** Next et l'API ne voient plus que l'IP établie ici : un en-tête forgé par le visiteur ne les atteint pas. */
function rewriteForwardingHeaders(req, ip) {
  for (const name of ["x-real-ip", "x-shadoma-edge-secret", "x-shadoma-client-ip"]) delete req.headers[name];
  if (ip) req.headers["x-forwarded-for"] = ip;
  else delete req.headers["x-forwarded-for"];
}

function isWwwAlias(host) {
  return host !== CANONICAL.host && (host === `www.${CANONICAL.host}` || `www.${host}` === CANONICAL.host);
}

function redirectToCanonical(req, res) {
  const target = (req.url ?? "/").startsWith("/") ? req.url : "/";
  res.writeHead(req.method === "GET" || req.method === "HEAD" ? 301 : 308, { location: `${CANONICAL.origin}${target}` });
  res.end();
}

function isStaticFile(pathname) {
  return pathname.startsWith("/_next/") || /\.[a-z0-9]{2,5}$/i.test(pathname);
}

/** Sans sharp (glibc trop ancienne), l'optimiseur d'images de Next échouerait : l'image d'origine est servie. */
function bypassImageOptimizerIfUnavailable(req, url) {
  if (sharpUsable === null) {
    try {
      require(require.resolve("sharp", { paths: [WEB_DIR] }));
      sharpUsable = true;
    } catch (error) {
      sharpUsable = false;
      console.error(`[web] sharp indisponible sur ce serveur (${firstLine(error)}) : images servies sans optimisation.`);
    }
  }
  if (sharpUsable) return;
  const source = url.searchParams.get("url") ?? "";
  if (source.startsWith("/") && !source.startsWith("//")) req.url = source;
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(body));
}

function sendUnavailable(res) {
  res.writeHead(503, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "30" });
  res.end(
    '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SHADOMA Votes</title>' +
      '<p style="font-family:system-ui,sans-serif;text-align:center;margin-top:30vh">Le site redémarre. Réessayez dans un instant.</p></html>'
  );
}

function sendStatus(res, visitor) {
  sendJson(res, 200, {
    site: state.site,
    api: state.api,
    migrations: state.migrations,
    configuration: { bloquant: state.blocking, a_completer: state.warnings },
    visiteur: { ip: visitor.ip, x_forwarded_for: visitor.forwardedFor, x_real_ip: visitor.realIp, edge_proxy_hops: PROXY_HOPS },
    serveur: {
      demarrage: state.startedAt,
      node: process.version,
      glibc: GLIBC,
      coeurs_visibles: CPUS,
      threads: { site: threadCount("self"), api: apiChild ? threadCount(apiChild.pid) : null, compte: accountThreads(), limite_offre: 120 },
      images: sharpUsable === null ? "pas encore demandées" : sharpUsable ? "optimisées" : "servies sans optimisation (sharp indisponible)",
      variables_plateforme: PLATFORM_VARS
    }
  });
}

async function proxyToApi(req, res, url, ip) {
  if (url.pathname === SSE_PATH && !PAYMENT_SSE) {
    // Le navigateur passe aussitôt à la relecture régulière du statut (use-public-vote-payment.ts).
    res.writeHead(204, { "cache-control": "no-store" });
    res.end();
    return;
  }
  if (!(await waitForApi(FIRST_VISIT_WAIT_MS)) || !apiPort) {
    const message = state.blocking.length ? "Service en cours de configuration." : "Service en cours de démarrage, réessayez dans quelques secondes.";
    sendJson(res, 503, { statusCode: 503, message }, { "retry-after": "10" });
    return;
  }
  const headers = {};
  for (const [name, value] of Object.entries(req.headers)) if (!HOP_BY_HOP.has(name)) headers[name] = value;
  if (ip && process.env.EDGE_PROXY_SECRET) {
    headers["x-shadoma-edge-secret"] = process.env.EDGE_PROXY_SECRET;
    headers["x-shadoma-client-ip"] = ip;
  }
  await new Promise((resolve) => {
    const upstream = http.request(
      { host: "127.0.0.1", port: apiPort, method: req.method, path: `${url.pathname}${url.search}`, headers, timeout: PROXY_TIMEOUT_MS },
      (apiResponse) => {
        const responseHeaders = {};
        for (const [name, value] of Object.entries(apiResponse.headers)) if (!HOP_BY_HOP.has(name)) responseHeaders[name] = value;
        res.writeHead(apiResponse.statusCode ?? 502, responseHeaders);
        apiResponse.pipe(res);
        apiResponse.once("error", () => res.destroy());
      }
    );
    upstream.once("timeout", () => upstream.destroy(new Error("délai dépassé")));
    upstream.once("error", (error) => {
      if (!res.headersSent) sendJson(res, 502, { statusCode: 502, message: "API momentanément indisponible, réessayez." });
      else res.destroy(error);
    });
    res.once("close", () => {
      if (!res.writableFinished) upstream.destroy();
      resolve();
    });
    req.pipe(upstream);
  });
}

async function handle(req, res) {
  const host = String(req.headers.host ?? "").toLowerCase();
  if (CANONICAL && isWwwAlias(host)) return redirectToCanonical(req, res);
  boot();
  // Chemin d'origine seulement (pas d'URL absolue ni « // ») : Next normalise lui-même le reste.
  const rawUrl = req.url ?? "/";
  const url = new URL(rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/", "http://site.invalid");
  const visitor ={ ip: clientIp(req), forwardedFor: req.headers["x-forwarded-for"] ?? null, realIp: req.headers["x-real-ip"] ?? null };
  if (loggedVisitors < 5) {
    loggedVisitors += 1;
    console.log(
      `[ip] x-forwarded-for=${JSON.stringify(visitor.forwardedFor)} x-real-ip=${JSON.stringify(visitor.realIp)} → visiteur ${visitor.ip ?? "inconnu"} (EDGE_PROXY_HOPS=${PROXY_HOPS})`
    );
  }
  rewriteForwardingHeaders(req, visitor.ip);
  if (STATUS_ENABLED && url.pathname === STATUS_PATH) return sendStatus(res, visitor);
  // Insensible à la casse, comme le routage de l'API : rien sous /api/v1 n'atteint la réécriture
  // de Next, figée au build vers 127.0.0.1:3001.
  const lowerPath = url.pathname.toLowerCase();
  if (lowerPath === "/api/v1" || lowerPath.startsWith("/api/v1/")) return proxyToApi(req, res, url, visitor.ip);
  if (url.pathname === "/_next/image") bypassImageOptimizerIfUnavailable(req, url);
  else if (!isStaticFile(url.pathname)) await waitForApi(FIRST_VISIT_WAIT_MS);
  let handler = await webHandler;
  if (!handler && webFailedAt && Date.now() - webFailedAt > 30_000) {
    webFailedAt = 0;
    webHandler = prepareWeb(); // échec passager (ex. limite de threads atteinte) : nouvel essai
    handler = await webHandler;
  }
  if (!handler) return sendUnavailable(res);
  return handler(req, res);
}

/** Purge de rétention quotidienne, signée comme le worker Cloudflare (HMAC sur « chemin\ncorps aux clés triées »). */
async function runPurge() {
  if (state.api !== "prête" || !apiPort) return false;
  const payload = {
    auditLogsRetentionDays: 365,
    idempotencyRetentionDays: 30,
    revokedSessionsRetentionDays: 30,
    runAtIso: new Date().toISOString(),
    tenantSlug: process.env.PURGE_TENANT_SLUG || "shadoma-platform"
  };
  const body = JSON.stringify(payload); // clés déjà triées
  const signature = crypto
    .createHmac("sha256", process.env.API_MAINTENANCE_CRON_SECRET ?? "")
    .update(`${PURGE_PATH}\n${body}`)
    .digest("hex");
  const response = await fetch(`http://127.0.0.1:${apiPort}${PURGE_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-maintenance-cron-signature": signature },
    body,
    signal: AbortSignal.timeout(110_000)
  });
  console.log(`[purge] ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.ok;
}

// Un premier échec (API pas encore prête) est réessayé une heure plus tard, pas le lendemain.
function schedulePurge(delayMs) {
  clearTimeout(purgeTimer);
  purgeTimer = setTimeout(async () => {
    const ok = await runPurge().catch((error) => {
      console.error(`[purge] échec : ${firstLine(error)}`);
      return false;
    });
    schedulePurge(ok ? 24 * HOUR_MS : HOUR_MS);
  }, delayMs);
  purgeTimer.unref();
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error("[web] requête en échec :", error);
    if (!res.headersSent) sendJson(res, 500, { statusCode: 500, message: "Erreur interne." });
    else res.destroy();
  });
});
// Connexions gardées ouvertes plus longtemps que celles du proxy de l'hébergeur.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  server.close();
  // L'API ferme ses connexions MySQL (3 s au plus), puis tout s'arrête.
  setTimeout(() => process.exit(0), children.size ? 3_000 : 0).unref();
}
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, shutdown);
process.on("exit", () => {
  for (const child of children) child.kill("SIGTERM");
});

// Ce processus relaie /api/v1 vers l'API : il ne doit JAMAIS mourir pour une
// promesse rejetée non gérée venue de Next (ex. le cache de l'optimiseur
// d'images, « LRUCache: calculateSize returned 0 »). Sans ce garde-fou, Node 20
// terminerait le process → le proxy tombe → 502 sur toute l'API. On journalise
// et on continue ; une vraie panne de l'API reste visible via /_shadoma/status.
process.on("unhandledRejection", (reason) => {
  console.error(`[web] promesse rejetée non gérée (ignorée, process maintenu) : ${reason instanceof Error ? reason.message : reason}`);
});

const configuration = checkConfiguration();
state.blocking = configuration.blocking;
state.warnings = configuration.warnings;
console.log(
  `[boot] Node ${process.version}, glibc ${GLIBC}, ${CPUS} cœurs visibles, ${threadCount("self") ?? "?"} threads, ` +
    `build du site ${fs.existsSync(path.join(WEB_DIR, ".next/BUILD_ID")) ? "présent" : "ABSENT"}` +
    (PLATFORM_VARS.length ? `, variables de la plateforme : ${PLATFORM_VARS.join(", ")}` : "") +
    (process.env.NODE_OPTIONS ? `, NODE_OPTIONS=${process.env.NODE_OPTIONS}` : "")
);
for (const warning of state.warnings) console.warn(`[config] à compléter : ${warning}`);
if (state.blocking.length) {
  console.error(
    `[config] L'API ne démarrera pas. À corriger dans hPanel → Variables d'environnement, puis redéployer :\n  - ${state.blocking.join("\n  - ")}`
  );
}
const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`[web] à l'écoute sur le port ${port} : site et API démarrent à la première visite`));
