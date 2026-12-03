import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { COOKIE_NAME } from "@/lib/auth/service";
import { allowedAdminRoute, allowedAdminRouteCount, allowedEmployeeRoute } from "./allowlist";
import { issueEmployeeAccessToken } from "@/lib/auth/employee-token";
import { OPTIONS } from "@/app/api/v1/[...path]/route";

const auth = vi.hoisted(() => ({ validate: vi.fn(), validateSessionId: vi.fn() }));
vi.mock("@/lib/auth/runtime", () => ({ authService: async () => auth, employeeAuthService: async () => auth }));
import { forwardAdminRequest, forwardBusinessRequest } from "./forward";

const safeUser = { id: "507f1f77bcf86cd799439011", role: "ADMIN", status: "ACTIVE", applicationType: "admin" };
const secret = "local-test-shared-secret-at-least-32-characters";
function request(path: string, method = "GET", headers: Record<string, string> = {}, body?: string) {
  return new NextRequest(`http://localhost:3000/api/v1/${path}`, {
    method, headers: { cookie: `${COOKIE_NAME}=hrms1.admin.session`, ...(method === "GET" ? {} : { origin: "http://localhost:3000", "sec-fetch-site": "same-origin", "content-type": "application/json" }), ...headers }, body,
  });
}
async function forward(path: string, method = "GET", headers: Record<string, string> = {}, body?: string) {
  return forwardAdminRequest(request(path, method, headers, body), path.split("?")[0].split("/"));
}
beforeEach(() => {
  vi.resetAllMocks();
  process.env.AUTH_ALLOWED_ORIGIN = "http://localhost:3000";
  process.env.INTERNAL_JAVA_API_URL = "http://127.0.0.1:8080/";
  process.env.INTERNAL_API_SHARED_SECRET = secret;
  process.env.EXPO_ACCESS_TOKEN_SECRET = "employee-test-secret-at-least-32-characters";
  auth.validate.mockResolvedValue({ user: safeUser });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: ["ok"] }), { status: 200, headers: { "content-type": "application/json" } })));
});

