#!/bin/sh
# Расписание из BACKUP_CRON (по умолчанию 03:30 по Кишинёву). Журнал — в docker logs.
set -eu
echo "${BACKUP_CRON:-30 3 * * *} /usr/local/bin/backup.sh >> /proc/1/fd/1 2>&1" > /etc/crontabs/root
echo "Бэкап по расписанию: ${BACKUP_CRON:-30 3 * * *}, хранить ${BACKUP_KEEP_DAYS:-14} дн., хранилище ${BACKUP_REMOTE}"
exec crond -f -l 8
