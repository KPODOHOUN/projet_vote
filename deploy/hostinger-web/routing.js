"use strict";
// Aiguillage des requêtes de server.js, sans effet de bord (testé par routing.test.js).
//
// Règle de sécurité : Next ne doit jamais traiter une requête qui aboutirait à sa
// réécriture /api/v1. Celle-ci est figée au build vers 127.0.0.1:3001, port qu'un
// autre client du serveur mutualisé peut ouvrir : il recevrait le cookie de session
// du visiteur et le secret de relais ajouté par le middleware, et sa réponse serait
// servie sur notre domaine. D'où :
// - /api/v1 est décidé ici, sur l'URL d'origine, et relayé par server.js lui-même ;
// - l'URL n'est plus jamais modifiée après cette décision ;
// - /_next/image pointant vers /api est refusé, car l'optimiseur de Next va chercher
//   les images locales en repassant par ses propres réécritures.
const path = require("node:path");

const LOCAL_ORIGIN = "http://site.invalid";
const STATUS_PATH = "/_shadoma/status";
const IMAGE_PATH = "/_next/image";

/** Chemin d'origine seulement : une URL absolue, « // » ou « /\ » ne choisit jamais l'hôte. */
function originPathUrl(rawUrl) {
  const raw = typeof rawUrl === "string" && rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/";
  try {
    const url = new URL(raw, LOCAL_ORIGIN);
    if (url.origin === LOCAL_ORIGIN) return url;
  } catch {
    // illisible : page d'accueil
  }
  return new URL("/", LOCAL_ORIGIN);
}

/** Insensible à la casse, comme le routage de l'API et la réécriture de Next. */
function isApiPath(pathname) {
  const lower = pathname.toLowerCase();
  return lower === "/api/v1" || lower.startsWith("/api/v1/");
}

/**
 * Source d'image locale qui mènerait sous /api, une fois décodée et normalisée.
 * Dans le doute (encodage invalide), on refuse : une vraie image n'en a pas besoin.
 */
function imageSourceTargetsApi(source) {
  let target;
  try {
    target = new URL(source, LOCAL_ORIGIN);
  } catch {
    return true;
  }
  // Source distante : Next la filtre par images.remotePatterns et la charge par le
  // réseau, sans passer par ses réécritures.
  if (target.origin !== LOCAL_ORIGIN) return false;
  let pathname = target.pathname;
  for (let round = 0; round < 5; round += 1) {
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return true;
    }
    if (decoded === pathname) break;
    pathname = decoded;
  }
  const normalized = path.posix.normalize(`/${pathname.replace(/\\/g, "/")}`);
  return /^\/api(\/|$)/i.test(normalized);
}

/**
 * @returns {{ kind: "status" | "api" | "refused" | "web", url: URL }}
 *   status : page de diagnostic ; api : relais vers l'API ; refused : à rejeter ;
 *   web : à confier à Next, avec la requête inchangée.
 */
function routeRequest(rawUrl) {
  const url = originPathUrl(rawUrl);
  if (url.pathname === STATUS_PATH) return { kind: "status", url };
  if (isApiPath(url.pathname)) return { kind: "api", url };
  if (url.pathname === IMAGE_PATH) {
    const source = url.searchParams.get("url");
    if (source !== null && imageSourceTargetsApi(source)) return { kind: "refused", url };
  }
  return { kind: "web", url };
}

module.exports = { routeRequest, isApiPath, imageSourceTargetsApi, STATUS_PATH };
