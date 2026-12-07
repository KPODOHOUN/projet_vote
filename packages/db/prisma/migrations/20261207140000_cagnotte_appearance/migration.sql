-- Apparence de la page publique d'une cagnotte (additif, sans perte) :
-- couleur (NULL = couleur du motif), style de page et police des titres.
CREATE TYPE "CagnottePageStyle" AS ENUM ('DOUX', 'FESTIF', 'ELEGANT', 'NUIT', 'WAX', 'SOBRE');

ALTER TABLE "Cagnotte"
  ADD COLUMN "themeColor" TEXT,
  ADD COLUMN "pageStyle" "CagnottePageStyle" NOT NULL DEFAULT 'DOUX',
  ADD COLUMN "fontStyle" "EventFontStyle" NOT NULL DEFAULT 'CLASSIQUE';
