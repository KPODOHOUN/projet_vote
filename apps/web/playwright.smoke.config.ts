import { defineConfig, devices } from "@playwright/test";

/** Contrôle en lecture seule d'un site déjà lancé : PW_BASE_URL=https://… npm run test:smoke */
const baseURL = process.env.PW_BASE_URL;
if (!baseURL) throw new Error("Définir PW_BASE_URL (ex. https://votre-domaine.com).");

export default defineConfig({
  testDir: "./tests/smoke",
  retries: 1,
  reporter: "line",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  use: { baseURL, ignoreHTTPSErrors: process.env.PW_IGNORE_HTTPS_ERRORS === "1", trace: "retain-on-failure" }
});
