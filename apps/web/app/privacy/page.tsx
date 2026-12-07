"use client";

import Link from "next/link";
import { useI18n } from "../../lib/i18n-provider";
import { LEGAL_ENTITY } from "../../lib/legal-entity";
import { LegalDoc, type LegalSection } from "../../components/legal-doc";

export default function PrivacyPage() {
  const { locale } = useI18n();
  const isEn = locale === "en";
  const link = (href: string, label: string) => (
    <Link href={href} className="font-semibold text-brand-700 underline-offset-4 hover:underline">
      {label}
    </Link>
  );

  const sections: LegalSection[] = [
    {
      id: "responsable",
      title: isEn ? "Who is responsible" : "Responsable du traitement",
      body: (
        <p>
          {LEGAL_ENTITY.name ?? "SHADOMA"}
          {isEn ? ", whose details are given in the " : ", dont les coordonnées figurent dans les "}
          {link("/legal", isEn ? "legal notice" : "mentions légales")}.
          {LEGAL_ENTITY.contactEmail ? (isEn ? ` Contact: ${LEGAL_ENTITY.contactEmail}.` : ` Contact : ${LEGAL_ENTITY.contactEmail}.`) : ""}
        </p>
      )
    },
    {
      id: "donnees",
      title: isEn ? "What we collect" : "Données collectées",
      body: (
        <ul>
          <li>
            <strong>{isEn ? "Organizers and creators" : "Organisateurs et créateurs"}</strong>
            {isEn
              ? ": e-mail, name, password (stored only as a hash), team members invited, Mobile Money withdrawal number (stored encrypted), contests, money pots and images you upload."
              : " : e-mail, nom, mot de passe (enregistré uniquement sous forme chiffrée irréversible), membres d'équipe invités, numéro Mobile Money de retrait (enregistré chiffré), concours, cagnottes et images que vous envoyez."}
          </li>
          <li>
            <strong>{isEn ? "People who pay" : "Personnes qui paient"}</strong>
            {isEn
              ? ": the phone number and network used for the Mobile Money request, sent to the payment provider, and the amount paid."
              : " : le numéro de téléphone et le réseau utilisés pour la demande Mobile Money, transmis au prestataire de paiement, et le montant payé."}
          </li>
          <li>
            <strong>{isEn ? "Ticket holders" : "Détenteurs de billets"}</strong>
            {isEn ? ": the name, phone and e-mail given at purchase, used to issue and check the ticket." : " : le nom, le téléphone et l'e-mail donnés à l'achat, pour émettre et contrôler le billet."}
          </li>
          <li>
            <strong>{isEn ? "Money pot contributors" : "Participants aux cagnottes"}</strong>
            {isEn
              ? ": the name shown and the message, if you give them. If you choose to stay anonymous, your name is not recorded at all."
              : " : le nom affiché et le message, si vous les donnez. Si vous choisissez l'anonymat, votre nom n'est pas enregistré du tout."}
          </li>
          <li>
            <strong>{isEn ? "Technical data" : "Données techniques"}</strong>
            {isEn
              ? ": security logs, a record of sensitive actions (audit), the IP address for abuse limits, and error reports."
              : " : journaux de sécurité, trace des actions sensibles (audit), adresse IP pour limiter les abus, et rapports d'erreurs."}
          </li>
        </ul>
      )
    },
    {
      id: "usages",
      title: isEn ? "Why" : "Pourquoi",
      body: (
        <ul>
          <li>{isEn ? "To run your account, your contests, ticket offices and money pots." : "Faire fonctionner votre compte, vos concours, billetteries et cagnottes."}</li>
          <li>{isEn ? "To confirm payments, credit balances and process withdrawals." : "Confirmer les paiements, créditer les soldes et traiter les retraits."}</li>
          <li>{isEn ? "To prevent fraud and secure the platform." : "Prévenir la fraude et sécuriser la plateforme."}</li>
          <li>{isEn ? "To meet legal and accounting obligations." : "Respecter les obligations légales et comptables."}</li>
          <li>{isEn ? "To measure the use of the site, only if you accept it in the cookie settings." : "Mesurer l'usage du site, seulement si vous l'acceptez dans les réglages des cookies."}</li>
        </ul>
      )
    },
    {
      id: "destinataires",
      title: isEn ? "Who receives it" : "Destinataires",
      body: (
        <>
          <p>{isEn ? "Your data is not sold. It is shared only with the service providers needed to run the platform:" : "Vos données ne sont pas vendues. Elles sont partagées uniquement avec les prestataires nécessaires au service :"}</p>
          <ul>
            <li>{isEn ? "the payment provider and the Mobile Money operators, for payments;" : "le prestataire de paiement et les opérateurs Mobile Money, pour les paiements ;"}</li>
            <li>{isEn ? "the e-mail sending service, for codes, invitations and tickets;" : "le service d'envoi d'e-mails, pour les codes, invitations et billets ;"}</li>
            <li>{isEn ? "the image hosting service, when it is enabled;" : "le service d'hébergement d'images, quand il est activé ;"}</li>
            <li>{isEn ? "the error monitoring service and the hosting provider." : "le service de suivi des erreurs et l'hébergeur."}</li>
          </ul>
          <p>{isEn ? "The organizer of a contest or the creator of a money pot sees the contributions and ticket holders that concern them." : "L'organisateur d'un concours ou le créateur d'une cagnotte voit les participations et les détenteurs de billets qui le concernent."}</p>
        </>
      )
    },
    {
      id: "conservation",
      title: isEn ? "How long" : "Durées de conservation",
      body: (
        <ul>
          <li>{isEn ? "Account data: as long as the account exists." : "Données du compte : tant que le compte existe."}</li>
          <li>{isEn ? "Payments, withdrawals and their audit trail: for the period required by accounting and legal obligations, even after the account is deleted." : "Paiements, retraits et leur trace d'audit : pendant la durée exigée par les obligations comptables et légales, même après la suppression du compte."}</li>
          <li>{isEn ? "Audience measurement: 90 days at most." : "Mesure d'audience : 90 jours au plus."}</li>
        </ul>
      )
    },
    {
      id: "securite",
      title: isEn ? "Security" : "Sécurité",
      body: (
        <p>
          {isEn
            ? "Exchanges are encrypted (HTTPS). Passwords are never stored in clear, withdrawal numbers are encrypted, and every sensitive action (withdrawal, change of rate, change of number) is recorded."
            : "Les échanges sont chiffrés (HTTPS). Les mots de passe ne sont jamais enregistrés en clair, les numéros de retrait sont chiffrés, et chaque action sensible (retrait, changement de taux, changement de numéro) est tracée."}
        </p>
      )
    },
    {
      id: "droits",
      title: isEn ? "Your rights" : "Vos droits",
      body: (
        <>
          <p>
            {isEn
              ? "You can access, correct, export or delete your data. From your account you can download your data and ask for the deletion of your account."
              : "Vous pouvez accéder à vos données, les corriger, les exporter ou les supprimer. Depuis votre compte, vous pouvez télécharger vos données et demander la suppression de votre compte."}
          </p>
          <p>
            {LEGAL_ENTITY.contactEmail
              ? isEn
                ? `For any other request, write to ${LEGAL_ENTITY.contactEmail}.`
                : `Pour toute autre demande, écrivez à ${LEGAL_ENTITY.contactEmail}.`
              : isEn
                ? "For any other request, use the contact given in the legal notice."
                : "Pour toute autre demande, utilisez le contact indiqué dans les mentions légales."}
          </p>
        </>
      )
    },
    {
      id: "cookies",
      title: "Cookies",
      body: <p>{isEn ? <>Cookies are described on the {link("/cookies", "cookies")} page.</> : <>Les cookies sont décrits sur la page {link("/cookies", "cookies")}.</>}</p>
    }
  ];

  return (
    <LegalDoc
      eyebrow={isEn ? "Legal" : "Légal"}
      title={isEn ? "Privacy policy" : "Politique de confidentialité"}
      updated={isEn ? "Last update: 7 December 2026" : "Dernière mise à jour : 7 décembre 2026"}
      tocLabel={isEn ? "Contents" : "Sommaire"}
      sections={sections}
    />
  );
}
