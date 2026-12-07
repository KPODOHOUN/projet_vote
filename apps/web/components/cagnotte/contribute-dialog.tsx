"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Heart, Loader2, Smartphone, XCircle } from "lucide-react";
import { ApiError } from "@/lib/api";
import { cagnotteApi, newAttemptKey, type ContributionStatus, type PublicCagnotte } from "@/lib/cagnottes";
import { formatCfa } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { MOBILE_NETWORKS } from "@/lib/mobile-networks";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui";
import { SharePanel } from "./share-panel";

const OPERATOR_LOGOS: Record<string, { src: string; width: number; height: number; tile: string }> = {
  mtn: { src: "/landing/operators/mtn.svg", width: 567, height: 283, tile: "bg-[#ffcb05]" },
  moov: { src: "/landing/operators/moov.png", width: 244, height: 115, tile: "bg-[#0055bb]" },
  celtiis: { src: "/landing/operators/celtiis-wordmark.svg", width: 38, height: 20, tile: "bg-[#1d3d70]" }
};

/** Suivi d'un paiement : relecture côté serveur toutes les 3 s, pendant 3 minutes au plus. */
const POLL_EVERY_MS = 3_000;
const POLL_FOR_MS = 180_000;

type Step = "form" | "waiting" | ContributionStatus;

