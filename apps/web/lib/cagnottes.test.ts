import { test } from "node:test";
import * as assert from "node:assert/strict";
import { CATEGORIES, categoryMeta, commissionBpsFor, coverSrc, daysLeft, initials, newAttemptKey, progressPercent, timeAgo } from "./cagnottes";

test("jauge : pourcentage arrondi, borné à 100 %, absent sans objectif", () => {
  assert.equal(progressPercent(25_000, 100_000), 25);
  assert.equal(progressPercent(150_000, 100_000), 100);
  assert.equal(progressPercent(10_000, null), null);
  assert.equal(progressPercent(10_000, 0), null);
});

test("jours restants : arrondi au jour supérieur, 0 une fois la date passée, null sans date", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  assert.equal(daysLeft("2026-12-08T11:00:00Z", now), 1);
  assert.equal(daysLeft("2026-12-10T12:00:00Z", now), 3);
  assert.equal(daysLeft("2026-12-01T00:00:00Z", now), 0);
  assert.equal(daysLeft(null, now), null);
});

test("initiales : prénom et nom, une seule lettre pour un seul mot, vide sans nom", () => {
  assert.equal(initials("Awa Kossou"), "AK");
  assert.equal(initials("koffi"), "K");
  assert.equal(initials("Jean Marc  Dossou"), "JD");
  assert.equal(initials(null), "");
});

test("couverture : seules nos images et les images https sont affichées", () => {
  assert.equal(coverSrc("/api/v1/uploads/files/abc.webp"), "/api/v1/uploads/files/abc.webp");
  assert.equal(coverSrc("https://res.cloudinary.com/x/image/upload/a.jpg"), "https://res.cloudinary.com/x/image/upload/a.jpg");
  assert.equal(coverSrc("javascript:alert(1)"), null);
  assert.equal(coverSrc("http://exemple.com/a.png"), null);
  assert.equal(coverSrc(null), null);
});

test("motifs : neuf motifs, chacun avec libellés FR/EN et couverture ; motif inconnu → « Autre »", () => {
  assert.equal(CATEGORIES.length, 9);
  for (const c of CATEGORIES) {
    assert.ok(c.fr && c.en && c.cover.startsWith("linear-gradient"));
  }
  assert.equal(categoryMeta("UNKNOWN" as never).value, "OTHER");
});

test("tentative : clé unique de 32 caractères hexadécimaux, acceptée par l'API", () => {
  const a = newAttemptKey();
  const b = newAttemptKey();
  assert.match(a, /^[a-f0-9]{32}$/);
  assert.notEqual(a, b);
});

test("ancienneté : minutes, heures puis jours", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  assert.equal(timeAgo("2026-12-07T11:55:00Z", false, now), "il y a 5 min");
  assert.equal(timeAgo("2026-12-07T09:00:00Z", false, now), "il y a 3 h");
  assert.equal(timeAgo("2026-12-05T12:00:00Z", true, now), "2 d ago");
});

test("commission affichée au créateur : même barème que l'API (base, puis palier le plus haut atteint)", () => {
  const schedule = { baseBps: 1_500, tiers: [{ fromGoalCfa: 2_000_000, bps: 1_300 }, { fromGoalCfa: 5_000_000, bps: 1_000 }] };
  assert.equal(commissionBpsFor(null, schedule), 1_500);
  assert.equal(commissionBpsFor(1_999_999, schedule), 1_500);
  assert.equal(commissionBpsFor(2_000_000, schedule), 1_300);
  assert.equal(commissionBpsFor(8_000_000, schedule), 1_000);
  assert.equal(commissionBpsFor(8_000_000, { baseBps: 1_500, tiers: [] }), 1_500);
});
