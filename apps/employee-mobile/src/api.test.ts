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
