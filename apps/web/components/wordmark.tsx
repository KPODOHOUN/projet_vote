import Image from "next/image";

/**
 * Logo officiel SHADOMA (mot « SHAD◉MA », le O étant le symbole bouton power).
 * `tone="dark"` pour les fonds clairs (tracé noir), `tone="light"` pour les
 * fonds sombres (tracé blanc). La hauteur se pilote par `className`
 * (ex. `h-7`) ; la largeur suit le ratio natif 1030×168.
 */
export function Wordmark({
  tone = "dark",
  withSlogan = false,
  className = "h-7 w-auto",
  priority = false
}: {
  tone?: "dark" | "light";
  withSlogan?: boolean;
  className?: string;
  priority?: boolean;
}) {
  const variant = withSlogan ? "wordmark-slogan" : "wordmark";
  const file = `/brand/${variant}-${tone === "light" ? "blanc" : "noir"}.png`;
  const height = withSlogan ? 252 : 168;
  return (
    <Image
      src={file}
      alt="SHADOMA"
      width={1030}
      height={height}
      priority={priority}
      className={className}
      sizes="(max-width: 640px) 140px, 180px"
    />
  );
}
