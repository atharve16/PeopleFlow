import * as SecureStore from "expo-secure-store";
import { ApiError } from "./errors";
import { parseAttendanceStatus } from "./attendance-status";

const STORAGE_KEY = "peopleflow.employee.refresh";
const LEGACY_PENDING_PUNCH_KEY = "peopleflow.employee.pending-punch";
const pendingPunchKey = (userId: string) => `${LEGACY_PENDING_PUNCH_KEY}.${userId}`;
const archivedPunchKey = (userId: string) => `${LEGACY_PENDING_PUNCH_KEY}.archive.${userId}`;
const configuredOrigin = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
let accessToken: string | null = null;
let restoredUser: EmployeeUser | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let sessionExpired: (() => void) | null = null;
const REQUEST_TIMEOUT_MS = 20_000;

export function newRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function activeEmployeeUserId(): string | null { return restoredUser?.id ?? null; }

export type EmployeeUser = {
  id: string;
  email: string;
  role: "EMPLOYEE";
  status: "ACTIVE";
  employeeId: string;
  applicationType: "employee";
};
type Envelope<T> = { success: boolean; message?: string; data: T; timestamp?: string };
type Credentials = { accessToken: string; refreshToken: string; user: EmployeeUser };
export type PunchBaseline = { activeSession: boolean; recordId: string | null; sessionIds: string[]; openSessionId: string | null };
export type PendingPunch = { userId: string; mode: "check-in" | "check-out"; key: string; workDate: string; baseline?: PunchBaseline };

