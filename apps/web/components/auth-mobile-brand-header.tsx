import Link from "next/link";
import { Wordmark } from "./wordmark";

type AuthMobileBrandHeaderProps = {
  className?: string;
};

/** Logo officiel SHADOMA (sur fond clair des écrans d'auth). */
export function AuthMobileBrandHeader({ className = "" }: AuthMobileBrandHeaderProps) {
  return (
    <div className={className}>
      <Link href="/" className="inline-flex min-h-11 items-center" aria-label="SHADOMA">
        <Wordmark tone="dark" className="h-7 w-auto" />
      </Link>
    </div>
  );
}
