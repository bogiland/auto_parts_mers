// П18. Проверка окружения боевого сервера перед выкладкой. Ненулевой код — выкладка останавливается.
// Значения не печатаются: только имя переменной и что с ней не так.
//   docker compose -f deploy/compose.yaml run --rm migrate check:prod
const problems = [];
const env = process.env;
const need = (name, why) => { if (!env[name]) problems.push(`${name}: не задана — ${why}`); };
need("DATABASE_URL", "сайт не подключится к базе");
need("OPERATIONS_SECRET", "подпись служебных ссылок и проверок");
need("NEXT_PUBLIC_SITE_URL", "адреса в карте сайта, canonical и проверка Turnstile");
need("TURNSTILE_SECRET_KEY", "без капчи формы заказа и заявок на боевом сервере не принимаются");
need("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "виджет капчи на формах");
if (env.NEXT_PUBLIC_SITE_URL && !env.NEXT_PUBLIC_SITE_URL.startsWith("https://")) problems.push("NEXT_PUBLIC_SITE_URL: должен начинаться с https://");
if (/^[123]x0{10}/.test(env.TURNSTILE_SECRET_KEY ?? "") || /^[123]x0{10}/.test(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "")) problems.push("Turnstile: заданы тестовые ключи Cloudflare");
if (env.NAA_SHOW_DEMO) problems.push("NAA_SHOW_DEMO: на боевом сервере демо не включается — уберите переменную");
if (env.NAA_ALLOW_DEV_CHECK) problems.push("NAA_ALLOW_DEV_CHECK: пример на сложение вместо капчи только для проверок");
if ((env.OPERATIONS_SECRET ?? "").length && (env.OPERATIONS_SECRET ?? "").length < 32) problems.push("OPERATIONS_SECRET: короче 32 символов");
if (problems.length) {
  console.error("Окружение не готово к боевому запуску:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log("Окружение боевого сервера: всё на месте.");
