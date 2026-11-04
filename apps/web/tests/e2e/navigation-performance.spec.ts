import { expect, test } from "@playwright/test";

test("naviguer dans le tableau de bord ne recharge pas le profil", async ({ page, request }) => {
  const unique = `${Date.now()}`;
  const apiBaseUrl = process.env.E2E_API_BASE_URL ?? "http://127.0.0.1:3001/api/v1";
  const email = `nav-${unique}@shadowa.test`;
  const password = "SecurePass123!";

  const registered = await request.post(`${apiBaseUrl}/auth/register`, {
    data: {
      firstName: "E2E",
      lastName: "Navigation",
      phone: "0197000000",
      organizationName: `E2E Nav ${unique}`,
      email,
      password,
      acceptPrivacyPolicy: true
    }
  });
  expect(registered.ok()).toBeTruthy();

  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.waitForLoadState("networkidle");

  let profileCalls = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/auth/me")) profileCalls += 1;
  });

  for (const [label, url] of [
    ["Portefeuille", /\/dashboard\/wallet/],
    ["Notifications", /\/dashboard\/notifications/],
    ["Événements", /\/dashboard\/events/]
  ] as const) {
    await page.locator("aside a").filter({ hasText: label }).first().click();
    await page.waitForURL(url);
    await page.waitForLoadState("networkidle");
  }

  expect(profileCalls).toBe(0);
});

test("sans Sentry configuré, son SDK n'est pas chargé par le navigateur", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (response) => {
    if (response.request().resourceType() === "script") scripts.push(await response.text().catch(() => ""));
  });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((source) => source.includes("sentry-trace"))).toEqual([]);
});
