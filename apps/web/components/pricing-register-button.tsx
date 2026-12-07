"use client";

import { useAuthModal } from "./auth/auth-modal-provider";

/** Bouton d'inscription de /pricing (la page elle-même est rendue côté serveur). */
export function PricingRegisterButton({ label }: { label: string }) {
  const { openAuth } = useAuthModal();
  return (
    <button
      type="button"
      onClick={() => openAuth("register")}
      className="inline-flex h-12 items-center rounded-lg bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {label}
    </button>
  );
}
