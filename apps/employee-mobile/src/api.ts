import * as SecureStore from "expo-secure-store";
import { ApiError } from "./errors";

const STORAGE_KEY = "peopleflow.employee.refresh";
const PENDING_PUNCH_KEY = "peopleflow.employee.pending-punch";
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
export type PendingPunch = { userId: string; mode: "check-in" | "check-out"; key: string; workDate: string };

export async function loadPendingPunch(): Promise<PendingPunch | null> {
  const raw = await SecureStore.getItemAsync(PENDING_PUNCH_KEY);
  if (!raw) return null;
  let pending: PendingPunch;
  try { pending = JSON.parse(raw) as PendingPunch; }
  catch { throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is unreadable."); }
  if (!pending || typeof pending !== "object")
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  if (!restoredUser) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  if (typeof pending.userId !== "string" || !pending.userId)
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  if (pending.userId !== restoredUser.id) {
    await SecureStore.deleteItemAsync(PENDING_PUNCH_KEY);
    return null;
  }
  if (!["check-in", "check-out"].includes(pending.mode) ||
      !/^[A-Za-z0-9_-]{16,100}$/.test(pending.key) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(pending.workDate)) {
    throw new ApiError(0, "PENDING_PUNCH_CORRUPT", "Saved punch state is invalid.");
  }
  return pending;
}

export async function savePendingPunch(mode: PendingPunch["mode"], key: string, workDate: string): Promise<void> {
  if (!restoredUser) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  await SecureStore.setItemAsync(PENDING_PUNCH_KEY, JSON.stringify({ userId: restoredUser.id, mode, key, workDate }));
}

export async function clearPendingPunch(key?: string): Promise<void> {
  if (key) {
    const current = await SecureStore.getItemAsync(PENDING_PUNCH_KEY);
    if (!current) return;
    try { if ((JSON.parse(current) as PendingPunch).key !== key) return; }
    catch { /* Remove malformed local state. */ }
  }
  await SecureStore.deleteItemAsync(PENDING_PUNCH_KEY);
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
  } finally { await clearCredentials(); await clearPendingPunch(); }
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
  const send = async () => {
    const result = await request<T>(`/api/v1/${path}`, {
      method, signal, headers: { Authorization: `Bearer ${accessToken}`, "X-Request-ID": requestId,
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (activeEmployeeUserId() !== actorUserId)
      throw new ApiError(401, "SESSION_CHANGED", "The signed-in account changed during this request.");
    return result;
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
