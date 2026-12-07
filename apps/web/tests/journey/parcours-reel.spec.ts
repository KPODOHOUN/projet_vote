import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

// Base de l'application lancée pour le parcours (base de test, jamais la production).
const DATABASE_URL = process.env.JOURNEY_DATABASE_URL ?? "postgresql://votezpro:votezpro_dev@localhost:5433/votezpro_test";

/**
 * Parcours réel d'une journée SHADOMA, uniquement par l'interface, comme le
 * feraient de vraies personnes :
 *  1. une organisatrice s'inscrit, confirme son e-mail, crée son concours,
 *     ajoute ses candidates, fixe le prix d'une voix, crée ses tickets et signe
 *     son contrat (mise en ligne) ;
 *  2. un visiteur sans compte vote (paiement Mobile Money simulé) et achète un
 *     ticket ;
 *  3. l'organisatrice voit les voix et la vente, scanne le ticket à l'entrée
 *     (une seule fois), puis demande un retrait ;
 *  4. l'administrateur SHADOMA valide le retrait.
 * Aucune donnée n'est posée en base ni par l'API : tout passe par les écrans.
 */

const PASSWORD = "Parcours-Reel-2026!";
const unique = Date.now().toString(36);
const organizer = {
  firstName: "Awa",
  lastName: "Kossou",
  email: `awa.${unique}@parcours.test`,
  // Numéro propre à chaque exécution : la demande de retrait se repère par ses 4 derniers chiffres.
  phone: `0197${String(Date.now()).slice(-6)}`
};
const phoneLast4 = organizer.phone.slice(-4);
const contestName = `Miss Campus Parcours ${unique}`;
const candidates = ["Amina Dossou", "Brice Agbo", "Chloé Hounsa"];

let step = 0;
/** Capture nommée et numérotée, jointe au rapport HTML. */
async function shot(page: Page, testInfo: TestInfo, label: string) {
  step += 1;
  const name = `${String(step).padStart(2, "0")}-${label}`;
  await testInfo.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

/**
 * La bannière cookies glisse depuis le bas après le chargement et recouvre les
 * boutons du bas de l'écran : comme un vrai visiteur, on attend qu'elle arrive
 * et on refuse les cookies optionnels avant d'agir.
 */
async function refuseOptionalCookies(page: Page) {
  const refuse = page.getByRole("dialog", { name: "Préférences cookies" }).getByRole("button", { name: "Refuser les optionnels" });
  try {
    await refuse.waitFor({ state: "visible", timeout: 8_000 });
  } catch {
    return; // choix déjà fait sur ce navigateur
  }
  await refuse.click();
  await expect(refuse).toBeHidden();
}

async function newVisitor(browser: Browser, testInfo: TestInfo, who: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL ?? "http://127.0.0.1:3100",
    locale: "fr-FR",
    recordVideo: { dir: testInfo.outputPath(`video-${who}`) }
  });
  const page = await context.newPage();
  return { context, page };
}

