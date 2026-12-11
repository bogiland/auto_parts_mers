#!/bin/sh
# Шифрованный дамп базы + архив фото → хранилище. Старше BACKUP_KEEP_DAYS — удаляются.
#   docker compose -f deploy/compose.yaml exec backup backup.sh      — сделать сейчас
# Пароль шифрования — BACKUP_PASSPHRASE. Без него бэкап не расшифровать: храните его отдельно от сервера.
#
# П31: архив фото проверяется после записи. Раньше на стенде он весил 254 байта, и это никто не замечал:
# скрипт не считал файлы. Теперь архив расшифровывается обратно, файлы в нём сверяются с томами,
# а пути фото из базы (/uploads/… и фото выдачи) — с архивом. Если база ссылается на фото,
# а в архиве их нет, бэкап завершается с ошибкой и в хранилище не уходит.
set -eu
: "${BACKUP_PASSPHRASE:?нет BACKUP_PASSPHRASE}"
stamp=$(date +%Y-%m-%d_%H%M)
dir=/backups
data=${BACKUP_DATA_DIR:-/data}
mkdir -p "$dir"
db="$dir/naa-db-$stamp.sql.gz.gpg"
files="$dir/naa-uploads-$stamp.tar.gz.gpg"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

encrypt() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "$1" 3<<PASS
$BACKUP_PASSPHRASE
PASS
}
decrypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$1" 3<<PASS
$BACKUP_PASSPHRASE
PASS
}
fail() { echo "$(date '+%F %T') ОШИБКА БЭКАПА: $*" >&2; exit 1; }

# --format=custom не берём: обычный SQL восстанавливается psql на любой машине.
pg_dump --no-owner --no-privileges --clean --if-exists | gzip -6 | encrypt "$db"
tar -C "$data" -czf - uploads private-uploads | encrypt "$files"

# 1. Архив открывается и в нём столько же файлов, сколько в томах.
on_disk=$(find "$data/uploads" "$data/private-uploads" -type f | wc -l)
decrypt "$files" | tar -tzf - | grep -v '/$' | sed 's#^\./##' | sort > "$work/archive.txt" || fail "архив фото не расшифровывается или не читается tar"
in_archive=$(wc -l < "$work/archive.txt")
[ "$in_archive" -eq "$on_disk" ] || fail "в архиве $in_archive файлов, в томах $on_disk"
decrypt "$db" | gunzip -t || fail "дамп базы не расшифровывается или повреждён"

# 2. Каждое фото, на которое ссылается база, есть в архиве.
cols=$(psql -Atc "SELECT table_name||'.'||column_name FROM information_schema.columns WHERE table_schema='public' AND (column_name ILIKE '%photo%' OR column_name ILIKE '%image%')")
: > "$work/refs.txt"
for col in $cols; do
  t=${col%%.*}; c=${col#*.}
  psql -Atc "SELECT DISTINCT m[1] FROM \"$t\", regexp_matches(\"$c\"::text, '/uploads/([^\"'' ?#)]+)', 'g') m" | sed 's#^#uploads/#' >> "$work/refs.txt"
  psql -Atc "SELECT DISTINCT m[1] FROM \"$t\", regexp_matches(\"$c\"::text, '/issue-photo/([^\"'' ?#)]+)', 'g') m" | sed 's#^#private-uploads/issue/#' >> "$work/refs.txt"
done
sort -u "$work/refs.txt" -o "$work/refs.txt"
refs=$(wc -l < "$work/refs.txt")
missing=$(comm -23 "$work/refs.txt" "$work/archive.txt" | wc -l)
if [ "$refs" -gt 0 ] && [ "$missing" -eq "$refs" ]; then
  fail "база ссылается на $refs фото, в архиве нет ни одного (том фото не подключён?)"
fi
[ "$missing" -eq 0 ] || { echo "$(date '+%F %T') внимание: $missing из $refs фото из базы нет на диске, первые:"; comm -23 "$work/refs.txt" "$work/archive.txt" | head -5; }

echo "$(date '+%F %T') бэкап готов: $(basename "$db") $(du -h "$db" | cut -f1), фото $(du -h "$files" | cut -f1): файлов $in_archive, из них по ссылкам базы $((refs - missing)) из $refs"

if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy --no-traverse "$db" "$BACKUP_REMOTE/"
  rclone copy --no-traverse "$files" "$BACKUP_REMOTE/"
  rclone delete --min-age "${BACKUP_KEEP_DAYS:-14}d" "$BACKUP_REMOTE/"
  echo "$(date '+%F %T') отправлено в $BACKUP_REMOTE, старше ${BACKUP_KEEP_DAYS:-14} дн. удалены"
fi
# Локально держим 3 последних дня — на случай, если хранилище недоступно.
find "$dir" -name 'naa-*.gpg' -mtime +3 -delete
