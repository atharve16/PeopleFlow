import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { limitAdminAuthEmail, limitAdminAuthIp, RATE_LIMIT_IDS } from "./rate-limit";

const original = { vercel: process.env.VERCEL, origin: process.env.AUTH_ALLOWED_ORIGIN, secret: process.env.OTP_HASH_SECRET };
function request(headers: Record<string, string>) { return new NextRequest("https://peopleflow.example/api/auth/request-otp", { method: "POST", headers }); }
const checker = vi.fn().mockResolvedValue({ rateLimited: false });
beforeEach(() => {
  vi.resetAllMocks(); checker.mockResolvedValue({ rateLimited: false });
  process.env.VERCEL = "1";
  process.env.AUTH_ALLOWED_ORIGIN = "https://peopleflow.example";
  process.env.OTP_HASH_SECRET = "test-only-long-secret-with-at-least-32-characters";
});
afterEach(() => {
  if (original.vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = original.vercel;
  if (original.origin === undefined) delete process.env.AUTH_ALLOWED_ORIGIN; else process.env.AUTH_ALLOWED_ORIGIN = original.origin;
  if (original.secret === undefined) delete process.env.OTP_HASH_SECRET; else process.env.OTP_HASH_SECRET = original.secret;
});

describe("durable Vercel Firewall rate limits", () => {
  it("uses Vercel-overwritten IP headers and a configured Host", async () => {
    await limitAdminAuthIp(request({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "203.0.113.10", host: "attacker.example", "x-client-ip": "1.2.3.4", cookie: "secret=value" }), checker);
    expect(checker).toHaveBeenCalledWith(RATE_LIMIT_IDS.ip, expect.objectContaining({ timeout: 3000 }));
    const passed = checker.mock.calls[0][1].headers as Headers;
    expect(passed.get("host")).toBe("peopleflow.example");
    expect(passed.get("x-real-ip")).toBe("203.0.113.10");
    expect(passed.get("x-client-ip")).toBeNull();
    expect(passed.get("cookie")).toBeNull();
  });
  it("rejects absent, malformed, or inconsistent IP metadata", async () => {
    const cases: Record<string, string>[] = [{}, { "x-real-ip": "1.2.3.4", "x-forwarded-for": "8.8.8.8" }, { "x-real-ip": "1.2.3.4, 8.8.8.8", "x-forwarded-for": "1.2.3.4, 8.8.8.8" }];
    for (const headers of cases) {
      await expect(limitAdminAuthIp(request(headers), checker)).rejects.toMatchObject({ status: 503 });
    }
    expect(checker).not.toHaveBeenCalled();
  });
  it("uses a keyed hash for normalized email, including unknown accounts", async () => {
    const incoming = request({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "203.0.113.10" });
    await limitAdminAuthEmail(incoming, "unknown@example.com", "request", checker);
    const call = checker.mock.calls[0];
    expect(call[0]).toBe(RATE_LIMIT_IDS.requestEmail);
    expect(call[1].rateLimitKey).toMatch(/^admin-email:[a-f0-9]{64}$/);
    expect(call[1].rateLimitKey).not.toContain("unknown@example.com");
    await limitAdminAuthEmail(incoming, "unknown@example.com", "verify", checker);
    expect(checker.mock.calls[1][0]).toBe(RATE_LIMIT_IDS.verifyEmail);
    expect(checker.mock.calls[1][1].rateLimitKey).toBe(call[1].rateLimitKey);
  });
  it("fails closed for missing rules, Firewall errors, and exhausted limits", async () => {
    const incoming = request({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "203.0.113.10" });
    checker.mockResolvedValueOnce({ rateLimited: false, error: "not-found" });
    await expect(limitAdminAuthIp(incoming, checker)).rejects.toMatchObject({ status: 503 });
    checker.mockRejectedValueOnce(new Error("network down"));
    await expect(limitAdminAuthIp(incoming, checker)).rejects.toMatchObject({ status: 503 });
    checker.mockResolvedValueOnce({ rateLimited: true });
    await expect(limitAdminAuthIp(incoming, checker)).rejects.toMatchObject({ status: 429 });
  });
  it("does not trust IP headers outside Vercel", async () => {
    delete process.env.VERCEL;
    await expect(limitAdminAuthIp(request({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "203.0.113.10" }), checker)).rejects.toMatchObject({ status: 503 });
  });
});
