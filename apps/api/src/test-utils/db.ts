import { prisma } from "@votezpro/db";

/**
 * Real-database test utilities.
 *
 * Integration and service tests run against a real MySQL/MariaDB database
 * (DATABASE_URL must point at a disposable test database, e.g. `votezpro_test`).
 * No mock Prisma client is used anywhere — every assertion exercises the real
 * query path, constraints, cascades and tenant scoping.
 */
export { prisma };

const TABLES = [
  "StoredImage",
  "EventContract",
  "CommissionRate",
  "LegacyArchive",
  "Vote",
  "Candidate",
  "Event",
  "PaymentTransaction",
  "IdempotencyKey",
  "AuditLog",
  "AuthSession",
  "LoginAttempt",
  "PlatformSetting",
  "PlatformSecret",
  "VaultEntry",
  "VaultUnlockChallenge",
  "PayoutJobLock",
  "Notification",
  "AuthEmailToken",
  "AuthOtpChallenge",
  "OAuthAccount",
  "Invitation",
  "Ticket",
  "TicketType",
  "ProductEvent",
  "DisplayPartner",
  "AdminApiKey",
  "WalletLedgerEntry",
  "WithdrawalRequest",
  "OrganizerWallet",
  "User",
  "Tenant"
] as const;

/**
 * Wipe all application tables between tests. Foreign key checks are off on the
 * transaction's connection, so runs stay order-independent.
 */
export async function resetDatabase(): Promise<void> {
  await prisma.$transaction(async (trx) => {
    await trx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
    for (const table of TABLES) await trx.$executeRawUnsafe(`DELETE FROM \`${table}\``);
    await trx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  }, { timeout: 30_000 });
}

/**
 * Guard against ever running destructive resets on a non-test database.
 * Called once before the suite. Throws if DATABASE_URL doesn't target a
 * database whose name ends with `_test`.
 */
export function assertTestDatabase(): void {
  const url = process.env.DATABASE_URL ?? "";
  const dbName = url.split("/").pop()?.split("?")[0] ?? "";
  if (!dbName.endsWith("_test")) {
    throw new Error(
      `Refus d'exécuter les tests destructifs : DATABASE_URL doit cibler une base *_test (reçu: "${dbName}").`
    );
  }
}
