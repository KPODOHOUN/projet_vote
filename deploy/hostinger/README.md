# Déploiement sur VPS Hostinger

> **Pas à jour :** l'application utilise désormais MySQL, alors que ce `docker-compose.yml`
> lance encore PostgreSQL. Il ne fonctionne plus sans adaptation (base, `DATABASE_URL`,
> sauvegarde). Déploiement actuel : [`../hostinger-web/README.md`](../hostinger-web/README.md).

Tout tourne en conteneurs sur le VPS : Postgres, API, site Next.js, Caddy (HTTPS
automatique), sauvegarde quotidienne de la base et purge de rétention.

**Il faut un VPS** (4 Go de RAM minimum, Ubuntu 24.04). Ce zip ne convient pas à
l'hébergement web mutualisé ou Cloud de Hostinger : ces offres n'hébergent ni
PostgreSQL ni plusieurs processus avec Docker.

## À préparer

- l'IP du VPS, et un enregistrement DNS **A** du domaine vers cette IP ;
- une clé [Resend](https://resend.com) avec le domaine vérifié (l'API ne démarre pas sans) ;
- une clé FedaPay ou FeexPay (sandbox pour commencer) ;
- les informations légales de l'exploitant (requises pour signer les contrats).

## Installer

```bash
# depuis votre PC
scp shadoma-hostinger-*.zip root@IP_DU_VPS:/opt/

# sur le VPS
ssh root@IP_DU_VPS
apt-get update && apt-get install -y unzip
cd /opt && unzip shadoma-hostinger-*.zip && cd shadoma/deploy/hostinger
bash install.sh          # crée .env avec des secrets générés
nano .env                # remplir la section « À REMPLIR »
bash install.sh          # construit et démarre (5 à 10 min la première fois)
```

Ouvrir les ports 80 et 443 (et fermer le reste) dans le pare-feu de hPanel, en gardant
le 22 pour SSH.

Le mode démo étant interdit en production, tester les paiements avec les clés sandbox du
prestataire, puis suivre `docs/runbooks/premier-paiement-reel.md` du dépôt avant d'ouvrir
au public.

## Exploiter

Depuis `deploy/hostinger` :

| Action | Commande |
|---|---|
| État | `docker compose ps` |
| Journaux | `docker compose logs -f api web` |
| Mettre à jour | remplacer le code par le nouveau zip **en gardant `.env` et `backups/`**, puis `bash install.sh` |
| Sauvegarder maintenant | `docker compose restart backup` |
| Restaurer | voir ci-dessous |

Les migrations s'appliquent au démarrage de l'API ; une migration en échec l'empêche
de démarrer.

### Sauvegardes

Elles sont dans `backups/`, **sur le même serveur** : copiez-les ailleurs régulièrement,
une panne du VPS les emporterait avec la base.

```bash
docker compose stop api web
docker compose exec -T db pg_restore -U shadoma -d shadoma --clean --if-exists < backups/FICHIER.dump
docker compose start api web
```

### Vérifier le site déployé

Depuis un poste de développement :

```bash
PW_BASE_URL=https://votre-domaine.com npm run test:smoke
```
