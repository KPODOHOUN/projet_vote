import type { LucideIcon } from "lucide-react";
import { Cake, Flower2, Gem, HandHeart, Handshake, PartyPopper, Rocket, Sparkles, Users } from "lucide-react";
import { apiFetch, authedFetch } from "./api";
import type { CagnotteFontStyle, CagnottePageStyle } from "./cagnotte-theme";

// ── Contrat de l'API (module Cagnotte) ─────────────────────────────────────

export type CagnotteCategory =
  | "BIRTHDAY"
  | "WEDDING"
  | "FUNERAL"
  | "SOLIDARITY"
  | "MUTUAL_AID"
  | "DUES"
  | "PERSONAL_PROJECT"
  | "EVENT"
  | "OTHER";

export type ContributionStatus = "pending" | "successful" | "failed" | "expired";

export type ManagedCagnotte = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: CagnotteCategory;
  coverImageUrl: string | null;
  /** NULL = couleur du motif. */
  themeColor: string | null;
  pageStyle: CagnottePageStyle;
  fontStyle: CagnotteFontStyle;
  goalCfa: number | null;
  endsAt: string | null;
  status: "ACTIVE" | "CLOSED";
  isOpen: boolean;
  /** Commission SHADOMA de cette cagnotte (bps), fixée à la création. */
  commissionBps: number;
  createdAt: string;
  closedAt: string | null;
  goalReachedAt: string | null;
  totalCfa: number;
  contributors: number;
};

export type ManagedCagnotteDetail = ManagedCagnotte & {
  commissionCfa: number;
  netCfa: number;
  contributions: Array<{
    id: string;
    amountCfa: number;
    name: string | null;
    isAnonymous: boolean;
    message: string | null;
    createdAt: string;
    status: ContributionStatus;
  }>;
};

export type PublicCagnotte = {
  slug: string;
  title: string;
  description: string;
  category: CagnotteCategory;
  coverImageUrl: string | null;
  /** NULL = couleur du motif. */
  themeColor: string | null;
  pageStyle: CagnottePageStyle;
  fontStyle: CagnotteFontStyle;
  organizerName: string;
  goalCfa: number | null;
  endsAt: string | null;
  createdAt: string;
  status: "ACTIVE" | "CLOSED";
  isOpen: boolean;
  totalCfa: number;
  contributors: number;
  suggestedAmounts: number[];
  minAmountCfa: number;
  maxAmountCfa: number;
  /** Réseaux acceptés par le prestataire en service (ex. ["mtn", "moov"]). */
  paymentNetworks?: string[];
  recentContributions: Array<{ id: string; amountCfa: number; name: string | null; message: string | null; createdAt: string }>;
};

export type CagnotteInput = {
  title: string;
  description: string;
  category: CagnotteCategory;
  coverImageUrl?: string | null;
  themeColor?: string | null;
  pageStyle?: CagnottePageStyle;
  fontStyle?: CagnotteFontStyle;
  goalCfa?: number | null;
  endsAt?: string | null;
};

export type CommissionSchedule = { baseBps: number; tiers: Array<{ fromGoalCfa: number; bps: number }> };

/** Taux qu'aura une cagnotte : palier le plus haut atteint par l'objectif, sinon le taux de base (même règle que l'API). */
export function commissionBpsFor(goalCfa: number | null, schedule: CommissionSchedule): number {
  let bps = schedule.baseBps;
  if (goalCfa === null) return bps;
  for (const tier of schedule.tiers) if (goalCfa >= tier.fromGoalCfa) bps = tier.bps;
  return bps;
}