export async function loadPendingPunch(): Promise<PendingPunch | null> {
  if (!restoredUser) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  const userId = restoredUser.id;
  const key = pendingPunchKey(userId);
  const stored = await SecureStore.getItemAsync(key);
  const raw = stored ?? await SecureStore.getItemAsync(LEGACY_PENDING_PUNCH_KEY);
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  if (!raw) return null;
  let pending: PendingPunch;
  try { pending = JSON.parse(raw) as PendingPunch; }
  catch { throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is unreadable."); }
  if (!pending || typeof pending !== "object")
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  if (typeof pending.userId !== "string" || !pending.userId)
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  if (pending.userId !== userId) {
    if (stored) throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch account does not match.");
    return null;
  }
  if (!["check-in", "check-out"].includes(pending.mode) ||
      !/^[A-Za-z0-9_-]{16,100}$/.test(pending.key) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(pending.workDate) ||
      (pending.baseline !== undefined && (!pending.baseline || typeof pending.baseline.activeSession !== "boolean" ||
        !Array.isArray(pending.baseline.sessionIds) || !pending.baseline.sessionIds.every((id) => typeof id === "string") ||
        (pending.baseline.recordId !== null && typeof pending.baseline.recordId !== "string") ||
        (pending.baseline.openSessionId !== null && typeof pending.baseline.openSessionId !== "string")))) {
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  }
  if (!stored) {
    await SecureStore.setItemAsync(key, raw);
    await SecureStore.deleteItemAsync(LEGACY_PENDING_PUNCH_KEY);
  }
  return pending;
}

export async function savePendingPunch(mode: PendingPunch["mode"], key: string, workDate: string, baseline?: PunchBaseline): Promise<void> {
  if (!restoredUser) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  const userId = restoredUser.id;
  const storageKey = pendingPunchKey(userId);
  const previous = await loadPendingPunch();
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  if (previous) {
    if (previous.key !== key || previous.mode !== mode || previous.workDate !== workDate)
      throw new ApiError(0, "PENDING_PUNCH_EXISTS", "Resolve the previous punch before starting another.");
    return;
  }
  await SecureStore.setItemAsync(storageKey, JSON.stringify({ userId, mode, key, workDate, baseline }));
}

export async function clearPendingPunch(key: string, userId = restoredUser?.id): Promise<void> {
  if (!userId || restoredUser?.id !== userId)
    throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  const storageKey = pendingPunchKey(userId);
  const current = await SecureStore.getItemAsync(storageKey);
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  if (!current) return;
  if (key) {
    try { if ((JSON.parse(current) as PendingPunch).key !== key) return; }
    catch { throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is unreadable."); }
  }
  await SecureStore.deleteItemAsync(storageKey);
}

export async function loadArchivedPunches(): Promise<PendingPunch[]> {
  if (!restoredUser) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  const userId = restoredUser.id;
  const raw = await SecureStore.getItemAsync(archivedPunchKey(userId));
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  if (!raw) return [];
  try {
    const archived = JSON.parse(raw) as PendingPunch[];
    if (Array.isArray(archived) && archived.every((p) => p && p.userId === userId &&
      ["check-in", "check-out"].includes(p.mode) && /^[A-Za-z0-9_-]{16,100}$/.test(p.key))) return archived;
  } catch { /* Invalid archive is handled below. */ }
  throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch history is unreadable.");
}

export async function archivePendingPunch(key: string, userId: string): Promise<void> {
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  const pending = await loadPendingPunch();
  if (!pending || pending.key !== key) throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch key changed.");
  const archived = await loadArchivedPunches();
  if (!archived.some((item) => item.key === key)) {
    await SecureStore.setItemAsync(archivedPunchKey(userId), JSON.stringify([...archived, pending]));
  }
  await clearPendingPunch(key, userId);
}

export async function clearArchivedPunch(key: string, userId: string): Promise<void> {
  if (restoredUser?.id !== userId) throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed.");
  const archived = await loadArchivedPunches();
  if (archived.some((item) => item.key === key))
    await SecureStore.setItemAsync(archivedPunchKey(userId), JSON.stringify(archived.filter((item) => item.key !== key)));
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpired = handler;
}

function endpoint(path: string): string {
  if (!configuredOrigin || !/^https:\/\/[^/]+$/.test(configuredOrigin)) {
    throw new Error("PeopleFlow mobile needs a valid HTTPS website URL");
  }
  return configuredOrigin + path;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const cancel = () => controller.abort();
  init.signal?.addEventListener("abort", cancel, { once: true });
  if (init.signal?.aborted) cancel();
  try {
    const response = await fetch(endpoint(path), {
      ...init,
      signal: controller.signal,
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
    let envelope: Envelope<T>;
    try { envelope = await response.json() as Envelope<T>; }
    catch { throw new ApiError(response.status, "UNREADABLE_RESPONSE", `PeopleFlow returned an unreadable response (${response.status}).`); }
    if (!envelope || typeof envelope !== "object" || typeof envelope.success !== "boolean")
      throw new ApiError(response.status, "UNREADABLE_RESPONSE", `PeopleFlow returned an invalid response (${response.status}).`);
    if (!response.ok || envelope.success === false) {
      const data = envelope.data as { code?: unknown } | null;
      const code = data && typeof data.code === "string" ? data.code : null;
      throw new ApiError(response.status, code, envelope.message || `Request failed (${response.status})`);
    }
    return envelope.data;
  } catch (error) {
    if (init.signal?.aborted) throw new ApiError(0, "REQUEST_CANCELLED", "Request cancelled.");
    if (controller.signal.aborted) throw new ApiError(0, "REQUEST_TIMEOUT", "PeopleFlow did not respond in time. Checking attendance status is recommended before retrying.");
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "NETWORK_UNAVAILABLE", "No network connection. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", cancel);
  }
}

function jsonBody(value: unknown): RequestInit { return { method: "POST", body: JSON.stringify(value) }; }

async function saveCredentials(credentials: Credentials): Promise<void> {
  if (credentials.user?.role !== "EMPLOYEE" || credentials.user?.applicationType !== "employee" || !credentials.accessToken || !credentials.refreshToken) {
    throw new ApiError(401, "INVALID_SCOPE", "This account cannot sign in to the employee app.");
  }
  await SecureStore.setItemAsync(STORAGE_KEY, credentials.refreshToken);
  accessToken = credentials.accessToken;
  restoredUser = credentials.user;
}

export async function clearCredentials(): Promise<void> {
  accessToken = null;
  restoredUser = null;
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}

export async function requestOtp(email: string): Promise<{ expiresInSeconds: number }> {
  return request<{ expiresInSeconds: number }>("/api/auth/request-otp", jsonBody({ applicationType: "employee", email }));
}

export async function verifyOtp(email: string, otp: string): Promise<EmployeeUser> {
  const credentials = await request<Credentials>("/api/auth/verify-otp", jsonBody({ applicationType: "employee", email, otp }));
  await saveCredentials(credentials);
  return credentials.user;
}

export async function refresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!refreshToken) return false;
    try {
      await saveCredentials(await request<Credentials>("/api/auth/refresh", jsonBody({ applicationType: "employee", refreshToken })));
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.code === "INVALID_SCOPE")) {
        await clearCredentials(); return false;
      }
      throw error;
    }
  })();
  try { return await refreshInFlight; }
  finally { refreshInFlight = null; }
}

