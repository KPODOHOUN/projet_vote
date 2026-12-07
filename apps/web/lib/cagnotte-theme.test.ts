import { test } from "node:test";
import * as assert from "node:assert/strict";
import { contrastRatio } from "./brand";
import { CATEGORIES } from "./cagnottes";
import {
  CAGNOTTE_PAGE_STYLES,
  CAGNOTTE_TEMPLATES,
  cagnotteTheme,
  defaultTemplateFor,
  templatesFor,
  templateMatches
} from "./cagnotte-theme";

const SAMPLE_COLORS = ["#ffffff", "#fef08a", "#d1d5db", "#000000", "#39ff14", "#f59e0b", "#14b8a6", "#e11d48", "#4f46e5"];

test("modèles : identifiants uniques, au moins deux par motif, couleurs hex valides", () => {
  const ids = new Set(CAGNOTTE_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, CAGNOTTE_TEMPLATES.length);
  for (const c of CATEGORIES) assert.ok(templatesFor(c.value).length >= 2, `motif ${c.value}`);
  for (const t of CAGNOTTE_TEMPLATES) {
    assert.match(t.color, /^#[0-9a-f]{6}$/i, t.id);
    assert.ok(CAGNOTTE_PAGE_STYLES.some((s) => s.value === t.pageStyle), t.id);
  }
});

test("modèle par défaut : le premier du motif ; un modèle est reconnu quand les trois choix correspondent", () => {
  const first = templatesFor("WEDDING")[0]!;
  assert.deepEqual(defaultTemplateFor("WEDDING"), first);
  assert.equal(templateMatches(first, { themeColor: first.color.toUpperCase(), pageStyle: first.pageStyle, fontStyle: first.fontStyle }), true);
  assert.equal(templateMatches(first, { themeColor: "#000000", pageStyle: first.pageStyle, fontStyle: first.fontStyle }), false);
});

test("lisibilité : texte, texte d'appui, accent et bouton lisibles (≥ 4,5:1) dans chaque style, pour toute couleur", () => {
  const colors = [...SAMPLE_COLORS, ...CAGNOTTE_TEMPLATES.map((t) => t.color)];
  for (const style of CAGNOTTE_PAGE_STYLES) {
    for (const color of colors) {
      const th = cagnotteTheme({ themeColor: color, category: "OTHER", pageStyle: style.value });
      const label = `${style.value} ${color}`;
      assert.ok(contrastRatio(th.ink, th.ground) >= 4.5, `encre ${label}`);
      assert.ok(contrastRatio(th.muted, th.ground) >= 4.5, `appui ${label}`);
      assert.ok(contrastRatio(th.accentText, th.ground) >= 4.5, `accent/fond ${label}`);
      assert.ok(contrastRatio(th.ink, th.card) >= 4.5, `encre/carte ${label}`);
      assert.ok(contrastRatio(th.accentText, th.card) >= 4.5, `accent/carte ${label}`);
      assert.ok(contrastRatio(th.onPrimary, th.primary) >= 4.5, `bouton ${label}`);
      assert.ok(contrastRatio(th.ink, th.wash) >= 4.5, `encre/encart ${label}`);
      assert.ok(contrastRatio(th.accentText, th.wash) >= 4.5 || contrastRatio(th.ink, th.wash) >= 4.5, `encart ${label}`);
    }
  }
});

test("couleur absente ou invalide : couleur du motif ; style inconnu : Doux", () => {
  const th = cagnotteTheme({ themeColor: null, category: "WEDDING", pageStyle: "DOUX" });
  assert.equal(th.accent, "#b45309");
  const bad = cagnotteTheme({ themeColor: "rouge", category: "FUNERAL", pageStyle: "INCONNU" });
  assert.equal(bad.accent, "#334155");
  assert.equal(bad.style, "DOUX");
});

test("fond jamais blanc pur dans les styles clairs : la couleur teinte la page", () => {
  for (const style of CAGNOTTE_PAGE_STYLES.filter((s) => s.value !== "NUIT")) {
    const th = cagnotteTheme({ themeColor: "#e11d48", category: "OTHER", pageStyle: style.value });
    assert.notEqual(th.ground.toLowerCase(), "#ffffff", style.value);
  }
});
