#!/usr/bin/env bash
# Lance le site en local comme en production (rapide), paiements démo inclus.
# À utiliser pour tester ; `npm run dev` recompile chaque page à sa première ouverture.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source ./.env; set +a

npm --prefix packages/shared run build
npm --prefix packages/db run build
npm --prefix apps/api run build
npm --prefix apps/web run build

trap 'kill 0' EXIT
node apps/api/dist/main.js &
npm --prefix apps/web run start &
echo "Site : http://localhost:3000"
wait