export const cagnotteApi = {
  list: () => authedFetch<ManagedCagnotte[]>("/cagnottes"),
  /** Barème de la commission (réglé par les admins). */
  settings: () => authedFetch<CommissionSchedule>("/cagnottes/settings"),
  get: (id: string) => authedFetch<ManagedCagnotteDetail>(`/cagnottes/${encodeURIComponent(id)}`),
  create: (input: CagnotteInput) => authedFetch<ManagedCagnotte>("/cagnottes", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: Partial<CagnotteInput>) =>
    authedFetch<ManagedCagnotte>(`/cagnottes/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
  close: (id: string) => authedFetch<ManagedCagnotte>(`/cagnottes/${encodeURIComponent(id)}/close`, { method: "POST" }),
  reopen: (id: string) => authedFetch<ManagedCagnotte>(`/cagnottes/${encodeURIComponent(id)}/reopen`, { method: "POST" }),
  publicView: (slug: string) => apiFetch<PublicCagnotte>(`/public/cagnottes/${encodeURIComponent(slug)}`),
  contribute: (
    slug: string,
    input: {
      amountCfa: number;
      displayName?: string;
      message?: string;
      isAnonymous: boolean;
      payerPhone: string;
      operator: string;
      idempotencyKey: string;
    }
  ) =>
    apiFetch<{ transactionId: string; status: ContributionStatus; statusToken: string }>(
      `/public/cagnottes/${encodeURIComponent(slug)}/contribute`,
      { method: "POST", body: JSON.stringify(input) }
    ),
  status: (transactionId: string, statusToken: string) =>
    apiFetch<{ transactionId: string; status: ContributionStatus; amountCfa: number | null }>("/public/cagnottes/contribution-status", {
      method: "POST",
      body: JSON.stringify({ transactionId, statusToken })
    })
};

// ── Motifs : libellé, icône et couverture dessinée quand il n'y a pas de photo ──

export type CategoryMeta = {
  value: CagnotteCategory;
  fr: string;
  en: string;
  icon: LucideIcon;
  /** Couverture sans photo : dégradé propre au motif, dans la palette de la plateforme. */
  cover: string;
  /** Couleur d'accent du motif (pastille, icône). */
  accent: string;
};

export const CATEGORIES: ReadonlyArray<CategoryMeta> = [
  { value: "BIRTHDAY", fr: "Anniversaire", en: "Birthday", icon: Cake, cover: "linear-gradient(135deg,#f472b6 0%,#a855f7 55%,#4f46e5 100%)", accent: "#db2777" },
  { value: "WEDDING", fr: "Mariage", en: "Wedding", icon: Gem, cover: "linear-gradient(135deg,#fde68a 0%,#f59e0b 50%,#b45309 100%)", accent: "#b45309" },
  { value: "FUNERAL", fr: "Décès", en: "Bereavement", icon: Flower2, cover: "linear-gradient(135deg,#64748b 0%,#334155 55%,#0f172a 100%)", accent: "#334155" },
  { value: "SOLIDARITY", fr: "Solidarité", en: "Solidarity", icon: HandHeart, cover: "linear-gradient(135deg,#34d399 0%,#059669 55%,#065f46 100%)", accent: "#047857" },
  { value: "MUTUAL_AID", fr: "Entraide", en: "Mutual aid", icon: Handshake, cover: "linear-gradient(135deg,#38bdf8 0%,#2563eb 55%,#3730a3 100%)", accent: "#1d4ed8" },
  { value: "DUES", fr: "Cotisation", en: "Dues", icon: Users, cover: "linear-gradient(135deg,#818cf8 0%,#4f46e5 55%,#312e81 100%)", accent: "#4338ca" },
  { value: "PERSONAL_PROJECT", fr: "Projet personnel", en: "Personal project", icon: Rocket, cover: "linear-gradient(135deg,#fdba74 0%,#f97316 55%,#c2410c 100%)", accent: "#c2410c" },
  { value: "EVENT", fr: "Événement", en: "Event", icon: PartyPopper, cover: "linear-gradient(135deg,#e879f9 0%,#c026d3 55%,#701a75 100%)", accent: "#a21caf" },
  { value: "OTHER", fr: "Autre", en: "Other", icon: Sparkles, cover: "linear-gradient(135deg,#a5b4fc 0%,#6366f1 55%,#3730a3 100%)", accent: "#4f46e5" }
];

export function categoryMeta(value: CagnotteCategory): CategoryMeta {
  return CATEGORIES.find((c) => c.value === value) ?? CATEGORIES[CATEGORIES.length - 1]!;
}

// ── Petits utilitaires d'affichage ─────────────────────────────────────────

/** Part collectée de l'objectif, bornée à 100 % pour la jauge. */
export function progressPercent(totalCfa: number, goalCfa: number | null): number | null {
  if (!goalCfa || goalCfa <= 0) return null;
  return Math.min(100, Math.round((totalCfa / goalCfa) * 100));
}

/** Jours restants avant la date de fin (0 le dernier jour), null sans date. */
export function daysLeft(endsAt: string | null, now = Date.now()): number | null {
  if (!endsAt) return null;
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
}

/** Initiales d'un contributeur (« Anonyme » → cœur côté composant). */
export function initials(name: string | null): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1]![0] ?? "" : "")).toUpperCase();
}

/** « il y a 5 min », « il y a 3 h », « il y a 2 j ». */
export function timeAgo(iso: string, isEn: boolean, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return isEn ? "just now" : "à l'instant";
  if (minutes < 60) return isEn ? `${minutes} min ago` : `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return isEn ? `${hours} h ago` : `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  return isEn ? `${days} d ago` : `il y a ${days} j`;
}

/** Clé unique d'une tentative de contribution : un double clic ne paie jamais deux fois. */
export function newAttemptKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** URL d'une image envoyée sur SHADOMA (/api/v1/uploads/files/…) ou d'une image https. */
export function coverSrc(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("/api/v1/uploads/files/") || url.startsWith("https://")) return url;
  return null;
}

export function publicCagnottePath(slug: string): string {
  return `/cagnotte/${encodeURIComponent(slug)}`;
}
