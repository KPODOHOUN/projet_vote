// lib/cagnotte-theme.ts — Apparence de la page publique d'une cagnotte :
// couleur, style de page, police des titres et modèles prêts à l'emploi par
// motif. Le thème est dérivé au rendu (la couleur est stockée telle quelle) et
// chaque texte reste lisible (≥ 4,5:1), quelle que soit la couleur choisie.

import type { CSSProperties } from "react";
import { buildEventTheme, contrastRatio, mixHex, NIGHT_GROUND, normalizeBrandColor } from "./brand";
import { categoryMeta, type CagnotteCategory } from "./cagnottes";

export type CagnottePageStyle = "DOUX" | "FESTIF" | "ELEGANT" | "NUIT" | "WAX" | "SOBRE";
export type CagnotteFontStyle = "FESTIVAL" | "GALA" | "CLASSIQUE";

export const CAGNOTTE_PAGE_STYLES: Array<{ value: CagnottePageStyle; fr: string; en: string; hintFr: string; hintEn: string }> = [
  { value: "DOUX", fr: "Doux", en: "Soft", hintFr: "Fond teinté, cartes arrondies.", hintEn: "Tinted background, rounded cards." },
  { value: "FESTIF", fr: "Festif", en: "Festive", hintFr: "Confettis de votre couleur.", hintEn: "Confetti in your colour." },
  { value: "ELEGANT", fr: "Élégant", en: "Elegant", hintFr: "Fond crème, filets fins.", hintEn: "Cream background, fine rules." },
  { value: "NUIT", fr: "Nuit", en: "Night", hintFr: "Fond sombre, couleur lumineuse.", hintEn: "Dark background, bright colour." },
  { value: "WAX", fr: "Wax", en: "Wax", hintFr: "Bande à motif sous la photo.", hintEn: "Patterned band under the photo." },
  { value: "SOBRE", fr: "Sobre", en: "Quiet", hintFr: "Gris clair et calme.", hintEn: "Light grey and calm." }
];

export const CAGNOTTE_FONT_STYLES: Array<{ value: CagnotteFontStyle; fr: string; en: string; family: string }> = [
  { value: "CLASSIQUE", fr: "Classique", en: "Classic", family: "var(--font-display)" },
  { value: "FESTIVAL", fr: "Festival", en: "Festival", family: "var(--font-festival), var(--font-display)" },
  { value: "GALA", fr: "Gala", en: "Gala", family: "var(--font-gala), Georgia, serif" }
];

export type CagnotteTemplate = {
  id: string;
  category: CagnotteCategory;
  fr: string;
  en: string;
  color: string;
  pageStyle: CagnottePageStyle;
  fontStyle: CagnotteFontStyle;
};

const tpl = (
  id: string,
  category: CagnotteCategory,
  fr: string,
  en: string,
  color: string,
  pageStyle: CagnottePageStyle,
  fontStyle: CagnotteFontStyle
): CagnotteTemplate => ({ id, category, fr, en, color, pageStyle, fontStyle });

