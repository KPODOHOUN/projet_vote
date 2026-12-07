"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Jauge de collecte : se remplit une fois à l'affichage (pas d'animation si
 * l'utilisateur a demandé moins de mouvements). Sans objectif, une bande pleine
 * discrète rappelle que la collecte est ouverte. Couleurs de la cagnotte
 * (--cg-bar, --cg-wash) quand elles sont définies.
 */
export function ProgressGauge({
  percent,
  label,
  size = "lg",
  className
}: {
  percent: number | null;
  label: string;
  size?: "sm" | "lg";
  className?: string;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const target = percent ?? 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(target);
      return;
    }
    const frame = window.requestAnimationFrame(() => setShown(target));
    return () => window.cancelAnimationFrame(frame);
  }, [percent]);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
      className={cn("relative w-full overflow-hidden rounded-full bg-[var(--cg-wash,color-mix(in_srgb,var(--color-brand-100)_70%,transparent))]", size === "lg" ? "h-3.5" : "h-2", className)}
    >
      <div
        className={cn(
          "h-full rounded-full bg-[var(--cg-bar,var(--color-brand-600))] transition-[width] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          percent === null && "opacity-25"
        )}
        style={{ width: `${percent === null ? 100 : Math.max(shown, shown > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}
