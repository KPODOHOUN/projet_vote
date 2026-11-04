#!/bin/sh
# Sauvegarde au démarrage, puis toutes les 24 h. Un échec est journalisé sans arrêter la boucle.
set -u
while :; do
  file="/backups/shadoma-$(date +%Y%m%d-%H%M%S).dump"
  if pg_dump -h db -U shadoma -d shadoma -Fc -f "$file.tmp" && mv "$file.tmp" "$file"; then
    echo "Sauvegarde OK : $file ($(du -h "$file" | cut -f1))"
    find /backups -name 'shadoma-*.dump' -mtime +"${BACKUP_RETENTION_DAYS:-14}" -delete
  else
    rm -f "$file.tmp"
    echo "ERREUR : sauvegarde échouée" >&2
  fi
  sleep 86400
done