export async function currentUser(): Promise<EmployeeUser> {
  // A successful OTP or refresh response already contains the user validated by the server.
  // Reuse it instead of making a second serial /api/auth/me round trip on app launch.
  if (restoredUser) return restoredUser;
  if (!accessToken && !(await refresh())) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  if (restoredUser) return restoredUser;
  let user: EmployeeUser;
  try { user = await request<EmployeeUser>("/api/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } }); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) await clearCredentials();
    throw error;
  }
  if (user.role !== "EMPLOYEE" || user.applicationType !== "employee") {
    await clearCredentials();
    throw new ApiError(401, "INVALID_SCOPE", "This account cannot use the employee app.");
  }
  return user;
}

export async function logout(): Promise<boolean> {
  const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
  let revoked = !refreshToken;
  try {
    if (refreshToken) { await request("/api/auth/logout", jsonBody({ applicationType: "employee", refreshToken })); revoked = true; }
  } catch {
    // Clear device credentials even when offline; this device cannot reuse them.
  } finally { await clearCredentials(); }
  return revoked;
}

export async function business<T>(path: string, method = "GET", body?: unknown, idempotencyKey?: string, signal?: AbortSignal): Promise<T> {
  if (!/^[A-Za-z0-9/_?&=.-]+$/.test(path) || path.startsWith("admin/") || path.includes("..") || path.startsWith("/")) {
    throw new Error("Invalid employee API route");
  }
  if (!accessToken && !(await refresh())) {
    sessionExpired?.(); throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  }
  const actorUserId = activeEmployeeUserId();
  if (!actorUserId) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  const requestId = newRequestId();
  const attendanceRoute = path === "attendance/me/status" ? "attendance/me/status"
    : path.startsWith("attendance/me/punches/") ? "attendance/me/punches/:key"
    : path.startsWith("attendance/me?date=") ? "attendance/me?date=:date"
    : path === "attendance/check-in" || path === "attendance/check-out" ? path : null;
  const send = async () => {
    const started = Date.now();
    let outcome = "success";
    try {
      const rawResult = await request<T>(`/api/v1/${path}`, {
        method, signal, headers: { Authorization: `Bearer ${accessToken}`, "X-Request-ID": requestId,
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (activeEmployeeUserId() !== actorUserId)
        throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this request.");
      return path === "attendance/me/status" ? parseAttendanceStatus(rawResult) as T : rawResult;
    } catch (error) {
      outcome = error instanceof ApiError ? `${error.status}:${error.code ?? "UNKNOWN"}` : "UNEXPECTED_ERROR";
      throw error;
    } finally {
      if (attendanceRoute) console.info("event=mobile_attendance_request", {
        requestId, route: attendanceRoute, method, durationMs: Date.now() - started, outcome,
      });
    }
  };
  try { return await send(); }
  catch (error) { if (!(error instanceof ApiError) || error.status !== 401 || error.code === "SESSION_CHANGED") throw error; }
  if (activeEmployeeUserId() !== actorUserId)
    throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this request.");
  if (!(await refresh())) {
    sessionExpired?.(); throw new ApiError(401, "UNAUTHORIZED", "Your session expired. Sign in again.");
  }
  if (activeEmployeeUserId() !== actorUserId)
    throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this request.");
  try { return await send(); }
  catch (error) {
    if (activeEmployeeUserId() !== actorUserId)
      throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this request.");
    if (error instanceof ApiError && error.status === 401) { await clearCredentials(); sessionExpired?.(); }
    throw error;
  }
}
