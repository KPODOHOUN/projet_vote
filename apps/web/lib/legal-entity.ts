// lib/legal-entity.ts — Identité de l'éditeur affichée dans les mentions
// légales et les pages de confidentialité. Rien n'est inventé : chaque
// information vient d'une variable d'environnement publique (figée au build) ;
// tant qu'elle est vide, la page dit qu'elle n'est pas encore publiée.

const read = (value: string | undefined) => value?.trim() || null;

export const LEGAL_ENTITY = {
  /** Raison sociale ou nom de l'exploitant. */
  name: read(process.env.NEXT_PUBLIC_LEGAL_NAME),
  /** Forme juridique et numéros d'immatriculation (RCCM, IFU…). */
  registration: read(process.env.NEXT_PUBLIC_LEGAL_REGISTRATION),
  /** Adresse du siège. */
  address: read(process.env.NEXT_PUBLIC_LEGAL_ADDRESS),
  /** Directeur ou directrice de la publication. */
  director: read(process.env.NEXT_PUBLIC_LEGAL_DIRECTOR),
  /** Adresse e-mail de contact (support, données personnelles). */
  contactEmail: read(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
  /** Hébergeur : nom et adresse. */
  host: read(process.env.NEXT_PUBLIC_LEGAL_HOST)
};
