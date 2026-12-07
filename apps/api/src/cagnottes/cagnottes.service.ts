import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { CagnotteCategory, CagnottePageStyle, CagnotteStatus, EventFontStyle, PaymentPurpose, PaymentStatus, UserRole, type Prisma } from "@prisma/client";
import { z } from "zod";
import type { AuthUser } from "../auth/auth.types";
import { normalizePayinPhone, payinNetworksFor } from "../common/mobile-operator";
import { paymentStatusToken } from "../common/payment-status-token";
import { slugifyTitle } from "../common/slugify";
import { NotificationsService } from "../notifications/notifications.service";
import { OfferSettingsService } from "../offers/offer-settings.service";
import { PaymentsService } from "../payments/payments.service";
import { PspRegistry } from "../payments/psp/psp.registry";
import type { CagnotteCommissionSchedule } from "../common/platform-settings";
import { PrismaService } from "../prisma/prisma.service";
import { cagnotteTotals } from "./cagnotte-payment-effects";

/** Bornes d'une contribution : au moins 100 F (minimum Mobile Money), au plus 5 000 000 F. */
export const MIN_CONTRIBUTION_CFA = 100;
export const MAX_CONTRIBUTION_CFA = 5_000_000;
/** Une demande Mobile Money non validée au-delà de ce délai est présentée comme expirée. */
export const CONTRIBUTION_EXPIRY_MINUTES = 30;

/** Statut d'une contribution, déduit du paiement porteur (seule source de vérité). */
export type ContributionStatus = "pending" | "successful" | "failed" | "expired";

const coverUrlSchema = z
  .string()
  .trim()
  .max(500)
  // Seulement nos propres fichiers envoyés (/api/v1/uploads/files/…) ou une image https.
  .refine(
    (value) => /^\/api\/v1\/uploads\/files\/[A-Za-z0-9._-]+$/.test(value) || /^https:\/\/[^\s"'<>]+$/.test(value),
    "Image de couverture invalide."
  );

// Couleur de la page : #RGB ou #RRGGBB ; NULL = couleur du motif.
const themeColorSchema = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Couleur hex invalide (#RGB ou #RRGGBB).");

/** BOM UTF-8 : Excel ouvre le CSV avec les accents corrects. */
const UTF8_BOM = String.fromCharCode(0xfeff);

function stripControlChars(value: string): string {
  let out = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === "\n" || (code > 0x1f && code !== 0x7f)) out += char;
  }
  return out;
}

const textSchema = (min: number, max: number) =>
  z
    .string()
    .trim()
    // Retire les caractères de contrôle (hors retour à la ligne) d'un texte affiché publiquement.
    .transform(stripControlChars)
    .pipe(z.string().min(min).max(max));

const createSchema = z.object({
  title: textSchema(3, 120),
  description: textSchema(10, 2_000),
  category: z.nativeEnum(CagnotteCategory).default(CagnotteCategory.OTHER),
  coverImageUrl: coverUrlSchema.nullable().optional(),
  themeColor: themeColorSchema.nullable().optional(),
  pageStyle: z.nativeEnum(CagnottePageStyle).optional(),
  fontStyle: z.nativeEnum(EventFontStyle).optional(),
  goalCfa: z.number().int().min(1_000).max(500_000_000).nullable().optional(),
  endsAt: z.string().datetime().nullable().optional()
});

const updateSchema = createSchema.partial();

const contributeSchema = z.object({
  amountCfa: z.number().int().min(MIN_CONTRIBUTION_CFA).max(MAX_CONTRIBUTION_CFA),
  displayName: textSchema(1, 60).optional(),
  message: textSchema(1, 280).optional(),
  isAnonymous: z.boolean().default(false),
  payerPhone: z.string().trim().min(8).max(20),
  operator: z.string().trim().max(20),
  // Clé de la tentative, générée par le navigateur : un double clic ou un
  // renvoi réseau retrouve la même contribution au lieu d'en créer une autre.
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)
});

const statusSchema = z.object({
  transactionId: z.string().min(1).max(64),
  statusToken: z.string().min(1).max(200)
});