export function ContributeDialog({
  cagnotte,
  open,
  onOpenChange,
  onConfirmed,
  locale
}: {
  cagnotte: PublicCagnotte;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed: () => void;
  locale: Locale;
}) {
  const isEn = locale === "en";
  const [amount, setAmount] = useState<number | null>(cagnotte.suggestedAmounts[1] ?? cagnotte.suggestedAmounts[0] ?? null);
  const [custom, setCustom] = useState("");
  const [phone, setPhone] = useState("");
  const [network, setNetwork] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const attemptKey = useRef(newAttemptKey());
  const poller = useRef<number | null>(null);

  const effectiveAmount = custom.trim() ? Number.parseInt(custom.replace(/\D/g, ""), 10) || 0 : amount ?? 0;
  const amountValid = effectiveAmount >= cagnotte.minAmountCfa && effectiveAmount <= cagnotte.maxAmountCfa;
  const canSubmit = amountValid && phone.replace(/\D/g, "").length >= 8 && network !== "" && !submitting;
  const cfa = (v: number) => formatCfa(v, locale);

  const stopPolling = () => {
    if (poller.current) window.clearTimeout(poller.current);
    poller.current = null;
  };
  useEffect(() => stopPolling, []);

  // Nouvelle ouverture après un paiement terminé : formulaire propre, nouvelle tentative.
  useEffect(() => {
    if (open && step !== "form" && step !== "waiting") {
      setStep("form");
      setError("");
      attemptKey.current = newAttemptKey();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement à l'ouverture
  }, [open]);

  const poll = (transactionId: string, statusToken: string, startedAt: number) => {
    poller.current = window.setTimeout(async () => {
      try {
        const res = await cagnotteApi.status(transactionId, statusToken);
        if (res.status === "successful" || res.status === "failed" || res.status === "expired") {
          setStep(res.status);
          if (res.status === "successful") onConfirmed();
          return;
        }
      } catch {
        // Réseau instable : on réessaie au tour suivant.
      }
      if (Date.now() - startedAt > POLL_FOR_MS) {
        setStep("expired");
        return;
      }
      poll(transactionId, statusToken, startedAt);
    }, POLL_EVERY_MS);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await cagnotteApi.contribute(cagnotte.slug, {
        amountCfa: effectiveAmount,
        ...(name.trim() && !anonymous ? { displayName: name.trim() } : {}),
        ...(message.trim() ? { message: message.trim() } : {}),
        isAnonymous: anonymous,
        payerPhone: phone.trim(),
        operator: network,
        idempotencyKey: attemptKey.current
      });
      if (res.status === "successful") {
        setStep("successful");
        onConfirmed();
      } else if (res.status === "failed" || res.status === "expired") {
        setStep(res.status);
      } else {
        setStep("waiting");
        poll(res.transactionId, res.statusToken, Date.now());
      }
    } catch (caught) {
      setError(
        caught instanceof ApiError || caught instanceof Error
          ? caught.message
          : isEn
            ? "The payment could not be started. Try again."
            : "Le paiement n'a pas pu démarrer. Réessayez."
      );
      // Une erreur avant tout paiement : la tentative suivante repart d'une clé neuve.
      attemptKey.current = newAttemptKey();
    } finally {
      setSubmitting(false);
    }
  };

  const retry = () => {
    stopPolling();
    attemptKey.current = newAttemptKey();
    setStep("form");
  };

  // Seulement les réseaux que le prestataire en service sait débiter.
  const networks = useMemo(() => {
    const accepted = cagnotte.paymentNetworks?.length ? new Set(cagnotte.paymentNetworks) : null;
    return MOBILE_NETWORKS.filter((n) => !accepted || accepted.has(n.value)).map((n) => ({
      value: n.value,
      label: n.label,
      logo: OPERATOR_LOGOS[n.value]
    }));
  }, [cagnotte.paymentNetworks]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && step === "waiting") return; // on ne ferme pas en plein paiement
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={step !== "waiting"}
        className="bottom-0 top-auto max-h-[94dvh] translate-y-0 gap-5 overflow-y-auto rounded-b-none rounded-t-3xl p-5 sm:bottom-auto sm:top-[50%] sm:max-w-md sm:translate-y-[-50%] sm:rounded-3xl sm:p-7"
      >
        {step === "form" ? (
          <form onSubmit={submit} className="grid gap-5" noValidate>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-xl font-extrabold tracking-tight">
                {isEn ? "Contribute to the money pot" : "Participer à la cagnotte"}
              </DialogTitle>
              <DialogDescription>{cagnotte.title}</DialogDescription>
            </DialogHeader>

            <fieldset className="grid gap-2.5">
              <legend className="mb-2.5 text-sm font-semibold text-slate-900">{isEn ? "Amount" : "Montant"}</legend>
              <div className="grid grid-cols-2 gap-2">
                {cagnotte.suggestedAmounts.map((value) => {
                  const active = !custom.trim() && amount === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setAmount(value);
                        setCustom("");
                      }}
                      className={cn(
                        "min-h-12 rounded-xl border px-3 font-display text-base font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active ? "border-brand-600 bg-brand-600 text-white" : "border-border bg-white text-slate-900 hover:border-brand-400"
                      )}
                    >
                      {cfa(value)}
                    </button>
                  );
                })}
              </div>
              <label className="grid gap-1.5 text-sm">
                <span className="text-slate-600">{isEn ? "Another amount (CFA)" : "Autre montant (F CFA)"}</span>
                <input
                  inputMode="numeric"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value.replace(/[^\d\s]/g, ""))}
                  placeholder={isEn ? `From ${cfa(cagnotte.minAmountCfa)}` : `À partir de ${cfa(cagnotte.minAmountCfa)}`}
                  className="h-12 rounded-xl border border-input bg-white px-4 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              </label>
              {custom.trim() && !amountValid ? (
                <p className="text-sm text-destructive">
                  {isEn
                    ? `Between ${cfa(cagnotte.minAmountCfa)} and ${cfa(cagnotte.maxAmountCfa)}.`
                    : `Entre ${cfa(cagnotte.minAmountCfa)} et ${cfa(cagnotte.maxAmountCfa)}.`}
                </p>
              ) : null}
            </fieldset>

            <div className="grid gap-3">
              <label className="grid gap-1.5 text-sm">
                <span className="font-semibold text-slate-900">{isEn ? "Your Mobile Money number" : "Votre numéro Mobile Money"}</span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+229 01 97 00 00 00"
                  className="h-12 rounded-xl border border-input bg-white px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              </label>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold text-slate-900">{isEn ? "Network" : "Réseau"}</legend>
                <div className={cn("grid gap-2", networks.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
                  {networks.map((n) => {
                    const active = network === n.value;
                    return (
                      <button
                        key={n.value}
                        type="button"
                        aria-pressed={active}
                        aria-label={n.label}
                        onClick={() => setNetwork(n.value)}
                        className={cn(
                          "grid h-12 place-items-center rounded-xl ring-offset-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          n.logo?.tile ?? "bg-slate-100",
                          active ? "ring-2 ring-brand-600" : "opacity-80 hover:opacity-100"
                        )}
                      >
                        {n.logo ? (
                          <Image src={n.logo.src} alt="" width={n.logo.width} height={n.logo.height} unoptimized className="h-6 w-auto" />
                        ) : (
                          <span className="font-bold">{n.label}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <div className="grid gap-3 rounded-2xl bg-slate-50 p-4">
              <label className="grid gap-1.5 text-sm">
                <span className="text-slate-600">{isEn ? "Your name (optional)" : "Votre nom (facultatif)"}</span>
                <input
                  value={name}
                  disabled={anonymous}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 rounded-xl border border-input bg-white px-4 outline-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-slate-600">{isEn ? "A few words (optional)" : "Un petit mot (facultatif)"}</span>
                <textarea
                  value={message}
                  maxLength={280}
                  rows={2}
                  onChange={(e) => setMessage(e.target.value)}
                  className="resize-none rounded-xl border border-input bg-white px-4 py-2.5 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-900">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="size-5 rounded border-input accent-[var(--color-brand-600)]"
                />
                {isEn ? "Contribute anonymously" : "Participer anonymement"}
              </label>
            </div>

            {error ? (
              <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-base font-bold text-white shadow-[0_12px_28px_-12px_rgba(79,70,229,0.8)] transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {submitting ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Heart className="size-5" aria-hidden="true" />}
              {isEn ? `Contribute ${amountValid ? cfa(effectiveAmount) : ""}` : `Participer ${amountValid ? `· ${cfa(effectiveAmount)}` : ""}`}
            </button>
            <p className="-mt-2 text-center text-xs text-slate-500">
              {isEn
                ? "You confirm the payment on your phone. Paid with Mobile Money via SHADOMA."
                : "Vous validez le paiement sur votre téléphone. Paiement Mobile Money encaissé par SHADOMA."}
            </p>
          </form>
        ) : step === "waiting" || step === "pending" ? (
          <div className="grid justify-items-center gap-4 py-6 text-center" role="status" aria-live="polite">
            <span className="relative grid size-20 place-items-center rounded-full bg-brand-50 text-brand-700">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand-200/60 motion-reduce:hidden" />
              <Smartphone className="relative size-9" aria-hidden="true" />
            </span>
            <DialogTitle className="font-display text-xl font-extrabold">{isEn ? "Confirm on your phone" : "Validez sur votre téléphone"}</DialogTitle>
            <DialogDescription className="max-w-xs">
              {isEn
                ? `A ${cfa(effectiveAmount)} payment request was sent. Enter your Mobile Money PIN to confirm.`
                : `Une demande de ${cfa(effectiveAmount)} vient d'être envoyée. Saisissez votre code Mobile Money pour la valider.`}
            </DialogDescription>
            <p className="inline-flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {isEn ? "This page updates by itself." : "Cette page se met à jour toute seule."}
            </p>
          </div>
        ) : step === "successful" ? (
          <div className="grid justify-items-center gap-4 py-4 text-center" role="status" aria-live="polite">
            <span className="grid size-20 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-11" aria-hidden="true" />
            </span>
            <DialogTitle className="font-display text-2xl font-extrabold">{isEn ? "Thank you!" : "Merci !"}</DialogTitle>
            <DialogDescription className="max-w-xs text-base">
              {isEn
                ? `Your ${cfa(effectiveAmount)} contribution has been received.`
                : `Votre participation de ${cfa(effectiveAmount)} est bien arrivée.`}
            </DialogDescription>
            <p className="text-sm font-semibold text-slate-900">{isEn ? "Share it to help even more" : "Partagez-la pour aider encore plus"}</p>
            <SharePanel slug={cagnotte.slug} title={cagnotte.title} isEn={isEn} layout="grid" className="w-full" />
            <button type="button" onClick={() => onOpenChange(false)} className="min-h-11 text-sm font-semibold text-brand-700 hover:underline">
              {isEn ? "Back to the money pot" : "Revenir à la cagnotte"}
            </button>
          </div>
        ) : (
          <div className="grid justify-items-center gap-4 py-6 text-center" role="alert">
            <span className="grid size-20 place-items-center rounded-full bg-red-50 text-red-600">
              <XCircle className="size-11" aria-hidden="true" />
            </span>
            <DialogTitle className="font-display text-xl font-extrabold">
              {step === "expired"
                ? isEn ? "The request expired" : "La demande a expiré"
                : isEn ? "Payment not completed" : "Paiement non abouti"}
            </DialogTitle>
            <DialogDescription className="max-w-xs">
              {isEn
                ? "Nothing was charged. Check your balance and number, then try again."
                : "Rien n'a été débité. Vérifiez votre solde et votre numéro, puis réessayez."}
            </DialogDescription>
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-12 items-center justify-center rounded-2xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isEn ? "Try again" : "Réessayer"}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
