// Production-сервер для замеров П10–П11: next start на порту 3100, база naa_perf, счётчик запросов включён.
//   npm run build && node qa/p10-perf-server.mjs
import { spawn } from "node:child_process";
import "../scripts/env.mjs";

const url = new URL(process.env.DATABASE_URL ?? "");
if (!/localhost|127\.0\.0\.1/.test(url.hostname)) { console.error("Только для локальной базы."); process.exit(1); }
url.pathname = `/${process.env.NAA_PERF_DB ?? "naa_perf"}`;
const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "start", "-p", "3100"], {
  env: { ...process.env, DATABASE_URL: url.toString(), NAA_PERF: "1", NAA_SHOW_DEMO: "" }, stdio: "inherit", shell: process.platform === "win32",
});
child.on("exit", (code) => process.exit(code ?? 0));
