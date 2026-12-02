#!/bin/sh
# П18. Откат на предыдущий образ. Миграции у нас только добавляют (IF NOT EXISTS), поэтому
# старый код работает на новой схеме. Если нужно откатить и данные — docs/DEPLOY.md, «Восстановить базу».
set -eu
cd "$(dirname "$0")"
prev=$(cat .previous-tag)
sed -i "s/^NAA_TAG=.*/NAA_TAG=$prev/" .env
docker compose --env-file .env -f compose.yaml up -d web worker
echo "Откат выполнен: работает $prev"