test("parcours réel : organisatrice, votant, acheteur de ticket, entrée, retrait, administrateur", async ({ page, browser }, testInfo) => {
  // ── 1. Organisatrice : inscription ──────────────────────────────────────
  await test.step("Accueil puis inscription de l'organisatrice", async () => {
    await page.goto("/");
    await refuseOptionalCookies(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Votre concours.");
    await shot(page, testInfo, "accueil");

    await page.getByRole("button", { name: "Créer mon concours" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Prénom").fill(organizer.firstName);
    await dialog.getByLabel("Nom", { exact: true }).fill(organizer.lastName);
    await dialog.getByLabel("Email").fill(organizer.email);
    await dialog.getByLabel("Téléphone").fill(organizer.phone);
    await shot(page, testInfo, "inscription-identite");
    await dialog.getByRole("button", { name: "Continuer" }).click();

    // Attendre la fin de la transition vers l'étape 2 avant de saisir.
    await expect(dialog.getByText("Étape 2 sur 2")).toBeVisible();
    const password = dialog.getByLabel("Mot de passe", { exact: true });
    const confirmPassword = dialog.getByLabel("Confirmer le mot de passe");
    await expect(password).toBeEditable();
    await password.fill(PASSWORD);
    await expect(password).toHaveValue(PASSWORD);
    await confirmPassword.fill(PASSWORD);
    await expect(confirmPassword).toHaveValue(PASSWORD);
    await expect(password).toHaveValue(PASSWORD);
    await dialog.getByRole("checkbox").check();
    await shot(page, testInfo, "inscription-securite");
    await dialog.getByRole("button", { name: "Créer mon compte" }).click();
  });

  await test.step("Confirmation de l'e-mail avec le code reçu", async () => {
    await page.waitForURL(/\/check-email/);
    const code = page.getByLabel("Code de vérification");
    // En développement, sans service d'e-mail, le code est prérempli depuis la réponse de l'API.
    await expect(code).toHaveValue(/^\d{6}$/);
    await shot(page, testInfo, "code-verification");
    await page.getByRole("button", { name: /Vérifier|Confirmer/ }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  });

  await test.step("Création du concours en une étape", async () => {
    await page.goto("/dashboard/start");
    await expect(page.getByRole("heading", { name: "Lancez votre événement en une étape" })).toBeVisible();
    await page.getByLabel("Nom de l'événement").fill(contestName);
    await page.getByLabel("Premier candidat").fill(candidates[0]!);
    await shot(page, testInfo, "creation-concours");
    await page.getByRole("button", { name: "Lancer mon événement" }).click();
    await expect(page.getByRole("heading", { name: "Votre concours est créé" })).toBeVisible();
    await shot(page, testInfo, "concours-cree");
  });

  // Identifiant et adresse publique du concours, lus dans l'interface.
  const priceHref = await page.getByRole("link", { name: "Fixer le prix du vote" }).getAttribute("href");
  const eventId = priceHref!.split("/events/")[1]!.split("/")[0]!;
  let publicPath = "";

  await test.step("Ajout de deux autres candidates", async () => {
    await page.goto(`/dashboard/events/${eventId}/candidates`);
    for (const name of candidates.slice(1)) {
      await page.getByLabel("Nom complet").fill(name);
      await page.getByRole("button", { name: "Ajouter le candidat" }).click();
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    for (const name of candidates) await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    publicPath = (await page.getByRole("link", { name: "Page publique" }).first().getAttribute("href"))!;
    await shot(page, testInfo, "candidates");
  });

  await test.step("Prix d'une voix : 200 F CFA", async () => {
    await page.getByRole("main").getByRole("link", { name: "Réglages", exact: true }).click();
    await page.getByLabel("Prix d'un vote (F CFA)").fill("200");
    const saved = page.waitForResponse((res) => res.url().endsWith(`/events/${eventId}`) && res.request().method() === "PATCH");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    expect((await saved).ok()).toBeTruthy();
    await shot(page, testInfo, "prix-voix");
  });

  await test.step("Création d'un type de ticket", async () => {
    await page.getByRole("main").getByRole("link", { name: "Billetterie", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter un type" }).click();
    await page.getByLabel("Nom", { exact: true }).fill("Entrée VIP");
    await page.getByLabel("Prix (FCFA)").fill("2000");
    await page.getByLabel("Quantité").fill("100");
    await page.getByLabel("Max par personne").fill("4");
    await page.getByRole("button", { name: "Créer" }).click();
    await expect(page.getByText("Type de billet créé")).toBeVisible();
    await expect(page.getByText("0/100 vendus", { exact: true })).toBeVisible();
    await shot(page, testInfo, "ticket-cree");
  });

  await test.step("Signature du contrat avec le code reçu : mise en ligne", async () => {
    // La page billetterie n'a pas les onglets du concours : retour au concours, onglet « Contrat ».
    await page.goto(`/dashboard/events/${eventId}`);
    await page.getByRole("main").getByRole("link", { name: "Contrat", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Contrat du concours" })).toBeVisible();
    await expect(page.getByLabel("Prénom")).toHaveValue(organizer.firstName);
    await page.getByLabel("Adresse complète").fill("Rue 12, Cotonou");
    await page.getByLabel("Type de pièce d'identité").fill("Carte d'identité");
    await page.getByLabel("Numéro de la pièce").fill("CI-PARCOURS-01");
    await page.getByRole("button", { name: "Générer le contrat" }).click();
    const reader = page.getByLabel("Texte du contrat");
    await expect(reader).toContainText("12 %");
    await reader.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.getByLabel("J'ai lu et j'accepte ce contrat.").check();
    await page.getByLabel("Saisissez votre nom complet").fill(`${organizer.firstName} ${organizer.lastName}`);
    await page.getByRole("button", { name: "Recevoir mon code de signature" }).click();
    // Sans service d'e-mail (développement), l'écran affiche le code envoyé.
    const devCode = (await page.getByText(/code :/).innerText()).match(/\d{6}/)?.[0];
    expect(devCode).toBeTruthy();
    await page.getByLabel("Code reçu par email (6 chiffres)").fill(devCode!);
    await shot(page, testInfo, "contrat-code");
    await page.getByRole("button", { name: "Signer et mettre en ligne" }).click();
    await expect(page.getByText("Contrat signé", { exact: true })).toBeVisible();
    await shot(page, testInfo, "contrat-signe");
  });

  await test.step("Numéro Mobile Money de retrait", async () => {
    await page.goto("/dashboard/account");
    await page.getByLabel("Numéro Mobile Money").fill(organizer.phone);
    await page.getByRole("button", { name: "Enregistrer le numéro" }).click();
    await expect(page.getByText(/enregistré/i).first()).toBeVisible();
    await shot(page, testInfo, "numero-retrait");
  });

  // ── 2. Visiteur sans compte : vote payé puis achat d'un ticket ────────────
  const visitor = await newVisitor(browser, testInfo, "visiteur");
  const v = visitor.page;
  let ticketUrl = "";

  await test.step("Le visiteur ouvre la page publique et vote 5 fois pour Amina", async () => {
    await v.goto(publicPath);
    await refuseOptionalCookies(v);
    await expect(v.getByText(contestName).first()).toBeVisible();
    await shot(v, testInfo, "page-publique");
    await v.getByRole("link", { name: new RegExp(candidates[0]!) }).first().click();
    await expect(v.getByLabel("Ton numéro Mobile Money")).toBeVisible();
    await v.getByLabel("Autre quantité").fill("5");
    await v.getByLabel("Ton numéro Mobile Money").fill("+22997000001");
    await v.getByLabel("Réseau").click();
    await v.getByRole("option", { name: "MTN" }).click();
    await expect(v.getByRole("button", { name: /^Payer/ })).toContainText(/1\s?000/);
    await shot(v, testInfo, "vote-formulaire");
    await v.getByRole("button", { name: /^Payer/ }).click();
    await expect(v.getByText(`Vote confirmé pour ${candidates[0]} !`)).toBeVisible({ timeout: 60_000 });
    await shot(v, testInfo, "vote-confirme");
  });

  await test.step("Les résultats comptent les 5 voix payées", async () => {
    await v.goto(`${publicPath}/results`);
    // Nom affiché en capitales par le style : comparaison sans tenir compte de la casse.
    await expect(v.getByText(new RegExp(candidates[0]!, "i")).first()).toBeVisible();
    await expect(v.getByText(/5\s*voix/).first()).toBeVisible();
    await expect(v.getByText(/5 votes payés et confirmés/)).toBeVisible();
    await shot(v, testInfo, "resultats");
  });

  await test.step("Le visiteur achète un ticket VIP", async () => {
    await v.goto(`${publicPath}/tickets`);
    await v.getByRole("button", { name: /Entrée VIP/ }).click();
    await v.getByLabel("Votre nom").fill("Koffi Mensah");
    await v.getByLabel("Numéro Mobile Money qui paie").fill("+22997000002");
    await v.getByLabel("Réseau").selectOption("mtn");
    await shot(v, testInfo, "ticket-formulaire");
    await v.getByRole("button", { name: /^Payer/ }).click();
    await expect(v.getByRole("heading", { name: "Achat confirmé !" })).toBeVisible({ timeout: 60_000 });
    await shot(v, testInfo, "ticket-achete");
    const href = await v.getByRole("link", { name: "Voir" }).first().getAttribute("href");
    const link = new URL(href!, "http://site.local");
    ticketUrl = link.pathname + link.search;
    await v.goto(ticketUrl);
    await expect(v.getByText("Payé", { exact: true })).toBeVisible();
    await expect(v.getByText("Koffi Mensah")).toBeVisible();
    await shot(v, testInfo, "ticket-recu");
  });
  await visitor.context.close();

  // ── 3. Organisatrice : suivi, contrôle à l'entrée, retrait ───────────────
  await test.step("L'organisatrice voit la vente et scanne le ticket à l'entrée", async () => {
    await page.goto(`/dashboard/events/${eventId}/tickets`);
    await expect(page.getByText(/1\/100 vendus/)).toBeVisible();
    await shot(page, testInfo, "ventes-tickets");
    await page.goto(`/dashboard/events/${eventId}/tickets/scan`);
    await expect(page.getByRole("heading", { name: "Scanner les entrées" })).toBeVisible();
    await page.getByLabel("Lien du billet").fill(ticketUrl);
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByText("Entrée validée")).toBeVisible();
    await expect(page.getByText("Koffi Mensah")).toBeVisible();
    await shot(page, testInfo, "entree-validee");
    await page.getByRole("status").filter({ hasText: "Touchez pour scanner le suivant" }).click();
    await page.getByLabel("Lien du billet").fill(ticketUrl);
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByText("Refusé", { exact: true })).toBeVisible();
    await expect(page.getByText(/déjà été utilisé/)).toBeVisible();
    await shot(page, testInfo, "deuxieme-passage-refuse");
  });

  await test.step("Les voix apparaissent dans le tableau de bord", async () => {
    await page.goto(`/dashboard/events/${eventId}`);
    await expect(page.getByText(candidates[0]!).first()).toBeVisible();
    await shot(page, testInfo, "tableau-de-bord-concours");
  });

  const withdrawalAmount = 500;
  await test.step("Demande de retrait depuis le portefeuille", async () => {
    await page.goto("/dashboard/wallet");
    await expect(page.getByRole("heading", { name: "Portefeuille" })).toBeVisible();
    // Brut 3 000 F (5 voix × 200 + 1 ticket à 2 000) ; commission 12 % + 10 % = 320 F ;
    // net 2 680 F partagé moitié disponible, moitié réserve jusqu'après la clôture.
    await expect(page.getByText("3 000 F CFA").first()).toBeVisible();
    await expect(page.getByText("320 F CFA").first()).toBeVisible();
    await expect(page.getByText("1 340 F CFA").first()).toBeVisible();
    // Numéro enregistré il y a moins de 24 h : le délai de sécurité est annoncé et le bouton bloqué.
    await expect(page.getByText(/les retraits reprennent le/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Demander le retrait" })).toBeDisabled();
    await shot(page, testInfo, "portefeuille-delai-securite");

    // Seule action hors interface : on fait passer les 24 h du délai de sécurité
    // (un test ne peut pas attendre une journée).
    const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    try {
      const user = await prisma.user.findFirstOrThrow({ where: { email: organizer.email } });
      await prisma.tenant.update({ where: { id: user.tenantId }, data: { payoutUpdatedAt: new Date(Date.now() - 25 * 3_600_000) } });
    } finally {
      await prisma.$disconnect();
    }
    await page.reload();
    await expect(page.getByText(/les retraits reprennent le/)).toHaveCount(0);
    await shot(page, testInfo, "portefeuille");
    await page.getByLabel("Montant (FCFA)").fill(String(withdrawalAmount));
    await page.getByRole("button", { name: "Demander le retrait" }).click();
    await expect(page.getByText("Retrait demandé.")).toBeVisible();
    await expect(page.getByText("En attente").first()).toBeVisible();
    await shot(page, testInfo, "retrait-demande");
  });

  // ── 4. Administrateur SHADOMA : validation du retrait ─────────────────────
  const adminPassword = process.env.JOURNEY_ADMIN_PASSWORD;
  test.skip(!adminPassword, "JOURNEY_ADMIN_PASSWORD absent : étape administrateur non jouée.");
  const admin = await newVisitor(browser, testInfo, "administrateur");
  const a = admin.page;

  await test.step("L'administrateur se connecte et valide le retrait", async () => {
    await a.goto("/?auth=login");
    // Fenêtre de connexion ouverte : la bannière cookies attend sa fermeture au
    // lieu de recouvrir le bouton « Se connecter ».
    await expect(a.getByRole("dialog", { name: /Bon retour|Connexion|Bienvenue/ })).toBeVisible();
    await a.waitForTimeout(1_500);
    await expect(a.getByRole("dialog", { name: "Préférences cookies" })).toHaveCount(0);
    await a.getByLabel("Adresse e-mail").fill("admin@shadoma.africa");
    await a.getByLabel("Mot de passe", { exact: true }).fill(adminPassword!);
    await a.getByRole("dialog").getByRole("button", { name: "Se connecter" }).click();
    await a.waitForURL(/\/(admin|dashboard)/, { timeout: 30_000 });
    await a.goto("/admin/offers/withdrawals");
    // Bloc le plus précis qui contient cette demande (repérée par la fin du numéro) et l'action attendue.
    const row = (action: string) =>
      a.locator("tr").filter({ hasText: `···· ${phoneLast4}` }).filter({ has: a.getByRole("button", { name: action }) }).last();
    await expect(row("Approuver")).toBeVisible();
    await expect(row("Approuver")).toContainText("500");
    await shot(a, testInfo, "admin-retraits");
    a.on("dialog", (d) => void d.accept());
    await row("Approuver").getByRole("button", { name: "Approuver" }).click();
    await expect(row("Marquer payé")).toContainText("Approuvé, à envoyer");
    await shot(a, testInfo, "admin-retrait-approuve");
    // L'argent est envoyé hors plateforme, puis l'administrateur le marque payé.
    await row("Marquer payé").getByRole("button", { name: "Marquer payé" }).click();
    // Confirmation explicite : l'administrateur atteste que l'argent est parti.
    const confirmDialog = a.getByRole("alertdialog", { name: "Marquer cette demande payée" });
    await expect(confirmDialog).toContainText("500");
    await shot(a, testInfo, "admin-confirmation-paiement");
    await confirmDialog.getByRole("button", { name: "L'argent est envoyé, marquer payé" }).click();
    await expect(confirmDialog).toBeHidden();
    // La ligne de cette demande (plus petit bloc contenant le numéro et le statut) est marquée payée.
    await expect(
      a.locator("tr").filter({ hasText: `···· ${phoneLast4}` }).filter({ hasText: "Marqué payé par SHADOMA" }).last()
    ).toBeVisible();
    await shot(a, testInfo, "admin-retrait-paye");
  });
  await admin.context.close();

  await test.step("L'organisatrice voit son retrait approuvé", async () => {
    await page.goto("/dashboard/wallet");
    await expect(page.getByText("Marqué payé par SHADOMA").first()).toBeVisible();
    await shot(page, testInfo, "retrait-paye-organisatrice");
    await page.goto("/dashboard/notifications");
    await expect(page.getByText(/retrait/i).first()).toBeVisible();
    await shot(page, testInfo, "notifications");
  });
});
