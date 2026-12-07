import "reflect-metadata";
import { after, before, beforeEach, test } from "node:test";
import * as assert from "node:assert/strict";
import { CagnotteStatus, PaymentStatus, UserRole, WalletLedgerKind } from "@prisma/client";
import { cagnotteCommissionBpsFor } from "./cagnottes.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OfferSettingsService } from "../offers/offer-settings.service";
import { WalletService } from "../offers/wallet.service";
import { PaymentVerifyService } from "../payments/payment-verify.service";
import { PaymentsService } from "../payments/payments.service";
import { PspRegistry } from "../payments/psp/psp.registry";
import { FeexpayGateway } from "../payments/psp/feexpay.gateway";
import { FedapayGateway } from "../payments/psp/fedapay.gateway";
import { PlatformSecretsService } from "../platform-control/platform-secrets.service";
import type { PspCredentials, PspPayinInitInput, PspPayinInitResult, PspStatusResult } from "../payments/psp/psp.types";
import { assertTestDatabase, prisma, resetDatabase } from "../test-utils/db";
import { payinNetworksFor } from "../common/mobile-operator";
import { CagnottesService, contributionStatus } from "./cagnottes.service";

/**
 * Module Cagnotte, sur la vraie base et la vraie chaîne de vérification : seul un
 * paiement confirmé et relu côté serveur auprès du prestataire fait monter le
 * total ; ni la création de la contribution ni un rejeu ne crédite quoi que ce soit.
 */

/** Prestataire scripté : il répond ce que le test décide (statut, montant). */
class ScriptedGateway extends FeexpayGateway {
  amounts = new Map<string, number>();
  status = new Map<string, "SUCCEEDED" | "PENDING" | "FAILED">();
  providerAmount = new Map<string, number>();
  initCalls = 0;
  async initPayin(input: PspPayinInitInput, _c: PspCredentials): Promise<PspPayinInitResult> {
    this.initCalls += 1;
    const reference = `ref_${input.customId}`;
    await input.onReference?.(reference);
    this.amounts.set(reference, input.amountCfa);
    return { reference, status: "PENDING", amountCfa: input.amountCfa };
  }
  async fetchPayinStatus(reference: string, _c: PspCredentials): Promise<PspStatusResult> {
    const amount = this.providerAmount.get(reference) ?? this.amounts.get(reference) ?? 0;
    return { status: this.status.get(reference) ?? "PENDING", amountCfa: amount, providerAmount: String(amount), currency: "XOF" };
  }
}

const prismaService = new PrismaService();
const notifications = new NotificationsService(prismaService);
const offerSettings = new OfferSettingsService(prismaService);
const wallet = new WalletService(prismaService);
const gateway = new ScriptedGateway();
const psp = new PspRegistry(prismaService, new PlatformSecretsService(prismaService), gateway, new FedapayGateway());
const verify = new PaymentVerifyService(prismaService, notifications, psp, wallet, offerSettings);
const payments = new PaymentsService(prismaService, verify, psp, offerSettings);
const cagnottes = new CagnottesService(prismaService, payments, psp, notifications, offerSettings);

before(() => assertTestDatabase());
beforeEach(async () => {
  await resetDatabase();
  gateway.amounts.clear();
  gateway.status.clear();
  gateway.providerAmount.clear();
  gateway.initCalls = 0;
});
after(() => prisma.$disconnect());

let seq = 0;
const key = () => `attempt${Date.now()}x${(seq += 1).toString().padStart(6, "0")}`;

async function owner(label = "org") {
  const tenant = await prisma.tenant.create({ data: { slug: `${label}-${Date.now()}-${seq++}`, displayName: `Famille ${label}` } });
  // Un vrai compte propriétaire : c'est lui qui reçoit les notifications.
  const user = await prisma.user.create({
    data: { tenantId: tenant.id, email: `${label}-${tenant.id}@cagnotte.test`, role: UserRole.ORGANIZER_OWNER, passwordHash: "x", emailVerifiedAt: new Date() }
  });
  return { userId: user.id, tenantId: tenant.id, role: UserRole.ORGANIZER_OWNER, email: user.email };
}

/** Les notifications partent après la validation du paiement, sans le bloquer : on attend qu'elles arrivent. */
async function eventually(check: () => Promise<boolean>, timeoutMs = 2_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return check();
}

