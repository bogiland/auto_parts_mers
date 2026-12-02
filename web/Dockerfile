# П18. Образ сайта NAA.md. Три цели:
#   runner — сам сайт (автономный сервер Next, без исходников и dev-зависимостей);
#   tools  — миграции и служебные скрипты (npm run db:migrate, staff:create …), запускаются отдельно.
# Сборка:  docker compose -f deploy/compose.yaml build
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
# NEXT_PUBLIC_* Next вписывает в код при сборке, поэтому адрес сайта нужен уже здесь.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY \
    NAA_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S naa && adduser -S naa -G naa
COPY --from=build --chown=naa:naa /app/.next/standalone ./
COPY --from=build --chown=naa:naa /app/.next/static ./.next/static
COPY --from=build --chown=naa:naa /app/public ./public
COPY --from=build --chown=naa:naa /app/config ./config
# Загрузки живут в томах: фото деталей (публичные) и фото выдачи/осмотра (закрытые).
RUN mkdir -p public/uploads private-uploads && chown naa:naa public/uploads private-uploads
USER naa
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:3000/robots.txt >/dev/null || exit 1
CMD ["node", "server.js"]

FROM deps AS tools
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY scripts ./scripts
COPY db ./db
COPY config ./config
# Сиды справочников берут исходные данные из src/data (seed:site, seed:catalog, seed:brands).
COPY src/data ./src/data
COPY tsconfig.json ./
ENTRYPOINT ["npm", "run", "--silent"]
CMD ["db:migrate"]
