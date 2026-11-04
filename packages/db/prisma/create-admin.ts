import { hash } from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";

/**
 * Démarrage d'une base de PRODUCTION : compte admin plateforme et réglages
 * indispensables, SANS les comptes ni le concours de démo de seed.ts (dont le
 * mot de passe est public). Idempotent : un admin existant garde son mot de passe.
 */
const prisma = new PrismaClient();
const ADMIN_EMAIL = process.env.PLATFORM_ADMIN_EMAIL ?? "admin@shadoma.africa";

async function main() {
  const password = process.env.SEED_PLATFORM_ADMIN_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("SEED_PLATFORM_ADMIN_PASSWORD doit contenir au moins 12 caractères.");
  }

  const tenant = await prisma.tenant.upsert({
    where: { slug: "shadoma-platform" },
    update: {},
    create: { slug: "shadoma-platform", displayName: "SHADOMA Votes (Plateforme)" }
  });

  const where = { tenantId_email: { tenantId: tenant.id, email: ADMIN_EMAIL } };
  if (await prisma.user.findUnique({ where })) {
    console.log(`Admin ${ADMIN_EMAIL} déjà présent : mot de passe inchangé.`);
  } else {
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: ADMIN_EMAIL,
        passwordHash: await hash(password, 12),
        role: UserRole.PLATFORM_ADMIN,
        emailVerifiedAt: new Date()
      }
    });
    console.log(`Admin ${ADMIN_EMAIL} créé.`);
  }

  for (const [key, value] of [["otp_ttl_seconds", "600"], ["otp_resend_delay_seconds", "60"]] as const) {
    await prisma.platformSetting.upsert({
      where: { key },
      update: {},
      create: { key, value, updatedByUserId: "system:create-admin" }
    });
  }
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
