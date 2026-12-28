import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async (key: string) => store.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
  deleteItemAsync: vi.fn(async (key: string) => { store.delete(key); }),
}));

const user = { id: "user-1", email: "employee@example.com", role: "EMPLOYEE", status: "ACTIVE", employeeId: "employee-1", applicationType: "employee" };
const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "content-type": "application/json" } });
const denied = () => new Response(JSON.stringify({ success: false, message: "Authentication required", data: { code: "UNAUTHORIZED" } }), { status: 401 });
async function client() { return import("./api"); }

beforeEach(() => {
  vi.resetModules(); vi.restoreAllMocks(); store.clear();
  vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "https://peopleflow.example.test");
});

describe("employee API client", () => {
  it("keeps a pending punch key across module restart for the same account", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" })));
    vi.stubGlobal("fetch", fetchMock);
    const first = await client();
    await first.verifyOtp(user.email, "123456");
    await first.savePendingPunch("check-in", "punch-request-123456", "2026-12-28");
    vi.resetModules();
    const restored = await client();
    await restored.currentUser();
    expect(await restored.loadPendingPunch()).toMatchObject({ mode: "check-in", key: "punch-request-123456", userId: user.id });
    await restored.clearPendingPunch("different-key-1234");
    expect(await restored.loadPendingPunch()).not.toBeNull();
    await restored.clearPendingPunch("punch-request-123456");
    expect(await restored.loadPendingPunch()).toBeNull();
    vi.unstubAllGlobals();
  });
  it("does not discard a corrupted pending key without review", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" })));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    store.set("peopleflow.employee.pending-punch", "{unreadable");
    await expect(api.loadPendingPunch()).rejects.toMatchObject({ code: "PENDING_PUNCH_CORRUPT" });
    expect(store.get("peopleflow.employee.pending-punch")).toBe("{unreadable");
    vi.unstubAllGlobals();
  });
  it("preserves unresolved keys across logout and account switching without cross-account access", async () => {
    const other = { ...user, id: "user-2", employeeId: "employee-2", email: "other@example.com" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(ok({ loggedOut: true }))
      .mockResolvedValueOnce(ok({ user: other, accessToken: "access-2", refreshToken: "refresh-2" }))
      .mockResolvedValueOnce(ok({ user, accessToken: "access-3", refreshToken: "refresh-3" })));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-in", "account-one-key-123456", "2026-12-28");
    await api.logout();
    expect(store.has("peopleflow.employee.pending-punch.user-1")).toBe(true);
    await api.verifyOtp(other.email, "123456");
    expect(await api.loadPendingPunch()).toBeNull();
    await expect(api.clearPendingPunch("account-one-key-123456", user.id))
      .rejects.toMatchObject({ code: "SESSION_CHANGED" });
    await api.savePendingPunch("check-out", "account-two-key-123456", "2026-12-28");
    await api.verifyOtp(user.email, "123456");
    expect(await api.loadPendingPunch()).toMatchObject({ key: "account-one-key-123456", userId: user.id });
    expect(store.has("peopleflow.employee.pending-punch.user-2")).toBe(true);
    vi.unstubAllGlobals();
  });
  it("migrates a legacy pending key only when its owner signs in", async () => {
    const other = { ...user, id: "user-2", employeeId: "employee-2", email: "other@example.com" };
    store.set("peopleflow.employee.pending-punch", JSON.stringify({ userId: user.id, mode: "check-in", key: "legacy-punch-key-123456", workDate: "2026-12-28" }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user: other, accessToken: "access-2", refreshToken: "refresh-2" }))
      .mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" })));
    const api = await client();
    await api.verifyOtp(other.email, "123456");
    expect(await api.loadPendingPunch()).toBeNull();
    expect(store.has("peopleflow.employee.pending-punch")).toBe(true);
    await api.verifyOtp(user.email, "123456");
    expect(await api.loadPendingPunch()).toMatchObject({ key: "legacy-punch-key-123456" });
    expect(store.has("peopleflow.employee.pending-punch")).toBe(false);
    vi.unstubAllGlobals();
  });
  it("archives an unresolved prior-day key without losing its identity across a restart", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-in", "old-unrecorded-key-123456", "2026-12-27");
    await api.archivePendingPunch("old-unrecorded-key-123456", user.id);
    expect(await api.loadPendingPunch()).toBeNull();
    expect(await api.loadArchivedPunches()).toMatchObject([{ key: "old-unrecorded-key-123456" }]);
    vi.resetModules();
    const restored = await client();
    await restored.currentUser();
    expect(await restored.loadArchivedPunches()).toMatchObject([{ key: "old-unrecorded-key-123456" }]);
    await restored.clearArchivedPunch("old-unrecorded-key-123456", user.id);
    expect(await restored.loadArchivedPunches()).toEqual([]);
    vi.unstubAllGlobals();
  });
  it("does not rewrite an existing logical operation with the same key and a different action", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" })));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-in", "stable-operation-123456", "2026-12-28");
    await expect(api.savePendingPunch("check-out", "stable-operation-123456", "2026-12-28"))
      .rejects.toMatchObject({ code: "PENDING_PUNCH_EXISTS" });
    expect(await api.loadPendingPunch()).toMatchObject({ mode: "check-in", key: "stable-operation-123456" });
    vi.unstubAllGlobals();
  });
  it("does not expose archived punch keys to a different account", async () => {
    const other = { ...user, id: "user-2", employeeId: "employee-2", email: "other@example.com" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(ok({ user: other, accessToken: "access-2", refreshToken: "refresh-2" }))
      .mockResolvedValueOnce(ok({ user, accessToken: "access-3", refreshToken: "refresh-3" })));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-in", "private-archive-key-123456", "2026-12-27");
    await api.archivePendingPunch("private-archive-key-123456", user.id);
    await api.verifyOtp(other.email, "123456");
    expect(await api.loadArchivedPunches()).toEqual([]);
    await expect(api.clearArchivedPunch("private-archive-key-123456", user.id))
      .rejects.toMatchObject({ code: "SESSION_CHANGED" });
    await api.verifyOtp(user.email, "123456");
    expect(await api.loadArchivedPunches()).toMatchObject([{ key: "private-archive-key-123456" }]);
    vi.unstubAllGlobals();
  });

  it("treats an unreadable successful punch response as ambiguous", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(new Response("unreadable", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await expect(api.business("attendance/check-in", "POST", { latitude: 12, longitude: 77, accuracyMeters: 10 }, "punch-request-123456"))
      .rejects.toMatchObject({ status: 200, code: "UNREADABLE_RESPONSE" });
    vi.unstubAllGlobals();
  });
  it("rejects a malformed 200 status response without enabling a punch", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(ok(null));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await expect(api.business("attendance/me/status")).rejects.toMatchObject({
      status: 200, code: "INVALID_ATTENDANCE_STATUS",
    });
    vi.unstubAllGlobals();
  });
  it("rejects an invalid 200 envelope with a clear response error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(new Response("null", { status: 200 })));
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await expect(api.business("attendance/me/status")).rejects.toMatchObject({
      status: 200, code: "UNREADABLE_RESPONSE",
    });
    vi.unstubAllGlobals();
  });
  it("can confirm a committed punch after the response is lost without resubmitting", async () => {
    const key = "committed-request-123456";
    let committed = false;
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        committed = true;
        init.signal?.addEventListener("abort", () => reject(new DOMException("response lost", "AbortError")));
      }))
      .mockImplementationOnce(() => Promise.resolve(ok(committed ? { action: "check-in", attendance: { id: "record-1", workDate: "2026-12-28", sessions: [], activeSession: true } } : null)));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-in", key, "2026-12-28");
    vi.useFakeTimers();
    try {
      const punch = api.business("attendance/check-in", "POST", { latitude: 12, longitude: 77, accuracyMeters: 10 }, key);
      const timeout = expect(punch).rejects.toMatchObject({ code: "REQUEST_TIMEOUT" });
      await vi.advanceTimersByTimeAsync(20_000);
      await timeout;
      expect((await api.business<{ action: string }>(`attendance/me/punches/${key}`)).action).toBe("check-in");
      expect(await api.loadPendingPunch()).toMatchObject({ key });
      expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/attendance/check-in"))).toHaveLength(1);
    } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
  });
  it("retains the operation key when reconciliation loses connectivity", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.savePendingPunch("check-out", "offline-request-123456", "2026-12-28");
    await expect(api.business("attendance/me/punches/offline-request-123456"))
      .rejects.toMatchObject({ code: "NETWORK_UNAVAILABLE" });
    expect(await api.loadPendingPunch()).toMatchObject({ key: "offline-request-123456", mode: "check-out" });
    vi.unstubAllGlobals();
  });
  it("rejects an old account response after another employee signs in", async () => {
    let releaseOld: ((response: Response) => void) | undefined;
    const other = { ...user, id: "user-2", employeeId: "employee-2", email: "other@example.com" };
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { releaseOld = resolve; }))
      .mockResolvedValueOnce(ok({ user: other, accessToken: "access-2", refreshToken: "refresh-2" }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    const oldRequest = api.business("attendance/me/status");
    await api.verifyOtp(other.email, "123456");
    releaseOld?.(ok({ activeSession: true, attendance: null }));
    await expect(oldRequest).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(api.activeEmployeeUserId()).toBe(other.id);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });
  it("passes a stable punch key and correlation ID to the gateway", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(ok({ id: "attendance-1" }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    await api.business("attendance/check-in", "POST", { latitude: 12, longitude: 77, accuracyMeters: 10 }, "punch-request-123456");
    const headers = fetchMock.mock.calls[1][1].headers;
    expect(headers["Idempotency-Key"]).toBe("punch-request-123456");
    expect(headers["X-Request-ID"]).toMatch(/^[A-Za-z0-9._-]+$/);
    vi.unstubAllGlobals();
  });
  it("bounds a stalled business request and identifies the timeout as ambiguous", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    vi.useFakeTimers();
    try {
      const pending = api.business("attendance/check-in", "POST", { latitude: 12, longitude: 77, accuracyMeters: 10 }, "punch-request-123456");
      const assertion = expect(pending).rejects.toMatchObject({ status: 0, code: "REQUEST_TIMEOUT" });
      await vi.advanceTimersByTimeAsync(20_000);
      await assertion;
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
  it("submits correction local times and checkout date with bearer auth, and exposes validation and network failures", async () => {
    const correction = { attendanceDate: "2026-12-04", missingPunch: "BOTH", requestedCheckInTime: "23:00", requestedCheckOutTime: "00:30", requestedCheckOutDate: "2026-12-05", reason: "Missed punches" };
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }))
      .mockResolvedValueOnce(ok({ id: "correction-1", ...correction, status: "PENDING" }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false, message: "Invalid checkout", data: { code: "INVALID_ATTENDANCE_CORRECTION" } }), { status: 400 }))
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    expect(await api.business("attendance/correction-requests", "POST", correction)).toMatchObject({ status: "PENDING" });
    expect(fetchMock.mock.calls[1][0]).toBe("https://peopleflow.example.test/api/v1/attendance/correction-requests");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "POST", headers: { Authorization: "Bearer access-1", "Content-Type": "application/json" } });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(correction);
    await expect(api.business("attendance/correction-requests", "POST", correction)).rejects.toMatchObject({ status: 400, code: "INVALID_ATTENDANCE_CORRECTION", message: "Invalid checkout" });
    await expect(api.business("attendance/correction-requests", "POST", correction)).rejects.toMatchObject({ status: 0, code: "NETWORK_UNAVAILABLE" });
    vi.unstubAllGlobals();
  });
  it("requests employee OTP and stores only the rotating refresh credential", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ expiresInSeconds: 300 }))
      .mockResolvedValueOnce(ok({ user, accessToken: "access-1", refreshToken: "refresh-1" }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.requestOtp(user.email);
    await api.verifyOtp(user.email, "123456");
    expect(store.get("peopleflow.employee.refresh")).toBe("refresh-1");
    expect([...store.values()]).not.toContain("access-1");
    expect((await api.currentUser()).id).toBe(user.id);
    expect(fetchMock.mock.calls[0][0]).toBe("https://peopleflow.example.test/api/auth/request-otp");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ applicationType: "employee", email: user.email });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("uses the validated user returned by refresh without a second profile request", async () => {
    store.set("peopleflow.employee.refresh", "refresh-old");
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-new", refreshToken: "refresh-new" }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    expect(await api.currentUser()).toEqual(user);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/auth/refresh");
    vi.unstubAllGlobals();
  });

  it("restores once across concurrent requests and rotates the refresh credential", async () => {
    store.set("peopleflow.employee.refresh", "refresh-old");
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-new", refreshToken: "refresh-new" }))
      .mockImplementation(() => Promise.resolve(ok({ content: [] })));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await Promise.all([api.business("notifications"), api.business("leaves/me")]);
    expect(store.get("peopleflow.employee.refresh")).toBe("refresh-new");
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/auth/refresh"))).toHaveLength(1);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer access-new");
    vi.unstubAllGlobals();
  });

  it("refreshes after a 401, rejects admin paths, and revokes on logout", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-old", refreshToken: "refresh-old" }))
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(ok({ user, accessToken: "access-new", refreshToken: "refresh-new" }))
      .mockResolvedValueOnce(ok({ unreadCount: 1 }))
      .mockResolvedValueOnce(ok({ loggedOut: true }));
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    expect(await api.business("notifications/unread-count")).toEqual({ unreadCount: 1 });
    await expect(api.business("admin/employees")).rejects.toThrow("Invalid employee API route");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(await api.logout()).toBe(true);
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it("keeps the refresh credential on network failure but clears an invalid session", async () => {
    store.set("peopleflow.employee.refresh", "refresh-old");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(denied()));
    const api = await client();
    await expect(api.refresh()).rejects.toMatchObject({ code: "NETWORK_UNAVAILABLE", status: 0 });
    expect(store.get("peopleflow.employee.refresh")).toBe("refresh-old");
    expect(await api.refresh()).toBe(false);
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it("refuses an admin credential even when the server responds successfully", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ user: { ...user, role: "ADMIN", applicationType: "admin" }, accessToken: "access", refreshToken: "refresh" })));
    const api = await client();
    await expect(api.verifyOtp(user.email, "123456")).rejects.toMatchObject({ code: "INVALID_SCOPE" });
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it("ends the employee session when a business request and refresh are both rejected", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ user, accessToken: "access-old", refreshToken: "refresh-old" }))
      .mockResolvedValueOnce(denied()).mockResolvedValueOnce(denied());
    vi.stubGlobal("fetch", fetchMock);
    const api = await client();
    await api.verifyOtp(user.email, "123456");
    const expired = vi.fn();
    api.setSessionExpiredHandler(expired);
    await expect(api.business("employees/me")).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(expired).toHaveBeenCalledOnce();
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it("removes a stored credential when refresh rejects the employee session", async () => {
    store.set("peopleflow.employee.refresh", "refresh-old");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(denied()));
    const api = await client();
    await expect(api.currentUser()).rejects.toMatchObject({ status: 401 });
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
