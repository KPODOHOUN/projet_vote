"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Lock, PartyPopper, RotateCcw, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n-provider";
import { formatCfa } from "@/lib/format";
import { getStoredToken } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/api-base-url";
import { showToast } from "@/lib/toast";
import {
  cagnotteApi,
  categoryMeta,
  daysLeft,
  progressPercent,
  publicCagnottePath,
  type ContributionStatus,
  type ManagedCagnotteDetail
} from "@/lib/cagnottes";
import { ConfirmDialog, LoadingState, StatusChip } from "@/components/ui";
import { CagnotteCover } from "@/components/cagnotte/cagnotte-cover";
import { ProgressGauge } from "@/components/cagnotte/progress-gauge";
import { AppearanceSection } from "@/components/cagnotte/appearance-section";
import { SharePanel } from "@/components/cagnotte/share-panel";

/** Suivi en direct : la page se rafraîchit seule tant qu'elle est ouverte. */
const REFRESH_EVERY_MS = 10_000;

const STATUS_CHIP: Record<ContributionStatus, { tone: "success" | "pending" | "error" | "muted"; fr: string; en: string }> = {
  successful: { tone: "success", fr: "Réussie", en: "Successful" },
  pending: { tone: "pending", fr: "En attente", en: "Pending" },
  failed: { tone: "error", fr: "Échouée", en: "Failed" },
  expired: { tone: "muted", fr: "Expirée", en: "Expired" }
};