const MANAGER_ROLES: ReadonlySet<UserRole> = new Set([UserRole.ORGANIZER_OWNER, UserRole.PLATFORM_ADMIN]);

/** Taux d'une cagnotte : celui du palier le plus haut atteint par l'objectif, sinon le taux de base. */
export function cagnotteCommissionBpsFor(goalCfa: number | null, schedule: CagnotteCommissionSchedule): number {
  let bps = schedule.baseBps;
  if (goalCfa === null) return bps;
  for (const tier of schedule.tiers) if (goalCfa >= tier.fromGoalCfa) bps = tier.bps;
  return bps;
}

export function generateCagnotteSlug(title: string): string {
  const base = slugifyTitle(title).slice(0, 60) || "cagnotte";
  const suffix = randomBytes(6).toString("base64url").slice(0, 6).toLowerCase().replace(/[^a-z0-9]/g, "x");
  return `${base}-${suffix}`.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}

export function contributionStatus(status: PaymentStatus, createdAt: Date, now = new Date()): ContributionStatus {
  if (status === PaymentStatus.SUCCEEDED) return "successful";
  if (status === PaymentStatus.FAILED || status === PaymentStatus.VOIDED) return "failed";
  // INITIATED / PENDING : la demande sur le téléphone n'est plus valable après le délai.
  return now.getTime() - createdAt.getTime() > CONTRIBUTION_EXPIRY_MINUTES * 60_000 ? "expired" : "pending";
}

/** Une cagnotte accepte des contributions tant qu'elle est active et pas échue. */
export function isCagnotteOpen(c: { status: CagnotteStatus; endsAt: Date | null }, now = new Date()): boolean {
  return c.status === CagnotteStatus.ACTIVE && (!c.endsAt || c.endsAt.getTime() > now.getTime());
}

/** Montants proposés en un geste, adaptés à l'objectif quand il y en a un. */
export function suggestedAmounts(goalCfa: number | null): number[] {
  if (goalCfa && goalCfa >= 2_000_000) return [5_000, 10_000, 25_000, 50_000];
  if (goalCfa && goalCfa <= 100_000) return [500, 1_000, 2_000, 5_000];
  return [1_000, 2_000, 5_000, 10_000];
}

type CagnotteRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: CagnotteCategory;
  coverImageUrl: string | null;
  themeColor: string | null;
  pageStyle: CagnottePageStyle;
  fontStyle: EventFontStyle;
  commissionBps: number;
  goalCfa: number | null;
  endsAt: Date | null;
  status: CagnotteStatus;
  createdAt: Date;
  closedAt: Date | null;
  goalReachedAt: Date | null;
};

