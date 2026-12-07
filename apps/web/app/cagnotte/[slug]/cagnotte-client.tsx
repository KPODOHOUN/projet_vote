"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Heart, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n-provider";
import { formatCfa } from "@/lib/format";
import {
  cagnotteApi,
  categoryMeta,
  daysLeft,
  initials,
  progressPercent,
  timeAgo,
  type PublicCagnotte
} from "@/lib/cagnottes";
import { cagnotteTheme } from "@/lib/cagnotte-theme";
import { CagnotteCover } from "@/components/cagnotte/cagnotte-cover";
import { ProgressGauge } from "@/components/cagnotte/progress-gauge";
import { SharePanel } from "@/components/cagnotte/share-panel";
import { ContributeDialog } from "@/components/cagnotte/contribute-dialog";

export function CagnotteClient({ initial }: { initial: PublicCagnotte }) {
  const { locale } = useI18n();
  const isEn = locale === "en";
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const cfa = (v: number) => formatCfa(v, locale);
  const meta = categoryMeta(data.category);
  const CategoryIcon = meta.icon;
  const percent = progressPercent(data.totalCfa, data.goalCfa);
  const remaining = daysLeft(data.endsAt);
  const theme = cagnotteTheme(data);

  // Après un paiement confirmé par le serveur : total et liste à jour.
  const refresh = useCallback(() => {
    void cagnotteApi.publicView(data.slug).then(setData).catch(() => undefined);
  }, [data.slug]);

  const cta = data.isOpen ? (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--cg-primary)] px-6 text-base font-bold text-[var(--cg-on-primary)] shadow-[0_14px_30px_-16px_var(--cg-primary)] transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Heart className="size-5" aria-hidden="true" />
      {isEn ? "Contribute to the money pot" : "Participer à la cagnotte"}
    </button>
  ) : (
    <p className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--cg-wash)] px-4 py-4 text-center text-sm font-semibold text-[var(--cg-ink)]">
      <Lock className="size-4" aria-hidden="true" />
      {isEn ? "This money pot is closed." : "Cette cagnotte est clôturée."}
    </p>
  );

  return (
    <div className="min-h-dvh pb-32 lg:pb-20" data-cagnotte-style={theme.style} style={theme.cssVars}>
      <header className="mx-auto flex w-[min(1120px,100%-2rem)] items-center justify-between py-4">
        <Link href="/" className="font-display text-lg font-extrabold tracking-[0.04em] text-[var(--cg-ink)]">
          SHADOMA
        </Link>
        <Link
          href="/?auth=register"
          className="inline-flex min-h-11 items-center rounded-full border border-[var(--cg-line)] bg-[var(--cg-card)] px-4 text-sm font-semibold text-[var(--cg-ink)] transition-colors hover:border-[var(--cg-accent-text)]"
        >
          {isEn ? "Create my money pot" : "Créer ma cagnotte"}
        </Link>
      </header>

      <main id="main-content" className="mx-auto w-[min(1120px,100%-2rem)]">
        <div className="overflow-hidden rounded-3xl shadow-[0_30px_60px_-40px_rgba(15,23,42,0.6)]">
          <CagnotteCover category={data.category} coverImageUrl={data.coverImageUrl} color={theme.accent} className="aspect-[16/10] w-full sm:aspect-[21/9]" />
          {theme.style === "WAX" ? <div aria-hidden="true" className="cg-wax-band h-4" /> : null}
        </div>

        <div className="mt-6 grid gap-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
          <div className="lg:col-start-1">
            <p className="inline-flex items-center gap-2 rounded-full bg-[var(--cg-card)] px-3 py-1.5 text-sm font-semibold text-[var(--cg-accent-text)] shadow-sm">
              <CategoryIcon className="size-4" aria-hidden="true" />
              {isEn ? meta.en : meta.fr}
            </p>
            <h1 className="mt-4 text-[clamp(1.9rem,4.2vw,3rem)] font-extrabold leading-[1.08] tracking-tight text-[var(--cg-ink)] [font-family:var(--cg-title-font)]">
              {data.title}
            </h1>
            <p className="mt-3 flex items-center gap-2.5 text-[var(--cg-muted)]">
              <span className="grid size-8 place-items-center rounded-full bg-[var(--cg-wash)] text-xs font-bold text-[var(--cg-ink)]">
                {initials(data.organizerName) || "S"}
              </span>
              {isEn ? "Organised by" : "Organisée par"} <span className="font-semibold text-[var(--cg-ink)]">{data.organizerName}</span>
            </p>
          </div>

          <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="rounded-3xl border border-[var(--cg-line)] bg-[var(--cg-card)] p-6 shadow-[0_24px_50px_-36px_rgba(15,23,42,0.45)] lg:sticky lg:top-6">
              <p className="font-display text-[2.6rem] font-extrabold leading-none tracking-tight text-[var(--cg-ink)] tabular-nums">{cfa(data.totalCfa)}</p>
              <p className="mt-2 text-sm text-[var(--cg-muted)]">
                {data.goalCfa
                  ? isEn ? `raised of a ${cfa(data.goalCfa)} goal` : `collectés sur un objectif de ${cfa(data.goalCfa)}`
                  : isEn ? "raised so far" : "collectés pour l'instant"}
              </p>
              <ProgressGauge percent={percent} label={isEn ? "Progress of the money pot" : "Avancement de la cagnotte"} className="mt-5" />
              <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-[var(--cg-wash)] px-2 py-3">
                  <dt className="sr-only">{isEn ? "Contributors" : "Participants"}</dt>
                  <dd className="font-display text-xl font-extrabold text-[var(--cg-ink)] tabular-nums">{data.contributors}</dd>
                  <dd className="mt-0.5 text-xs text-[var(--cg-ink)]">
                    {isEn ? "people" : data.contributors > 1 ? "participants" : "participant"}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[var(--cg-wash)] px-2 py-3">
                  <dt className="sr-only">{isEn ? "Goal reached" : "Objectif atteint"}</dt>
                  <dd className="font-display text-xl font-extrabold text-[var(--cg-ink)] tabular-nums">{percent === null ? "—" : `${percent} %`}</dd>
                  <dd className="mt-0.5 text-xs text-[var(--cg-ink)]">{isEn ? "of the goal" : "de l'objectif"}</dd>
                </div>
                <div className="rounded-2xl bg-[var(--cg-wash)] px-2 py-3">
                  <dt className="sr-only">{isEn ? "Time left" : "Temps restant"}</dt>
                  <dd className="font-display text-xl font-extrabold text-[var(--cg-ink)] tabular-nums">{remaining === null ? "∞" : remaining}</dd>
                  <dd className="mt-0.5 text-xs text-[var(--cg-ink)]">
                    {remaining === null ? (isEn ? "no end date" : "sans fin") : isEn ? "days left" : remaining > 1 ? "jours restants" : "jour restant"}
                  </dd>
                </div>
              </dl>
              <div className="mt-6 hidden lg:block">{cta}</div>
              <SharePanel slug={data.slug} title={data.title} isEn={isEn} layout="grid" className="mt-3" />
            </div>
          </aside>

          <section className="lg:col-start-1" aria-labelledby="cagnotte-story">
            <h2 id="cagnotte-story" className="text-xl font-extrabold tracking-tight text-[var(--cg-ink)] [font-family:var(--cg-title-font)]">
              {isEn ? "Why this money pot" : "Pourquoi cette cagnotte"}
            </h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[17px] leading-relaxed text-[var(--cg-ink)]">{data.description}</p>

            <h2 className="mt-10 text-xl font-extrabold tracking-tight text-[var(--cg-ink)] [font-family:var(--cg-title-font)]">
              {isEn ? "Latest contributions" : "Dernières participations"}
            </h2>
            {data.recentContributions.length === 0 ? (
              <div className="mt-4 rounded-3xl border border-dashed border-[var(--cg-line)] bg-[var(--cg-card)] px-6 py-10 text-center">
                <Heart className="mx-auto size-8 text-[var(--cg-accent-text)]" aria-hidden="true" />
                <p className="mt-3 font-semibold text-[var(--cg-ink)]">{isEn ? "Be the first to contribute." : "Soyez le premier à participer."}</p>
                <p className="mt-1 text-sm text-[var(--cg-muted)]">{isEn ? "Every franc counts." : "Chaque franc compte."}</p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--cg-line)] overflow-hidden rounded-3xl border border-[var(--cg-line)] bg-[var(--cg-card)]">
                {data.recentContributions.map((c) => (
                  <li key={c.id} className="flex gap-3.5 px-5 py-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--cg-wash)] text-sm font-bold text-[var(--cg-ink)]">
                      {c.name ? initials(c.name) : <Heart className="size-4" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate font-semibold text-[var(--cg-ink)]">{c.name ?? (isEn ? "Anonymous" : "Anonyme")}</p>
                        <p className="shrink-0 font-display font-bold text-[var(--cg-ink)] tabular-nums">{cfa(c.amountCfa)}</p>
                      </div>
                      {c.message ? <p className="mt-1 text-[15px] text-[var(--cg-muted)]">« {c.message} »</p> : null}
                      <p className="mt-1 text-xs text-[var(--cg-muted)]">{timeAgo(c.createdAt, isEn)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-8 text-sm text-[var(--cg-muted)]">
              {isEn
                ? "Payments by Mobile Money, collected and verified by SHADOMA. Only confirmed payments are counted."
                : "Paiements Mobile Money encaissés et vérifiés par SHADOMA. Seuls les paiements confirmés sont comptés."}
            </p>
          </section>
        </div>
      </main>

      {/* Mobile : le bouton principal reste à portée de pouce. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--cg-line)] bg-[var(--cg-card)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0">
            <p className="font-display text-lg font-extrabold leading-tight text-[var(--cg-ink)] tabular-nums">{cfa(data.totalCfa)}</p>
            <p className="text-xs text-[var(--cg-muted)]">{percent === null ? (isEn ? "raised" : "collectés") : `${percent} % ${isEn ? "of goal" : "de l'objectif"}`}</p>
          </div>
          <div className="flex-1">{cta}</div>
        </div>
      </div>

      <ContributeDialog cagnotte={data} open={open} onOpenChange={setOpen} onConfirmed={refresh} locale={locale} />
    </div>
  );
}