export default function CagnotteManagePage() {
  const { id } = useParams<{ id: string }>();
  const created = useSearchParams().get("created") === "1";
  const { locale } = useI18n();
  const isEn = locale === "en";
  const [data, setData] = useState<ManagedCagnotteDetail | null>(null);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState(false);
  const cfa = (v: number) => formatCfa(v, locale);
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString(isEn ? "en-GB" : "fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  const load = useCallback(() => {
    cagnotteApi
      .get(id)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Erreur de chargement."));
  }, [id]);

  useEffect(() => {
    setOrigin(window.location.origin);
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const downloadReport = async () => {
    const token = getStoredToken();
    if (!token || !data) return;
    try {
      const res = await fetch(`${getApiBaseUrl()}/cagnottes/${encodeURIComponent(data.id)}/report.csv`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include"
      });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `cagnotte-${data.slug}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast.error(isEn ? "The report could not be downloaded." : "Le rapport n'a pas pu être téléchargé.");
    }
  };

  const setStatus = async (open: boolean) => {
    if (!data) return;
    setBusy(true);
    try {
      await (open ? cagnotteApi.reopen(data.id) : cagnotteApi.close(data.id));
      showToast.success(open ? (isEn ? "Money pot reopened." : "Cagnotte rouverte.") : isEn ? "Money pot closed." : "Cagnotte clôturée.");
      load();
    } catch (e) {
      showToast.error(e instanceof Error ? e.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (error && !data) {
    return (
      <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 font-medium text-destructive">
        {error}
      </div>
    );
  }
  if (!data) return <LoadingState variant="rows" count={4} label={isEn ? "Loading the money pot…" : "Chargement de la cagnotte…"} />;

  const meta = categoryMeta(data.category);
  const percent = progressPercent(data.totalCfa, data.goalCfa);
  const remaining = daysLeft(data.endsAt);
  const publicUrl = `${origin}${publicCagnottePath(data.slug)}`;

  return (
    <div className="space-y-8">
      <header className="space-y-4 border-b border-border/50 pb-6">
        <Link href="/dashboard/cagnottes" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isEn ? "Money pots" : "Cagnottes"}
        </Link>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <CagnotteCover category={data.category} coverImageUrl={data.coverImageUrl} color={data.themeColor ?? undefined} iconSize="sm" className="aspect-[16/10] w-full rounded-2xl sm:w-44" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm font-semibold" style={{ color: meta.accent }}>
              {isEn ? meta.en : meta.fr}
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{data.title}</h1>
            <div className="flex flex-wrap items-center gap-3">
              <StatusChip tone={data.isOpen ? "active" : "muted"} label={data.isOpen ? (isEn ? "Open" : "Ouverte") : isEn ? "Closed" : "Clôturée"} />
              <a
                href={publicCagnottePath(data.slug)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
              >
                {isEn ? "Open the public page" : "Voir la page publique"}
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </header>

      {created ? (
        <section className="relative overflow-hidden rounded-3xl p-6 text-white sm:p-8" style={{ backgroundImage: meta.cover }}>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:18px_18px]" />
          <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <PartyPopper className="size-8" aria-hidden="true" />
              <h2 className="mt-3 font-display text-2xl font-extrabold">{isEn ? "Your money pot is live!" : "Votre cagnotte est en ligne !"}</h2>
              <p className="mt-1 text-white/85">{isEn ? "Share it now: every contribution shows up here." : "Partagez-la maintenant : chaque participation apparaît ici."}</p>
            </div>
            <SharePanel slug={data.slug} title={data.title} isEn={isEn} className="[&_a]:bg-white [&_button]:bg-white" />
          </div>
        </section>
      ) : null}

      <section aria-label={isEn ? "Summary" : "Résumé"} className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="rounded-3xl border border-border bg-white p-6">
          <p className="text-sm font-semibold text-slate-600">{isEn ? "Raised" : "Collecté"}</p>
          <p className="mt-1 font-display text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">{cfa(data.totalCfa)}</p>
          <p className="mt-1 text-sm text-slate-600">
            {data.goalCfa
              ? isEn ? `of ${cfa(data.goalCfa)} · ${percent} %` : `sur ${cfa(data.goalCfa)} · ${percent} %`
              : isEn ? "no goal set" : "sans objectif"}
          </p>
          <ProgressGauge percent={percent} label={isEn ? "Progress" : "Avancement"} className="mt-4" />
          <dl className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-600">{isEn ? "Contributors" : "Participants"}</dt>
              <dd className="font-display text-xl font-extrabold text-slate-900 tabular-nums">{data.contributors}</dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-600">{isEn ? "For you" : "Pour vous"}</dt>
              <dd className="font-display text-xl font-extrabold text-slate-900 tabular-nums">{cfa(data.netCfa)}</dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-600">{isEn ? "Days left" : "Jours restants"}</dt>
              <dd className="font-display text-xl font-extrabold text-slate-900 tabular-nums">{remaining === null ? "∞" : remaining}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            {isEn
              ? `SHADOMA commission: ${(data.commissionBps / 100).toLocaleString("en-GB")} % (${cfa(data.commissionCfa)}). The net amount is in your wallet.`
              : `Commission SHADOMA : ${(data.commissionBps / 100).toLocaleString("fr-FR")} % (${cfa(data.commissionCfa)}). Le net est dans votre portefeuille.`}
          </p>
        </div>

        <div className="flex flex-col gap-4 rounded-3xl border border-border bg-white p-6">
          <div>
            <p className="text-sm font-semibold text-slate-900">{isEn ? "Share" : "Partager"}</p>
            <input
              readOnly
              aria-label={isEn ? "Public link" : "Lien public"}
              value={publicUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 h-11 w-full truncate rounded-xl border border-input bg-slate-50 px-3 text-sm text-slate-700"
            />
            <SharePanel slug={data.slug} title={data.title} isEn={isEn} layout="grid" className="mt-3" />
          </div>
          <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
            <Link
              href="/dashboard/wallet"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Wallet className="size-4" aria-hidden="true" />
              {isEn ? "Request a withdrawal" : "Demander un retrait"}
            </Link>
            <button
              type="button"
              onClick={() => void downloadReport()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-slate-900 hover:border-slate-900"
            >
              <Download className="size-4" aria-hidden="true" />
              {isEn ? "Download the report" : "Télécharger le rapport"}
            </button>
            {data.isOpen ? (
              <ConfirmDialog
                trigger={
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:col-span-2"
                  >
                    <Lock className="size-4" aria-hidden="true" />
                    {isEn ? "Close the money pot" : "Clôturer la cagnotte"}
                  </button>
                }
                title={isEn ? "Close this money pot?" : "Clôturer cette cagnotte ?"}
                description={
                  isEn
                    ? "Nobody will be able to contribute anymore. The money already raised stays in your wallet."
                    : "Plus personne ne pourra participer. L'argent déjà reçu reste dans votre portefeuille."
                }
                confirmLabel={isEn ? "Close it" : "Clôturer"}
                onConfirm={() => setStatus(false)}
              />
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void setStatus(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:col-span-2"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {isEn ? "Reopen the money pot" : "Rouvrir la cagnotte"}
              </button>
            )}
          </div>
        </div>
      </section>

      <AppearanceSection cagnotte={data} isEn={isEn} onSaved={load} />

      <section aria-labelledby="contributions-title" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="contributions-title" className="text-lg font-bold text-slate-900">
            {isEn ? "Contributions" : "Participations"}
          </h2>
          <p className="text-xs text-slate-500">{isEn ? "Updated live" : "Mis à jour en direct"}</p>
        </div>
        {data.contributions.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-border bg-white px-6 py-10 text-center text-slate-600">
            {isEn ? "No contribution yet. Share your link to receive the first one." : "Aucune participation pour l'instant. Partagez votre lien pour recevoir la première."}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-white">
            {data.contributions.map((c) => {
              const chip = STATUS_CHIP[c.status];
              return (
                <li key={c.id} className="grid gap-1 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{c.name ?? (isEn ? "Anonymous" : "Anonyme")}</p>
                    {c.message ? <p className="truncate text-sm text-slate-600">« {c.message} »</p> : null}
                    <p className="text-xs text-slate-500">{dateTime(c.createdAt)}</p>
                  </div>
                  <p className="font-display text-lg font-bold text-slate-900 tabular-nums">{cfa(c.amountCfa)}</p>
                  <StatusChip tone={chip.tone} label={isEn ? chip.en : chip.fr} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
