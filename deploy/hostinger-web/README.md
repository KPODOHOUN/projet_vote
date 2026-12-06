# Déploiement sur l'hébergement web Hostinger (Node.js + MySQL)

Une seule application Node. `server.js` sert le site et relaie `/api/v1` vers l'API, lancée en
processus enfant sur un port local choisi par le système. Il applique les migrations et crée le
compte admin une fois par déploiement, puis lance la purge quotidienne.

## 1. Base de données

hPanel → **Bases de données** : créer une base MySQL, puis noter le nom, l'utilisateur et le mot de
passe. L'hôte est `localhost`.

## 2. Variables d'environnement

hPanel → **Variables d'environnement** : copier le contenu de `deploy/hostinger-web/.env`. Ce fichier
reste sur le poste, hors Git et hors zip. Ne pas ajouter `NODE_ENV` ni `PORT`.

À remplir :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | `mysql://UTILISATEUR:MOT_DE_PASSE@localhost:3306/NOM_DE_LA_BASE?connection_limit=5&pool_timeout=20`. Dans le mot de passe, encoder `@` → `%40`, `#` → `%23`, `/` → `%2F`, `:` → `%3A`, `?` → `%3F`. |
| `MAIL_RESEND_API_KEY` | Clé Resend (`re_…`). |
| `FEDAPAY_API_KEY` | `sk_sandbox_…` pour les tests. Pour encaisser de l'argent réel : `sk_live_…` avec `FEDAPAY_BASE_URL=https://api.fedapay.com/v1`. |
| `PLATFORM_PAYOUT_ACCOUNT` | Numéro Mobile Money de la plateforme. |
| `PLATFORM_LEGAL_*`, `CONTRACT_JURISDICTION` | Identité légale. Sans elle, la signature des contrats est refusée. |

Réglages facultatifs, dont la valeur par défaut convient :

| Variable | Défaut | Rôle |
|---|---|---|
| `EDGE_PROXY_HOPS` | `1` | Nombre de proxys de l'hébergeur qui ajoutent une IP à `X-Forwarded-For` (voir § 6). |
| `PAYMENT_SSE` | `false` | `true` réactive le flux temps réel des paiements. Chaque flux occupe une des 60 connexions de l'offre. |
| `SHADOMA_STATUS` | activé | `off` masque la page `/_shadoma/status`. |

Les variables `NEXT_PUBLIC_*` sont figées au build : redéployer après les avoir changées.

## 3. Déploiement

Lancer `npm run build:zip`, puis envoyer `dist/shadoma-hostinger-*.zip` avec ces réglages :

| Réglage | Valeur |
|---|---|
| Type d'application | `Other` |
| Version de Node | 20.x ou 22.x |
| Répertoire racine | `shadoma` |
| Script de build | `build` |
| Répertoire de sortie | vide (si obligatoire : `apps/web/.next`) |
| Fichier d'entrée | `server.js` |

## 4. Garder le site éveillé

Hostinger arrête l'application après une période sans visite. Pendant ce temps, les balayages de
l'API (rapprochement des paiements, clôture des concours, libération des réserves) ne tournent
pas, et le premier visiteur attend le réveil.

hPanel → **Avancé → Tâches Cron** : commande personnalisée, toutes les 5 minutes :

```
curl -fsS -o /dev/null https://shadomavotes.space/api/v1/health/ready
```

## 5. E-mails (Resend)

Resend → **Domains** : ajouter `shadomavotes.space`, puis recopier les enregistrements DNS
proposés dans la zone DNS de hPanel, et cliquer sur **Verify**. Tant que le domaine n'est pas
vérifié, aucun e-mail ne part : pas de code d'inscription, pas de code de signature de contrat.

## 6. Vérifier

`https://shadomavotes.space/_shadoma/status` résume le démarrage. Il ne contient aucune valeur secrète.

| Champ | Attendu | Sinon |
|---|---|---|
| `site` | `prêt` | `échec : …` : build absent ou incomplet, voir le journal de build. |
| `api` | `prête` | `non démarrée : configuration incomplète` : la liste `configuration.bloquant` indique les variables à corriger. |
| `migrations` | `à jour` | `échec` : `DATABASE_URL` erronée (utilisateur, mot de passe, nom de la base ou encodage). |
| `configuration.a_completer` | vide | Rien de bloquant, mais un service reste incomplet (contrats, paiements en mode test…). |
| `serveur.threads.compte` | bien en dessous de 120 | Le compte approche la limite NPROC de l'offre, partagée avec les autres sites : au-delà, Hostinger répond 503. |
| `visiteur.ip` | votre IP publique | Comparer avec `visiteur.x_forwarded_for` et ajuster `EDGE_PROXY_HOPS` : l'IP du visiteur est l'entrée numéro `EDGE_PROXY_HOPS` en partant de la droite. |

Contrôle complet depuis le poste : `PW_BASE_URL=https://shadomavotes.space npm run test:smoke`.

Les **journaux d'exécution** préfixent chaque ligne : `[boot]` (Node, glibc, cœurs, build présent),
`[config]`, `[db]`, `[admin]`, `[api]`, `[web]`, `[ip]` (les 5 premières visites) et `[purge]`.

Compte admin : `PLATFORM_ADMIN_EMAIL`, mot de passe initial `SEED_PLATFORM_ADMIN_PASSWORD`.

## Limites de l'offre Business prises en compte par `server.js`

- **120 processus et threads pour tout le compte.** Le moteur Prisma est limité à 2 threads
  (`TOKIO_WORKER_THREADS`), au lieu d'un par cœur visible, soit plusieurs dizaines sur ce serveur.
  Migrations et compte admin ne tournent qu'une fois par déploiement, et la purge tourne dans
  le processus du site.
- **`www` et le domaine nu tournent dans deux processus.** Celui de `www` redirige vers le
  domaine nu sans démarrer le site ni l'API.
- **Arrêt après inactivité.** Au réveil, une page attend l'API (25 s au plus) au lieu d'afficher
  « concours introuvable ».
- **Pas de port réservé.** L'API écoute sur un port libre attribué par le système, connu
  seulement de `server.js`, et s'arrête avec lui.
- **Requêtes coupées à 120 s et 60 connexions simultanées.** Le suivi des paiements relit le
  statut toutes les 3 s au lieu de garder un flux ouvert.
- **Glibc ancienne.** L'optimiseur d'images de Next est désactivé (`images.unoptimized`) :
  `sharp` n'est jamais requis, les images sont servies telles quelles.
- **Serveur partagé.** La réécriture `/api/v1` de Next est figée au build vers `127.0.0.1:3001`,
  un port qu'un autre client du serveur peut ouvrir. `server.js` relaie donc lui-même `/api/v1`
  et ne laisse jamais Next traiter une requête qui y mènerait, y compris via `/_next/image`
  (voir `deploy/hostinger-web/routing.js` et son test, `npm run test:server`).
