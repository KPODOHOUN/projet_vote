"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HandHeart, Plus, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n-provider";
import { formatCfa } from "@/lib/format";
import { cagnotteApi, CATEGORIES, progressPercent, type ManagedCagnotte } from "@/lib/cagnottes";
import { LoadingState, StatusChip } from "@/components/ui";
import { CagnotteCover } from "@/components/cagnotte/cagnotte-cover";
import { ProgressGauge } from "@/components/cagnotte/progress-gauge";

export default function CagnottesPage() {
  const { locale } = useI18n();
  const isEn = locale === "en";
  const [items, setItems] = useState<ManagedCagnotte[] | null>(null);
  const [error, setError] = useState("");
  const cfa = (v: number) => formatCfa(v, locale);

  useEffect(() => {
    cagnotteApi
      .list()
      .then(setItems)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : isEn ? "Loading failed." : "Chargement impossible."));
  }, [isEn]);

  const createLink = (
    <Link
      href="/dashboard/cagnottes/new"
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Plus className="size-4" aria-hidden="true" />
      {isEn ? "Create a money pot" : "Créer une cagnotte"}
    </Link>
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-border/50 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{isEn ? "Money pots" : "Cagnottes"}</h1>
          <p className="max-w-2xl text-muted-foreground">
            {isEn
              ? "Collect money from your loved ones by Mobile Money, in a few seconds."
              : "Collectez l'argent de vos proches par Mobile Money, en quelques secondes."}
          </p>
        </div>
        {items && items.length > 0 ? createLink : null}
      </header>

      {error ? (
        <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 font-medium text-destructive">
          {error}
        </div>
      ) : items === null ? (
        <LoadingState variant="rows" count={3} label={isEn ? "Loading money pots…" : "Chargement des cagnottes…"} />
      ) : items.length === 0 ? (
        <section className="overflow-hidden rounded-3xl border border-border bg-white">
          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center">
            <div>
              <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                <HandHeart className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                {isEn ? "Create your first money pot" : "Créez votre première cagnotte"}
              </h2>
              <p className="mt-2 max-w-md text-slate-600">
                {isEn
                  ? "A birthday, a wedding, a hard time, a project: share the link on WhatsApp and follow every contribution live."
                  : "Un anniversaire, un mariage, un coup dur, un projet : partagez le lien sur WhatsApp et suivez chaque participation en direct."}
              </p>
              <div className="mt-6">{createLink}</div>
            </div>
            <div aria-hidden="true" className="grid grid-cols-3 gap-3">
              {CATEGORIES.slice(0, 6).map((c, i) => (
                <CagnotteCover
                  key={c.value}
                  category={c.value}
                  coverImageUrl={null}
                  iconSize="sm"
                  className={`aspect-square rounded-2xl ${i % 2 ? "translate-y-3" : ""}`}
                />
              ))}
            </div>
          </div>
        </section>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((c) => {
            const percent = progressPercent(c.totalCfa, c.goalCfa);
            return (
              <li key={c.id}>
                <Link
                  href={`/dashboard/cagnottes/${c.id}`}
                  className="group block overflow-hidden rounded-3xl border border-border bg-white transition-shadow hover:shadow-[0_20px_40px_-28px_rgba(15,23,42,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CagnotteCover category={c.category} coverImageUrl={c.coverImageUrl} iconSize="sm" className="aspect-[16/7] w-full" />
                  <div className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="line-clamp-2 font-display text-lg font-extrabold leading-snug tracking-tight text-slate-900">{c.title}</h2>
                      <StatusChip
                        tone={c.isOpen ? "active" : "muted"}
                        label={c.isOpen ? (isEn ? "Open" : "Ouverte") : isEn ? "Closed" : "Clôturée"}
                      />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                      {cfa(c.totalCfa)}
                      {c.goalCfa ? <span className="ml-1.5 text-sm font-semibold text-slate-500">/ {cfa(c.goalCfa)}</span> : null}
                    </p>
                    <ProgressGauge percent={percent} size="sm" label={isEn ? "Progress" : "Avancement"} />
                    <p className="flex items-center gap-1.5 text-sm text-slate-600">
                      <Users className="size-4" aria-hidden="true" />
                      {c.contributors} {isEn ? (c.contributors > 1 ? "contributors" : "contributor") : c.contributors > 1 ? "participants" : "participant"}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