async function newCagnotte(user: Awaited<ReturnType<typeof owner>>, extra: Record<string, unknown> = {}) {
  return cagnottes.create(user, {
    title: "Anniversaire de Mariam",
    description: "Offrons ensemble un beau cadeau à Mariam pour ses 30 ans.",
    category: "BIRTHDAY",
    ...extra
  });
}

async function contribute(slug: string, amountCfa: number, extra: Record<string, unknown> = {}) {
  return cagnottes.contribute(slug, { amountCfa, payerPhone: "22997000001", operator: "mtn", idempotencyKey: key(), ...extra });
}

/** Le prestataire confirme, puis la vérification serveur (webhook ou réconciliation) l'applique. */
async function providerConfirms(transactionId: string, status: "SUCCEEDED" | "FAILED" = "SUCCEEDED") {
  const tx = await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: transactionId } });
  gateway.status.set(tx.providerRef!, status);
  return verify.verifyAndApplyByReference(tx.providerRef!);
}

// ── Création ──────────────────────────────────────────────────────────────

test("création : cagnotte active, adresse publique non devinable, totaux à zéro", async () => {
  const user = await owner();
  const c = await newCagnotte(user, { goalCfa: 100_000 });
  assert.equal(c.status, CagnotteStatus.ACTIVE);
  assert.equal(c.isOpen, true);
  assert.match(c.slug, /^anniversaire-de-mariam-[a-z0-9x]{6}$/);
  assert.equal(c.totalCfa, 0);
  assert.equal(c.contributors, 0);
  const audit = await prisma.auditLog.findFirst({ where: { action: "cagnotte.created", targetId: c.id } });
  assert.ok(audit, "création tracée dans le journal d'audit");
});

test("création : titre trop court, image non autorisée et date passée sont refusés", async () => {
  const user = await owner();
  await assert.rejects(newCagnotte(user, { title: "A" }));
  await assert.rejects(newCagnotte(user, { coverImageUrl: "javascript:alert(1)" }));
  await assert.rejects(newCagnotte(user, { coverImageUrl: "http://exemple.com/x.png" }));
  await assert.rejects(newCagnotte(user, { endsAt: new Date(Date.now() - 60_000).toISOString() }), /futur/);
  assert.equal(await prisma.cagnotte.count(), 0);
  // Fichier envoyé sur SHADOMA : accepté.
  const ok = await newCagnotte(user, { coverImageUrl: "/api/v1/uploads/files/abc123.webp" });
  assert.equal(ok.coverImageUrl, "/api/v1/uploads/files/abc123.webp");
});

// ── Contributions et argent ───────────────────────────────────────────────

test("contribution : rien n'est compté avant la confirmation du prestataire, puis total, commission 15 % (sans objectif) et portefeuille", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 10_000, { displayName: "Koffi", message: "Joyeux anniversaire !" });
  assert.equal(started.status, "pending");
  assert.equal(gateway.initCalls, 1, "une seule demande Mobile Money envoyée");

  // Avant confirmation : aucun franc compté, rien dans le portefeuille.
  let view = await cagnottes.publicView(c.slug);
  assert.equal(view.totalCfa, 0);
  assert.equal(view.recentContributions.length, 0);
  assert.equal((await wallet.getWallet(user.tenantId)).withdrawableCfa, 0);

  const result = await providerConfirms(started.transactionId);
  assert.equal(result.outcome, "applied");

  view = await cagnottes.publicView(c.slug);
  assert.equal(view.totalCfa, 10_000);
  assert.equal(view.contributors, 1);
  assert.equal(view.recentContributions[0]?.name, "Koffi");
  assert.equal(view.recentContributions[0]?.message, "Joyeux anniversaire !");

  const tx = await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: started.transactionId } });
  assert.equal(tx.commissionCfa, 1_500, "sans objectif : commission de 15 %");
  assert.equal(tx.eventId, null);
  const w = await wallet.getWallet(user.tenantId);
  assert.equal(w.withdrawableCfa, 8_500, "net entièrement disponible (retrait validé par SHADOMA)");
  assert.equal(w.heldCfa, 0);
  assert.ok(w.recentEntries.some((e) => e.kind === WalletLedgerKind.CAGNOTTE_CREDIT && e.amountCfa === 8_500));

  assert.ok(
    await eventually(async () => (await prisma.notification.count({ where: { userId: user.userId, type: "CAGNOTTE_CONTRIBUTION" } })) === 1),
    "le créateur est notifié de la nouvelle contribution"
  );
});

