import { defineConfig, devices } from "@playwright/test";

/**
 * Parcours utilisateur réel, de bout en bout, uniquement par l'interface.
 *
 * Contrairement à la suite e2e (NODE_ENV=test, raccourcis API/base), il tourne
 * contre une application déjà lancée en mode développement : inscription avec
 * vrai code de vérification, contrat signé avec code, paiements simulés
 * (API_PAYMENT_DEMO_MODE). Démarrer l'API et le site avant (voir
 * tests/journey/README.md), puis :
 *   JOURNEY_ADMIN_PASSWORD=… npx playwright test -c playwright.journey.config.ts
 */
const baseURL = process.env.JOURNEY_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/journey",
  outputDir: "./journey-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [["line"], ["html", { outputFolder: "journey-report", open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    // Chrome installé sur la machine : le navigateur d'un vrai utilisateur.
    channel: process.env.PW_CHANNEL ?? "chrome",
    baseURL,
    locale: "fr-FR",
    video: "on",
    screenshot: "on",
    trace: "on",
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    launchOptions: { slowMo: Number(process.env.PW_SLOWMO ?? 0) }
  }
});
