import { expect, test } from "@playwright/test";

test("l'API et sa base répondent à travers le site", async ({ request }) => {
  const response = await request.get("/api/v1/health/ready");
  expect(response.status()).toBe(200);
  expect((await response.json()).checks.database).toBe("ok");
});

test("l'accueil s'affiche sans erreur JavaScript ni violation CSP", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text())) errors.push(message.text());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("h1").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("le tableau de bord exige une connexion", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/auth=login/);
});

test("les en-têtes de sécurité sont présents", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toBeTruthy();
  expect(headers["content-security-policy"]).toContain("upgrade-insecure-requests");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  // HSTS posé en production (absent en dev, cf. next.config.ts).
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["strict-transport-security"]).toContain("includeSubDomains");
});
