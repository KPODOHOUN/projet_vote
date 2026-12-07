-- Module SHADOMA Cagnotte (additif).
-- * Cagnotte et CagnotteContribution : nouvelles tables.
-- * PaymentTransaction : eventId devient facultatif (une contribution n'a pas de
--   concours) et cagnotteId apparaît. Aucune ligne existante n'est modifiée :
--   toutes ont un eventId, que la contrainte ci-dessous continue d'exiger quand
--   il n'y a pas de cagnotte.
-- * Nouvelles valeurs d'enums (purpose CAGNOTTE, écriture CAGNOTTE_CREDIT,
--   notifications de cagnotte). Retour arrière : migration inverse (DROP des
--   tables, eventId NOT NULL une fois les lignes CAGNOTTE retirées).

-- CreateEnum
CREATE TYPE "CagnotteCategory" AS ENUM ('BIRTHDAY', 'WEDDING', 'FUNERAL', 'SOLIDARITY', 'MUTUAL_AID', 'DUES', 'PERSONAL_PROJECT', 'EVENT', 'OTHER');

-- CreateEnum
CREATE TYPE "CagnotteStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CAGNOTTE_CONTRIBUTION';
ALTER TYPE "NotificationType" ADD VALUE 'CAGNOTTE_GOAL_REACHED';
ALTER TYPE "NotificationType" ADD VALUE 'CAGNOTTE_STATUS_CHANGED';

-- AlterEnum
ALTER TYPE "PaymentPurpose" ADD VALUE 'CAGNOTTE';

-- AlterEnum
ALTER TYPE "WalletLedgerKind" ADD VALUE 'CAGNOTTE_CREDIT';

-- AlterTable
ALTER TABLE "PaymentTransaction" ADD COLUMN     "cagnotteId" TEXT,
ALTER COLUMN "eventId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Cagnotte" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "CagnotteCategory" NOT NULL DEFAULT 'OTHER',
    "coverImageUrl" TEXT,
    "goalCfa" INTEGER,
    "endsAt" TIMESTAMP(3),
    "status" "CagnotteStatus" NOT NULL DEFAULT 'ACTIVE',
    "closedAt" TIMESTAMP(3),
    "goalReachedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cagnotte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CagnotteContribution" (
    "id" TEXT NOT NULL,
    "cagnotteId" TEXT NOT NULL,
    "paymentTransactionId" TEXT NOT NULL,
    "amountCfa" INTEGER NOT NULL,
    "displayName" TEXT,
    "message" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CagnotteContribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cagnotte_slug_key" ON "Cagnotte"("slug");

-- CreateIndex
CREATE INDEX "Cagnotte_tenantId_createdAt_idx" ON "Cagnotte"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CagnotteContribution_paymentTransactionId_key" ON "CagnotteContribution"("paymentTransactionId");

-- CreateIndex
CREATE INDEX "CagnotteContribution_cagnotteId_createdAt_idx" ON "CagnotteContribution"("cagnotteId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_cagnotteId_status_idx" ON "PaymentTransaction"("cagnotteId", "status");

-- AddForeignKey
ALTER TABLE "Cagnotte" ADD CONSTRAINT "Cagnotte_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CagnotteContribution" ADD CONSTRAINT "CagnotteContribution_cagnotteId_fkey" FOREIGN KEY ("cagnotteId") REFERENCES "Cagnotte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CagnotteContribution" ADD CONSTRAINT "CagnotteContribution_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "PaymentTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Garde d'intégrité : un paiement appartient à un concours ou à une cagnotte.
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_event_or_cagnotte_check"
  CHECK ("eventId" IS NOT NULL OR "cagnotteId" IS NOT NULL);

-- Une contribution porte toujours un montant positif.
ALTER TABLE "CagnotteContribution" ADD CONSTRAINT "CagnotteContribution_amount_positive_check"
  CHECK ("amountCfa" > 0);
