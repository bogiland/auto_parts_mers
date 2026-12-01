import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => { const used = new Set<string>(); return { allow: async (_b: string, key: string) => { if (used.has(key)) return false; used.add(key); return true; } }; });
import { challenge, humanCheckConfig, validChallenge, verifyHuman } from "./human-check";

afterEach(() => { vi.unstubAllEnvs(); });
const solve = (c: { question: string }) => String(c.question.split(" + ").map(Number).reduce((a, b) => a + b, 0));

describe("П18: проверка «не робот»", () => {
  it("пример: верный ответ проходит, неверный и подделанный — нет", () => {
    vi.stubEnv("OPERATIONS_SECRET", "test-secret");
    const c = challenge();
    expect(validChallenge(c.token, solve(c))).toBe(true);
    expect(validChallenge(c.token, "999")).toBe(false);
    expect(validChallenge(c.token, "")).toBe(false);
    expect(validChallenge(c.token.replace(/^\d/, "9"), solve(c))).toBe(false);
  });
  it("токен примера одноразовый", async () => {
    vi.stubEnv("OPERATIONS_SECRET", "test-secret");
    vi.stubEnv("NODE_ENV", "development");
    const c = challenge();
    expect(await verifyHuman({ humanToken: c.token, humanAnswer: solve(c) })).toBe(true);
    expect(await verifyHuman({ humanToken: c.token, humanAnswer: solve(c) })).toBe(false);
  });
  it("на боевом сервере без ключей Turnstile пример не выдаётся", () => {
    vi.stubEnv("OPERATIONS_SECRET", "test-secret");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(humanCheckConfig().mode).toBe("unavailable");
  });
});