test("double traitement : webhook rejoué et vérification répétée ne créditent qu'une fois", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 5_000);
  await providerConfirms(started.transactionId);
  const again = await providerConfirms(started.transactionId);
  assert.equal(again.outcome, "ignored_terminal");
  await cagnottes.contributionStatus({ transactionId: started.transactionId, statusToken: started.statusToken });
  assert.equal((await cagnottes.publicView(c.slug)).totalCfa, 5_000);
  assert.equal((await wallet.getWallet(user.tenantId)).withdrawableCfa, 4_250);
});

test("double clic : la même tentative renvoie la même contribution, sans second paiement", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const attempt = key();
  const body = { amountCfa: 2_000, payerPhone: "22997000001", operator: "mtn", idempotencyKey: attempt };
  const [a, b] = await Promise.all([cagnottes.contribute(c.slug, body), cagnottes.contribute(c.slug, body)]);
  assert.equal(a.transactionId, b.transactionId);
  assert.equal(await prisma.cagnotteContribution.count(), 1);
  assert.equal(await prisma.paymentTransaction.count(), 1);
  // Même clé, autre montant : refusé (une clé ne paie jamais deux choses).
  await assert.rejects(cagnottes.contribute(c.slug, { ...body, amountCfa: 9_000 }), /déjà utilisée/);
});

test("montant différent chez le prestataire : paiement rejeté, rien n'est crédité", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 10_000);
  const tx = await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: started.transactionId } });
  gateway.providerAmount.set(tx.providerRef!, 100);
  const result = await providerConfirms(started.transactionId);
  assert.equal(result.outcome, "rejected");
  assert.equal(result.reason, "amount_mismatch");
  assert.equal((await cagnottes.publicView(c.slug)).totalCfa, 0);
  assert.equal((await wallet.getWallet(user.tenantId)).withdrawableCfa, 0);
});

test("paiement refusé par le prestataire : contribution « échouée », jamais comptée", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 3_000);
  await providerConfirms(started.transactionId, "FAILED");
  const status = await cagnottes.contributionStatus({ transactionId: started.transactionId, statusToken: started.statusToken });
  assert.equal(status.status, "failed");
  const managed = await cagnottes.get(user, c.id);
  assert.equal(managed.totalCfa, 0);
  assert.equal(managed.contributions[0]?.status, "failed");
});

test("statut : jeton obligatoire, une demande non validée expire après 30 minutes", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 1_000);
  await assert.rejects(cagnottes.contributionStatus({ transactionId: started.transactionId, statusToken: "faux" }), /introuvable/);
  const created = new Date(Date.now() - 31 * 60_000);
  assert.equal(contributionStatus(PaymentStatus.PENDING, created), "expired");
  assert.equal(contributionStatus(PaymentStatus.PENDING, new Date()), "pending");
  assert.equal(contributionStatus(PaymentStatus.SUCCEEDED, created), "successful");
  assert.equal(contributionStatus(PaymentStatus.VOIDED, created), "failed");
});

test("objectif atteint : notifié une seule fois, au paiement qui le franchit", async () => {
  const user = await owner();
  const c = await newCagnotte(user, { goalCfa: 5_000 });
  const first = await contribute(c.slug, 3_000);
  await providerConfirms(first.transactionId);
  assert.equal(await prisma.notification.count({ where: { type: "CAGNOTTE_GOAL_REACHED" } }), 0);
  const second = await contribute(c.slug, 2_500);
  await providerConfirms(second.transactionId);
  const third = await contribute(c.slug, 1_000);
  await providerConfirms(third.transactionId);
  assert.ok(await eventually(async () => (await prisma.notification.count({ where: { type: "CAGNOTTE_GOAL_REACHED" } })) === 1));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await prisma.notification.count({ where: { type: "CAGNOTTE_GOAL_REACHED" } }), 1, "une seule fois");
  assert.ok((await prisma.cagnotte.findUniqueOrThrow({ where: { id: c.id } })).goalReachedAt);
});

