"use client";

import { useState } from "react";
import { normalizeBrandColor } from "@/lib/brand";
import type { CagnotteCategory } from "@/lib/cagnottes";
import {
  CAGNOTTE_FONT_STYLES,
  CAGNOTTE_PAGE_STYLES,
  CAGNOTTE_TEMPLATES,
  cagnotteTheme,
  fontFamilyOf,
  templateMatches,
  templatesFor,
  type CagnotteAppearance
} from "@/lib/cagnotte-theme";
import { cn } from "@/lib/utils";

/** Couleurs proposées : celles des modèles, sans doublon. */
const SWATCHES = [...new Set(CAGNOTTE_TEMPLATES.map((t) => t.color))];

const chip =
  "inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Apparence de la page publique : un modèle du motif en un geste, puis style,
 * police et couleur à la carte. Ne fait qu'émettre la valeur ; le parent enregistre.
 */
export function AppearanceEditor({
  category,
  value,
  onChange,
  isEn
}: {
  category: CagnotteCategory;
  value: CagnotteAppearance;
  onChange: (value: CagnotteAppearance) => void;
  isEn: boolean;
}) {
  const [hex, setHex] = useState(value.themeColor ?? "");
  const hexValid = hex.trim() === "" || normalizeBrandColor(hex.startsWith("#") ? hex : `#${hex}`) !== null;
  const setColor = (color: string | null) => {
    setHex(color ?? "");
    onChange({ ...value, themeColor: color });
  };

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-slate-900">{isEn ? "Ready-made designs" : "Modèles prêts à l'emploi"}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {templatesFor(category).map((t) => {
            const th = cagnotteTheme({ themeColor: t.color, category, pageStyle: t.pageStyle, fontStyle: t.fontStyle });
            const active = templateMatches(t, value);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setHex(t.color);
                  onChange({ themeColor: t.color, pageStyle: t.pageStyle, fontStyle: t.fontStyle });
                }}
                className={cn(
                  "overflow-hidden rounded-2xl border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "border-slate-900" : "border-transparent ring-1 ring-border hover:ring-slate-400"
                )}
              >
                {/* Vignette : le fond, une carte et le bouton, aux vraies couleurs. */}
                <span aria-hidden="true" className="block p-3" style={{ background: th.ground }}>
                  <span className="block h-7 rounded-lg" style={{ background: th.accent }} />
                  <span className="mt-2 block rounded-lg p-2" style={{ background: th.card }}>
                    <span className="block truncate text-[13px] font-bold leading-tight" style={{ color: th.ink, fontFamily: fontFamilyOf(t.fontStyle) }}>
                      {isEn ? t.en : t.fr}
                    </span>
                    <span className="mt-1.5 block h-1.5 w-2/3 rounded-full" style={{ background: th.bar }} />
                    <span className="mt-2 block h-4 rounded-md" style={{ background: th.primary }} />
                  </span>
                </span>
                <span className="block bg-white px-3 py-2 text-sm font-semibold text-slate-900">{isEn ? t.en : t.fr}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-900">{isEn ? "Page style" : "Style de la page"}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CAGNOTTE_PAGE_STYLES.map((s) => {
            const active = value.pageStyle === s.value;
            return (
              <button
                key={s.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...value, pageStyle: s.value })}
                className={cn(
                  "flex min-h-16 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "border-slate-900 bg-slate-900 text-white" : "border-border bg-white text-slate-900 hover:border-slate-400"
                )}
              >
                <span className="text-sm font-semibold">{isEn ? s.en : s.fr}</span>
                <span className={cn("text-xs", active ? "text-white/80" : "text-slate-600")}>{isEn ? s.hintEn : s.hintFr}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-900">{isEn ? "Title font" : "Police du titre"}</legend>
        <div className="flex flex-wrap gap-2">
          {CAGNOTTE_FONT_STYLES.map((f) => {
            const active = value.fontStyle === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...value, fontStyle: f.value })}
                className={cn(chip, "gap-2", active ? "border-slate-900 bg-slate-900 text-white" : "border-border bg-white text-slate-900 hover:border-slate-400")}
              >
                <span aria-hidden="true" className="text-lg leading-none" style={{ fontFamily: f.family }}>
                  Aa
                </span>
                {isEn ? f.en : f.fr}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-900">{isEn ? "Colour" : "Couleur"}</legend>
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map((color) => {
            const active = normalizeBrandColor(value.themeColor) === normalizeBrandColor(color);
            return (
              <button
                key={color}
                type="button"
                aria-pressed={active}
                aria-label={color}
                onClick={() => setColor(color)}
                className={cn("size-11 rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active ? "border-slate-900" : "border-white ring-1 ring-border")}
                style={{ background: color }}
              />
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="color"
            aria-label={isEn ? "Pick any colour" : "Choisir une autre couleur"}
            value={normalizeBrandColor(value.themeColor) ?? cagnotteTheme({ themeColor: null, category, pageStyle: value.pageStyle }).accent}
            onChange={(e) => setColor(e.target.value)}
            className="h-11 w-14 cursor-pointer rounded-xl border border-border bg-white p-1"
          />
          <input
            aria-label={isEn ? "Hex colour" : "Couleur hexadécimale"}
            value={hex}
            placeholder="#db2777"
            maxLength={7}
            onChange={(e) => {
              const next = e.target.value.trim();
              setHex(next);
              const normalized = normalizeBrandColor(next.startsWith("#") ? next : `#${next}`);
              if (normalized) onChange({ ...value, themeColor: normalized });
            }}
            className={cn("h-11 w-28 rounded-xl border bg-white px-3 font-mono text-sm", hexValid ? "border-input" : "border-destructive")}
          />
          {value.themeColor ? (
            <button type="button" onClick={() => setColor(null)} className="min-h-11 text-sm font-semibold text-slate-600 hover:text-slate-900">
              {isEn ? "Use the colour of the reason" : "Reprendre la couleur du motif"}
            </button>
          ) : null}
        </div>
        {!hexValid ? (
          <p className="mt-1 text-sm text-destructive">{isEn ? "Use a colour like #db2777." : "Saisissez une couleur comme #db2777."}</p>
        ) : (
          <p className="mt-1 text-xs text-slate-600">
            {isEn ? "Texts and buttons stay readable whatever the colour." : "Les textes et les boutons restent lisibles, quelle que soit la couleur."}
          </p>
        )}
      </fieldset>
    </div>
  );
}