/** Modèles par motif ; le premier de chaque motif est proposé par défaut. */
export const CAGNOTTE_TEMPLATES: CagnotteTemplate[] = [
  tpl("anniv-ballons", "BIRTHDAY", "Ballons", "Balloons", "#db2777", "FESTIF", "FESTIVAL"),
  tpl("anniv-pastel", "BIRTHDAY", "Pastel", "Pastel", "#8b5cf6", "DOUX", "CLASSIQUE"),
  tpl("anniv-soiree", "BIRTHDAY", "Soirée", "Party night", "#7c3aed", "NUIT", "FESTIVAL"),
  tpl("mariage-ivoire", "WEDDING", "Ivoire et or", "Ivory and gold", "#b45309", "ELEGANT", "GALA"),
  tpl("mariage-poudre", "WEDDING", "Rose poudré", "Dusty rose", "#be185d", "ELEGANT", "GALA"),
  tpl("mariage-wax", "WEDDING", "Wax des mariés", "Wedding wax", "#0f766e", "WAX", "GALA"),
  tpl("deces-recueillement", "FUNERAL", "Recueillement", "Remembrance", "#334155", "SOBRE", "GALA"),
  tpl("deces-hommage", "FUNERAL", "Hommage", "Tribute", "#1e3a8a", "SOBRE", "CLASSIQUE"),
  tpl("deces-veillee", "FUNERAL", "Veillée", "Wake", "#64748b", "NUIT", "GALA"),
  tpl("solidarite-main", "SOLIDARITY", "Main tendue", "Helping hand", "#047857", "DOUX", "CLASSIQUE"),
  tpl("solidarite-elan", "SOLIDARITY", "Élan", "Momentum", "#ea580c", "FESTIF", "FESTIVAL"),
  tpl("solidarite-ensemble", "SOLIDARITY", "Ensemble", "Together", "#0369a1", "WAX", "CLASSIQUE"),
  tpl("entraide-voisins", "MUTUAL_AID", "Entre voisins", "Neighbours", "#1d4ed8", "DOUX", "CLASSIQUE"),
  tpl("entraide-tontine", "MUTUAL_AID", "Tontine", "Savings circle", "#b45309", "WAX", "FESTIVAL"),
  tpl("entraide-quartier", "MUTUAL_AID", "Quartier", "Community", "#15803d", "FESTIF", "FESTIVAL"),
  tpl("cotisation-association", "DUES", "Association", "Association", "#4338ca", "DOUX", "CLASSIQUE"),
  tpl("cotisation-club", "DUES", "Club", "Club", "#0f766e", "FESTIF", "FESTIVAL"),
  tpl("cotisation-amicale", "DUES", "Amicale", "Alumni", "#9333ea", "ELEGANT", "GALA"),
  tpl("projet-atelier", "PERSONAL_PROJECT", "Atelier", "Workshop", "#c2410c", "DOUX", "CLASSIQUE"),
  tpl("projet-studio", "PERSONAL_PROJECT", "Studio", "Studio", "#0e7490", "NUIT", "FESTIVAL"),
  tpl("projet-boutique", "PERSONAL_PROJECT", "Boutique", "Shop", "#a16207", "WAX", "CLASSIQUE"),
  tpl("evenement-fete", "EVENT", "Fête", "Party", "#a21caf", "FESTIF", "FESTIVAL"),
  tpl("evenement-gala", "EVENT", "Gala", "Gala", "#b45309", "NUIT", "GALA"),
  tpl("evenement-concert", "EVENT", "Concert", "Concert", "#e11d48", "NUIT", "FESTIVAL"),
  tpl("autre-simple", "OTHER", "Simple", "Simple", "#4f46e5", "DOUX", "CLASSIQUE"),
  tpl("autre-chaleureux", "OTHER", "Chaleureux", "Warm", "#ea580c", "FESTIF", "CLASSIQUE"),
  tpl("autre-raffine", "OTHER", "Raffiné", "Refined", "#0f172a", "ELEGANT", "GALA")
];

export function templatesFor(category: CagnotteCategory): CagnotteTemplate[] {
  return CAGNOTTE_TEMPLATES.filter((t) => t.category === category);
}

export function defaultTemplateFor(category: CagnotteCategory): CagnotteTemplate {
  return templatesFor(category)[0] ?? CAGNOTTE_TEMPLATES[0]!;
}

export type CagnotteAppearance = { themeColor: string | null; pageStyle: CagnottePageStyle; fontStyle: CagnotteFontStyle };

export function templateMatches(t: CagnotteTemplate, a: CagnotteAppearance): boolean {
  return normalizeBrandColor(a.themeColor) === normalizeBrandColor(t.color) && a.pageStyle === t.pageStyle && a.fontStyle === t.fontStyle;
}

export function pageStyleOf(value: string | null | undefined): CagnottePageStyle {
  return CAGNOTTE_PAGE_STYLES.some((s) => s.value === value) ? (value as CagnottePageStyle) : "DOUX";
}

export function fontFamilyOf(value: string | null | undefined): string {
  return (CAGNOTTE_FONT_STYLES.find((f) => f.value === value) ?? CAGNOTTE_FONT_STYLES[0]!).family;
}

const INK = "#0f172a";
const MUTED = "#475569";
const NIGHT_INK = "#f1f5f9";
const NIGHT_MUTED = "#a8b3c7";
const NIGHT_CARD = "#171c2f";
const MIN = 4.5;

