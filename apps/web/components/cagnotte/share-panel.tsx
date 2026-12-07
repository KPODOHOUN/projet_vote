"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, MessageCircle, QrCode } from "lucide-react";
import { getApiBaseUrl } from "@/lib/api-base-url";
import { publicCagnottePath } from "@/lib/cagnottes";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui";

/**
 * Partage d'une cagnotte : lien copié en un geste, envoi WhatsApp, QR code à
 * afficher ou télécharger (affiche, groupe, réunion de famille).
 */
export function SharePanel({
  slug,
  title,
  isEn,
  layout = "row",
  className
}: {
  slug: string;
  title: string;
  isEn: boolean;
  layout?: "row" | "grid";
  className?: string;
}) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);

  const url = `${origin}${publicCagnottePath(slug)}`;
  const qrUrl = `${getApiBaseUrl()}/public/cagnottes/${encodeURIComponent(slug)}/qr`;
  const whatsappText = isEn ? `Join the "${title}" money pot: ${url}` : `Participe à la cagnotte « ${title} » : ${url}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast.success(isEn ? "Link copied." : "Lien copié.");
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      showToast.error(isEn ? "Copy the link from the address bar." : "Copiez le lien depuis la barre d'adresse.");
    }
  };

  const action = cn(
    "inline-flex items-center justify-center rounded-xl border border-border bg-white font-semibold text-slate-900 transition-colors hover:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    layout === "grid" ? "min-h-16 flex-col gap-1 px-2 text-xs" : "min-h-11 gap-2 px-4 text-sm"
  );
  const download =
    "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className={cn(layout === "grid" ? "grid grid-cols-3 gap-2" : "flex flex-wrap gap-2", className)}>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(action, "border-[#25D366]/40 bg-[#25D366]/10 text-[#0b6b34] hover:border-[#25D366]")}
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        WhatsApp
      </a>
      <button type="button" onClick={copy} className={action}>
        {copied ? <Check className="size-4 text-emerald-600" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        {copied ? (isEn ? "Copied" : "Copié") : isEn ? "Copy link" : layout === "grid" ? "Copier" : "Copier le lien"}
      </button>
      <button type="button" onClick={() => setQrOpen(true)} className={action}>
        <QrCode className="size-4" aria-hidden="true" />
        QR code
      </button>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{isEn ? "QR code of the money pot" : "QR code de la cagnotte"}</DialogTitle>
            <DialogDescription>
              {isEn ? "Scanning it opens the page to contribute." : "En le scannant, on arrive sur la page pour participer."}
            </DialogDescription>
          </DialogHeader>
          <div className="mx-auto w-full max-w-[260px] rounded-2xl border border-border bg-white p-3 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- PNG généré par l'API */}
            <img src={qrUrl} alt={isEn ? `QR code to ${title}` : `QR code vers ${title}`} width={600} height={600} className="h-auto w-full" />
          </div>
          <a href={qrUrl} download={`cagnotte-${slug}-qr.png`} className={download}>
            <Download className="size-4" aria-hidden="true" />
            {isEn ? "Download the QR code" : "Télécharger le QR code"}
          </a>
        </DialogContent>
      </Dialog>
    </div>
  );
}
