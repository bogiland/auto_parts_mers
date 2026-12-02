// П18. Демо-скрипты на боевом сервере не запускаются.
if (process.env.NAA_ENV === "production" || process.env.NODE_ENV === "production") {
  console.error("Это демо-скрипт: на боевом сервере (NAA_ENV/NODE_ENV=production) он не запускается.");
  process.exit(1);
}