@Injectable()
export class CagnottesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly psp: PspRegistry,
    private readonly notifications: NotificationsService,
    private readonly offerSettings: OfferSettingsService
  ) {}

  // ── Créateur ─────────────────────────────────────────────────────────────

  async create(user: AuthUser, payload: unknown) {
    const tenantId = this.requireTenant(user);
    const input = createSchema.parse(payload);
    const endsAt = this.parseFutureDate(input.endsAt);
    const commissionBps = cagnotteCommissionBpsFor(input.goalCfa ?? null, await this.rates());
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const cagnotte = await this.prisma.client.cagnotte.create({
          data: {
            tenantId,
            createdByUserId: user.userId,
            slug: generateCagnotteSlug(input.title),
            title: input.title,
            description: input.description,
            category: input.category,
            coverImageUrl: input.coverImageUrl ?? null,
            themeColor: input.themeColor ?? null,
            ...(input.pageStyle ? { pageStyle: input.pageStyle } : {}),
            ...(input.fontStyle ? { fontStyle: input.fontStyle } : {}),
            goalCfa: input.goalCfa ?? null,
            commissionBps,
            endsAt
          }
        });
        await this.audit(user, "cagnotte.created", cagnotte.id, { slug: cagnotte.slug, title: cagnotte.title });
        return this.toManagerView(cagnotte, { totalCfa: 0, contributors: 0 });
      } catch (error) {
        // Collision de slug (suffixe aléatoire) : on retente avec un autre.
        if ((error as { code?: string }).code === "P2002" && attempt < 2) continue;
        throw error;
      }
    }
    throw new ConflictException("Création impossible, réessayez.");
  }

  async list(user: AuthUser) {
    const tenantId = this.requireTenant(user);
    const rows = await this.prisma.client.cagnotte.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
    const totals = await this.totalsFor(rows.map((r) => r.id));
    return rows.map((row) => this.toManagerView(row, totals.get(row.id) ?? { totalCfa: 0, contributors: 0 }));
  }

  async get(user: AuthUser, id: string) {
    const cagnotte = await this.ownedOrThrow(user, id);
    const totals = await cagnotteTotals(this.prisma.client, cagnotte.id);
    const contributions = await this.prisma.client.cagnotteContribution.findMany({
      where: { cagnotteId: cagnotte.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        amountCfa: true,
        displayName: true,
        message: true,
        isAnonymous: true,
        createdAt: true,
        paymentTransaction: { select: { status: true, createdAt: true, commissionCfa: true } }
      }
    });
    const now = new Date();
    const commissionCfa = contributions.reduce(
      (sum, c) => sum + (c.paymentTransaction.status === PaymentStatus.SUCCEEDED ? c.paymentTransaction.commissionCfa ?? 0 : 0),
      0
    );
    return {
      ...this.toManagerView(cagnotte, totals),
      commissionCfa,
      netCfa: totals.totalCfa - commissionCfa,
      commissionBps: cagnotte.commissionBps,
      contributions: contributions.map((c) => ({
        id: c.id,
        amountCfa: c.amountCfa,
        // L'anonymat vaut aussi pour le créateur : le nom n'est jamais enregistré.
        name: c.isAnonymous ? null : c.displayName,
        isAnonymous: c.isAnonymous,
        message: c.message,
        createdAt: c.createdAt,
        status: contributionStatus(c.paymentTransaction.status, c.paymentTransaction.createdAt, now)
      }))
    };
  }

  async update(user: AuthUser, id: string, payload: unknown) {
    const cagnotte = await this.ownedOrThrow(user, id);
    this.assertManager(user);
    const input = updateSchema.parse(payload);
    if (Object.keys(input).length === 0) throw new BadRequestException("Aucune modification fournie.");
    const data: Prisma.CagnotteUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.category !== undefined) data.category = input.category;
    if (input.coverImageUrl !== undefined) data.coverImageUrl = input.coverImageUrl;
    if (input.themeColor !== undefined) data.themeColor = input.themeColor;
    if (input.pageStyle !== undefined) data.pageStyle = input.pageStyle;
    if (input.fontStyle !== undefined) data.fontStyle = input.fontStyle;
    if (input.goalCfa !== undefined) {
      data.goalCfa = input.goalCfa;
      // Le taux suit l'objectif tant qu'aucun franc n'est arrivé ; ensuite il peut
      // monter (objectif baissé) mais jamais baisser (pas de grand objectif de façade).
      const rate = cagnotteCommissionBpsFor(input.goalCfa, await this.rates());
      const { contributors } = await cagnotteTotals(this.prisma.client, cagnotte.id);
      data.commissionBps = contributors > 0 ? Math.max(cagnotte.commissionBps, rate) : rate;
    }
    if (input.endsAt !== undefined) data.endsAt = this.parseFutureDate(input.endsAt);
    const updated = await this.prisma.client.cagnotte.update({ where: { id: cagnotte.id }, data });
    await this.audit(user, "cagnotte.updated", cagnotte.id, { fields: Object.keys(input) });
    return this.toManagerView(updated, await cagnotteTotals(this.prisma.client, cagnotte.id));
  }

  /** Clôture (plus de contributions) ou réouverture ; l'argent déjà reçu reste dans le portefeuille. */
  async setStatus(user: AuthUser, id: string, status: CagnotteStatus) {
    const cagnotte = await this.ownedOrThrow(user, id);
    this.assertManager(user);
    if (cagnotte.status === status) {
      return this.toManagerView(cagnotte, await cagnotteTotals(this.prisma.client, cagnotte.id));
    }
    if (status === CagnotteStatus.ACTIVE && cagnotte.endsAt && cagnotte.endsAt.getTime() <= Date.now()) {
      throw new BadRequestException("La date de fin est passée : modifiez-la pour rouvrir la cagnotte.");
    }
    const updated = await this.prisma.client.cagnotte.update({
      where: { id: cagnotte.id },
      data: { status, closedAt: status === CagnotteStatus.CLOSED ? new Date() : null }
    });
    await this.audit(user, status === CagnotteStatus.CLOSED ? "cagnotte.closed" : "cagnotte.reopened", cagnotte.id, {});
    await this.notifications
      .create(cagnotte.tenantId, "CAGNOTTE_STATUS_CHANGED", { cagnotteId: cagnotte.id, title: cagnotte.title, status })
      .catch(() => undefined);
    return this.toManagerView(updated, await cagnotteTotals(this.prisma.client, cagnotte.id));
  }

  /** Rapport CSV des contributions confirmées (date, contributeur ou « Anonyme », montant, commission, message). */
  async reportCsv(user: AuthUser, id: string): Promise<{ filename: string; csv: string }> {
    const cagnotte = await this.ownedOrThrow(user, id);
    const rows = await this.prisma.client.cagnotteContribution.findMany({
      where: { cagnotteId: cagnotte.id, paymentTransaction: { status: PaymentStatus.SUCCEEDED } },
      orderBy: { createdAt: "asc" },
      select: {
        amountCfa: true,
        displayName: true,
        isAnonymous: true,
        message: true,
        createdAt: true,
        paymentTransaction: { select: { commissionCfa: true } }
      }
    });
    const cell = (value: string) => {
      // Neutralise les formules (=, +, -, @) à l'ouverture dans un tableur.
      const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = ["Date;Contributeur;Montant (F CFA);Commission (F CFA);Message"];
    for (const r of rows) {
      lines.push(
        [
          cell(r.createdAt.toISOString()),
          cell(r.isAnonymous || !r.displayName ? "Anonyme" : r.displayName),
          String(r.amountCfa),
          String(r.paymentTransaction.commissionCfa ?? 0),
          cell(r.message ?? "")
        ].join(";")
      );
    }
    const total = rows.reduce((s, r) => s + r.amountCfa, 0);
    const commission = rows.reduce((s, r) => s + (r.paymentTransaction.commissionCfa ?? 0), 0);
    lines.push(`${cell("Total")};;${total};${commission};`);
    return { filename: `cagnotte-${cagnotte.slug}.csv`, csv: `${UTF8_BOM}${lines.join("\n")}\n` };
  }

  // ── Public ───────────────────────────────────────────────────────────────

  async publicView(slug: string) {
    const cagnotte = await this.prisma.client.cagnotte.findUnique({
      where: { slug: slug.toLowerCase() },
      include: { tenant: { select: { displayName: true } } }
    });
    if (!cagnotte) throw new NotFoundException("Cagnotte introuvable.");
    const totals = await cagnotteTotals(this.prisma.client, cagnotte.id);
    // Réseaux réellement débitables par le prestataire en service : le formulaire
    // ne propose jamais un réseau que le paiement refuserait ensuite.
    const paymentNetworks = payinNetworksFor(await this.psp.resolveProvider({ tenantId: cagnotte.tenantId }));
    const recent = await this.prisma.client.cagnotteContribution.findMany({
      where: { cagnotteId: cagnotte.id, paymentTransaction: { status: PaymentStatus.SUCCEEDED } },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: { id: true, amountCfa: true, displayName: true, isAnonymous: true, message: true, createdAt: true }
    });
    return {
      slug: cagnotte.slug,
      title: cagnotte.title,
      description: cagnotte.description,
      category: cagnotte.category,
      coverImageUrl: cagnotte.coverImageUrl,
      themeColor: cagnotte.themeColor,
      pageStyle: cagnotte.pageStyle,
      fontStyle: cagnotte.fontStyle,
      organizerName: cagnotte.tenant.displayName,
      goalCfa: cagnotte.goalCfa,
      endsAt: cagnotte.endsAt,
      createdAt: cagnotte.createdAt,
      status: cagnotte.status,
      isOpen: isCagnotteOpen(cagnotte),
      totalCfa: totals.totalCfa,
      contributors: totals.contributors,
      suggestedAmounts: suggestedAmounts(cagnotte.goalCfa),
      minAmountCfa: MIN_CONTRIBUTION_CFA,
      maxAmountCfa: MAX_CONTRIBUTION_CFA,
      paymentNetworks,
      // Jamais de numéro de téléphone ; le nom seulement si le contributeur l'a donné sans demander l'anonymat.
      recentContributions: recent.map((c) => ({
        id: c.id,
        amountCfa: c.amountCfa,
        name: c.isAnonymous ? null : c.displayName,
        message: c.message,
        createdAt: c.createdAt
      }))
    };
  }

  /**
   * Contribution publique : crée le paiement (purpose CAGNOTTE) et sa
   * contribution dans une transaction, puis envoie la demande Mobile Money.
   * Rien n'est compté ici : seul un paiement vérifié côté serveur (webhook +
   * relecture, réconciliation) fait monter le total.
   */
  async contribute(slug: string, payload: unknown) {
    const input = contributeSchema.parse(payload);
    const cagnotte = await this.prisma.client.cagnotte.findUnique({ where: { slug: slug.toLowerCase() } });
    if (!cagnotte) throw new NotFoundException("Cagnotte introuvable.");
    if (!isCagnotteOpen(cagnotte)) throw new BadRequestException("Cette cagnotte ne reçoit plus de contributions.");
    // Numéro vérifié avant toute écriture (format) ; le réseau est vérifié pour le prestataire.
    normalizePayinPhone(input.payerPhone);

    const idempotencyKey = `cagnotte-${input.idempotencyKey}`;
    const existing = await this.prisma.client.paymentTransaction.findUnique({ where: { idempotencyKey } });
    if (existing) return this.replay(existing, cagnotte.id, input.amountCfa);

    const provider = await this.psp.resolveProvider({ tenantId: cagnotte.tenantId });
    const displayName = input.isAnonymous ? null : input.displayName ?? null;
    let transactionId: string;
    try {
      transactionId = await this.prisma.client.$transaction(async (trx) => {
        const tx = await trx.paymentTransaction.create({
          data: {
            tenantId: cagnotte.tenantId,
            cagnotteId: cagnotte.id,
            amountCfa: input.amountCfa,
            status: PaymentStatus.PENDING,
            purpose: PaymentPurpose.CAGNOTTE,
            provider,
            idempotencyKey
          }
        });
        await trx.cagnotteContribution.create({
          data: {
            cagnotteId: cagnotte.id,
            paymentTransactionId: tx.id,
            amountCfa: input.amountCfa,
            displayName,
            message: input.message ?? null,
            isAnonymous: input.isAnonymous
          }
        });
        return tx.id;
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        // Deux envois simultanés de la même tentative : l'un gagne, l'autre la retrouve.
        const raced = await this.prisma.client.paymentTransaction.findUnique({ where: { idempotencyKey } });
        if (raced) return this.replay(raced, cagnotte.id, input.amountCfa);
      }
      throw error;
    }

    const payment = await this.payments.startCagnottePayment({
      transactionId,
      tenantId: cagnotte.tenantId,
      amountCfa: input.amountCfa,
      payerPhone: input.payerPhone,
      operator: input.operator,
      description: `Cagnotte : ${cagnotte.title}`.slice(0, 120)
    });
    return {
      transactionId,
      status: contributionStatus(payment.status as PaymentStatus, new Date()),
      statusToken: payment.statusToken
    };
  }

  async contributionStatus(payload: unknown) {
    const input = statusSchema.parse(payload);
    const refreshed = await this.payments.refreshCagnottePayment(input.transactionId, input.statusToken);
    const tx = await this.prisma.client.paymentTransaction.findUnique({
      where: { id: input.transactionId },
      select: { createdAt: true, cagnotteContribution: { select: { amountCfa: true } } }
    });
    return {
      transactionId: input.transactionId,
      status: contributionStatus(refreshed.status, tx?.createdAt ?? new Date()),
      amountCfa: tx?.cagnotteContribution?.amountCfa ?? null
    };
  }

  /** Barème de la commission, affiché au créateur avant la création. */
  async rates(): Promise<CagnotteCommissionSchedule> {
    return (await this.offerSettings.getSettings()).cagnotteCommission;
  }

  // ── Interne ──────────────────────────────────────────────────────────────

  /** Rejeu d'une même tentative : la même contribution, jamais un second paiement. */
  private replay(tx: { id: string; cagnotteId: string | null; amountCfa: number; status: PaymentStatus; createdAt: Date }, cagnotteId: string, amountCfa: number) {
    if (tx.cagnotteId !== cagnotteId || tx.amountCfa !== amountCfa) {
      throw new ConflictException("Tentative déjà utilisée pour un autre paiement.");
    }
    return { transactionId: tx.id, status: contributionStatus(tx.status, tx.createdAt), statusToken: paymentStatusToken(tx.id) };
  }

  private requireTenant(user: AuthUser): string {
    if (!user.tenantId) throw new ForbiddenException("Compte sans organisation.");
    return user.tenantId;
  }

  private assertManager(user: AuthUser) {
    if (!MANAGER_ROLES.has(user.role)) throw new ForbiddenException("Réservé au propriétaire du compte.");
  }

  private async ownedOrThrow(user: AuthUser, id: string) {
    const tenantId = this.requireTenant(user);
    const cagnotte = await this.prisma.client.cagnotte.findFirst({ where: { id, tenantId } });
    // Même réponse pour « inexistante » et « d'un autre compte » : rien ne fuit.
    if (!cagnotte) throw new NotFoundException("Cagnotte introuvable.");
    return cagnotte;
  }

  private parseFutureDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const date = new Date(value);
    if (date.getTime() <= Date.now()) throw new BadRequestException("La date de fin doit être dans le futur.");
    return date;
  }

  private async totalsFor(ids: string[]) {
    const map = new Map<string, { totalCfa: number; contributors: number }>();
    if (ids.length === 0) return map;
    const grouped = await this.prisma.client.paymentTransaction.groupBy({
      by: ["cagnotteId"],
      where: { cagnotteId: { in: ids }, purpose: PaymentPurpose.CAGNOTTE, status: PaymentStatus.SUCCEEDED },
      _sum: { amountCfa: true },
      _count: { _all: true }
    });
    for (const g of grouped) {
      if (g.cagnotteId) map.set(g.cagnotteId, { totalCfa: g._sum.amountCfa ?? 0, contributors: g._count._all });
    }
    return map;
  }

  private toManagerView(c: CagnotteRow, totals: { totalCfa: number; contributors: number }) {
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      coverImageUrl: c.coverImageUrl,
      themeColor: c.themeColor,
      pageStyle: c.pageStyle,
      fontStyle: c.fontStyle,
      commissionBps: c.commissionBps,
      goalCfa: c.goalCfa,
      endsAt: c.endsAt,
      status: c.status,
      isOpen: isCagnotteOpen(c),
      createdAt: c.createdAt,
      closedAt: c.closedAt,
      goalReachedAt: c.goalReachedAt,
      totalCfa: totals.totalCfa,
      contributors: totals.contributors
    };
  }

  private async audit(user: AuthUser, action: string, targetId: string, metadata: Prisma.InputJsonObject) {
    await this.prisma.client.auditLog.create({
      data: {
        tenantId: user.tenantId,
        actorUserId: user.userId,
        actorRole: user.role,
        action,
        targetType: "Cagnotte",
        targetId,
        metadata
      }
    });
  }
}
