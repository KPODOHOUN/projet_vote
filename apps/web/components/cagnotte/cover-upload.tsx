"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { getStoredToken } from "@/lib/auth";
import { uploadCandidatePhoto } from "@/lib/upload";

/**
 * Photo de couverture d'une cagnotte (facultative). Même envoi que les photos de
 * candidats : réduite dans le navigateur, puis Cloudinary s'il est configuré,
 * sinon enregistrée par l'API dans la base. Aucun service à installer.
 */
export function CoverUpload({
  value,
  onChange,
  onBusyChange,
  isEn
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  onBusyChange?: (busy: boolean) => void;
  isEn: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const token = getStoredToken();
    if (!token) return;
    setUploading(true);
    onBusyChange?.(true);
    setError("");
    try {
      onChange(await uploadCandidatePhoto(file, token));
    } catch (e) {
      setError(e instanceof Error ? e.message : isEn ? "Image upload failed." : "L'envoi de l'image a échoué.");
    } finally {
      setUploading(false);
      onBusyChange?.(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div>
      <span className="text-sm font-semibold text-slate-900">{isEn ? "Cover photo (optional)" : "Photo de couverture (facultative)"}</span>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          id="cover-file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <label
          htmlFor="cover-file"
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-slate-900 hover:border-slate-900"
        >
          {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
          {value ? (isEn ? "Change photo" : "Changer la photo") : isEn ? "Add a photo" : "Ajouter une photo"}
        </label>
        {value ? (
          <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <X className="size-4" aria-hidden="true" />
            {isEn ? "Remove" : "Retirer"}
          </button>
        ) : (
          <span className="text-sm text-slate-600">
            {isEn ? "JPEG, PNG or WebP. Without a photo, a cover in your colour is used." : "JPEG, PNG ou WebP. Sans photo, une couverture à votre couleur est utilisée."}
          </span>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
