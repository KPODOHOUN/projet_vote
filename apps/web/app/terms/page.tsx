"use client";

import Link from "next/link";
import { useI18n } from "../../lib/i18n-provider";
import { LegalDoc, type LegalSection } from "../../components/legal-doc";

export default function TermsPage() {
  const { locale } = useI18n();
  const isEn = locale === "en";
  const pricing = (
    <Link href="/pricing" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
      {isEn ? "Fees and money" : "Tarifs et argent"}
    </Link>
  );

  const sections: LegalSection[] = [
    {
      id: "objet",
      title: isEn ? "Purpose" : "Objet",
      body: (
        <p>
          {isEn
            ? "SHADOMA lets organizers run paid-vote contests, sell tickets and open money pots, with payments made by Mobile Money. These terms apply to everyone who uses the platform: organizers and money pot creators, members of their team, and the public who votes, buys a ticket or contributes. Using the platform means accepting them."
            : "SHADOMA permet d'organiser des concours à votes payants, de vendre des billets et d'ouvrir des cagnottes, avec des paiements par Mobile Money. Ces conditions s'appliquent à toute personne qui utilise la plateforme : organisateurs et créateurs de cagnottes, membres de leur équipe, et public qui vote, achète un billet ou participe. Utiliser la plateforme vaut acceptation de ces conditions."}
        </p>
      )
    },
    {
      id: "comptes",
      title: isEn ? "Accounts" : "Comptes",
      body: (
        <ul>
          <li>{isEn ? "An account is needed to create a contest, a ticket office or a money pot. The public needs no account." : "Un compte est nécessaire pour créer un concours, une billetterie ou une cagnotte. Le public n'a pas besoin de compte."}</li>
          <li>{isEn ? "You confirm your e-mail address, give accurate information and keep your password to yourself." : "Vous confirmez votre adresse e-mail, donnez des informations exactes et gardez votre mot de passe pour vous."}</li>
          <li>{isEn ? "You are responsible for what is done from your account and by the team members you invite." : "Vous êtes responsable de ce qui est fait depuis votre compte et par les membres d'équipe que vous invitez."}</li>
        </ul>
      )
    },
    {
      id: "concours",
      title: isEn ? "Contests and paid votes" : "Concours et votes payants",
      body: (
        <ul>
          <li>{isEn ? "Before a contest goes online, the organizer signs a contract that sets the commission rate and the reserve for that contest. They no longer change afterwards." : "Avant la mise en ligne d'un concours, l'organisateur signe un contrat qui fixe le taux de commission et la réserve de ce concours. Ils ne changent plus ensuite."}</li>
          <li>{isEn ? "A vote counts only once the payment provider has confirmed the payment to SHADOMA. A confirmed vote is final: it is not cancelled or credited back automatically, including if the contest is closed or cancelled." : "Un vote ne compte qu'une fois le paiement confirmé à SHADOMA par le prestataire. Un vote confirmé est définitif : il n'est ni annulé ni recrédité automatiquement, y compris si le concours est clôturé ou annulé."}</li>
          <li>{isEn ? "The organizer is responsible for the contest: its rules, candidates, prizes, the consent of the people shown, and compliance with local law." : "L'organisateur est responsable du concours : son règlement, ses candidats, ses lots, l'accord des personnes présentées et le respect de la loi locale."}</li>
        </ul>
      )
    },
    {
      id: "billets",
      title: isEn ? "Tickets" : "Billetterie",
      body: (
        <ul>
          <li>{isEn ? "A ticket is issued only after its payment is confirmed. An unpaid reservation expires." : "Un billet n'est émis qu'après confirmation de son paiement. Une réservation non payée expire."}</li>
          <li>{isEn ? "Each ticket gives one entry: once scanned, it cannot be used again." : "Chaque billet donne une seule entrée : une fois scanné, il ne peut plus servir."}</li>
          <li>{isEn ? "The organizer is responsible for the event itself (date, place, access, cancellation). Any request about a ticket goes to the organizer." : "L'organisateur est responsable de l'événement lui-même (date, lieu, accès, annulation). Toute demande sur un billet s'adresse à l'organisateur."}</li>
        </ul>
      )
    },
    {
      id: "cagnottes",
      title: isEn ? "Money pots" : "Cagnottes",
      body: (
        <ul>
          <li>{isEn ? "The creator describes truthfully what the money is for and uses it for that purpose. The creator alone is responsible for this use." : "Le créateur décrit honnêtement à quoi servira l'argent et l'utilise dans ce but. Il est seul responsable de cet usage."}</li>
          <li>{isEn ? "A contribution is a voluntary gift. Once confirmed, it is not refunded automatically. Any request goes to the creator." : "Une participation est un don volontaire. Une fois confirmée, elle n'est pas remboursée automatiquement. Toute demande s'adresse au créateur."}</li>
          <li>{isEn ? "A contributor may stay anonymous: the name is then not recorded." : "Un participant peut rester anonyme : son nom n'est alors pas enregistré."}</li>
          <li>{isEn ? "The creator can close the money pot at any time; no further contribution is then accepted. Money already received stays in the creator's balance." : "Le créateur peut clôturer la cagnotte à tout moment ; plus aucune participation n'est alors acceptée. L'argent déjà reçu reste dans son solde."}</li>
        </ul>
      )
    },
    {
      id: "argent",
      title: isEn ? "Commission, balance and withdrawals" : "Commission, solde et retraits",
      body: (
        <>
          <p>{isEn ? <>All rates and rules in force are published on the {pricing} page. In short:</> : <>Tous les taux et règles en vigueur sont publiés sur la page {pricing}. En résumé :</>}</p>
          <ul>
            <li>{isEn ? "SHADOMA keeps a percentage of the total amount collected (votes, tickets or money pot), payment provider fees included. In practice it is taken as each payment is confirmed and rounded down to the franc, in your favour. Nothing is charged to create an account, a contest or a money pot." : "SHADOMA garde un pourcentage du montant total collecté (votes, billets ou cagnotte), frais du prestataire inclus. En pratique, il est retenu à la confirmation de chaque paiement et arrondi au franc inférieur, en votre faveur. Rien n'est facturé pour créer un compte, un concours ou une cagnotte."}</li>
            <li>{isEn ? "For contests, part of your share is held in reserve until after the contest closes. For money pots, your share is available right away." : "Pour les concours, une partie de votre part est mise en réserve jusqu'après la clôture. Pour les cagnottes, votre part est disponible tout de suite."}</li>
            <li>{isEn ? "Withdrawals are requested from the available balance, to the registered Mobile Money number, and checked by a SHADOMA administrator. There is no automatic transfer and no withdrawal fee." : "Les retraits sont demandés sur le disponible, vers le numéro Mobile Money enregistré, et vérifiés par un administrateur SHADOMA. Il n'y a ni virement automatique ni frais de retrait."}</li>
            <li>{isEn ? "SHADOMA may refuse or delay a withdrawal while checking a suspected fraud. A refused amount goes back to the available balance." : "SHADOMA peut refuser ou retarder un retrait le temps de vérifier un soupçon de fraude. Un montant refusé revient dans le disponible."}</li>
          </ul>
        </>
      )
    },
    {
      id: "contenus",
      title: isEn ? "Content and images" : "Contenus et images",
      body: (
        <ul>
          <li>{isEn ? "You only publish texts, logos and photos that you have the right to use, and with the consent of the people shown." : "Vous ne publiez que des textes, logos et photos que vous avez le droit d'utiliser, avec l'accord des personnes représentées."}</li>
          <li>{isEn ? "Content that is illegal, hateful, misleading or that infringes someone's rights is forbidden. SHADOMA may remove it." : "Les contenus illégaux, haineux, trompeurs ou portant atteinte aux droits d'autrui sont interdits. SHADOMA peut les retirer."}</li>
        </ul>
      )
    },
    {
      id: "fraude",
      title: isEn ? "Fraud and suspension" : "Fraude et suspension",
      body: (
        <p>
          {isEn
            ? "SHADOMA may suspend an account, a contest or a money pot in case of fraud, fake fundraising, payment abuse, breach of these terms or threat to the security of the platform."
            : "SHADOMA peut suspendre un compte, un concours ou une cagnotte en cas de fraude, de fausse collecte, d'abus de paiement, de non-respect de ces conditions ou d'atteinte à la sécurité de la plateforme."}
        </p>
      )
    },
    {
      id: "disponibilite",
      title: isEn ? "Availability and liability" : "Disponibilité et responsabilité",
      body: (
        <p>
          {isEn
            ? "SHADOMA makes reasonable efforts to keep the service available, without guaranteeing uninterrupted access. Payments depend on the payment provider and the Mobile Money operators; SHADOMA is not responsible for their outages. SHADOMA is not a party to the relationship between an organizer or creator and the public."
            : "SHADOMA fait des efforts raisonnables pour garder le service disponible, sans garantir un accès ininterrompu. Les paiements dépendent du prestataire de paiement et des opérateurs Mobile Money ; SHADOMA n'est pas responsable de leurs pannes. SHADOMA n'est pas partie à la relation entre un organisateur ou un créateur et le public."}
        </p>
      )
    },
    {
      id: "donnees",
      title: isEn ? "Personal data" : "Données personnelles",
      body: (
        <p>
          {isEn ? "How your data is used is described in the " : "L'usage de vos données est décrit dans la "}
          <Link href="/privacy" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
            {isEn ? "privacy policy" : "politique de confidentialité"}
          </Link>
          .
        </p>
      )
    },
    {
      id: "modifications",
      title: isEn ? "Changes and applicable law" : "Modifications et droit applicable",
      body: (
        <p>
          {isEn
            ? "These terms may change; the date at the top shows the last update. A change never alters a contract already signed for a contest. The applicable law and competent courts are those of the publisher's registered office, shown in the legal notice."
            : "Ces conditions peuvent évoluer ; la date en haut indique la dernière mise à jour. Une modification ne change jamais un contrat déjà signé pour un concours. Le droit applicable et les juridictions compétentes sont ceux du siège de l'éditeur, indiqué dans les mentions légales."}
        </p>
      )
    }
  ];

  return (
    <LegalDoc
      eyebrow={isEn ? "Legal" : "Légal"}
      title={isEn ? "Terms of use" : "Conditions générales d'utilisation"}
      updated={isEn ? "Last update: 7 December 2026" : "Dernière mise à jour : 7 décembre 2026"}
      tocLabel={isEn ? "Contents" : "Sommaire"}
      sections={sections}
    />
  );
}
