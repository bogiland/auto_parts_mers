#!/bin/sh
# П18. Обновление боевого сервера: сборка → бэкап → миграции → перезапуск. Запуск из корня репозитория:
#   sh deploy/update.sh
# Предыдущий тег пишется в deploy/.previous-tag — по нему откат (docs/DEPLOY.md).
set -eu
cd "$(dirname "$0")"
compose="docker compose --env-file .env -f compose.yaml"
old=$(sed -n 's/^NAA_TAG=//p' .env)
new=$(git rev-parse --short HEAD)
echo "Обновление: $old → $new"
NAA_TAG=$new $compose build web worker migrate
NAA_TAG=$new $compose run --rm migrate check:prod
echo "Бэкап перед миграцией…"
$compose exec -T backup backup.sh
NAA_TAG=$new $compose run --rm migrate db:migrate
echo "$old" > .previous-tag
sed -i "s/^NAA_TAG=.*/NAA_TAG=$new/" .env
$compose up -d
echo "Готово: работает $new. Откат: sh deploy/rollback.sh"
