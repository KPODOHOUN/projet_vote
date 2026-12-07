import { devices, expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * SHADOMA Cagnotte, parcours réel filmé, uniquement par l'interface :
 *  1. la créatrice s'inscrit, crée sa cagnotte d'anniversaire (objectif
 *     50 000 F), la partage (lien, WhatsApp, QR code) ;
 *  2. trois proches, sur leur téléphone, participent par Mobile Money
 *     (paiement simulé) : un avec son nom et un mot, un anonyme, un dernier
 *     qui fait atteindre l'objectif ;
 *  3. la créatrice suit tout en direct, reçoit « Objectif atteint »,
 *     télécharge le rapport, clôture la cagnotte et demande son retrait.
 */

const DATABASE_URL = process.env.JOURNEY_DATABASE_URL ?? "postgresql://votezpro:votezpro_dev@localhost:5433/votezpro_test";
const PASSWORD = "Cagnotte-Reelle-2026!";
const unique = Date.now().toString(36);
const creator = {
  firstName: "Mariam",
  lastName: "Adjovi",
  email: `mariam.${unique}@cagnotte.test`,
  phone: `0196${String(Date.now()).slice(-6)}`
};
const title = "Les 30 ans de Bintou";
const story =
  "Bintou fête ses 30 ans le mois prochain. Offrons-lui ensemble le voyage à Grand-Popo dont elle rêve depuis toujours. Chaque participation compte, même petite !";

let step = 0;
async function shot(page: Page, testInfo: TestInfo, label: string) {
  step += 1;
  await testInfo.attach(`${String(step).padStart(2, "0")}-${label}`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

async function refuseOptionalCookies(page: Page) {
  const refuse = page.getByRole("dialog", { name: "Préférences cookies" }).getByRole("button", { name: "Refuser les optionnels" });
  try {
    await refuse.waitFor({ state: "visible", timeout: 8_000 });
  } catch {
    return;
  }
  await refuse.click();
  await expect(refuse).toBeHidden();
}

/** Un proche sur son téléphone (Pixel 7, Chrome), filmé à part. */
async function phoneVisitor(browser: Browser, testInfo: TestInfo, who: string): Promise<{ context: BrowserContext; page: Page }> {
  const { viewport } = devices["Pixel 7"];
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: testInfo.project.use.baseURL ?? "http://127.0.0.1:3100",
    locale: "fr-FR",
    recordVideo: { dir: testInfo.outputPath(`video-${who}`), size: viewport }
  });
  return { context, page: await context.newPage() };
}

/** Participation complète depuis la page publique, comme sur un vrai téléphone. */
async function contribute(
  page: Page,
  testInfo: TestInfo,
  publicPath: string,
  opts: { amount?: RegExp; custom?: string; phone: string; network: "MTN" | "Moov" | "Celtiis"; name?: string; message?: string; anonymous?: boolean; label: string }
) {
  await page.goto(publicPath);
  await refuseOptionalCookies(page);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await shot(page, testInfo, `${opts.label}-page`);
  await page.getByRole("button", { name: "Participer à la cagnotte" }).locator("visible=true").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Participer à la cagnotte" })).toBeVisible();
  if (opts.custom) await sheet.getByLabel("Autre montant (F CFA)").fill(opts.custom);
  else if (opts.amount) await sheet.getByRole("button", { name: opts.amount }).click();
  await sheet.getByLabel("Votre numéro Mobile Money").fill(opts.phone);
  await sheet.getByRole("button", { name: opts.network, exact: true }).click();
  if (opts.anonymous) await sheet.getByLabel("Participer anonymement").check();
  else if (opts.name) await sheet.getByLabel("Votre nom (facultatif)").fill(opts.name);
  if (opts.message) await sheet.getByLabel("Un petit mot (facultatif)").fill(opts.message);
  await shot(page, testInfo, `${opts.label}-formulaire`);
  await sheet.getByRole("button", { name: /^Participer ·/ }).click();
  await expect(sheet.getByRole("heading", { name: "Merci !" })).toBeVisible({ timeout: 60_000 });
  await shot(page, testInfo, `${opts.label}-merci`);
  await sheet.getByRole("button", { name: "Revenir à la cagnotte" }).click();
  await expect(sheet).toBeHidden();
}

test("SHADOMA Cagnotte : créer, partager, contribuer, collecter", async ({ page, browser }, testInfo) => {
  // ── 1. La créatrice : inscription puis création ──────────────────────────
  await test.step("Inscription de la créatrice", async () => {
    await page.goto("/");
    await refuseOptionalCookies(page);
    await page.getByRole("button", { name: "Créer mon concours" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Prénom").fill(creator.firstName);
    await dialog.getByLabel("Nom", { exact: true }).fill(creator.lastName);
    await dialog.getByLabel("Email").fill(creator.email);
    await dialog.getByLabel("Téléphone").fill(creator.phone);
    await dialog.getByRole("button", { name: "Continuer" }).click();
    await expect(dialog.getByText("Étape 2 sur 2")).toBeVisible();
    const password = dialog.getByLabel("Mot de passe", { exact: true });
    await expect(password).toBeEditable();
    await password.fill(PASSWORD);
    await expect(password).toHaveValue(PASSWORD);
    await dialog.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
    await expect(dialog.getByLabel("Confirmer le mot de passe")).toHaveValue(PASSWORD);
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Créer mon compte" }).click();
    await page.waitForURL(/\/check-email/);
    await expect(page.getByLabel("Code de vérification")).toHaveValue(/^\d{6}$/);
    await page.getByRole("button", { name: /Vérifier|Confirmer/ }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  });

  let cagnotteUrl = "";
  let publicPath = "";
  await test.step("Création de la cagnotte en un écran", async () => {
    await page.getByRole("complementary").getByRole("link", { name: "Cagnottes" }).click();
    await expect(page.getByRole("heading", { name: "Créez votre première cagnotte" })).toBeVisible();
    await shot(page, testInfo, "cagnottes-vide");
    await page.getByRole("link", { name: "Créer une cagnotte" }).first().click();
    await expect(page.getByRole("heading", { name: "Nouvelle cagnotte" })).toBeVisible();
    await page.getByRole("button", { name: "Anniversaire" }).click();
    await page.getByLabel("Titre").fill(title);
    await page.getByLabel("Pourquoi cette collecte ?").fill(story);
    await page.getByLabel("Objectif en F CFA (facultatif)").fill("50000");
    const end = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Date de fin (facultative)").fill(end);
    await expect(page.getByText(/SHADOMA garde 15 % du montant total collecté/)).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Aperçu" })).toContainText(title);
    await shot(page, testInfo, "creation");
    await page.getByRole("button", { name: "Créer la cagnotte" }).click();
    await expect(page.getByRole("heading", { name: "Votre cagnotte est en ligne !" })).toBeVisible();
    cagnotteUrl = page.url().split("?")[0]!;
    const link = await page.getByLabel("Lien public").inputValue();
    publicPath = new URL(link).pathname;
    expect(publicPath).toMatch(/^\/cagnotte\/les-30-ans-de-bintou-[a-z0-9x]{6}$/);
    await shot(page, testInfo, "cagnotte-en-ligne");
  });

  await test.step("Partage : QR code prêt à imprimer ou à scanner", async () => {
    await expect(page.getByRole("link", { name: "WhatsApp" }).first()).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*cagnotte/);
    await page.getByRole("button", { name: "QR code" }).first().click();
    const qr = page.getByRole("dialog", { name: "QR code de la cagnotte" });
    const image = qr.getByRole("img", { name: /QR code vers/ });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(100);
    await expect(qr.getByRole("link", { name: "Télécharger le QR code" })).toBeVisible();
    await shot(page, testInfo, "qr-code");
    await page.keyboard.press("Escape");
    await expect(qr).toBeHidden();
  });

  // ── 2. Les proches, sur leur téléphone ───────────────────────────────────
  const koffi = await phoneVisitor(browser, testInfo, "proche-1-koffi");
  await test.step("Koffi participe : 5 000 F avec un petit mot", async () => {
    await contribute(koffi.page, testInfo, publicPath, {
      amount: /^5\s000/,
      phone: "+22997000101",
      network: "MTN",
      name: "Koffi Mensah",
      message: "Joyeux anniversaire Bintou !",
      label: "koffi"
    });
    await expect(koffi.page.getByText("Koffi Mensah").first()).toBeVisible();
    await expect(koffi.page.getByText("« Joyeux anniversaire Bintou ! »").first()).toBeVisible();
    await expect(koffi.page.getByText("10 % de l'objectif")).toBeVisible();
    await shot(koffi.page, testInfo, "koffi-liste");
  });
  await koffi.context.close();

  const anonyme = await phoneVisitor(browser, testInfo, "proche-2-anonyme");
  await test.step("Un proche participe anonymement : 20 000 F", async () => {
    await contribute(anonyme.page, testInfo, publicPath, {
      custom: "20000",
      phone: "+22997000202",
      network: "Moov",
      anonymous: true,
      message: "Avec toute mon affection",
      label: "anonyme"
    });
    await expect(anonyme.page.getByText("Anonyme").first()).toBeVisible();
    await expect(anonyme.page.getByText("50 % de l'objectif")).toBeVisible();
  });
  await anonyme.context.close();

  const awa = await phoneVisitor(browser, testInfo, "proche-3-objectif");
  await test.step("Awa complète l'objectif : 25 000 F", async () => {
    await contribute(awa.page, testInfo, publicPath, {
      custom: "25000",
      phone: "+22997000303",
      network: "MTN",
      name: "Awa",
      label: "awa"
    });
    await expect(awa.page.getByText("100 % de l'objectif")).toBeVisible();
    await shot(awa.page, testInfo, "objectif-atteint-public");
  });
  await awa.context.close();

  // ── 3. La créatrice suit, clôture et demande son retrait ─────────────────
  await test.step("Suivi en direct : 50 000 F collectés, 3 participants, net 42 500 F", async () => {
    await page.goto(cagnotteUrl);
    const summary = page.getByRole("region", { name: "Résumé" });
    await expect(summary).toContainText(/50\s000/);
    await expect(summary).toContainText("100 %");
    await expect(summary).toContainText(/42\s500/);
    await expect(page.getByRole("list").getByText("Réussie")).toHaveCount(3);
    await expect(page.getByText("Koffi Mensah")).toBeVisible();
    await shot(page, testInfo, "tableau-de-bord");
  });

  await test.step("Notification « Objectif atteint »", async () => {
    await page.goto("/dashboard/notifications");
    await expect(page.getByText(/Objectif atteint · Les 30 ans de Bintou/).first()).toBeVisible();
    await expect(page.getByText(/Nouvelle participation · 5\s000 XOF/).first()).toBeVisible();
    await shot(page, testInfo, "notifications");
  });

  await test.step("Rapport CSV des participations", async () => {
    await page.goto(cagnotteUrl);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Télécharger le rapport" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^cagnotte-les-30-ans-de-bintou-.+\.csv$/);
    const chunks: Buffer[] = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
    const csv = Buffer.concat(chunks).toString("utf8");
    expect(csv).toContain("Koffi Mensah");
    expect(csv).toContain("Anonyme");
    expect(csv).toContain('"Total";;50000;7500;');
  });

  await test.step("Clôture : plus aucune participation possible", async () => {
    await page.getByRole("button", { name: "Clôturer la cagnotte" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Clôturer cette cagnotte ?" });
    await confirm.getByRole("button", { name: "Clôturer" }).click();
    await expect(page.getByText("Clôturée").first()).toBeVisible();
    await shot(page, testInfo, "cagnotte-cloturee");
    const visitor = await phoneVisitor(browser, testInfo, "proche-4-apres-cloture");
    await visitor.page.goto(publicPath);
    await expect(visitor.page.getByText("Cette cagnotte est clôturée.").locator("visible=true")).toBeVisible();
    await expect(visitor.page.getByRole("button", { name: "Participer à la cagnotte" })).toHaveCount(0);
    await shot(visitor.page, testInfo, "public-cloturee");
    await visitor.context.close();
  });

  await test.step("Retrait des 42 500 F vers le Mobile Money de la créatrice", async () => {
    await page.goto("/dashboard/account");
    await page.getByLabel("Numéro Mobile Money").fill(creator.phone);
    await page.getByRole("button", { name: "Enregistrer le numéro" }).click();
    await expect(page.getByText(/enregistré/i).first()).toBeVisible();
    // Seule action hors interface : les 24 h du délai de sécurité sont écoulées.
    const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    try {
      const user = await prisma.user.findFirstOrThrow({ where: { email: creator.email } });
      await prisma.tenant.update({ where: { id: user.tenantId }, data: { payoutUpdatedAt: new Date(Date.now() - 25 * 3_600_000) } });
    } finally {
      await prisma.$disconnect();
    }
    await page.goto(cagnotteUrl);
    await page.getByRole("link", { name: "Demander un retrait" }).click();
    await expect(page.getByRole("heading", { name: "Portefeuille" })).toBeVisible();
    await expect(page.getByText(/42\s500\sF\s?CFA/).first()).toBeVisible();
    // L'origine de l'argent est lisible : la cagnotte a sa ligne dans le détail du portefeuille.
    const line = page.getByRole("row").filter({ hasText: title });
    await expect(line).toContainText("Cagnotte");
    await expect(line).toContainText(/50\s000/);
    await expect(line).toContainText(/4\s000/);
    await page.getByLabel("Montant (FCFA)").fill("42500");
    await page.getByRole("button", { name: "Demander le retrait" }).click();
    await expect(page.getByText("Retrait demandé.")).toBeVisible();
    await expect(page.getByText("En attente").first()).toBeVisible();
    await shot(page, testInfo, "retrait-demande");
  });
});
