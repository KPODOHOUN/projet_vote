-- Commission des cagnottes (additif) : taux figé sur chaque cagnotte à sa
-- création, selon le barème réglé par les admins (15 % par défaut). Les
-- participations déjà prélevées ne sont pas recalculées.
ALTER TABLE "Cagnotte" ADD COLUMN "commissionBps" INTEGER NOT NULL DEFAULT 1500;
