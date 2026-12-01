#!/bin/sh
# Шифрованный дамп базы + архив фото → хранилище. Старше BACKUP_KEEP_DAYS — удаляются.
#   docker compose -f deploy/compose.yaml exec backup backup.sh      — сделать сейчас
# Пароль шифрования — BACKUP_PASSPHRASE. Без него бэкап не расшифровать: храните его отдельно от сервера.
set -eu
: "${BACKUP_PASSPHRASE:?нет BACKUP_PASSPHRASE}"
stamp=$(date +%Y-%m-%d_%H%M)
dir=/backups
mkdir -p "$dir"
db="$dir/naa-db-$stamp.sql.gz.gpg"
files="$dir/naa-uploads-$stamp.tar.gz.gpg"

encrypt() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "$1" 3<<PASS
$BACKUP_PASSPHRASE
PASS
}

# --format=custom не берём: обычный SQL восстанавливается psql на любой машине.
pg_dump --no-owner --no-privileges --clean --if-exists | gzip -6 | encrypt "$db"
tar -C /data -czf - uploads private-uploads | encrypt "$files"
echo "$(date '+%F %T') бэкап готов: $(basename "$db") $(du -h "$db" | cut -f1), фото $(du -h "$files" | cut -f1)"

if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy --no-traverse "$db" "$BACKUP_REMOTE/"
  rclone copy --no-traverse "$files" "$BACKUP_REMOTE/"
  rclone delete --min-age "${BACKUP_KEEP_DAYS:-14}d" "$BACKUP_REMOTE/"
  echo "$(date '+%F %T') отправлено в $BACKUP_REMOTE, старше ${BACKUP_KEEP_DAYS:-14} дн. удалены"
fi
# Локально держим 3 последних дня — на случай, если хранилище недоступно.
find "$dir" -name 'naa-*.gpg' -mtime +3 -delete
