"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { showToast } from "@/lib/toast";
import { cagnotteApi, publicCagnottePath, type ManagedCagnotte } from "@/lib/cagnottes";
import type { CagnotteAppearance } from "@/lib/cagnotte-theme";
import { AppearanceEditor } from "./appearance-editor";
import { CoverUpload } from "./cover-upload";

/** Apparence de la page publique et photo, modifiables après la création. */
export function AppearanceSection({ cagnotte, isEn, onSaved }: { cagnotte: ManagedCagnotte; isEn: boolean; onSaved: () => void }) {
  const saved: CagnotteAppearance = { themeColor: cagnotte.themeColor, pageStyle: cagnotte.pageStyle, fontStyle: cagnotte.fontStyle };
  const [appearance, setAppearance] = useState<CagnotteAppearance>(saved);
  const [cover, setCover] = useState<string | null>(cagnotte.coverImageUrl);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty =
    cover !== cagnotte.coverImageUrl ||
    appearance.themeColor !== saved.themeColor ||
    appearance.pageStyle !== saved.pageStyle ||
    appearance.fontStyle !== saved.fontStyle;

  // Sortie de page avec des changements non enregistrés : le navigateur demande confirmation.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async () => {
    setSaving(true);
    try {
      await cagnotteApi.update(cagnotte.id, { coverImageUrl: cover, ...appearance });
      showToast.success(isEn ? "Page updated." : "Page mise à jour.");
      onSaved();
    } catch (e) {
      showToast.error(e instanceof Error ? e.message : isEn ? "Save failed." : "L'enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="appearance-title" className="space-y-5 rounded-3xl border border-border bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="appearance-title" className="text-lg font-bold text-slate-900">
            {isEn ? "Look and photo" : "Apparence et photo"}
          </h2>
          <p className="text-sm text-slate-600">{isEn ? "What your loved ones see when they open the link." : "Ce que vos proches voient en ouvrant le lien."}</p>
        </div>
        <a
          href={publicCagnottePath(cagnotte.slug)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
        >
          {isEn ? "See the page" : "Voir la page"}
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </div>
      <CoverUpload value={cover} onChange={setCover} onBusyChange={setUploading} isEn={isEn} />
      <AppearanceEditor category={cagnotte.category} value={appearance} onChange={setAppearance} isEn={isEn} />
      <div className="sticky bottom-0 -mx-6 flex justify-end border-t border-border bg-white px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:static sm:mx-0 sm:px-0 sm:pb-0">
        <button
          type="button"
          onClick={() => void save()}
          disabled={!dirty || saving || uploading}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-auto"
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {dirty ? (isEn ? "Save changes" : "Enregistrer") : isEn ? "Saved" : "Enregistré"}
        </button>
      </div>
    </section>
  );
}
