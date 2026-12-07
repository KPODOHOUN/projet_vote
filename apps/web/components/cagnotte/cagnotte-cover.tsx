import { mixHex } from "@/lib/brand";
import { categoryMeta, coverSrc, type CagnotteCategory } from "@/lib/cagnottes";
import { cn } from "@/lib/utils";

/**
 * Couverture d'une cagnotte : la photo choisie par le créateur, sinon une
 * couverture dessinée propre au motif (dégradé, motif de points, grande icône),
 * à la couleur choisie par le créateur quand il en a une.
 * Décorative : le titre est toujours écrit à côté.
 */
export function CagnotteCover({
  category,
  coverImageUrl,
  className,
  iconSize = "lg",
  color
}: {
  category: CagnotteCategory;
  coverImageUrl: string | null;
  className?: string;
  iconSize?: "sm" | "lg";
  /** Couleur de la cagnotte ; absente : couleurs du motif. */
  color?: string | undefined;
}) {
  const meta = categoryMeta(category);
  const Icon = meta.icon;
  const src = coverSrc(coverImageUrl);
  const drawn = color ? `linear-gradient(135deg, ${mixHex(color, "#ffffff", 70)} 0%, ${color} 55%, ${mixHex(color, "#000000", 70)} 100%)` : meta.cover;
  return (
    <div aria-hidden="true" className={cn("relative overflow-hidden", className)} style={src ? undefined : { backgroundImage: drawn }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- image envoyée par le créateur (Cloudinary ou fichier SHADOMA)
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.22)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(115deg,transparent_20%,#000_80%)]" />
          <span className="pointer-events-none absolute -bottom-16 -left-10 size-56 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -right-8 -top-12 size-40 rounded-full border-[14px] border-white/10" />
          <Icon
            className={cn(
              "absolute text-white/90 drop-shadow-[0_8px_24px_rgba(15,23,42,0.35)]",
              iconSize === "lg" ? "bottom-6 right-6 size-20 sm:size-24" : "bottom-3 right-3 size-9"
            )}
            strokeWidth={1.4}
          />
        </>
      )}
    </div>
  );
}
