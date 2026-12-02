#!/bin/sh
# Восстановление базы (и по желанию фото) из бэкапа.
#   restore.sh naa-db-2026-12-01_0330.sql.gz.gpg                 — файл из /backups или из хранилища
#   restore.sh naa-db-...gpg naa-uploads-...gpg                    — база и фото
# Перед восстановлением сайт останавливают (docs/DEPLOY.md), иначе заказы во время заливки потеряются.
set -eu
: "${BACKUP_PASSPHRASE:?нет BACKUP_PASSPHRASE}"
fetch() {
  [ -f "/backups/$1" ] && { echo "/backups/$1"; return; }
  rclone copy "$BACKUP_REMOTE/$1" /tmp/restore/ >&2 && echo "/tmp/restore/$1"
}
decrypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$1" 3<<PASS
$BACKUP_PASSPHRASE
PASS
}
mkdir -p /tmp/restore
db=$(fetch "$1")
decrypt "$db" | gunzip | psql -v ON_ERROR_STOP=1 --quiet --single-transaction >/dev/null
echo "база восстановлена из $1"
if [ "${2:-}" ]; then
  files=$(fetch "$2")
  [ -w /data/uploads ] || { echo "тома фото смонтированы только для чтения — см. docs/DEPLOY.md, раздел «Восстановить»"; exit 1; }
  decrypt "$files" | tar -C /data -xzf -
  echo "фото восстановлены из $2"
fi
rm -rf /tmp/restore
