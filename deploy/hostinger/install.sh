#!/usr/bin/env bash
# Installation et mise à jour de SHADOMA sur un VPS Hostinger. Relançable sans risque.
set -euo pipefail
cd "$(dirname "$0")"

if ! docker compose version >/dev/null 2>&1; then
  read -r -p "Docker est absent. L'installer maintenant depuis get.docker.com ? [o/N] " answer
  [[ "$answer" =~ ^[oOyY]$ ]] || { echo "Docker est requis. Abandon."; exit 1; }
  curl -fsSL https://get.docker.com | sh
fi

if [ ! -f .env ]; then
  cp env.production.example .env
  chmod 600 .env
  while grep -q '__GENERE__' .env; do
    sed -i "0,/__GENERE__/s//$(openssl rand -hex 32)/" .env
  done
  echo "Fichier .env créé avec des secrets générés."
  echo "Renseignez la section « À REMPLIR » de $(pwd)/.env, puis relancez : bash install.sh"
  exit 0
fi

value() { grep -E "^$1=" .env | tail -1 | cut -d= -f2-; }
missing=()
for key in DOMAIN MAIL_RESEND_API_KEY MAIL_FROM PLATFORM_PAYOUT_ACCOUNT; do
  [ -n "$(value "$key")" ] || missing+=("$key")
done
case "$(value DEFAULT_PSP_PROVIDER)" in
  FEDAPAY) [ -n "$(value FEDAPAY_API_KEY)" ] || missing+=(FEDAPAY_API_KEY) ;;
  FEEXPAY)
    [ -n "$(value FEEXPAY_API_KEY)" ] || missing+=(FEEXPAY_API_KEY)
    [ -n "$(value FEEXPAY_SHOP_ID)" ] || missing+=(FEEXPAY_SHOP_ID) ;;
  *) missing+=(DEFAULT_PSP_PROVIDER) ;;
esac
if [ "${#missing[@]}" -gt 0 ]; then
  echo "À renseigner dans .env : ${missing[*]}"
  exit 1
fi
[ -n "$(value PLATFORM_LEGAL_NAME)" ] || echo "Attention : identité légale vide, la signature des contrats sera refusée."

mkdir -p backups
docker compose up -d --build --remove-orphans

echo "Attente du site…"
for _ in $(seq 1 60); do
  [ "$(docker compose ps --format '{{.Service}} {{.Health}}' | grep -cE '^(api|web) healthy$')" = 2 ] && break
  sleep 5
done
if [ "$(docker compose ps --format '{{.Service}} {{.Health}}' | grep -cE '^(api|web) healthy$')" != 2 ]; then
  docker compose ps
  docker compose logs --tail=40 api web
  echo "ÉCHEC : le site n'a pas démarré (voir les journaux ci-dessus)."
  exit 1
fi

docker compose exec -T api npx --no-install tsx packages/db/prisma/create-admin.ts
echo
echo "Site en ligne : https://$(value DOMAIN)"
echo "Admin : $(value PLATFORM_ADMIN_EMAIL) — mot de passe initial : SEED_PLATFORM_ADMIN_PASSWORD dans .env"