/** Fond de page et fond des cartes de chaque style clair (part de la couleur en %, base). */
const LIGHT: Record<Exclude<CagnottePageStyle, "NUIT">, { ground: [number, string]; card: string }> = {
  DOUX: { ground: [10, "#ffffff"], card: "#ffffff" },
  FESTIF: { ground: [14, "#ffffff"], card: "#ffffff" },
  ELEGANT: { ground: [5, "#faf6ee"], card: "#fffdf8" },
  WAX: { ground: [9, "#fffaf2"], card: "#ffffff" },
  SOBRE: { ground: [3, "#eef1f5"], card: "#ffffff" }
};

/** Rapproche `color` de `towards` jusqu'à être lisible sur chacun des fonds. */
function readableOn(color: string, grounds: string[], towards: string): string {
  for (let keep = 100; keep >= 0; keep -= 2) {
    const candidate = mixHex(color, towards, keep);
    if (grounds.every((g) => contrastRatio(candidate, g) >= MIN)) return candidate;
  }
  return towards;
}

export type CagnotteTheme = {
  style: CagnottePageStyle;
  /** Couleur choisie (ou celle du motif) : décor et aplats sans texte. */
  accent: string;
  ground: string;
  card: string;
  ink: string;
  muted: string;
  /** Texte d'accent (sur-titres, liens), lisible sur le fond et sur les cartes. */
  accentText: string;
  primary: string;
  onPrimary: string;
  /** Pastilles et encarts (chiffres, initiales) : l'encre y reste lisible. */
  wash: string;
  /** Filets et bordures des cartes. */
  line: string;
  /** Jauge et aplats décoratifs, visibles sur le fond. */
  bar: string;
  cssVars: CSSProperties;
};

export function cagnotteTheme(input: {
  themeColor: string | null | undefined;
  category: CagnotteCategory;
  pageStyle: string | null | undefined;
  fontStyle?: string | null;
}): CagnotteTheme {
  const style = pageStyleOf(input.pageStyle);
  const accent = normalizeBrandColor(input.themeColor) ?? categoryMeta(input.category).accent;
  const base = buildEventTheme(accent);
  let ground: string;
  let card: string;
  let ink: string;
  let muted: string;
  let accentText: string;
  let primary: string;
  let onPrimary: string;
  let wash: string;
  let line: string;
  let bar: string;
  if (style === "NUIT") {
    ground = NIGHT_GROUND;
    card = NIGHT_CARD;
    ink = NIGHT_INK;
    muted = NIGHT_MUTED;
    accentText = readableOn(base.accentBright, [ground, card], "#ffffff");
    primary = base.accentBright;
    onPrimary = base.onBright;
    wash = mixHex(base.accentBright, "#1a1f33", 12);
    line = "rgba(255, 255, 255, 0.12)";
    bar = base.accentBright;
  } else {
    const spec = LIGHT[style];
    ground = mixHex(accent, spec.ground[1], spec.ground[0]);
    card = spec.card;
    ink = INK;
    muted = MUTED;
    accentText = readableOn(base.accentStrong, [ground, card], "#000000");
    primary = base.accentStrong;
    onPrimary = "#ffffff";
    wash = mixHex(accent, card, 8);
    line = style === "ELEGANT" ? mixHex(accent, "#ffffff", 30) : "rgba(15, 23, 42, 0.1)";
    bar = base.accentStrong;
  }
  return {
    style,
    accent,
    ground,
    card,
    ink,
    muted,
    accentText,
    primary,
    onPrimary,
    wash,
    line,
    bar,
    cssVars: {
      ...base.cssVars,
      "--cg-accent": accent,
      "--cg-ground": ground,
      "--cg-card": card,
      "--cg-ink": ink,
      "--cg-muted": muted,
      "--cg-accent-text": accentText,
      "--cg-primary": primary,
      "--cg-on-primary": onPrimary,
      "--cg-wash": wash,
      "--cg-line": line,
      "--cg-bar": bar,
      "--cg-title-font": fontFamilyOf(input.fontStyle),
      "--color-primary": primary,
      "--color-primary-foreground": onPrimary,
      "--color-ring": primary
    } as CSSProperties
  };
}
