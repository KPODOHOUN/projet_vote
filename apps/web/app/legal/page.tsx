"use client";

import { useI18n } from "../../lib/i18n-provider";
import { LEGAL_ENTITY } from "../../lib/legal-entity";
import { LegalDoc, type LegalSection } from "../../components/legal-doc";

export default function LegalPage() {
  const { locale } = useI18n();
  const isEn = locale === "en";
  // Information non encore fournie par l'exploitant : dit tel quel, jamais inventé.
  const pending = isEn ? "Published before the opening to the public." : "Publié avant l'ouverture au public.";
  const row = (label: string, value: string | null) => (
    <div className="grid gap-1 border-b border-border py-3 sm:grid-cols-[200px_minmax(0,1fr)]">
      <dt className="font-semibold text-slate-900">{label}</dt>
      <dd className={value ? "text-slate-700" : "italic text-slate-600"}>{value ?? pending}</dd>
    </div>
  );

  const sections: LegalSection[] = [
    {
      id: "editeur",
      title: isEn ? "Publisher" : "Éditeur",
      body: (
        <dl className="border-t border-border">
          {row(isEn ? "Name" : "Nom ou raison sociale", LEGAL_ENTITY.name)}
          {row(isEn ? "Legal form and registration" : "Forme et immatriculation", LEGAL_ENTITY.registration)}
          {row(isEn ? "Registered office" : "Siège", LEGAL_ENTITY.address)}
          {row(isEn ? "Publication director" : "Directeur de la publication", LEGAL_ENTITY.director)}
          {row("Contact", LEGAL_ENTITY.contactEmail)}
        </dl>
      )
    },
    {
      id: "hebergement",
      title: isEn ? "Hosting" : "Hébergement",
      body: <dl className="border-t border-border">{row(isEn ? "Host" : "Hébergeur", LEGAL_ENTITY.host)}</dl>
    },
    {
      id: "service",
      title: isEn ? "The service" : "Le service",
      body: (
        <p>
          {isEn
            ? "SHADOMA is a platform for paid-vote contests, ticket sales and money pots, paid by Mobile Money. The money rules are published on the Fees and money page."
            : "SHADOMA est une plateforme de concours à votes payants, de billetterie et de cagnottes, payés par Mobile Money. Les règles d'argent sont publiées sur la page Tarifs et argent."}
        </p>
      )
    },
    {
      id: "propriete",
      title: isEn ? "Intellectual property" : "Propriété intellectuelle",
      body: (
        <p>
          {isEn
            ? "The SHADOMA name, logo and interface belong to the publisher. Contest pages, money pots, logos and photos belong to the people who publish them, who guarantee they have the right to do so."
            : "Le nom, le logo et l'interface SHADOMA appartiennent à l'éditeur. Les pages de concours, les cagnottes, les logos et les photos appartiennent aux personnes qui les publient, qui garantissent en avoir le droit."}
        </p>
      )
    },
    {
      id: "signalement",
      title: isEn ? "Report content" : "Signaler un contenu",
      body: (
        <p>
          {LEGAL_ENTITY.contactEmail
            ? isEn
              ? `To report an illegal content or a fake money pot, write to ${LEGAL_ENTITY.contactEmail} with the link of the page.`
              : `Pour signaler un contenu illégal ou une fausse cagnotte, écrivez à ${LEGAL_ENTITY.contactEmail} avec le lien de la page.`
            : isEn
              ? "To report an illegal content or a fake money pot, use the contact above with the link of the page."
              : "Pour signaler un contenu illégal ou une fausse cagnotte, utilisez le contact ci-dessus avec le lien de la page."}
        </p>
      )
    }
  ];

  return (
    <LegalDoc
      eyebrow={isEn ? "Legal" : "Légal"}
      title={isEn ? "Legal notice" : "Mentions légales"}
      updated={isEn ? "Last update: 7 December 2026" : "Dernière mise à jour : 7 décembre 2026"}
      tocLabel={isEn ? "Contents" : "Sommaire"}
      sections={sections}
    />
  );
}