test("anonymat : le nom n'est ni affiché ni enregistré, et aucun numéro de téléphone n'est exposé", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 1_500, { displayName: "Secret", isAnonymous: true, message: "Courage" });
  await providerConfirms(started.transactionId);
  const view = await cagnottes.publicView(c.slug);
  assert.equal(view.recentContributions[0]?.name, null);
  assert.equal(view.recentContributions[0]?.message, "Courage");
  assert.equal((await prisma.cagnotteContribution.findFirstOrThrow()).displayName, null);
  assert.doesNotMatch(JSON.stringify(view), /22997000001|7000001/);
  assert.doesNotMatch(JSON.stringify(await cagnottes.get(user, c.id)), /22997000001|7000001/);
});

test("clôture et date de fin : plus aucune contribution, et seule l'équipe du compte gère sa cagnotte", async () => {
  const user = await owner("a");
  const other = await owner("b");
  const c = await newCagnotte(user);

  await assert.rejects(cagnottes.get(other, c.id), /introuvable/);
  await assert.rejects(cagnottes.setStatus(other, c.id, CagnotteStatus.CLOSED), /introuvable/);
  await assert.rejects(cagnottes.setStatus({ ...user, role: UserRole.ORGANIZER_STAFF }, c.id, CagnotteStatus.CLOSED), /propriétaire/);

  const closed = await cagnottes.setStatus(user, c.id, CagnotteStatus.CLOSED);
  assert.equal(closed.isOpen, false);
  await assert.rejects(contribute(c.slug, 1_000), /ne reçoit plus/);
  assert.ok(await prisma.notification.findFirst({ where: { type: "CAGNOTTE_STATUS_CHANGED" } }));

  await cagnottes.setStatus(user, c.id, CagnotteStatus.ACTIVE);
  await prisma.cagnotte.update({ where: { id: c.id }, data: { endsAt: new Date(Date.now() - 1_000) } });
  await assert.rejects(contribute(c.slug, 1_000), /ne reçoit plus/);
  assert.equal(gateway.initCalls, 0);
});

test("montants : en dessous de 100 F ou au-dessus de 5 000 000 F, refusé avant tout envoi", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  await assert.rejects(contribute(c.slug, 50));
  await assert.rejects(contribute(c.slug, 5_000_001));
  assert.equal(gateway.initCalls, 0);
  assert.equal(await prisma.paymentTransaction.count(), 0);
});

test("rapport CSV : contributions confirmées seulement, formules de tableur neutralisées", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const ok = await contribute(c.slug, 2_000, { displayName: "=HYPERLINK(\"x\")", message: "+33 merci" });
  await providerConfirms(ok.transactionId);
  await contribute(c.slug, 7_000); // jamais confirmée
  const { csv, filename } = await cagnottes.reportCsv(user, c.id);
  assert.match(filename, /^cagnotte-.+\.csv$/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"'\+33 merci"/);
  assert.doesNotMatch(csv, /7000/);
  assert.match(csv, /"Total";;2000;300;/);
});

test("contribution confirmée après abandon : honorée (l'argent a été versé), créditée une seule fois", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 4_000);
  const tx = await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: started.transactionId } });
  // Abandon par la réconciliation (24 h sans réponse), puis le prestataire confirme.
  await prisma.paymentTransaction.update({ where: { id: tx.id }, data: { status: PaymentStatus.FAILED } });
  await prisma.auditLog.create({
    data: { tenantId: user.tenantId, actorUserId: "system", actorRole: UserRole.PLATFORM_ADMIN, action: "payment.abandoned_pending", targetType: "PaymentTransaction", targetId: tx.id }
  });
  gateway.status.set(tx.providerRef!, "SUCCEEDED");
  const result = await verify.verifyAndApplyByReference(tx.providerRef!);
  assert.equal(result.outcome, "applied");
  assert.equal((await cagnottes.publicView(c.slug)).totalCfa, 4_000);
  await verify.verifyAndApplyByReference(tx.providerRef!);
  assert.equal((await wallet.getWallet(user.tenantId)).withdrawableCfa, 3_400);
});

