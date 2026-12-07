import { PaymentPurpose, PaymentStatus, type Prisma } from "@prisma/client";

/**
 * Effets d'une contribution confirmée, exécutés DANS la transaction qui passe le
 * paiement à SUCCEEDED (garde CAS : appelés une seule fois par paiement). Totaux
 * calculés à partir des seuls paiements SUCCEEDED : aucun compteur dénormalisé.
 */
export type CagnotteContributionApplied = {
  cagnotteId: string;
  title: string;
  amountCfa: number;
  totalCfa: number;
  goalCfa: number | null;
  /** Vrai une seule fois : le paiement qui fait franchir l'objectif. */
  goalJustReached: boolean;
  contributorName: string | null;
};

export async function cagnotteTotals(
  db: Prisma.TransactionClient,
  cagnotteId: string
): Promise<{ totalCfa: number; contributors: number }> {
  const agg = await db.paymentTransaction.aggregate({
    where: { cagnotteId, purpose: PaymentPurpose.CAGNOTTE, status: PaymentStatus.SUCCEEDED },
    _sum: { amountCfa: true },
    _count: { _all: true }
  });
  return { totalCfa: agg._sum.amountCfa ?? 0, contributors: agg._count._all };
}

export async function applyCagnotteContribution(
  trx: Prisma.TransactionClient,
  paymentTransactionId: string
): Promise<CagnotteContributionApplied | null> {
  const contribution = await trx.cagnotteContribution.findUnique({
    where: { paymentTransactionId },
    select: {
      amountCfa: true,
      displayName: true,
      isAnonymous: true,
      cagnotte: { select: { id: true, title: true, goalCfa: true, goalReachedAt: true } }
    }
  });
  if (!contribution) return null;
  const { cagnotte } = contribution;
  const { totalCfa } = await cagnotteTotals(trx, cagnotte.id);

  let goalJustReached = false;
  if (cagnotte.goalCfa && totalCfa >= cagnotte.goalCfa && !cagnotte.goalReachedAt) {
    // CAS sur goalReachedAt : deux paiements simultanés ne notifient qu'une fois.
    const marked = await trx.cagnotte.updateMany({
      where: { id: cagnotte.id, goalReachedAt: null },
      data: { goalReachedAt: new Date() }
    });
    goalJustReached = marked.count === 1;
  }

  return {
    cagnotteId: cagnotte.id,
    title: cagnotte.title,
    amountCfa: contribution.amountCfa,
    totalCfa,
    goalCfa: cagnotte.goalCfa,
    goalJustReached,
    contributorName: contribution.isAnonymous ? null : contribution.displayName
  };
}
