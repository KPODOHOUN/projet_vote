"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n-provider";
import { cagnotteApi, CATEGORIES, categoryMeta, commissionBpsFor, type CagnotteCategory, type CommissionSchedule } from "@/lib/cagnottes";
import { cagnotteTheme, defaultTemplateFor, type CagnotteAppearance } from "@/lib/cagnotte-theme";
import { cn } from "@/lib/utils";
import { CagnotteCover } from "@/components/cagnotte/cagnotte-cover";
import { AppearanceEditor } from "@/components/cagnotte/appearance-editor";
import { CoverUpload } from "@/components/cagnotte/cover-upload";

const field =
  "w-full rounded-xl border border-input bg-white px-4 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

function appearanceOf(category: CagnotteCategory): CagnotteAppearance {
  const t = defaultTemplateFor(category);
  return { themeColor: t.color, pageStyle: t.pageStyle, fontStyle: t.fontStyle };
}

export default function NewCagnottePage() {
  const { locale } = useI18n();
  const isEn = locale === "en";
  const router = useRouter();
  const [category, setCategory] = useState<CagnotteCategory>("BIRTHDAY");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [appearance, setAppearance] = useState<CagnotteAppearance>(() => appearanceOf("BIRTHDAY"));
  // Tant que le créateur n'a pas touché à l'apparence, elle suit le motif choisi.
  const [appearanceTouched, setAppearanceTouched] = useState(false);
  const [goal, setGoal] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [schedule, setSchedule] = useState<CommissionSchedule | null>(null);

  useEffect(() => {
    cagnotteApi.settings().then(setSchedule).catch(() => undefined);
  }, []);

  const goalCfa = goal.trim() ? Number.parseInt(goal.replace(/\D/g, ""), 10) : null;
  const titleOk = title.trim().length >= 3;
  const descriptionOk = description.trim().length >= 10;
  const goalOk = goalCfa === null || goalCfa >= 1_000;
  const canSubmit = titleOk && descriptionOk && goalOk && !saving && !uploading;
  const meta = categoryMeta(category);
  const theme = cagnotteTheme({ ...appearance, category });
  const commissionBps = schedule ? commissionBpsFor(goalOk ? goalCfa : null, schedule) : null;

  const chooseCategory = (value: CagnotteCategory) => {
    setCategory(value);
    if (!appearanceTouched) setAppearance(appearanceOf(value));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError("");
    try {
      const created = await cagnotteApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        coverImageUrl: cover,
        ...appearance,
        goalCfa,
        // Fin de journée choisie, heure locale.
        endsAt: endsAt ? new Date(`${endsAt}T23:59:00`).toISOString() : null
      });
      router.push(`/dashboard/cagnottes/${created.id}?created=1`);
    } catch (e) {
      setError(e instanceof Error ? e.message : isEn ? "Creation failed." : "La création a échoué.");
      setSaving(false);
    }
  };

  const today = new Date();
  const minDate = new Date(today.getTime() + 86_400_000).toISOString().slice(0, 10);
  const percent = (bps: number) => (bps / 100).toLocaleString(isEn ? "en-GB" : "fr-FR");

  return (
    <div className="space-y-8">
      <header className="space-y-3 border-b border-border/50 pb-6">
        <Link href="/dashboard/cagnottes" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isEn ? "Money pots" : "Cagnottes"}
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{isEn ? "New money pot" : "Nouvelle cagnotte"}</h1>
        <p className="text-muted-foreground">{isEn ? "One screen, then share the link." : "Un seul écran, puis vous partagez le lien."}</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <form onSubmit={submit} noValidate className="space-y-7">
          <fieldset>
            <legend className="mb-3 text-sm font-semibold text-slate-900">{isEn ? "What is it for?" : "C'est pour quoi ?"}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
              {CATEGORIES.map((c) => {
                const Icon = c.icon;
                const active = c.value === category;
                return (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => chooseCategory(c.value)}
                    className={cn(
                      "flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 text-center text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "border-transparent text-white shadow-md" : "border-border bg-white text-slate-700 hover:border-slate-400"
                    )}
                    style={active ? { backgroundImage: c.cover } : undefined}
                  >
                    <Icon className="size-5" aria-hidden="true" style={active ? undefined : { color: c.accent }} />
                    {isEn ? c.en : c.fr}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-900">{isEn ? "Title" : "Titre"}</span>
            <input
              className={cn(field, "h-12")}
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isEn ? "Mariam's 30th birthday" : "Les 30 ans de Mariam"}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-900">{isEn ? "Why are you collecting?" : "Pourquoi cette collecte ?"}</span>
            <textarea
              className={cn(field, "min-h-32 resize-y py-3 leading-relaxed")}
              value={description}
              maxLength={2000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isEn ? "Tell your loved ones what the money will be used for." : "Dites à vos proches à quoi servira l'argent."}
            />
            <span className="block text-right text-xs text-slate-500">{description.length} / 2000</span>
          </label>

          <CoverUpload value={cover} onChange={setCover} onBusyChange={setUploading} isEn={isEn} />

          <section aria-labelledby="appearance-title" className="space-y-4 rounded-3xl border border-border bg-white p-5">
            <div>
              <h2 id="appearance-title" className="text-base font-bold text-slate-900">
                {isEn ? "Look of the page" : "Apparence de la page"}
              </h2>
              <p className="text-sm text-slate-600">
                {isEn ? "Pick a design, then adjust it. You can change it later." : "Choisissez un modèle, puis ajustez-le. Vous pourrez le changer plus tard."}
              </p>
            </div>
            <AppearanceEditor
              key={category}
              category={category}
              value={appearance}
              onChange={(value) => {
                setAppearance(value);
                setAppearanceTouched(true);
              }}
              isEn={isEn}
            />
          </section>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-900">{isEn ? "Goal in CFA (optional)" : "Objectif en F CFA (facultatif)"}</span>
              <input
                className={cn(field, "h-12 tabular-nums")}
                inputMode="numeric"
                value={goal}
                onChange={(e) => setGoal(e.target.value.replace(/[^\d\s]/g, ""))}
                placeholder="500 000"
              />
              {!goalOk ? <span className="text-sm text-destructive">{isEn ? "At least 1,000 CFA." : "Au moins 1 000 F CFA."}</span> : null}
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-900">{isEn ? "End date (optional)" : "Date de fin (facultative)"}</span>
              <input className={cn(field, "h-12")} type="date" min={minDate} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </label>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              {commissionBps !== null
                ? isEn
                  ? `SHADOMA keeps ${percent(commissionBps)} % of the total amount collected. Withdrawals are checked by our team.`
                  : `SHADOMA garde ${percent(commissionBps)} % du montant total collecté. Les retraits sont vérifiés par notre équipe.`
                : null}
            </p>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {isEn ? "Create the money pot" : "Créer la cagnotte"}
            </button>
          </div>
        </form>

        {/* Aperçu en direct, aux couleurs choisies. */}
        <aside aria-label={isEn ? "Preview" : "Aperçu"} className="lg:sticky lg:top-6">
          <div className="overflow-hidden rounded-3xl p-3" style={{ ...theme.cssVars, background: theme.ground }}>
            <div className="overflow-hidden rounded-2xl" style={{ background: theme.card }}>
              <CagnotteCover category={category} coverImageUrl={cover} color={theme.accent} className="aspect-[16/10] w-full" />
              {appearance.pageStyle === "WAX" ? <div aria-hidden="true" className="cg-wax-band h-3" /> : null}
              <div className="space-y-3 p-5">
                <p className="text-xs font-semibold" style={{ color: theme.accentText }}>
                  {isEn ? meta.en : meta.fr}
                </p>
                <p className="text-lg font-extrabold leading-snug" style={{ color: theme.ink, fontFamily: "var(--cg-title-font)", opacity: title.trim() ? 1 : 0.45 }}>
                  {title.trim() || (isEn ? "Your title" : "Votre titre")}
                </p>
                <div className="h-2 overflow-hidden rounded-full" style={{ background: theme.wash }}>
                  <div className="h-full w-2/5 rounded-full" style={{ background: theme.bar }} />
                </div>
                <p className="text-sm" style={{ color: theme.muted }}>
                  {goalCfa && goalOk
                    ? isEn ? `Goal: ${goalCfa.toLocaleString("en-GB")} CFA` : `Objectif : ${goalCfa.toLocaleString("fr-FR")} F CFA`
                    : isEn ? "Open collection" : "Collecte libre"}
                </p>
                <p className="flex h-11 items-center justify-center rounded-xl text-sm font-bold" style={{ background: theme.primary, color: theme.onPrimary }}>
                  {isEn ? "Contribute" : "Participer"}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
