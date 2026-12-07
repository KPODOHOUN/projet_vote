import type { Metadata } from "next";
import { AppHeader } from "../../components/app-header";
import { PricingRegisterButton } from "../../components/pricing-register-button";
import { getServerLocale } from "../../lib/locale-server";
import { fetchPublicApi } from "../../lib/server-api";

/**
 * /pricing : tout ce qui touche à l'argent, en clair. Les taux viennent des
 * réglages de la plateforme au moment de l'affichage (GET /public/money-rules) ;
 * si l'API ne répond pas, la page reste lisible sans chiffre inventé.
 */

type MoneyRules = {
  voteCommissionDefaultBps: number;
  ticketCommissionBps: number;
  heldBps: number;
  heldReleaseDelayHours: number;
  cagnotteCommission: { baseBps: number; tiers: Array<{ fromGoalCfa: number; bps: number }> };
};

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const isEn = (await getServerLocale()) === "en";
  return {
    title: isEn ? "Fees and money" : "Tarifs et argent",
    description: isEn
      ? "What SHADOMA takes on votes, tickets and money pots, when the money is available, and how withdrawals work."
      : "Ce que SHADOMA prélève sur les votes, les billets et les cagnottes, quand l'argent est disponible et comment se passent les retraits."
  };
}

export default async function PricingPage() {
  const locale = await getServerLocale();
  const isEn = locale === "en";
  const rules = await fetchPublicApi<MoneyRules>("/public/money-rules");

  const nf = new Intl.NumberFormat(isEn ? "en-GB" : "fr-FR");
  const cfa = (n: number) => `${nf.format(n)} F CFA`;
  const pct = (bps: number) => `${nf.format(bps / 100)} %`;
  const commission = (gross: number, bps: number) => Math.floor((gross * bps) / 10_000);
  const unknownRate = isEn ? "the rate shown before you go online" : "le taux affiché avant la mise en ligne";

  const sections = [
    { id: "principe", fr: "Le principe", en: "The principle" },
    { id: "votes", fr: "Votes payants", en: "Paid votes" },
    { id: "billets", fr: "Billets", en: "Tickets" },
    { id: "cagnottes", fr: "Cagnottes", en: "Money pots" },
    { id: "reserve", fr: "Réserve et disponible", en: "Reserve and available" },
    { id: "retraits", fr: "Retraits", en: "Withdrawals" },
    { id: "public", fr: "Ce que paie le public", en: "What the public pays" },
    { id: "jamais", fr: "Ce que SHADOMA ne fait pas", en: "What SHADOMA does not do" }
  ];

  // Exemples calculés avec les taux du moment (arrondi au franc inférieur, comme l'API).
  const voteGross = 10_000;
  const voteCom = rules ? commission(voteGross, rules.voteCommissionDefaultBps) : null;
  const voteNet = voteCom !== null ? voteGross - voteCom : null;
  const voteHeld = rules && voteNet !== null ? Math.floor((voteNet * rules.heldBps) / 10_000) : null;
  const ticketCom = rules ? commission(5_000, rules.ticketCommissionBps) : null;
  const cagnotteCom = rules ? commission(50_000, rules.cagnotteCommission.baseBps) : null;
  const firstTier = rules?.cagnotteCommission.tiers[0];

  const h2 = "scroll-mt-24 text-xl font-extrabold tracking-tight text-slate-900 md:text-2xl";
  const p = "text-base leading-relaxed text-slate-700";
  const exampleBox = "rounded-xl border border-border bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700";

  return (
    <>
      <AppHeader />
      <main id="main-content" className="mx-auto w-[min(1160px,100%-2rem)] pb-20 pt-10 md:pt-14">
        <header className="max-w-3xl">
          <p className="text-sm font-semibold text-brand-700">{isEn ? "Fees and money" : "Tarifs et argent"}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
            {isEn ? "Where every franc goes." : "Où va chaque franc."}
          </h1>
          <p className={`mt-4 ${p}`}>
            {isEn
              ? "Creating an account, a contest, a ticket office or a money pot is free. SHADOMA only earns a commission on payments that are actually confirmed. Everything is described below, with the rates in force today."
              : "Créer un compte, un concours, une billetterie ou une cagnotte est gratuit. SHADOMA gagne uniquement une commission sur les paiements réellement confirmés. Tout est décrit ci-dessous, avec les taux en vigueur aujourd'hui."}
          </p>
          {!rules ? (
            <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
              {isEn
                ? "The rates could not be loaded right now. They are always shown to you before you go online."
                : "Les taux n'ont pas pu être chargés pour l'instant. Ils vous sont toujours montrés avant la mise en ligne."}
            </p>
          ) : null}
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label={isEn ? "On this page" : "Sur cette page"} className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold text-slate-600">{isEn ? "On this page" : "Sur cette page"}</p>
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 lg:block lg:space-y-1">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="inline-flex min-h-9 items-center text-sm font-medium text-slate-700 hover:text-brand-700 hover:underline">
                    {isEn ? s.en : s.fr}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="max-w-3xl space-y-12">
            <section aria-labelledby="principe" className="space-y-3">
              <h2 id="principe" className={h2}>{isEn ? "The principle" : "Le principe"}</h2>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>{isEn ? "No subscription, no activation fee, nothing to pay to create." : "Pas d'abonnement, pas de frais d'activation, rien à payer pour créer."}</li>
                <li>
                  {isEn
                    ? "SHADOMA takes a percentage of each confirmed payment. The payment provider's fees are included in it: nothing else is deducted."
                    : "SHADOMA prélève un pourcentage de chaque paiement confirmé. Les frais du prestataire de paiement y sont inclus : rien d'autre n'est retiré."}
                </li>
                <li>{isEn ? "The commission is rounded down to the franc, in your favour." : "La commission est arrondie au franc inférieur, à votre avantage."}</li>
                <li>
                  {isEn
                    ? "A payment that is not confirmed by the provider costs nothing and counts for nothing."
                    : "Un paiement non confirmé par le prestataire ne coûte rien et ne compte pour rien."}
                </li>
              </ul>
            </section>

            <section aria-labelledby="votes" className="space-y-3">
              <h2 id="votes" className={h2}>{isEn ? "Paid votes" : "Votes payants"}</h2>
              <p className={p}>
                {isEn ? "Commission on each vote paid: " : "Commission sur chaque vote payé : "}
                <strong className="text-slate-900">{rules ? pct(rules.voteCommissionDefaultBps) : unknownRate}</strong>
                {isEn ? " by default." : " par défaut."}
              </p>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>
                  {isEn
                    ? "An organizer may have a negotiated rate. The rate that applies is written in the contract you sign before the contest goes online, and it no longer changes for that contest."
                    : "Un organisateur peut avoir un taux négocié. Le taux qui s'applique est écrit dans le contrat que vous signez avant la mise en ligne, et il ne change plus pour ce concours."}
                </li>
                <li>
                  {isEn
                    ? "Votes you add yourself as organizer (paid by Mobile Money) follow the same rate."
                    : "Les votes que vous ajoutez vous-même en tant qu'organisateur (payés par Mobile Money) suivent le même taux."}
                </li>
              </ul>
              {voteCom !== null && voteNet !== null && voteHeld !== null ? (
                <p className={exampleBox}>
                  {isEn
                    ? `Example: ${cfa(voteGross)} of votes → ${cfa(voteCom)} commission, ${cfa(voteNet)} for you, of which ${cfa(voteHeld)} in reserve until the contest closes.`
                    : `Exemple : ${cfa(voteGross)} de votes → ${cfa(voteCom)} de commission, ${cfa(voteNet)} pour vous, dont ${cfa(voteHeld)} en réserve jusqu'à la clôture du concours.`}
                </p>
              ) : null}
            </section>

            <section aria-labelledby="billets" className="space-y-3">
              <h2 id="billets" className={h2}>{isEn ? "Tickets" : "Billets"}</h2>
              <p className={p}>
                {isEn ? "Commission on each ticket sold: " : "Commission sur chaque billet vendu : "}
                <strong className="text-slate-900">{rules ? pct(rules.ticketCommissionBps) : unknownRate}</strong>.
              </p>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>
                  {isEn
                    ? "This rate is also frozen by the contest contract. The rest follows the same reserve as votes."
                    : "Ce taux est lui aussi figé par le contrat du concours. Le reste suit la même réserve que les votes."}
                </li>
                <li>
                  {isEn
                    ? "A ticket is issued only once its payment is confirmed. An unpaid reservation expires and frees the seat."
                    : "Un billet n'est émis qu'une fois son paiement confirmé. Une réservation non payée expire et libère la place."}
                </li>
              </ul>
              {ticketCom !== null ? (
                <p className={exampleBox}>
                  {isEn
                    ? `Example: a ${cfa(5_000)} ticket → ${cfa(ticketCom)} commission, ${cfa(5_000 - ticketCom)} for you.`
                    : `Exemple : un billet à ${cfa(5_000)} → ${cfa(ticketCom)} de commission, ${cfa(5_000 - ticketCom)} pour vous.`}
                </p>
              ) : null}
            </section>

            <section aria-labelledby="cagnottes" className="space-y-3">
              <h2 id="cagnottes" className={h2}>{isEn ? "Money pots" : "Cagnottes"}</h2>
              <p className={p}>
                {isEn ? "Commission on each contribution: " : "Commission sur chaque participation : "}
                <strong className="text-slate-900">{rules ? pct(rules.cagnotteCommission.baseBps) : unknownRate}</strong>
                {firstTier ? (isEn ? ", lower for big goals:" : ", moins pour les gros objectifs :") : "."}
              </p>
              {rules && firstTier ? (
                <table className="w-full max-w-md text-sm">
                  <caption className="sr-only">{isEn ? "Money pot rates by goal" : "Taux des cagnottes selon l'objectif"}</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-slate-600">
                      <th scope="col" className="py-2 font-semibold">{isEn ? "Goal of the money pot" : "Objectif de la cagnotte"}</th>
                      <th scope="col" className="py-2 text-right font-semibold">Commission</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums text-slate-900">
                    <tr className="border-b border-border">
                      <td className="py-2">
                        {isEn ? `No goal, or below ${cfa(firstTier.fromGoalCfa)}` : `Sans objectif, ou moins de ${cfa(firstTier.fromGoalCfa)}`}
                      </td>
                      <td className="py-2 text-right">{pct(rules.cagnotteCommission.baseBps)}</td>
                    </tr>
                    {rules.cagnotteCommission.tiers.map((tier) => (
                      <tr key={tier.fromGoalCfa} className="border-b border-border">
                        <td className="py-2">{isEn ? `From ${cfa(tier.fromGoalCfa)}` : `À partir de ${cfa(tier.fromGoalCfa)}`}</td>
                        <td className="py-2 text-right">{pct(tier.bps)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>
                  {isEn
                    ? "The rate is set on your money pot when you create it, and shown to you before you confirm."
                    : "Le taux est fixé sur votre cagnotte à sa création, et vous est montré avant de valider."}
                </li>
                <li>
                  {isEn
                    ? "If you lower the goal after receiving money, the rate of the new goal applies to the next contributions. Raising the goal afterwards does not lower it again."
                    : "Si vous baissez l'objectif après avoir reçu de l'argent, le taux du nouvel objectif s'applique aux participations suivantes. Remonter l'objectif ensuite ne le fait pas redescendre."}
                </li>
                <li>{isEn ? "No reserve: the net amount of each contribution is available right away." : "Pas de réserve : le net de chaque participation est disponible tout de suite."}</li>
              </ul>
              {cagnotteCom !== null ? (
                <p className={exampleBox}>
                  {isEn
                    ? `Example without a goal: ${cfa(50_000)} collected → ${cfa(cagnotteCom)} commission, ${cfa(50_000 - cagnotteCom)} available for you.`
                    : `Exemple sans objectif : ${cfa(50_000)} collectés → ${cfa(cagnotteCom)} de commission, ${cfa(50_000 - cagnotteCom)} disponibles pour vous.`}
                </p>
              ) : null}
            </section>

            <section aria-labelledby="reserve" className="space-y-3">
              <h2 id="reserve" className={h2}>{isEn ? "Reserve and available" : "Réserve et disponible"}</h2>
              <p className={p}>
                {isEn
                  ? "For contests (votes and tickets), what is left after the commission is split in two:"
                  : "Pour les concours (votes et billets), ce qui reste après la commission est coupé en deux :"}
              </p>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>
                  <strong className="text-slate-900">{isEn ? "Reserve" : "Réserve"}</strong> —{" "}
                  {rules
                    ? isEn
                      ? `${pct(rules.heldBps)} of your net. It cannot be withdrawn during the contest and joins the available balance ${nf.format(rules.heldReleaseDelayHours)} h after the contest closes.`
                      : `${pct(rules.heldBps)} de votre net. Elle n'est pas retirable pendant le concours et rejoint le disponible ${nf.format(rules.heldReleaseDelayHours)} h après la clôture.`
                    : isEn
                      ? "part of your net, released after the contest closes."
                      : "une part de votre net, libérée après la clôture du concours."}
                </li>
                <li>
                  <strong className="text-slate-900">{isEn ? "Available" : "Disponible"}</strong> —{" "}
                  {isEn ? "the rest. You can ask for it at any time." : "le reste. Vous pouvez le demander à tout moment."}
                </li>
              </ul>
              <p className={p}>
                {isEn
                  ? "The share and the delay in force when you sign are written in your contract and do not change for that contest."
                  : "La part et le délai en vigueur à la signature sont écrits dans votre contrat et ne changent plus pour ce concours."}
              </p>
            </section>

            <section aria-labelledby="retraits" className="space-y-3">
              <h2 id="retraits" className={h2}>{isEn ? "Withdrawals" : "Retraits"}</h2>
              <ol className={`list-decimal space-y-2 pl-5 ${p}`}>
                <li>
                  {isEn
                    ? "You register one Mobile Money number for withdrawals. After a change of number, withdrawals wait 24 h, for security."
                    : "Vous enregistrez un numéro Mobile Money de retrait. Après un changement de numéro, les retraits attendent 24 h, par sécurité."}
                </li>
                <li>
                  {isEn
                    ? "You ask for an amount, up to your available balance. It is taken off the available balance straight away."
                    : "Vous demandez un montant, jusqu'à votre disponible. Il est retiré du disponible tout de suite."}
                </li>
                <li>
                  {isEn
                    ? "A SHADOMA administrator accepts or refuses, with a reason. A refusal puts the amount back in your available balance."
                    : "Un administrateur SHADOMA accepte ou refuse, avec un motif. Un refus remet la somme dans votre disponible."}
                </li>
                <li>
                  {isEn
                    ? "Once accepted, the transfer is made by hand to your number, then the request is marked « paid »."
                    : "Une fois acceptée, le virement est fait à la main vers votre numéro, puis la demande est marquée « payée »."}
                </li>
              </ol>
              <p className={p}>{isEn ? "SHADOMA charges no withdrawal fee." : "SHADOMA ne prend aucun frais de retrait."}</p>
            </section>

            <section aria-labelledby="public" className="space-y-3">
              <h2 id="public" className={h2}>{isEn ? "What the public pays" : "Ce que paie le public"}</h2>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>
                  {isEn
                    ? "The price shown: a vote, a ticket, or the amount they choose for a money pot. No account is needed."
                    : "Le prix affiché : un vote, un billet, ou le montant choisi pour une cagnotte. Aucun compte n'est demandé."}
                </li>
                <li>
                  {isEn
                    ? "The payment is made by Mobile Money and validated on the phone. It counts only once the provider has confirmed it to SHADOMA."
                    : "Le paiement se fait par Mobile Money et se valide sur le téléphone. Il ne compte qu'une fois confirmé à SHADOMA par le prestataire."}
                </li>
                <li>
                  {isEn
                    ? "A confirmed payment is not refunded automatically. Any request goes to the organizer of the contest or the creator of the money pot."
                    : "Un paiement confirmé n'est pas remboursé automatiquement. Toute demande s'adresse à l'organisateur du concours ou au créateur de la cagnotte."}
                </li>
              </ul>
            </section>

            <section aria-labelledby="jamais" className="space-y-3">
              <h2 id="jamais" className={h2}>{isEn ? "What SHADOMA does not do" : "Ce que SHADOMA ne fait pas"}</h2>
              <ul className={`list-disc space-y-2 pl-5 ${p}`}>
                <li>{isEn ? "No automatic transfer: every withdrawal is checked by a person." : "Pas de virement automatique : chaque retrait est vérifié par une personne."}</li>
                <li>
                  {isEn
                    ? "No change of rate on a running contest, and none on an existing money pot outside the rule above."
                    : "Pas de changement de taux sur un concours en cours, ni sur une cagnotte existante hors de la règle ci-dessus."}
                </li>
                <li>
                  {isEn
                    ? "Nothing added to the price shown to the public. (The Mobile Money operator may apply its own usual charges to the payer.)"
                    : "Rien d'ajouté au prix affiché au public. (L'opérateur Mobile Money peut appliquer au payeur ses frais habituels.)"}
                </li>
              </ul>
            </section>

            <div className="border-t border-border pt-8">
              <PricingRegisterButton label={isEn ? "Create an account" : "Créer un compte"} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
