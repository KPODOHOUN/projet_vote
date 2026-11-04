# TODO — points ouverts avant la mise en production

Le système d'abonnement, le forfait d'activation et l'offre EXTERNAL ont été supprimés le 29/10/2026
(ADR-022) ; leurs données sont archivées dans `LegacyArchive`.

## Bloquant pour signer des contrats en production

- [ ] Renseigner les informations légales de SHADOMA (variables d'environnement de l'API) :
      `PLATFORM_LEGAL_NAME`, `PLATFORM_LEGAL_FORM`, `PLATFORM_LEGAL_ADDRESS`,
      `PLATFORM_LEGAL_REGISTRATION` (RCCM / IFU), `PLATFORM_LEGAL_REPRESENTATIVE`,
      `PLATFORM_LEGAL_EMAIL`, `CONTRACT_JURISDICTION` (ex. « Tribunal de commerce de Cotonou »).
      Tant qu'elles manquent, la signature est refusée en production.
- [ ] Faire relire le modèle de contrat (`apps/api/src/contracts/contract-template.ts`, version
      `2026-10-31.2`) par un juriste béninois, puis passer `CONTRACT_TEMPLATE_LEGALLY_REVIEWED=true`.
- [ ] Configurer l'envoi d'emails (`MAIL_RESEND_API_KEY`) : sans lui, le code de signature ne part pas
      et la signature est impossible en production.

## Déploiement (hébergement web Hostinger + MySQL : `deploy/hostinger-web/README.md`)

- [ ] Remplir dans hPanel `DATABASE_URL`, `MAIL_RESEND_API_KEY`, `FEDAPAY_API_KEY` et
      `PLATFORM_PAYOUT_ACCOUNT`, redéployer, puis contrôler `https://shadomavotes.space/_shadoma/status`.
- [ ] Faire vérifier le domaine `shadomavotes.space` par Resend (enregistrements DNS dans la zone Hostinger).
- [ ] Ajouter la tâche cron qui garde le site éveillé (toutes les 5 min).
- [ ] Vérifier dans `/_shadoma/status` que `visiteur.ip` est l'IP du poste, sinon ajuster `EDGE_PROXY_HOPS`.
- [ ] Décider si les données de l'ancienne base PostgreSQL (test restreint) doivent être reprises :
      la migration MySQL `20261102230000_init_mysql` part d'une base vide.
- [ ] Rembourser à la main tout paiement tracé `payment.late_success_needs_refund` (paiement confirmé après abandon, sans place libre ou concours fermé).
- [ ] Dérouler `docs/runbooks/premier-paiement-reel.md` (sandbox puis live 100 FCFA).
