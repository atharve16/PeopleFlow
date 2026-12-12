import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { COOKIE_NAME } from "./service";
import { issueEmployeeAccessToken } from "./employee-token";

const auth = vi.hoisted(() => ({
  requestOtp: vi.fn(), verifyOtp: vi.fn(), refresh: vi.fn(), logout: vi.fn(), validate: vi.fn(), validateSessionId: vi.fn(),
}));
vi.mock("./runtime", () => ({ authService: async () => auth, employeeAuthService: async () => auth }));

import { POST as requestOtp } from "@/app/api/auth/request-otp/route";
import { POST as verifyOtp } from "@/app/api/auth/verify-otp/route";
import { POST as refresh } from "@/app/api/auth/refresh/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me } from "@/app/api/auth/me/route";

const user = { id: "123", email: "admin@example.com", role: "ADMIN", status: "ACTIVE", employeeId: null, applicationType: "admin" };
function req(path: string, data?: unknown, cookie?: string, origin = "http://localhost:3000") {
  return new NextRequest(`http://localhost:3000${path}`, { method: data === undefined ? "GET" : "POST", headers: { ...(data === undefined ? {} : { "content-type": "application/json", origin, "sec-fetch-site": "same-origin" }), ...(cookie ? { cookie: `${COOKIE_NAME}=${cookie}` } : {}) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
}
beforeEach(() => {
  vi.resetAllMocks(); process.env.AUTH_ALLOWED_ORIGIN = "http://localhost:3000"; process.env.EXPO_ACCESS_TOKEN_SECRET = "employee-test-secret-at-least-32-characters";
  auth.verifyOtp.mockResolvedValue({ user, token: "hrms1.admin.secret", expiresInSeconds: 1000 });
  auth.refresh.mockResolvedValue({ user, token: "hrms1.admin.newsecret", expiresInSeconds: 900 });
  auth.validate.mockResolvedValue({ user });
});
describe("employee auth HTTP contract", () => {
  const employee = { id: "507f1f77bcf86cd799439012", email: "employee@example.com", role: "EMPLOYEE", status: "ACTIVE", employeeId: "507f1f77bcf86cd799439013", applicationType: "employee" };
  const sessionId = "507f1f77bcf86cd799439011";
  it("returns native credentials without an admin cookie and validates the current session", async () => {
    auth.verifyOtp.mockResolvedValueOnce({ user: employee, token: "hrms1.employee.refresh", sessionId, expiresInSeconds: 900 });
    const verified = await verifyOtp(req("/api/auth/verify-otp", { email: employee.email, otp: "123456", applicationType: "employee" }));
    expect(verified.status).toBe(200); expect(verified.headers.get("set-cookie")).toBeNull();
    const credentials = (await verified.json()).data;
    expect(credentials.refreshToken).toBe("hrms1.employee.refresh");
    expect(credentials.accessToken).toMatch(/^pfe1\./);
    auth.validateSessionId.mockResolvedValueOnce({ user: employee });
    const current = await me(new NextRequest("http://localhost:3000/api/auth/me", { headers: { authorization: `Bearer ${credentials.accessToken}` } }));
    expect(current.status).toBe(200); expect((await current.json()).data).toEqual(employee);
    expect(auth.validateSessionId).toHaveBeenCalledWith(sessionId);
  });
  it("rotates employee refresh credentials and rejects mixed cookie and bearer identity", async () => {
    auth.refresh.mockResolvedValueOnce({ user: employee, token: "hrms1.employee.rotated", sessionId, expiresInSeconds: 900 });
    const renewed = await refresh(req("/api/auth/refresh", { applicationType: "employee", refreshToken: "hrms1.employee.refresh" }));
    expect(renewed.status).toBe(200); expect(renewed.headers.get("set-cookie")).toBeNull();
    expect((await renewed.json()).data.refreshToken).toBe("hrms1.employee.rotated");
    const token = issueEmployeeAccessToken(sessionId).accessToken;
    const mixed = new NextRequest("http://localhost:3000/api/auth/me", { headers: { authorization: `Bearer ${token}`, cookie: `${COOKIE_NAME}=admin` } });
    expect((await me(mixed)).status).toBe(401);
    expect((await logout(req("/api/auth/logout", { applicationType: "employee", refreshToken: "hrms1.employee.rotated" }))).status).toBe(200);
    expect(auth.logout).toHaveBeenCalledWith("hrms1.employee.rotated");
  });
});
describe("admin auth HTTP contract", () => {
  it("returns generic no-store responses for eligible and unknown email", async () => {
    delete process.env.AUTH_FIREWALL_HOST_FOR_DEVELOPMENT;
    const first = await requestOtp(req("/api/auth/request-otp", { email: "admin@example.com", applicationType: "admin" }));
    const second = await requestOtp(req("/api/auth/request-otp", { email: "unknown@example.com", applicationType: "admin" }));
    expect(first.status).toBe(200); expect(first.headers.get("cache-control")).toBe("no-store");
    expect((await first.json()).message).toBe((await second.json()).message);
    expect(auth.requestOtp).toHaveBeenCalledTimes(2);
  });
  it("routes employee OTP by scope and rejects invalid email before service lookup", async () => {
    expect((await requestOtp(req("/api/auth/request-otp", { email: "admin@example.com", applicationType: "employee" }))).status).toBe(200);
    expect((await requestOtp(req("/api/auth/request-otp", { email: "bad", applicationType: "admin" }))).status).toBe(400);
    expect(auth.requestOtp).toHaveBeenCalledOnce();
  });
  it("verifies admin and employee OTPs with no Firewall configuration", async () => {
    delete process.env.AUTH_FIREWALL_HOST_FOR_DEVELOPMENT;
    const admin = await verifyOtp(req("/api/auth/verify-otp", { email: "admin@example.com", otp: "123456", applicationType: "admin" }));
    expect(admin.status).toBe(200);
    expect(admin.headers.get("set-cookie")).toContain(COOKIE_NAME);
    auth.verifyOtp.mockResolvedValueOnce({ user: { ...user, applicationType: "employee" }, token: "hrms1.employee.refresh", sessionId: "507f1f77bcf86cd799439011", expiresInSeconds: 900 });
    const employee = await verifyOtp(req("/api/auth/verify-otp", { email: "employee@example.com", otp: "123456", applicationType: "employee" }));
    expect(employee.status).toBe(200);
    expect(employee.headers.get("set-cookie")).toBeNull();
    expect((await employee.json()).data.refreshToken).toBe("hrms1.employee.refresh");
  });
  it("rejects cross-origin and missing-origin mutations", async () => {
    expect((await requestOtp(req("/api/auth/request-otp", { email: "admin@example.com", applicationType: "admin" }, undefined, "https://evil.example"))).status).toBe(403);
    const missing = new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST" });
    expect((await logout(missing)).status).toBe(403);
    const crossSite = new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST", headers: { origin: "http://localhost:3000", "sec-fetch-site": "cross-site" } });
    expect((await logout(crossSite)).status).toBe(403);
  });
  it("does not expose service error details or credentials", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    auth.requestOtp.mockRejectedValueOnce(new Error("mongodb://user:password@private-host"));
    const result = await requestOtp(req("/api/auth/request-otp", { email: "admin@example.com", applicationType: "admin" }));
    expect(result.status).toBe(503);
    expect(JSON.stringify(await result.json())).not.toContain("password");
    expect(JSON.stringify(log.mock.calls)).not.toContain("password");
    log.mockRestore();
  });
  it("sets a secure host-only admin cookie and does not serialize secrets", async () => {
    const result = await verifyOtp(req("/api/auth/verify-otp", { email: "admin@example.com", otp: "123456", applicationType: "admin" }, "attacker-fixed-session"));
    const cookie = result.headers.get("set-cookie") || "";
    expect(cookie).toContain(`${COOKIE_NAME}=hrms1.admin.secret`);
    expect(cookie).not.toContain("attacker-fixed-session");
    expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/Secure/i); expect(cookie).toMatch(/SameSite=lax/i); expect(cookie).toMatch(/Path=\//i);
    expect(cookie).not.toMatch(/Domain=/i);
    const json = JSON.stringify(await result.json());
    expect(json).not.toContain("hrms1.admin.secret"); expect(json).not.toContain("123456"); expect(json).not.toContain("otpHash");
  });
  it("requires a valid session for me and returns a safe user", async () => {
    expect((await me(req("/api/auth/me"))).status).toBe(401);
    const valid = await me(req("/api/auth/me", undefined, "hrms1.admin.secret"));
    expect(valid.status).toBe(200); expect((await valid.json()).data).toEqual(user);
    auth.validate.mockResolvedValueOnce(null);
    expect((await me(req("/api/auth/me", undefined, "invalid"))).status).toBe(401);
  });
  it("rotates the browser cookie and clears it on logout", async () => {
    const renewed = await refresh(req("/api/auth/refresh", {}, "hrms1.admin.secret"));
    expect(renewed.headers.get("set-cookie")).toContain("hrms1.admin.newsecret");
    expect(JSON.stringify(await renewed.json())).not.toContain("newsecret");
    const signedOut = await logout(req("/api/auth/logout", {}, "hrms1.admin.newsecret"));
    expect(auth.logout).toHaveBeenCalledWith("hrms1.admin.newsecret");
    expect(signedOut.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});
