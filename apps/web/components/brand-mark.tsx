import Image from "next/image";

/**
 * Symbole seul de la marque SHADOMA (bouton power orange, fond transparent).
 * Pour les espaces carrés : sidebar repliée, avatar, favicon applicatif.
 * Taille pilotée par `className` (ex. `h-8 w-8`).
 */
export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <Image
      src="/brand/symbol.svg"
      alt="SHADOMA"
      width={64}
      height={64}
      className={className}
    />
  );
}