test("réseaux proposés : exactement ceux que le prestataire en service sait débiter", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const view = await cagnottes.publicView(c.slug);
  const provider = await psp.resolveProvider({ tenantId: user.tenantId });
  assert.deepEqual(view.paymentNetworks, payinNetworksFor(provider));
  assert.ok(view.paymentNetworks.includes("mtn"));
});

test("portefeuille : la cagnotte a sa ligne (brut, commission, crédité) à côté des concours", async () => {
  const user = await owner();
  const c = await newCagnotte(user);
  const started = await contribute(c.slug, 10_000);
  await providerConfirms(started.transactionId);
  const w = await wallet.getWallet(user.tenantId);
  const line = w.byEvent?.find((row) => row.eventId === c.id);
  assert.ok(line, "ligne de la cagnotte présente");
  assert.equal(line.source, "cagnotte");
  assert.equal(line.title, "Anniversaire de Mariam");
  assert.equal(line.grossCfa, 10_000);
  assert.equal(line.commissionCfa, 1_500);
  assert.equal(line.heldCfa, 0);
  assert.equal(line.creditedAvailableCfa, 8_500);
});

// ── Apparence ─────────────────────────────────────────────────────────────

test("apparence : couleur, style et police enregistrés, modifiables, effaçables et visibles sur la page publique", async () => {
  const user = await owner();
  const plain = await newCagnotte(user);
  assert.equal(plain.themeColor, null, "sans choix : couleur du motif");
  assert.equal(plain.pageStyle, "DOUX");
  assert.equal(plain.fontStyle, "CLASSIQUE");

  const c = await newCagnotte(user, { themeColor: "#E11D48", pageStyle: "FESTIF", fontStyle: "GALA" });
  assert.equal(c.themeColor, "#E11D48");
  assert.equal(c.pageStyle, "FESTIF");
  assert.equal(c.fontStyle, "GALA");
  const pub = await cagnottes.publicView(c.slug);
  assert.equal(pub.themeColor, "#E11D48");
  assert.equal(pub.pageStyle, "FESTIF");
  assert.equal(pub.fontStyle, "GALA");

  const updated = await cagnottes.update(user, c.id, { themeColor: null, pageStyle: "NUIT", fontStyle: "FESTIVAL" });
  assert.equal(updated.themeColor, null, "couleur effacée : retour à la couleur du motif");
  assert.equal(updated.pageStyle, "NUIT");
  assert.equal(updated.fontStyle, "FESTIVAL");

  await assert.rejects(newCagnotte(user, { themeColor: "red" }));
  await assert.rejects(newCagnotte(user, { themeColor: "#12345" }));
  await assert.rejects(newCagnotte(user, { pageStyle: "AFFICHE" }), "style de concours, pas de cagnotte");
  await assert.rejects(cagnottes.update(user, c.id, { fontStyle: "COMIC" }));
});

// ── Commission par paliers (barème réglé par les admins) ──────────────────

const SCHEDULE = { baseBps: 1_500, tiers: [{ fromGoalCfa: 2_000_000, bps: 1_300 }, { fromGoalCfa: 5_000_000, bps: 1_000 }] };

test("taux : base sans objectif ou sous le premier palier, puis le palier le plus haut atteint", () => {
  assert.equal(cagnotteCommissionBpsFor(null, SCHEDULE), 1_500);
  assert.equal(cagnotteCommissionBpsFor(1_999_999, SCHEDULE), 1_500);
  assert.equal(cagnotteCommissionBpsFor(2_000_000, SCHEDULE), 1_300);
  assert.equal(cagnotteCommissionBpsFor(4_999_999, SCHEDULE), 1_300);
  assert.equal(cagnotteCommissionBpsFor(5_000_000, SCHEDULE), 1_000);
  assert.equal(cagnotteCommissionBpsFor(50_000_000, { baseBps: 1_500, tiers: [] }), 1_500, "sans palier : taux de base partout");
});

function adminOf(user: Awaited<ReturnType<typeof owner>>) {
  return { userId: user.userId, tenantId: user.tenantId, role: UserRole.PLATFORM_ADMIN, email: user.email };
}

test("par défaut : 15 % pour toute cagnotte, même avec un très gros objectif", async () => {
  const user = await owner();
  assert.equal((await newCagnotte(user, { goalCfa: 20_000_000 })).commissionBps, 1_500);
  assert.deepEqual((await offerSettings.getSettings()).cagnotteCommission, { baseBps: 1_500, tiers: [] });
});

