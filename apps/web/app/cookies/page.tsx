"use client";

import { useI18n } from "../../lib/i18n-provider";
import { LegalDoc, type LegalSection } from "../../components/legal-doc";

/** Cookies réellement posés par la plateforme (noms et durées repris du code). */
const COOKIES: Array<{ name: string; fr: string; en: string; durationFr: string; durationEn: string }> = [
  { name: "vp_refresh", fr: "Garde votre session ouverte (compte organisateur ou créateur).", en: "Keeps you signed in (organizer or creator account).", durationFr: "Jusqu'à la déconnexion ou la fin de la session", durationEn: "Until you sign out or the session ends" },
  { name: "oauth_state", fr: "Sécurise la connexion avec un compte externe.", en: "Secures sign-in with an external account.", durationFr: "10 minutes", durationEn: "10 minutes" },
  { name: "vp.locale", fr: "Retient la langue choisie.", en: "Remembers the chosen language.", durationFr: "Un an", durationEn: "One year" },
  { name: "vp_cookie_consent", fr: "Retient votre choix sur les cookies.", en: "Remembers your cookie choice.", durationFr: "Un an", durationEn: "One year" },
  { name: "vp_preview", fr: "Permet à l'organisateur de prévisualiser une page pas encore publiée.", en: "Lets the organizer preview a page not yet published.", durationFr: "Une heure", durationEn: "One hour" }
];

export default function CookiesPage() {
  const { locale } = useI18n();
  const isEn = locale === "en";

  const sections: LegalSection[] = [
    {
      id: "necessaires",
      title: isEn ? "Necessary cookies" : "Cookies nécessaires",
      body: (
        <>
          <p>{isEn ? "They make the site work and cannot be turned off. They do not track you." : "Ils font fonctionner le site et ne peuvent pas être désactivés. Ils ne vous suivent pas."}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-slate-600">
                  <th scope="col" className="py-2 pr-4 font-semibold">{isEn ? "Name" : "Nom"}</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">{isEn ? "Purpose" : "Rôle"}</th>
                  <th scope="col" className="py-2 font-semibold">{isEn ? "Duration" : "Durée"}</th>
                </tr>
              </thead>
              <tbody>
                {COOKIES.map((c) => (
                  <tr key={c.name} className="border-b border-border align-top">
                    <td className="py-2 pr-4 font-mono text-xs text-slate-900">{c.name}</td>
                    <td className="py-2 pr-4 text-slate-700">{isEn ? c.en : c.fr}</td>
                    <td className="py-2 text-slate-700">{isEn ? c.durationEn : c.durationFr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )
    },
    {
      id: "mesure",
      title: isEn ? "Audience measurement" : "Mesure d'audience",
      body: (
        <p>
          {isEn
            ? "Only if you accept it: the pages viewed, with a random visit identifier (no name, no phone number), sent to SHADOMA's own server and kept 90 days at most. No data is sent to an advertising network."
            : "Seulement si vous l'acceptez : les pages vues, avec un identifiant de visite tiré au hasard (ni nom ni numéro), envoyées au propre serveur de SHADOMA et conservées 90 jours au plus. Aucune donnée n'est envoyée à une régie publicitaire."}
        </p>
      )
    },
    {
      id: "publicite",
      title: isEn ? "Advertising" : "Publicité",
      body: <p>{isEn ? "SHADOMA uses no advertising or marketing cookie." : "SHADOMA n'utilise aucun cookie publicitaire ou marketing."}</p>
    },
    {
      id: "choix",
      title: isEn ? "Your choice" : "Votre choix",
      body: (
        <p>
          {isEn
            ? "You choose when you first visit, and you can change your choice at any time from the cookie button at the bottom of the screen. Your browser also lets you delete cookies."
            : "Vous choisissez lors de votre première visite, et vous pouvez changer d'avis à tout moment avec le bouton cookies en bas de l'écran. Votre navigateur permet aussi de supprimer les cookies."}
        </p>
      )
    }
  ];

  return (
    <LegalDoc
      eyebrow={isEn ? "Legal" : "Légal"}
      title={isEn ? "Cookie policy" : "Politique cookies"}
      updated={isEn ? "Last update: 7 December 2026" : "Dernière mise à jour : 7 décembre 2026"}
      tocLabel={isEn ? "Contents" : "Sommaire"}
      sections={sections}
    />
  );
}
