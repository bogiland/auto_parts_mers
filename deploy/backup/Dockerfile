# П18. Ежедневный шифрованный бэкап базы и фото. pg_dump той же версии, что и база (17).
FROM postgres:17-alpine
RUN apk add --no-cache gnupg rclone tzdata
COPY backup.sh restore.sh entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/*.sh
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
