"use strict";
// Aiguillage de server.js : `node --test deploy/hostinger-web/routing.test.js`.
//
// Invariant de sécurité testé ici : aucune requête publique ne doit pouvoir faire
// relayer par Next un appel /api/v1. La réécriture /api/v1 de Next est figée au
// build vers 127.0.0.1:3001, un port qu'un autre client du serveur mutualisé peut
// ouvrir : il recevrait alors le cookie de session du visiteur et le secret de
// relais (x-shadoma-edge-secret), et sa réponse serait servie sur notre domaine.
const test = require("node:test");
const assert = require("node:assert/strict");
const { routeRequest } = require("./routing");

test("chemins /api/v1 → relais vers l'API, quelle que soit la casse", () => {
  for (const raw of ["/api/v1", "/api/v1/", "/api/v1/auth/me", "/API/V1/auth/me", "/Api/v1/votes?x=1"]) {
    assert.equal(routeRequest(raw).kind, "api", raw);
  }
});

test("la page de diagnostic est reconnue", () => {
  assert.equal(routeRequest("/_shadoma/status").kind, "status");
});

test("pages et fichiers du site → Next, avec l'URL telle quelle", () => {
  for (const raw of ["/", "/e/mon-concours", "/logo.svg", "/_next/static/chunks/main.js", "/apiculture", "/api"]) {
    const route = routeRequest(raw);
    assert.equal(route.kind, "web", raw);
    assert.equal(route.url.pathname + route.url.search, raw, raw);
  }
});

test("URL absolue ou « // » → ramenée à « / » (jamais un autre hôte)", () => {
  for (const raw of ["//evil.example/x", "/\\evil.example/x", "http://evil.example/api/v1/x", "evil"]) {
    const route = routeRequest(raw);
    assert.equal(route.kind, "web", raw);
    assert.equal(route.url.pathname, "/", raw);
  }
});

test("/_next/image visant /api est refusé (cookie et secret ne partent jamais vers :3001)", () => {
  const sources = [
    "/api/v1/auth/me",
    "/API/v1/auth/me",
    "/api/v1/auth/me?x=1",
    "/%61pi/v1/auth/me", // encodé
    "/%2561pi/v1/auth/me", // doublement encodé
    "/api%2Fv1/auth/me",
    "\\api\\v1\\auth\\me", // antislashs normalisés en « / » par le parseur d'URL
    "/./api/v1/auth/me",
    "/static/../api/v1/auth/me",
    "/api",
    "/%E0%A4%A", // encodage invalide : refus plutôt que deviner
  ];
  for (const source of sources) {
    const raw = `/_next/image?url=${encodeURIComponent(source)}&w=64&q=75`;
    assert.equal(routeRequest(raw).kind, "refused", source);
  }
});

test("/_next/image sans source ou avec une image légitime → Next", () => {
  for (const source of [null, "/logo.svg", "/brand/icon-192.png", "https://res.cloudinary.com/demo/image/upload/x.jpg"]) {
    const raw = source === null ? "/_next/image?w=64" : `/_next/image?url=${encodeURIComponent(source)}&w=64&q=75`;
    const route = routeRequest(raw);
    assert.equal(route.kind, "web", String(source));
    assert.equal(route.url.pathname, "/_next/image", String(source));
  }
});