describe("employee gateway", () => {
  it("allows only reviewed employee paths and forwards the current employee actor", async () => {
    expect(allowedEmployeeRoute("GET", ["notifications", "unread-count"])).toBe(true);
    expect(allowedEmployeeRoute("PATCH", ["notifications", "item-1", "read"])).toBe(true);
    expect(allowedEmployeeRoute("POST", ["admin", "employees"])).toBe(false);
    const employeeId = "507f1f77bcf86cd799439012";
    auth.validateSessionId.mockResolvedValue({ user: { id: employeeId, role: "EMPLOYEE", status: "ACTIVE", applicationType: "employee" } });
    const token = issueEmployeeAccessToken("507f1f77bcf86cd799439011").accessToken;
    const request = new NextRequest("http://localhost:3000/api/v1/notifications/unread-count", { headers: { authorization: `Bearer ${token}` } });
    const result = await forwardBusinessRequest(request, ["notifications", "unread-count"]);
    expect(result.status).toBe(200);
    const headers = new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers);
    expect(headers.get("x-hrms-internal-user-id")).toBe(employeeId);
    expect(headers.get("x-hrms-internal-application")).toBe("employee");
    expect(headers.has("authorization")).toBe(false);
  });
  it("rejects a browser cookie or forged employee identity", async () => {
    const token = issueEmployeeAccessToken("507f1f77bcf86cd799439011").accessToken;
    const mixed = new NextRequest("http://localhost:3000/api/v1/notifications", { headers: { authorization: `Bearer ${token}`, cookie: `${COOKIE_NAME}=admin` } });
    expect((await forwardBusinessRequest(mixed, ["notifications"])).status).toBe(401);
    const forged = new NextRequest("http://localhost:3000/api/v1/notifications", { headers: { authorization: `Bearer ${token}`, "x-hrms-internal-user-id": "forged" } });
    expect((await forwardBusinessRequest(forged, ["notifications"])).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("admin gateway", () => {
  it("only allows controller methods and exact admin routes", () => {
    expect(allowedAdminRouteCount).toBe(72);
    expect(allowedAdminRoute("GET", ["admin", "employees"])).toBe(true);
    expect(allowedAdminRoute("PATCH", ["admin", "payroll", "pay-1", "finalize"])).toBe(true);
    expect(allowedAdminRoute("GET", ["admin", "reports", "attendance", "excel"])).toBe(true);
    for (const path of ["auth/me", "employees/me", "attendance/me", "admin/unknown", "admin/reports/arbitrary", "admin/employees/%2Fetc", "admin/employees/../auth/me"]) {
      expect(allowedAdminRoute("GET", path.split("/"))).toBe(false);
    }
    expect(allowedAdminRoute("DELETE", ["admin", "employees", "id"])).toBe(false);
    expect(allowedAdminRoute("OPTIONS", ["admin", "employees"])).toBe(false);
  });
  it("preserves query, body, status, JSON envelope, and only server-derived identity", async () => {
    const input = JSON.stringify({ name: "Operations", userId: "forged", role: "EMPLOYEE" });
    const result = await forward("admin/departments?search=a%26b&page=2", "POST", { accept: "application/json" }, input);
    expect(result.status).toBe(200);
    const payload = await result.json();
    expect(payload).toEqual({ success: true, data: ["ok"] });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("http://127.0.0.1:8080/api/v1/admin/departments?search=a%26b&page=2");
    expect(init?.body).toEqual(new TextEncoder().encode(input).buffer);
    const headers = new Headers(init?.headers);
    expect(headers.get("x-hrms-internal-user-id")).toBe(safeUser.id);
    expect(headers.get("x-hrms-internal-application")).toBe("admin");
    expect(headers.get("x-hrms-internal-secret")).toBe(secret);
    expect(headers.has("authorization")).toBe(false);
    expect(headers.has("cookie")).toBe(false);
    expect(JSON.stringify(payload)).not.toContain(secret);
  });
  it("rejects forged authorization and identity headers before forwarding", async () => {
    const attempts: Record<string, string>[] = [{ authorization: "Bearer forged" }, { "x-hrms-internal-user-id": "attacker" }, { "X-HRMS-Internal-Secret": secret }];
    for (const headers of attempts) {
      expect((await forward("admin/employees", "GET", headers)).status).toBe(400);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects missing, expired, changed role and inactive sessions", async () => {
    const missing = request("admin/employees", "GET", { cookie: "" });
    expect((await forwardAdminRequest(missing, ["admin", "employees"])).status).toBe(401);
    for (const value of [null, { user: { ...safeUser, role: "EMPLOYEE" } }, { user: { ...safeUser, status: "INACTIVE" } }]) {
      auth.validate.mockResolvedValueOnce(value);
      expect((await forward("admin/employees")).status).toBe(401);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects unknown paths, methods and CSRF attempts", async () => {
    expect((await forward("auth/me")).status).toBe(404);
    expect((await forward("admin/employees", "DELETE")).status).toBe(404);
    const options = await OPTIONS(new NextRequest("http://localhost:3000/api/v1/admin/employees", { method: "OPTIONS" }));
    expect(options.status).toBe(405);
    expect((await forward("admin/employees", "POST", { origin: "https://evil.example" }, "{}" )).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("forwards CSV/XLSX bytes and relevant headers", async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(bytes, { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": "attachment; filename=report.xlsx", "set-cookie": "bad=secret", "x-hrms-internal-secret": secret } }));
    const result = await forward("admin/reports/attendance/excel?month=11&year=2026");
    expect(Array.from(new Uint8Array(await result.arrayBuffer()))).toEqual(Array.from(bytes));
    expect(result.headers.get("content-disposition")).toContain("report.xlsx");
    expect(result.headers.get("set-cookie")).toBeNull();
    expect(result.headers.get("x-hrms-internal-secret")).toBeNull();
    expect(result.headers.get("cache-control")).toBe("no-store");
  });
  it("preserves Java error status and hides upstream failure details", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{"success":false,"message":"Invalid"}', { status: 422, headers: { "content-type": "application/json" } }));
    const javaError = await forward("admin/employees");
    expect(javaError.status).toBe(422);
    expect(await javaError.text()).toContain("Invalid");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetch).mockRejectedValueOnce(new Error(`upstream failed ${secret}`));
    const unavailable = await forward("admin/employees");
    expect(unavailable.status).toBe(502);
    expect(JSON.stringify(await unavailable.json())).not.toContain(secret);
    expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
    log.mockRestore();
  });
  it("fails closed for an unsafe upstream URL or missing shared secret", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    process.env.INTERNAL_JAVA_API_URL = "http://public.example.com/";
    expect((await forward("admin/employees")).status).toBe(502);
    process.env.INTERNAL_JAVA_API_URL = "https://private.example.com/";
    process.env.INTERNAL_API_SHARED_SECRET = "short";
    expect((await forward("admin/employees")).status).toBe(502);
    expect(fetch).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