test("commission par paliers : fixée par l'objectif, libre avant le premier franc, ensuite jamais à la baisse", async () => {
  const user = await owner();
  await offerSettings.updateSettings(adminOf(user), { cagnotteCommission: SCHEDULE });
  const small = await newCagnotte(user, { goalCfa: 200_000 });
  const none = await newCagnotte(user);
  const big = await newCagnotte(user, { goalCfa: 6_000_000 });
  assert.equal(small.commissionBps, 1_500);
  assert.equal(none.commissionBps, 1_500);
  assert.equal(big.commissionBps, 1_000);

  // Avant toute participation : changer l'objectif change le taux, dans les deux sens.
  assert.equal((await cagnottes.update(user, big.id, { goalCfa: 3_000_000 })).commissionBps, 1_300);
  assert.equal((await cagnottes.update(user, big.id, { goalCfa: 6_000_000 })).commissionBps, 1_000);

  // Gros objectif : 10 % prélevés sur la participation.
  const first = await contribute(big.slug, 10_000);
  await providerConfirms(first.transactionId);
  assert.equal((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: first.transactionId } })).commissionCfa, 1_000);

  // Objectif baissé après le premier franc : le taux remonte pour la suite…
  assert.equal((await cagnottes.update(user, big.id, { goalCfa: 100_000 })).commissionBps, 1_500);
  const second = await contribute(big.slug, 10_000);
  await providerConfirms(second.transactionId);
  assert.equal((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: second.transactionId } })).commissionCfa, 1_500);
  // … et remonter l'objectif ensuite ne le fait plus redescendre.
  assert.equal((await cagnottes.update(user, big.id, { goalCfa: 9_000_000 })).commissionBps, 1_500);
  // La participation déjà prélevée à 10 % n'est jamais recalculée.
  assert.equal((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: first.transactionId } })).commissionCfa, 1_000);
  // Un barème modifié plus tard ne touche pas les cagnottes existantes.
  await offerSettings.updateSettings(adminOf(user), { cagnotteCommission: { baseBps: 1_200, tiers: [] } });
  assert.equal((await cagnottes.get(user, small.id)).commissionBps, 1_500);
  assert.equal((await newCagnotte(user, { goalCfa: 200_000 })).commissionBps, 1_200);
});

test("barème : chaque taux entre 10 et 15 %, paliers croissants à taux décroissant, sinon refusé", async () => {
  const admin = adminOf(await owner());
  const superAdmin = { ...admin, role: UserRole.PLATFORM_SUPER_ADMIN };
  const bad = [
    { baseBps: 1_600, tiers: [] },
    { baseBps: 1_500, tiers: [{ fromGoalCfa: 2_000_000, bps: 900 }] },
    { baseBps: 1_200, tiers: [{ fromGoalCfa: 2_000_000, bps: 1_300 }] },
    { baseBps: 1_500, tiers: [{ fromGoalCfa: 5_000_000, bps: 1_300 }, { fromGoalCfa: 2_000_000, bps: 1_000 }] },
    { baseBps: 1_500, tiers: [{ fromGoalCfa: 2_000_000, bps: 1_300 }, { fromGoalCfa: 2_000_000, bps: 1_200 }] }
  ];
  for (const schedule of bad) {
    await assert.rejects(offerSettings.updateSettings(admin, { cagnotteCommission: schedule }), Error, JSON.stringify(schedule));
  }
  // Même un super-admin ne sort pas de 10-15 %.
  await assert.rejects(offerSettings.updateSettings(superAdmin, { cagnotteCommission: { baseBps: 2_000, tiers: [] } }));
  assert.deepEqual((await offerSettings.getSettings()).cagnotteCommission, { baseBps: 1_500, tiers: [] }, "rien n'a été enregistré");
  const saved = await offerSettings.updateSettings(admin, { cagnotteCommission: SCHEDULE });
  assert.deepEqual(saved.cagnotteCommission, SCHEDULE);
  const audit = await prisma.auditLog.findFirst({ where: { action: "platform.finance_settings_updated" }, orderBy: { createdAt: "desc" } });
  assert.ok(audit, "changement de barème tracé");
});
